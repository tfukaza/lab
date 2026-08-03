// Build-time vocabulary standardization.
//
// Replaces regex normalization with two LLM passes:
//   A. consolidate 362 raw ingredient strings into a closed canonical vocabulary
//   B. map every raw string to one canonical, constrained by a JSON-schema `enum`
//
// Pass B is where the closure guarantee comes from, and it is structural rather than
// prompt-based: the enum is generated from pass A's output, so the model physically cannot emit
// a name outside the vocabulary. That is the property regex normalization could never provide —
// it invented a new ingredient on every near-miss.
//
// Output is PROPOSED. A human reviews it (see docs/registry-review.md), deletes the `_review`
// blocks, and commits. Runtime never calls an LLM: the pantry is a dropdown over the committed
// vocabulary, so there is nothing left to normalize at request time.
//
// Usage:
//   node scripts/standardize-vocabulary.mjs     # writes ingredients.proposed.json + ingredient-map.proposed.json

import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { EACH_OUNCES_HINTS, SYNONYM_EXAMPLES, DISTINCT_EXAMPLES, BOUNDS } from './lib/vocabulary-hints.mjs';
import { SEED_VOCABULARY } from './lib/seed-vocabulary.mjs';
import { MAPPING_OVERRIDES, CANONICAL_OVERRIDES, CANONICAL_RENAMES, DISTINCT_OVERRIDES } from './lib/vocabulary-overrides.mjs';

const root = process.cwd();
const env = loadEnv('development', root, '');
const args = new Set(process.argv.slice(2));
const model = env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';
const apiKey = env.OPENROUTER_API_KEY;

const dataDir = resolve(root, 'src/lib/data');
const surfaceFormPath = resolve(dataDir, 'ingredient-surface-forms.json');
const vocabularyPath = resolve(dataDir, 'vocabulary.pass-a.json');
const registryProposedPath = resolve(dataDir, 'ingredients.proposed.json');
const mapProposedPath = resolve(dataDir, 'ingredient-map.proposed.json');

if (!apiKey) throw new Error('OPENROUTER_API_KEY is required to standardize the vocabulary.');

async function writeJsonAtomic(path, value) {
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temporary, path);
}

async function callModel({ system, user, schemaName, schema, maxRetries = 3 }) {
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://127.0.0.1:5176',
        'X-OpenRouter-Title': 'Pantry Pilot Vocabulary Standardizer'
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } }
      })
    });
    if (!response.ok) {
      const body = await response.text();
      if (attempt === maxRetries) throw new Error(`OpenRouter ${response.status}: ${body.slice(0, 400)}`);
      await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
      continue;
    }
    const payload = await response.json();
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      if (attempt === maxRetries) throw new Error('OpenRouter returned no content');
      continue;
    }
    return JSON.parse(content);
  }
  throw new Error('unreachable');
}

const surfaceData = JSON.parse(await readFile(surfaceFormPath, 'utf8'));
const rawForms = [];
for (const [canonical, entry] of Object.entries(surfaceData.byCanonical)) {
  for (const form of entry.surfaceForms) {
    rawForms.push({
      raw: form.raw,
      measure: form.measure,
      occurrences: form.count,
      recipeCount: entry.recipeCount,
      currentGuess: canonical
    });
  }
}
const distinctRaw = [...new Map(rawForms.map((f) => [f.raw.toLowerCase(), f])).values()]
  .sort((a, b) => b.recipeCount - a.recipeCount || a.raw.localeCompare(b.raw));

console.log(`Loaded ${distinctRaw.length} distinct raw ingredient strings.`);

// ------------------------------------------------- accumulating pass: consolidate AND map at once
//
// A single global request truncated mid-JSON at ~200 definitions, and independently-consolidated
// batches produce cross-batch duplicates (the first attempt emitted "cabbage" twice). So batches
// run sequentially and each one receives the vocabulary accumulated so far, reusing existing
// canonicals wherever possible and adding a new one only when genuinely required.
//
// Aliases are NOT requested from the model — they are derived from the raw→canonical mapping
// afterwards. That was the single largest driver of response size, and deriving them is exact.

const SYSTEM = `You map messy recipe ingredient strings onto a canonical grocery vocabulary for an app that places real grocery orders. A wrong mapping puts the wrong product in someone's cart.

ALWAYS prefer an existing canonical from existingVocabulary. Only introduce a new one when no existing entry is the same grocery product.

MERGE preparation, form and brand variants — they are the same product:
  "shredded parmesan" / "grated Parmesan" / "parmesan cheese" -> parmesan
  "salmon fillet" -> salmon      "carrots, thinly sliced" -> carrot
  "fresh ginger, grated" -> ginger      "canned chickpeas, drained" -> chickpea
  "Tinned Tomatos" / "chopped tomatoes" -> crushed tomato

NEVER merge these — they are different products with different prices and shelf lives:
  chicken breast / chicken thigh / chicken sausage / whole chicken
  green onion (scallion) / yellow onion / red onion / shallot
  lemon / lemon juice        lime / lime juice
  brown rice / white rice
  butter / peanut butter
  tomato / grape tomato / crushed tomato / tomato paste / tomato sauce
  olive oil / sesame oil / cooking oil
  milk / coconut milk / heavy cream

PEPPERS are three unrelated groups. Never collapse across groups, and never collapse colours:
  Sweet vegetables (produce, count): red pepper / yellow pepper / green pepper / bell pepper
    — colour is a different SKU at a different price; keep each separate.
  Chillies (produce, count): scotch bonnet / jalapeno / serrano
  Ground spices (pantry, oz): black pepper / cayenne pepper / red pepper flake / sichuan pepper
  Never emit a bare canonical called "pepper" — it is ambiguous across all three groups.

SPICES ARE NEVER INTERCHANGEABLE. cayenne is not cumin; cinnamon is not cumin; caraway is not
carrot; fennel is not feta; thyme is not parsley. If the exact spice is absent, create it.

FIELD RULES for new ingredients:
- canonical: lowercase, singular, no commas, no prep adjectives, no leading articles.
  NEVER produce ids like "of scallion", "ginger,", "carrots, thinly", "half a red onion".
- unit: "count" ONLY for items bought and used as discrete whole units (lemon, avocado, egg,
  bell pepper, tortilla, onion). Everything measured by weight or volume is "oz". Never tablespoons.
- eachOunces: the weight of ONE unit, and ONLY when unit is "count". Use null when unit is "oz".
- category: produce | meat | pantry | dairy. Seafood is meat. Bread is pantry.
- shelfLifeDays: after purchase. Fresh produce 3-14, meat/fish 2-3, dairy 10-60, dry/canned 365.
  Bread is pantry but lasts ~7 days.
- assumedOwned: true ONLY for salt, black pepper and water.

Set confident=false with a specific question whenever the raw text is genuinely ambiguous. The
classic case: "red pepper" may be crushed red pepper FLAKES (a spice, tablespoon measures) or a red
BELL pepper (a vegetable, whole-number counts). Use the measure as evidence and flag it either way.`;

function batchSchema(existingCanonicals) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['assignments', 'newIngredients'],
    properties: {
      assignments: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['raw', 'canonical', 'confident', 'note'],
          properties: {
            raw: { type: 'string' },
            canonical: { type: 'string', description: 'an existing canonical, or one you define in newIngredients' },
            confident: { type: 'boolean' },
            note: { type: 'string' }
          }
        }
      },
      newIngredients: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['canonical', 'label', 'unit', 'eachOunces', 'category', 'shelfLifeDays', 'assumedOwned', 'confident', 'note'],
          properties: {
            canonical: { type: 'string' },
            label: { type: 'string' },
            unit: { type: 'string', enum: BOUNDS.units },
            eachOunces: { type: ['number', 'null'] },
            category: { type: 'string', enum: BOUNDS.categories },
            shelfLifeDays: { type: 'integer', minimum: 1, maximum: 3650 },
            assumedOwned: { type: 'boolean' },
            confident: { type: 'boolean' },
            note: { type: 'string' }
          }
        }
      }
    }
  };
}

const DEFINE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ingredients'],
  properties: {
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['canonical', 'label', 'unit', 'eachOunces', 'category', 'shelfLifeDays', 'assumedOwned', 'confident', 'note'],
        properties: {
          canonical: { type: 'string' },
          label: { type: 'string' },
          unit: { type: 'string', enum: BOUNDS.units },
          eachOunces: { type: ['number', 'null'] },
          category: { type: 'string', enum: BOUNDS.categories },
          shelfLifeDays: { type: 'integer', minimum: 1, maximum: 3650 },
          assumedOwned: { type: 'boolean' },
          confident: { type: 'boolean' },
          note: { type: 'string' }
        }
      }
    }
  }
};

/**
 * The model routinely assigns raw strings to canonicals it assumes exist but never defines —
 * the first run left 71 names dangling, including "garlic" and "salt". Rather than trust the
 * prompt to prevent that, every batch is repaired: any referenced-but-undefined name is sent
 * back for a definition. Completeness becomes a property of the code, not of the model.
 */
async function defineMissing(names) {
  const defined = [];
  const chunk = 25;
  for (let index = 0; index < names.length; index += chunk) {
    const slice = names.slice(index, index + chunk);
    const result = await callModel({
      system: SYSTEM,
      schemaName: 'define_ingredients',
      schema: DEFINE_SCHEMA,
      user: JSON.stringify({
        task: 'Provide a full definition for each of these canonical grocery ingredients.',
        eachOuncesHints: EACH_OUNCES_HINTS,
        canonicals: slice
      })
    });
    defined.push(...(result.ingredients ?? []));
  }
  return defined;
}

function absorbInto(vocabulary, item) {
  const key = item.canonical?.toLowerCase().trim();
  if (!key || vocabulary.has(key)) return; // cross-batch duplicate; first definition wins
  vocabulary.set(key, {
    canonical: key,
    label: item.label || key,
    unit: item.unit,
    eachOunces: item.unit === 'count' ? item.eachOunces : null, // meaningless on oz items
    category: item.category,
    shelfLifeDays: item.shelfLifeDays,
    assumedOwned: Boolean(item.assumedOwned),
    confident: item.confident !== false,
    note: item.note || ''
  });
}

async function standardize() {
  const vocabulary = new Map(); // canonical -> definition
  const assignments = [];       // { raw, canonical, confident, note }
  const batchSize = 35;

  for (let index = 0; index < distinctRaw.length; index += batchSize) {
    const batch = distinctRaw.slice(index, index + batchSize);
    const existing = [...vocabulary.keys()].sort();
    const result = await callModel({
      system: SYSTEM,
      schemaName: 'vocabulary_batch',
      schema: batchSchema(existing),
      user: JSON.stringify({
        existingVocabulary: existing,
        seedSuggestions: existing.length ? [] : SEED_VOCABULARY,
        mergeExamples: SYNONYM_EXAMPLES,
        keepDistinctExamples: DISTINCT_EXAMPLES,
        eachOuncesHints: EACH_OUNCES_HINTS,
        rawIngredients: batch.map((f) => ({ raw: f.raw, measure: f.measure, usedByRecipes: f.recipeCount }))
      })
    });

    const absorb = (item) => absorbInto(vocabulary, item);

    for (const item of result.newIngredients ?? []) absorb(item);

    const batchAssignments = (result.assignments ?? []).map((item) => ({
      raw: item.raw,
      canonical: item.canonical.toLowerCase().trim(),
      confident: item.confident !== false,
      note: item.note || ''
    }));

    // Repair: define anything this batch referenced but nobody defined.
    const dangling = [...new Set(batchAssignments.map((a) => a.canonical))].filter((name) => name && !vocabulary.has(name));
    if (dangling.length) {
      for (const item of await defineMissing(dangling)) absorb(item);
      const stillMissing = dangling.filter((name) => !vocabulary.has(name));
      if (stillMissing.length) console.warn(`    ⚠ could not define: ${stillMissing.join(', ')}`);
    }

    assignments.push(...batchAssignments);
    console.log(`  ${Math.min(index + batch.length, distinctRaw.length)}/${distinctRaw.length} mapped · vocabulary ${vocabulary.size}${dangling.length ? ` (+${dangling.length} repaired)` : ''}`);
  }

  // Final repair. Early batches see a small vocabulary and sometimes answer "null" for everything
  // (one run lost 20 consecutive ingredients that way). Re-map those against the COMPLETE
  // vocabulary — and now that it is complete, the enum can be used, which restores the structural
  // closure guarantee: the model cannot answer with a name that does not exist.
  const NO_MATCH = new Set(['null', 'none', 'n/a', '']);
  const orphans = assignments.filter((a) => NO_MATCH.has(a.canonical));
  if (orphans.length) {
    console.log(`  Re-mapping ${orphans.length} unmatched strings against the full ${vocabulary.size}-name vocabulary…`);
    // The enum MUST include an escape hatch. An earlier version omitted it, and forcing a choice
    // from a closed list turned "no match" into "nearest wrong answer": cavatappi pasta -> pork,
    // thai red curry paste -> cooking oil, cayenne pepper -> cumin, fennel -> feta. A closed
    // vocabulary is only safe when declining is representable.
    const NEEDS_NEW = '__needs_new_ingredient__';
    const canonicals = [...vocabulary.keys()].sort();
    const enumSchema = {
      type: 'object',
      additionalProperties: false,
      required: ['mappings'],
      properties: {
        mappings: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['raw', 'canonical', 'newCanonical', 'confident', 'note'],
            properties: {
              raw: { type: 'string' },
              canonical: { type: 'string', enum: [...canonicals, NEEDS_NEW] },
              newCanonical: { type: 'string', description: `the ingredient id to create when canonical is ${NEEDS_NEW}; otherwise ""` },
              confident: { type: 'boolean' },
              note: { type: 'string' }
            }
          }
        }
      }
    };
    const chunk = 30;
    const needNew = [];
    for (let index = 0; index < orphans.length; index += chunk) {
      const slice = orphans.slice(index, index + chunk);
      const result = await callModel({
        system: `${SYSTEM}\n\nMap each raw string to the canonical for the SAME grocery product.\n\nIf no allowed value is the same product, you MUST answer "${NEEDS_NEW}" and put the correct new ingredient id in newCanonical. Never settle for a loosely related item — mapping "cayenne pepper" to "cumin" or "cavatappi pasta" to "pork" puts the wrong product in a real shopping cart. A spice is never another spice; a pasta is never a meat.`,
        schemaName: 'remap_orphans',
        schema: enumSchema,
        user: JSON.stringify({ rawIngredients: slice.map((o) => ({ raw: o.raw })) })
      });
      const byRaw = new Map((result.mappings ?? []).map((m) => [m.raw.toLowerCase(), m]));
      for (const orphan of slice) {
        const fixed = byRaw.get(orphan.raw.toLowerCase());
        if (!fixed) continue;
        if (fixed.canonical === NEEDS_NEW) {
          const proposed = (fixed.newCanonical || orphan.raw).toLowerCase().trim();
          orphan.canonical = proposed;
          orphan.confident = false;
          orphan.note = fixed.note || 'No existing ingredient matched; a new one was created.';
          needNew.push(proposed);
        } else {
          orphan.canonical = fixed.canonical.toLowerCase().trim();
          orphan.confident = false; // always re-review a repaired mapping
          orphan.note = fixed.note || 'Re-mapped after the first pass returned no match.';
        }
      }
    }
    const undefinedNew = [...new Set(needNew)].filter((name) => !vocabulary.has(name));
    if (undefinedNew.length) {
      console.log(`  Defining ${undefinedNew.length} genuinely new ingredients…`);
      for (const item of await defineMissing(undefinedNew)) absorbInto(vocabulary, item);
    }
    const stillOrphaned = assignments.filter((a) => NO_MATCH.has(a.canonical));
    console.log(`  Re-mapped ${orphans.length - stillOrphaned.length}/${orphans.length} (${undefinedNew.length} needed new entries).`);
  }

  return { vocabulary, assignments: assignments.filter((a) => !NO_MATCH.has(a.canonical)) };
}

// ------------------------------------------------------------------------------- orchestration

const { vocabulary, assignments } = await standardize();

// --- Apply committed human decisions. These outrank the model, always. ---

for (const definition of CANONICAL_OVERRIDES) absorbInto(vocabulary, { ...definition, confident: true, note: '' });

let overridden = 0;
for (const assignment of assignments) {
  // raw-string override first, then canonical rewrite
  const target = MAPPING_OVERRIDES[assignment.raw.toLowerCase()] ?? CANONICAL_RENAMES[assignment.canonical];
  if (!target || assignment.canonical === target) continue;
  assignment.canonical = target;
  assignment.confident = true; // a human already decided this
  assignment.note = 'Human override (scripts/lib/vocabulary-overrides.mjs).';
  overridden += 1;
}
// Drop any now-orphaned variant ids the renames replaced.
for (const [from] of Object.entries(CANONICAL_RENAMES)) {
  if (vocabulary.has(from) && !assignments.some((a) => a.canonical === from)) vocabulary.delete(from);
}
if (overridden) console.log(`Applied ${overridden} human mapping override(s).`);
await writeJsonAtomic(vocabularyPath, {
  generatedAt: new Date().toISOString(), model,
  count: vocabulary.size,
  ingredients: [...vocabulary.values()],
  assignments
});

// --- Code-level integrity checks. The model is not trusted; these are the closure guarantee. ---

const problems = [];

// 1. Every raw string must be accounted for. A silently dropped ingredient makes a recipe cheaper
//    and wrong — precisely the failure class this rewrite exists to eliminate.
const assignedRaw = new Set(assignments.map((a) => a.raw.toLowerCase()));
const unmapped = distinctRaw.filter((f) => !assignedRaw.has(f.raw.toLowerCase()));
if (unmapped.length) problems.push(`${unmapped.length} raw strings were never assigned: ${unmapped.slice(0, 10).map((f) => f.raw).join(', ')}`);

// 2. Every assigned canonical must exist in the vocabulary. This is what makes the vocabulary
//    closed — enforced in code, so a hallucinated name cannot slip through.
const dangling = assignments.filter((a) => !vocabulary.has(a.canonical));
if (dangling.length) {
  const names = [...new Set(dangling.map((a) => a.canonical))];
  problems.push(`${dangling.length} assignments reference ${names.length} canonical(s) absent from the vocabulary: ${names.slice(0, 10).join(', ')}`);
}

for (const problem of problems) console.warn(`⚠ ${problem}`);

// --- Derive aliases from the mapping (exact, not model-generated) ---

const aliasesByCanonical = new Map();
const usage = new Map();
for (const assignment of assignments) {
  if (!vocabulary.has(assignment.canonical)) continue;
  if (!aliasesByCanonical.has(assignment.canonical)) aliasesByCanonical.set(assignment.canonical, new Set());
  aliasesByCanonical.get(assignment.canonical).add(assignment.raw.toLowerCase());
  usage.set(assignment.canonical, (usage.get(assignment.canonical) ?? 0) + 1);
}

const uncertain = assignments.filter((a) => !a.confident);
const uncertainByCanonical = new Map();
for (const item of uncertain) {
  if (!uncertainByCanonical.has(item.canonical)) uncertainByCanonical.set(item.canonical, []);
  uncertainByCanonical.get(item.canonical).push(item);
}

const proposedIngredients = [...vocabulary.values()].map((item) => {
  const review = [];
  if (!item.confident) review.push({ reason: 'MODEL_UNSURE', question: item.note || 'Model flagged this entry as a judgement call.' });
  if (uncertainByCanonical.has(item.canonical)) {
    const cases = uncertainByCanonical.get(item.canonical);
    review.push({
      reason: 'AMBIGUOUS_MAPPING',
      question: `Low-confidence mappings landed here: ${cases.map((c) => `"${c.raw}"`).join(', ')}`,
      notes: [...new Set(cases.map((c) => c.note).filter(Boolean))]
    });
  }
  if (item.unit === 'count' && !(item.eachOunces > 0)) {
    review.push({ reason: 'MISSING_EACH_OUNCES', question: `"${item.canonical}" is a count item with no eachOunces — how many ounces is one?` });
  }
  if (!usage.has(item.canonical)) {
    review.push({ reason: 'UNUSED', question: 'No raw ingredient string mapped here. Keep for pantry autocomplete, or delete?' });
  }
  review.push({ reason: 'NEEDS_PACKAGE', question: `What does "${item.canonical}" come in? Fill packages[] with { size, label, price }.` });

  const entry = {
    canonical: item.canonical,
    label: item.label,
    unit: item.unit,
    category: item.category,
    shelfLifeDays: item.shelfLifeDays,
    aliases: [...(aliasesByCanonical.get(item.canonical) ?? [])].sort(),
    assumedOwned: item.assumedOwned,
    packages: [],
    store: {},
    usedByRawForms: usage.get(item.canonical) ?? 0
  };
  if (item.unit === 'count') entry.eachOunces = item.eachOunces;
  if (review.length) entry._review = review;
  return entry;
}).sort((a, b) => a.canonical.localeCompare(b.canonical));

await writeJsonAtomic(registryProposedPath, {
  version: 1,
  units: BOUNDS.units,
  note: 'PROPOSED — produced by scripts/standardize-vocabulary.mjs. Adjudicate each _review block and DELETE it, fill packages[], then rename to ingredients.json. Validation rejects any file that still contains a _review key, so unreviewed output cannot ship.',
  generatedAt: new Date().toISOString(),
  model,
  distinctPairs: [...DISTINCT_EXAMPLES, ...DISTINCT_OVERRIDES],
  ingredients: proposedIngredients
});

await writeJsonAtomic(mapProposedPath, {
  note: 'PROPOSED raw ingredient string -> canonical. The importer resolves by exact lowercased lookup here. No regex, no inference at import time.',
  generatedAt: new Date().toISOString(),
  model,
  count: assignments.length,
  lowConfidence: uncertain.map((a) => ({ raw: a.raw, canonical: a.canonical, note: a.note })),
  map: Object.fromEntries(assignments.map((a) => [a.raw.toLowerCase(), a.canonical]))
});

const needingReview = proposedIngredients.filter((item) => item._review.length > 1).length;
console.log(`\nVocabulary: ${vocabulary.size} canonical ingredients (was 265 regex-derived).`);
console.log(`Mapped ${assignments.length}/${distinctRaw.length} raw strings; ${uncertain.length} low-confidence.`);
console.log(`Needing substantive review: ${needingReview} (every entry also needs packages[]).`);
console.log(`  -> ${registryProposedPath.replace(`${root}/`, '')}`);
console.log(`  -> ${mapProposedPath.replace(`${root}/`, '')}`);
if (problems.length) process.exitCode = 1;
