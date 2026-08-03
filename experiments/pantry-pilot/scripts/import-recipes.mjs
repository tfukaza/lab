import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { EACH_OUNCES_HINTS, SLICE_OUNCES, DEFAULT_SLICE_OUNCES } from './lib/vocabulary-hints.mjs';
import { validateCatalog } from './lib/validate.mjs';
import { deriveSupportedYields, fitProblems, fitInferenceSchema, reconcileFit, FIT_SYSTEM_PROMPT } from './lib/fit-vocabulary.mjs';
import { applyFitOverrides, overriddenInstructions } from './lib/fit-overrides.mjs';

const root = process.cwd();
const env = loadEnv('development', root, '');
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const refreshInference = args.has('--refresh');
const reselect = args.has('--reselect');
const refreshMeals = args.has('--refresh-meals');
// Rebuild the catalog without touching the fit pass. Useful for the edit → re-import → verify loop
// (a registry change does not alter a recipe's difficulty or heat), and it keeps a run that would
// otherwise call a paid API deliberate rather than incidental. Recipes with no cached fit record
// stay baseline-ineligible, which is the honest state rather than a degraded one.
const skipFit = args.has('--skip-fit');
const requestedLimit = Number(process.argv.find((arg) => arg.startsWith('--limit='))?.split('=')[1] ?? 96);
const targetCount = Number.isFinite(requestedLimit) ? Math.max(18, Math.round(requestedLimit)) : 96;
const providerKey = env.THEMEALDB_API_KEY || '1';
const openRouterKey = env.OPENROUTER_API_KEY;
const model = env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';

// NOTE: the OPENROUTER_API_KEY check is deliberately NOT here. Inference is fully cached in
// recipes.inference.json, so a normal run needs no key at all. The check moved into inferBatch(),
// which only fires when an *uncached* meal is actually encountered. Keeping it at startup made the
// edit → re-import → verify loop require a key it never used.

const dataDir = resolve(root, 'src/lib/data');
const localPath = resolve(dataDir, 'recipes.raw.json');
const catalogPath = resolve(dataDir, 'recipes.generated.json');
const reportPath = resolve(dataDir, 'recipes.import-report.json');
const inferencePath = resolve(dataDir, 'recipes.inference.json');
const fitInferencePath = resolve(dataDir, 'recipes.fit-inference.json');
const selectionPath = resolve(dataDir, 'recipes.selected.json');
const mealCachePath = resolve(dataDir, 'themealdb.cache.json');
const surfaceFormPath = resolve(dataDir, 'ingredient-surface-forms.json');

const allowedCategories = new Set(['Beef', 'Chicken', 'Lamb', 'Pasta', 'Pork', 'Seafood', 'Vegan', 'Vegetarian']);
const importedQuotas = {
  Vegetarian: 20,
  Vegan: 4,
  Chicken: 12,
  Beef: 12,
  Seafood: 12,
  Pork: 10,
  Pasta: 4,
  Lamb: 4
};

// ---------------------------------------------------------------- the closed vocabulary
//
// The registry is now an INPUT, not something this script derives. Everything that used to guess
// an ingredient's identity and packaging from its name is gone:
//
//   aliases           a hand-maintained regex-adjacent synonym map
//   observedRegistry  25 hardcoded prices, 4 of which were unreachable because
//                     normalizeCanonical mangled the key before lookup
//   eachIngredients … 9 category regexes; `spiceIngredients` matched /pepper/ and so modelled
//                     whole bell peppers as a 6-tbsp spice jar
//   profileDefaults   the guessed packaging every unmatched name silently inherited
//   profileFor        the dispatcher, whose test ORDER was the bell-pepper bug
//
// Ingredient identity now comes from ingredients.json (hand-reviewed) and ingredient-map.json
// (LLM-proposed, human-adjudicated, committed). Resolution is exact lookup. A miss is quarantined,
// never guessed — which is what makes the vocabulary closed.

const registryFile = JSON.parse(await readFile(resolve(dataDir, 'ingredients.json'), 'utf8'));
const REGISTRY = new Map(registryFile.ingredients.map((item) => [item.canonical, item]));

const mapFile = JSON.parse(await readFile(resolve(dataDir, 'ingredient-map.json'), 'utf8'));
const RAW_TO_CANONICAL = new Map(Object.entries(mapFile.map).map(([raw, canonical]) => [raw.toLowerCase(), canonical]));

// Also accept a registry id or alias typed verbatim.
for (const item of registryFile.ingredients) {
  if (!RAW_TO_CANONICAL.has(item.canonical)) RAW_TO_CANONICAL.set(item.canonical, item.canonical);
  for (const alias of item.aliases ?? []) {
    if (!RAW_TO_CANONICAL.has(alias.toLowerCase())) RAW_TO_CANONICAL.set(alias.toLowerCase(), item.canonical);
  }
}

{
  const dangling = [...new Set(RAW_TO_CANONICAL.values())].filter((canonical) => !REGISTRY.has(canonical));
  if (dangling.length) throw new Error(`ingredient-map.json points at ${dangling.length} canonical(s) missing from ingredients.json: ${dangling.join(', ')}`);
}

const fractionGlyphs = { '½': ' 1/2', '¼': ' 1/4', '¾': ' 3/4', '⅓': ' 1/3', '⅔': ' 2/3', '⅛': ' 1/8', '⅜': ' 3/8', '⅝': ' 5/8', '⅞': ' 7/8' };

const unmapped = new Map(); // raw -> { raw, occurrences, recipeIds[] }

/** Exact lookup. Returns a canonical id or null — never a novel string. */
function resolveCanonical(rawName) {
  return RAW_TO_CANONICAL.get(String(rawName).toLowerCase().trim()) ?? null;
}


function slugify(value) {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseNumeric(raw) {
  let value = raw.toLowerCase();
  for (const [glyph, replacement] of Object.entries(fractionGlyphs)) value = value.replaceAll(glyph, replacement);
  value = value.replace(/(\d)\s*[-–]\s*(\d)/, '$1');
  if (/\bhalf\b/.test(value)) return 0.5;
  if (/\bquarter\b/.test(value)) return 0.25;
  const mixed = value.match(/(\d+(?:\.\d+)?)\s+(\d+)\/(\d+)/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = value.match(/(\d+)\/(\d+)/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const number = value.match(/\d+(?:\.\d+)?/);
  return number ? Number(number[0]) : 1;
}

function parseMeasure(rawMeasure, canonical) {
  const raw = rawMeasure.toLowerCase().trim();
  const optional = /to taste|for serving|to serve|as required|optional|garnish|pinch|dash|for frying|for brushing/.test(raw);
  let amount = parseNumeric(raw);
  const product = raw.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/);
  if (product) amount = Number(product[1]) * Number(product[2]);
  let unit = 'count';
  if (/kg|kilogram/.test(raw)) { amount *= 35.274; unit = 'oz'; }
  else if (/(?:\d|\s)g(?:\s|$)|grams?/.test(raw)) { amount *= 0.035274; unit = 'oz'; }
  else if (/lb|pound/.test(raw)) { amount *= 16; unit = 'oz'; }
  else if (/oz|ounce/.test(raw)) unit = 'oz';
  else if (/litre|liter|(?:\d|\s)l(?:\s|$)/.test(raw)) { amount *= 33.814; unit = 'oz'; }
  else if (/ml|millilitre|milliliter/.test(raw)) { amount *= 0.033814; unit = 'oz'; }
  else if (/\bcup\b/.test(raw)) { amount *= 8; unit = 'oz'; }
  else if (/tbsp|tbs\b|tablespoon|tblsp/.test(raw)) { amount *= 0.5; unit = 'oz'; }
  else if (/tsp|teaspoon/.test(raw)) { amount /= 6; unit = 'oz'; }
  else if (/\bcan\b|\btin\b/.test(raw)) { amount *= 15; unit = 'oz'; }
  else if (/\bslices?\b/.test(raw)) { amount *= (SLICE_OUNCES[canonical] ?? DEFAULT_SLICE_OUNCES); unit = 'oz'; }
  else if (/handful/.test(raw)) { amount *= 0.25; unit = 'oz'; }
  else if (/bunch/.test(raw)) {
    if (/green onion|scallion/.test(canonical)) { amount *= 6; unit = 'count'; }
    else { amount *= 0.5; unit = 'oz'; }
  }

  const definition = REGISTRY.get(canonical);
  const desired = definition.unit;
  // The count<->oz bridge. Registry `eachOunces` is authoritative for count items; oz items keep
  // no per-unit weight, so a count-based measure ("2 carrots") falls back to a conversion hint.
  const eachOunces = definition.eachOunces ?? EACH_OUNCES_HINTS[canonical] ?? 3;

  if (desired === unit) return { amount, unit: desired, optional };
  if (desired === 'oz' && unit === 'count') return { amount: amount * eachOunces, unit: desired, optional };
  if (desired === 'count' && unit === 'oz') return { amount: amount / eachOunces, unit: desired, optional };
  return { amount, unit: desired, optional };
}

// Surface-form ledger. The importer otherwise discards the raw ingredient strings, which makes it
// impossible to tell after the fact that `tinned tomato` came from "tinned tomatos", or whether
// `red pepper` meant flakes or a bell pepper. bootstrap-registry.mjs needs exactly that provenance
// to pose answerable review questions, so every raw (name, measure) pair is recorded here.
const surfaceForms = new Map(); // recipeId -> entry[]

function recordSurfaceForm(recipeId, entry) {
  if (!recipeId) return;
  if (!surfaceForms.has(recipeId)) surfaceForms.set(recipeId, []);
  surfaceForms.get(recipeId).push(entry);
}

function normalizeIngredients(pairs, recipeId = null) {
  const combined = new Map();
  for (const { name, measure } of pairs) {
    if (!name?.trim()) {
      recordSurfaceForm(recipeId, { raw: name ?? '', measure: measure ?? '', outcome: 'dropped', reason: 'empty-name' });
      continue;
    }
    const canonical = resolveCanonical(name);
    if (!canonical) {
      // Quarantine, never guess. Fix by adding the string to ingredient-map.json (or an alias in
      // ingredients.json) and re-running — never by editing this script.
      const key = name.toLowerCase().trim();
      if (!unmapped.has(key)) unmapped.set(key, { raw: name, occurrences: 0, recipeIds: [] });
      const record = unmapped.get(key);
      record.occurrences += 1;
      if (recipeId && !record.recipeIds.includes(recipeId)) record.recipeIds.push(recipeId);
      recordSurfaceForm(recipeId, { raw: name, measure: measure ?? '', outcome: 'dropped', reason: 'unmapped' });
      continue;
    }
    const parsed = parseMeasure(measure || '1', canonical);
    if (!Number.isFinite(parsed.amount) || parsed.amount <= 0) {
      recordSurfaceForm(recipeId, { raw: name, measure: measure ?? '', canonical, outcome: 'dropped', reason: 'bad-amount' });
      continue;
    }
    recordSurfaceForm(recipeId, {
      raw: name, measure: measure ?? '', canonical,
      amount: Math.round(parsed.amount * 100) / 100, unit: parsed.unit, optional: parsed.optional,
      outcome: 'resolved'
    });
    const existing = combined.get(canonical);
    if (existing) {
      existing.amount += parsed.amount;                       // always sum; never silently drop
      existing.optional = existing.optional && parsed.optional; // required once => required
    } else {
      combined.set(canonical, { canonical, amount: parsed.amount, unit: parsed.unit, optional: parsed.optional });
    }
  }
  return [...combined.values()].map((item) => ({ ...item, amount: Math.round(item.amount * 100) / 100 }));
}

// Groups the ledger by canonical, keeping only recipes that actually shipped. The reselect path
// normalizes every candidate meal (~500), so without this filter the dump would be mostly noise
// from recipes that were scored and discarded.
function buildSurfaceFormReport(shippedRecipeIds) {
  const byCanonical = new Map();
  const dropped = [];
  for (const [recipeId, entries] of surfaceForms) {
    if (!shippedRecipeIds.has(recipeId)) continue;
    for (const entry of entries) {
      if (entry.outcome === 'dropped') {
        dropped.push({ recipeId, ...entry });
        continue;
      }
      if (!byCanonical.has(entry.canonical)) {
        byCanonical.set(entry.canonical, { canonical: entry.canonical, occurrences: 0, recipeIds: [], forms: new Map(), amounts: [] });
      }
      const bucket = byCanonical.get(entry.canonical);
      bucket.occurrences += 1;
      if (!bucket.recipeIds.includes(recipeId)) bucket.recipeIds.push(recipeId);
      const formKey = `${entry.raw}\u0000${entry.measure}`;
      bucket.forms.set(formKey, (bucket.forms.get(formKey) ?? 0) + 1);
      bucket.amounts.push({ amount: entry.amount, unit: entry.unit });
    }
  }
  return {
    generatedAt: new Date().toISOString(),
    note: 'Provenance for every ingredient string that reached the shipped catalog. Input to scripts/bootstrap-registry.mjs.',
    canonicalCount: byCanonical.size,
    droppedCount: dropped.length,
    byCanonical: Object.fromEntries(
      [...byCanonical.values()]
        .sort((a, b) => b.occurrences - a.occurrences || a.canonical.localeCompare(b.canonical))
        .map((bucket) => [bucket.canonical, {
          occurrences: bucket.occurrences,
          recipeCount: bucket.recipeIds.length,
          recipeIds: bucket.recipeIds.sort(),
          surfaceForms: [...bucket.forms.entries()]
            .map(([key, count]) => { const [raw, measure] = key.split('\u0000'); return { raw, measure, count }; })
            .sort((a, b) => b.count - a.count || a.raw.localeCompare(b.raw)),
          units: [...new Set(bucket.amounts.map((entry) => entry.unit))],
          amountRange: [Math.min(...bucket.amounts.map((e) => e.amount)), Math.max(...bucket.amounts.map((e) => e.amount))]
        }])
    ),
    dropped
  };
}

function localIngredientPairs(lines) {
  return lines.map((line) => {
    const normalized = line.replace(/^a small handful/i, '0.25 oz').replace(/^a handful/i, '0.25 oz').replace(/^a small bunch/i, '0.5 oz').replace(/^half a bunch/i, '0.5 bunch').replace(/^a bunch/i, '1 bunch');
    const measure = normalized.match(/^(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|0\.5)\s*(oz|lb|cup|tbsp|tsp|cloves?|count|bunch)?/i);
    const name = measure ? normalized.slice(measure[0].length).trim() : normalized;
    return { name, measure: measure?.[0] ?? '1' };
  });
}

function apiIngredientPairs(meal) {
  return Array.from({ length: 20 }, (_, index) => ({
    name: meal[`strIngredient${index + 1}`]?.trim(),
    measure: meal[`strMeasure${index + 1}`]?.trim()
  })).filter((item) => item.name);
}

// RECIPE protein classification — deliberately separate from ingredient identity.
//
// This is the one place a pattern is still appropriate: it answers "is this a seafood dinner?" for
// a browsing filter, where a near-miss costs a mislabelled card. It must never be used to decide
// what an ingredient IS or what package it comes in — that is exactly the conflation that produced
// a bell pepper modelled as a spice jar. Ingredient identity is exact lookup only.
const seafoodRecipeWords = /\b(cod|fish|haddock|mackerel|mussel|prawn|salmon|shrimp|tuna|seafood|squid|sardine|pilchard|trout|sea bass)\b/;

function localCategory(recipe, ingredients) {
  const joined = `${recipe.name} ${ingredients.map((item) => item.canonical).join(' ')}`.toLowerCase();
  if (seafoodRecipeWords.test(joined)) return 'Seafood';
  if (/pork/.test(joined)) return 'Pork';
  if (/beef|steak/.test(joined)) return 'Beef';
  if (/chicken|turkey|sausage/.test(joined)) return 'Chicken';
  if (/pasta|cavatappi|orzo|penne/.test(joined)) return 'Pasta';
  return 'Vegetarian';
}

function inferInstructionMinutes(instructions) {
  const values = [...instructions.matchAll(/(\d+)\s*(?:-|to)?\s*(?:\d+)?\s*(?:minutes?|mins?)/gi)].map((match) => Number(match[1])).filter((value) => value > 0 && value <= 90);
  if (!values.length) return 35;
  return Math.max(15, Math.min(60, Math.round(values.reduce((sum, value) => sum + value, 0) / 5) * 5));
}

function practicalScore(meal, ingredients) {
  const existing = ingredients.filter((item) => REGISTRY.has(item.canonical)).length;
  const specialty = ingredients.filter((item) => /anchovy|artichoke|asafoetida|achiote|black pudding|gochujang|miso|octopus|offal|rabbit|saffron|tamarind|truffle/.test(item.canonical)).length;
  const duration = inferInstructionMinutes(meal.strInstructions || '');
  return existing * 5 - specialty * 15 - Math.abs(7 - ingredients.length) * 2 - Math.max(0, duration - 40);
}

async function fetchJson(url, attempt = 1) {
  const response = await fetch(url, { headers: { 'User-Agent': 'PantryPilotRecipeImporter/1.0' } });
  if (response.ok) return response.json();
  if (attempt >= 3) throw new Error(`TheMealDB returned ${response.status} for ${url}`);
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 400 * 2 ** attempt));
  return fetchJson(url, attempt + 1);
}

async function fetchMeals() {
  if (!refreshMeals) {
    const cached = await readJsonOr(mealCachePath, null);
    if (cached?.meals?.length) {
      console.log(`Using ${cached.meals.length} cached meals from ${cached.fetchedAt} (--refresh-meals to re-fetch).`);
      return cached.meals;
    }
  }
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const results = [];
  for (let index = 0; index < letters.length; index += 3) {
    const chunk = letters.slice(index, index + 3);
    const pages = await Promise.all(chunk.map((letter) => fetchJson(`https://www.themealdb.com/api/json/v1/${providerKey}/search.php?f=${letter}`)));
    for (const page of pages) results.push(...(page.meals ?? []));
  }
  console.log(`Fetched ${results.length} meals from TheMealDB.`);
  await writeJsonAtomic(mealCachePath, { fetchedAt: new Date().toISOString(), meals: results });
  return results;
}

async function readJsonOr(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
}

/**
 * One structured-output call. Both inference passes go through here so they share the key check,
 * the strict-schema plumbing, and the failure behaviour: an error, never a partial result. A pass
 * that silently returned fewer records than it was asked for would leave recipes with absent
 * metadata, which downstream is indistinguishable from a recipe that legitimately has none.
 */
async function callOpenRouter({ schemaName, schema, systemPrompt, payload, describe }) {
  if (!openRouterKey) {
    throw new Error(`OPENROUTER_API_KEY is required to infer ${describe}.`);
  }
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openRouterKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://127.0.0.1:5176',
      'X-OpenRouter-Title': 'Pantry Pilot Recipe Importer'
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: JSON.stringify(payload) }
      ],
      response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } }
    })
  });
  if (!response.ok) throw new Error(`OpenRouter returned ${response.status}: ${await response.text()}`);
  const body = await response.json();
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error(`OpenRouter returned no data while inferring ${describe}.`);
  return JSON.parse(content).recipes;
}

async function inferBatch(meals) {
  return callOpenRouter({
    schemaName: 'recipe_import_metadata',
    describe: `metadata for ${meals.length} uncached meal(s): ${meals.map((meal) => meal.idMeal).join(', ')}. Cached inference lives in recipes.inference.json`,
    systemPrompt: 'You curate practical weeknight dinner metadata. Infer active hands-on minutes, excluding passive marinating, chilling, soaking, and unattended baking. Infer servings from ingredient quantities and instructions. completeMeal is true only for a standalone lunch or dinner. Tags are appetizing, plain English, and at most three words. Return conservative estimates and low confidence when evidence is weak.',
    payload: meals.map((meal) => ({ id: meal.idMeal, name: meal.strMeal, category: meal.strCategory, ingredients: apiIngredientPairs(meal), instructions: (meal.strInstructions || '').slice(0, 1800) })),
    schema: {
      type: 'object', additionalProperties: false, required: ['recipes'],
      properties: {
        recipes: {
          type: 'array', items: {
            type: 'object', additionalProperties: false,
            required: ['id', 'completeMeal', 'baseServings', 'activeMinutes', 'tag', 'confidence'],
            properties: {
              id: { type: 'string' }, completeMeal: { type: 'boolean' },
              baseServings: { type: 'integer', minimum: 2, maximum: 8 },
              activeMinutes: { type: 'integer', minimum: 10, maximum: 60 },
              tag: { type: 'string', minLength: 3, maxLength: 28 },
              confidence: { type: 'string', enum: ['high', 'medium', 'low'] }
            }
          }
        }
      }
    }
  });
}

async function ensureInference(meals) {
  const cached = refreshInference ? {} : await readJsonOr(inferencePath, {});
  const missing = meals.filter((meal) => !cached[meal.idMeal]);
  for (let index = 0; index < missing.length; index += 6) {
    const batch = missing.slice(index, index + 6);
    const inferred = await inferBatch(batch);
    for (const result of inferred) cached[result.id] = result;
    if (!dryRun) await writeJsonAtomic(inferencePath, cached);
    console.log(`Inferred ${Math.min(index + batch.length, missing.length)}/${missing.length} imported recipes`);
  }
  return cached;
}

/**
 * The fit pass — difficulty, critical equipment, verified heat, variety signature, scalability,
 * and leftover safe-use bound for every recipe that has instructions to reason from.
 *
 * Cached exactly like the first pass, and keyed by RECIPE id rather than provider id so a local
 * seed can hold a record too. Recipes without instructions are not sent: there is nothing to
 * classify from, and a fit record inferred from an ingredient list alone would be a guess wearing
 * the word "verified".
 */
async function ensureFitInference(withInstructions) {
  const cached = refreshInference && !skipFit ? {} : await readJsonOr(fitInferencePath, {});
  if (skipFit) {
    const absent = withInstructions.filter((recipe) => !cached[recipe.id]).length;
    console.log(`Skipping the fit pass (--skip-fit). ${absent} recipe(s) have no cached fit record and stay baseline-ineligible.`);
    return cached;
  }
  const missing = withInstructions.filter((recipe) => !cached[recipe.id]);
  for (let index = 0; index < missing.length; index += 6) {
    const batch = missing.slice(index, index + 6);
    const inferred = await callOpenRouter({
      schemaName: 'recipe_fit_metadata',
      describe: `fit metadata for ${batch.length} recipe(s): ${batch.map((recipe) => recipe.id).join(', ')}. Cached inference lives in recipes.fit-inference.json`,
      systemPrompt: FIT_SYSTEM_PROMPT,
      payload: batch.map((recipe) => ({
        id: recipe.id,
        name: recipe.name,
        category: recipe.category,
        area: recipe.area,
        baseServings: recipe.baseServings,
        ingredients: recipe.ingredients.map((item) => `${item.amount} ${item.unit} ${item.canonical}`),
        instructions: recipe.instructions.slice(0, 2400)
      })),
      schema: fitInferenceSchema()
    });
    for (const result of inferred) cached[result.id] = result;
    if (!dryRun) await writeJsonAtomic(fitInferencePath, cached);
    console.log(`Inferred fit for ${Math.min(index + batch.length, missing.length)}/${missing.length} recipes`);
  }
  return cached;
}

/**
 * Attaches the fit record, applying human rulings and deriving yields in code.
 *
 * `confidence: 'low'` is dropped rather than kept, because the whole point of the field is that the
 * model was not sure — and a low-confidence heat outcome shown as a verified fact before selection
 * is the exact failure R2-06 describes. A dropped record leaves the recipe baseline-ineligible and
 * browsable, which is the honest state.
 */
function attachFit(recipe, fitCache) {
  const raw = fitCache[recipe.id];
  if (!raw || raw.confidence === 'low') return { ...recipe, fit: null };
  const ruled = applyFitOverrides(recipe.id, raw);
  const { id, confidence, ...fields } = ruled;
  // Order matters: a human ruling wins over the model, and the deterministic reconciliation wins
  // over both — a person cannot accidentally commit an oven-less roast either.
  const reconciled = reconcileFit(fields, recipe.ingredients);
  return {
    ...recipe,
    fit: {
      ...reconciled,
      supportedYields: deriveSupportedYields(recipe.baseServings, ruled.scalable),
      confidence
    }
  };
}

async function writeJsonAtomic(path, value) {
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temporary, path);
}

function pickCandidates(candidates, count) {
  const quotaScale = count / 78;
  const quotas = Object.fromEntries(Object.entries(importedQuotas).map(([category, quota]) => [category, Math.round(quota * quotaScale)]));
  let quotaTotal = Object.values(quotas).reduce((sum, value) => sum + value, 0);
  while (quotaTotal > count) { quotas.Vegetarian -= 1; quotaTotal -= 1; }
  while (quotaTotal < count) { quotas.Chicken += 1; quotaTotal += 1; }

  const picked = [];
  const pickedIds = new Set();
  const areaCounts = new Map();
  for (const [category, quota] of Object.entries(quotas)) {
    const pool = candidates.filter((candidate) => candidate.meal.strCategory === category);
    for (const candidate of pool) {
      if (picked.filter((item) => item.meal.strCategory === category).length >= quota) break;
      const area = candidate.meal.strArea || candidate.meal.strCountry || 'Other';
      if ((areaCounts.get(area) ?? 0) >= 6) continue;
      picked.push(candidate);
      pickedIds.add(candidate.meal.idMeal);
      areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1);
    }
  }
  for (const candidate of candidates) {
    if (picked.length >= count) break;
    if (pickedIds.has(candidate.meal.idMeal)) continue;
    const area = candidate.meal.strArea || candidate.meal.strCountry || 'Other';
    if ((areaCounts.get(area) ?? 0) >= 6) continue;
    picked.push(candidate);
    pickedIds.add(candidate.meal.idMeal);
    areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1);
  }
  return picked;
}


await mkdir(dataDir, { recursive: true });
const localRaw = await readJsonOr(localPath, []);
const localRecipes = localRaw.filter((recipe) => recipe.source !== 'Parser guardrail fixture').map((recipe) => {
  const ingredients = normalizeIngredients(localIngredientPairs(recipe.ingredients), recipe.id);
  const category = localCategory(recipe, ingredients);
  return {
    id: recipe.id, name: recipe.name, source: recipe.source, sourceUrl: null, providerId: null, providerUrl: null,
    tag: recipe.tag, category, area: 'American', vegetarian: category === 'Vegetarian' || category === 'Vegan',
    minutes: recipe.minutes, minutesEstimated: false, calories: recipe.calories, protein: recipe.protein,
    baseServings: recipe.baseServings, image: recipe.image, ingredients,
    // The local seeds predate the instruction requirement and the raw file carries none. Writing
    // steps for them is a human job (INSTRUCTION_OVERRIDES); inventing them here would put made-up
    // technique behind a "verified recipe instructions" claim. Until then they stay browsable and
    // baseline-ineligible.
    instructions: overriddenInstructions(recipe.id) ?? ''
  };
});

const allMeals = await fetchMeals();
const importedNeeded = Math.max(0, targetCount - localRecipes.length);
const frozenSelection = reselect ? null : await readJsonOr(selectionPath, null);

let selectedImports;
let inference;
let selectionStats;

if (frozenSelection?.providerIds?.length) {
  // FROZEN PATH — resolve meals by id, bypassing both practicalScore and the candidate filters.
  //
  // This deliberately does NOT re-apply the ">=4 non-optional / <=14 total ingredients" filters,
  // because those run through normalizeIngredients(). practicalScore() also scored candidates by
  // observedRegistry membership. Either one means a change to the ingredient vocabulary could
  // silently change WHICH recipes ship — so the registry work would be chasing a moving target.
  // Freezing the id list makes `recipes:import` a pure function of committed inputs.
  if (frozenSelection.providerIds.length !== importedNeeded) {
    throw new Error(
      `Frozen selection holds ${frozenSelection.providerIds.length} recipes but this run needs ${importedNeeded}. ` +
      `Re-run with --reselect if you intended to change the catalog size.`
    );
  }
  const mealsById = new Map(allMeals.map((meal) => [meal.idMeal, meal]));
  const missing = frozenSelection.providerIds.filter((id) => !mealsById.has(id));
  if (missing.length) throw new Error(`Frozen selection references ${missing.length} meal(s) absent from the provider response: ${missing.join(', ')}`);
  selectedImports = frozenSelection.providerIds.map((id) => {
    const meal = mealsById.get(id);
    return { meal, ingredients: normalizeIngredients(apiIngredientPairs(meal), `themealdb-${meal.idMeal}`) };
  });
  inference = await ensureInference(selectedImports.map((candidate) => candidate.meal));
  selectionStats = { mode: 'frozen', categoryCandidates: null, quarantined: 0 };
  console.log(`Honouring frozen selection of ${selectedImports.length} imported recipes (--reselect to re-score).`);
} else {
  const normalizedCandidates = allMeals
    .filter((meal) => allowedCategories.has(meal.strCategory) && meal.strMealThumb)
    .map((meal) => ({ meal, ingredients: normalizeIngredients(apiIngredientPairs(meal), `themealdb-${meal.idMeal}`) }))
    .filter((candidate) => candidate.ingredients.filter((ingredient) => !ingredient.optional).length >= 4 && candidate.ingredients.length <= 14)
    .map((candidate) => ({ ...candidate, score: practicalScore(candidate.meal, candidate.ingredients) }))
    .sort((a, b) => b.score - a.score || a.meal.strMeal.localeCompare(b.meal.strMeal));

  const initial = pickCandidates(normalizedCandidates, importedNeeded + 18);
  inference = await ensureInference(initial.map((candidate) => candidate.meal));
  const eligible = initial
    .filter((candidate) => {
      const meta = inference[candidate.meal.idMeal];
      return meta?.completeMeal && meta.confidence !== 'low';
    })
    .sort((a, b) => {
      const aMeta = inference[a.meal.idMeal];
      const bMeta = inference[b.meal.idMeal];
      return aMeta.activeMinutes - bMeta.activeMinutes || b.score - a.score;
    });
  selectedImports = pickCandidates(eligible, importedNeeded);
  if (selectedImports.length !== importedNeeded) throw new Error(`Only ${selectedImports.length} of ${importedNeeded} imported recipes passed inference. Re-run with --refresh or inspect recipes.inference.json.`);
  selectionStats = { mode: 'reselect', categoryCandidates: normalizedCandidates.length, quarantined: initial.length - eligible.length };
  if (!dryRun) {
    await writeJsonAtomic(selectionPath, {
      note: 'Frozen TheMealDB selection. The importer honours this list verbatim so that changing the ingredient registry cannot change which recipes ship. Re-select only with --reselect.',
      frozenFrom: 'scripts/import-recipes.mjs --reselect',
      count: selectedImports.length,
      providerIds: selectedImports.map((candidate) => candidate.meal.idMeal).sort((a, b) => Number(a) - Number(b))
    });
    console.log(`Re-selected ${selectedImports.length} imported recipes and froze them to recipes.selected.json.`);
  }
}

const importedRecipes = selectedImports.map(({ meal, ingredients }) => {
  const meta = inference[meal.idMeal];
  const providerUrl = `https://www.themealdb.com/meal/${meal.idMeal}-${slugify(meal.strMeal)}-recipe`;
  return {
    id: `themealdb-${meal.idMeal}`, name: meal.strMeal, source: 'TheMealDB', sourceUrl: meal.strSource || providerUrl,
    providerId: meal.idMeal, providerUrl, tag: meta.tag, category: meal.strCategory,
    area: meal.strArea || meal.strCountry || 'Global', vegetarian: meal.strCategory === 'Vegetarian' || meal.strCategory === 'Vegan',
    minutes: meta.activeMinutes, minutesEstimated: true, calories: null, protein: null,
    baseServings: meta.baseServings, image: `${meal.strMealThumb}/medium`, ingredients,
    instructions: overriddenInstructions(`themealdb-${meal.idMeal}`) ?? (meal.strInstructions || '').trim()
  };
});

const assembled = [...localRecipes, ...importedRecipes].sort((a, b) => a.name.localeCompare(b.name));

// --- Fit pass ------------------------------------------------------------------------------
// Runs on assembled recipes rather than provider payloads, so the classification sees the same
// normalized ingredient list the planner will price.
const fitCache = await ensureFitInference(assembled.filter((recipe) => recipe.instructions.length >= 40));
const recipes = assembled.map((recipe) => attachFit(recipe, fitCache));

const ineligible = recipes
  .map((recipe) => ({ recipe, problems: fitProblems(recipe) }))
  .filter((entry) => entry.problems.length);

// --- Quarantine gate -----------------------------------------------------------------------
// A raw ingredient string that resolves to nothing is a hard failure, not a warning. Dropping it
// silently would make the recipe cheaper AND wrong — the exact failure class the closed
// vocabulary exists to prevent. Fix by adding the string to ingredient-map.json, then re-run.
const blocking = [...unmapped.values()].filter((item) => item.recipeIds.length);
if (blocking.length) {
  await writeJsonAtomic(resolve(dataDir, 'ingredients.unmapped.json'), {
    generatedAt: new Date().toISOString(),
    note: 'Raw ingredient strings with no entry in ingredient-map.json. Add them there (or as an alias in ingredients.json) and re-run. Never edit import-recipes.mjs to work around this.',
    count: blocking.length,
    unmapped: blocking.sort((a, b) => b.occurrences - a.occurrences)
  });
  console.error(`\n✗ ${blocking.length} ingredient string(s) could not be resolved:\n`);
  for (const item of blocking.slice(0, 25)) {
    console.error(`    ${JSON.stringify(item.raw)}  (${item.occurrences}x, e.g. ${item.recipeIds[0]})`);
  }
  if (blocking.length > 25) console.error(`    … ${blocking.length - 25} more`);
  console.error('\n  Written to src/lib/data/ingredients.unmapped.json.');
  console.error('  Add each to ingredient-map.json, then re-run. Nothing was written.');
  process.exit(1);
}

const { errors: catalogErrors, warnings, coverage } = validateCatalog(recipes, registryFile, { expectedRecipes: targetCount });
if (catalogErrors.length) {
  console.error(`\n✗ Catalog validation failed with ${catalogErrors.length} error(s):`);
  for (const error of catalogErrors.slice(0, 30)) console.error(`    ${error}`);
  if (catalogErrors.length > 30) console.error(`    … ${catalogErrors.length - 30} more`);
  process.exit(1);
}
for (const warning of warnings) console.log(`  ⚠ ${warning}`);

const report = {
  generatedAt: new Date().toISOString(), provider: 'TheMealDB official API', target: targetCount,
  fetched: allMeals.length, selectionMode: selectionStats.mode,
  categoryCandidates: selectionStats.categoryCandidates, local: localRecipes.length,
  imported: importedRecipes.length, quarantined: selectionStats.quarantined,
  meatless: recipes.filter((recipe) => recipe.vegetarian).length,
  estimatedUnder45Minutes: recipes.filter((recipe) => recipe.minutesEstimated && recipe.minutes <= 45).length,
  registryIngredients: registryFile.ingredients.length,
  registryUsedByRecipes: coverage.used,
  registryUnused: coverage.unused.length,
  unmappedIngredients: 0,
  withInstructions: recipes.filter((recipe) => recipe.instructions.length >= 40).length,
  baselineEligible: recipes.length - ineligible.length,
  baselineIneligible: ineligible.length,
  ineligibleReasons: Object.fromEntries(
    [...ineligible.reduce((counts, entry) => {
      for (const problem of entry.problems) counts.set(problem, (counts.get(problem) ?? 0) + 1);
      return counts;
    }, new Map())].sort((a, b) => b[1] - a[1])
  ),
  categoryCounts: Object.fromEntries([...new Set(recipes.map((recipe) => recipe.category))].sort().map((category) => [category, recipes.filter((recipe) => recipe.category === category).length]))
};

const surfaceFormReport = buildSurfaceFormReport(new Set(recipes.map((recipe) => recipe.id)));

if (dryRun) {
  console.log(JSON.stringify(report, null, 2));
  console.log(`Surface forms: ${surfaceFormReport.canonicalCount} canonicals (not written in --dry-run).`);
} else {
  await Promise.all([
    writeJsonAtomic(catalogPath, recipes),
    writeJsonAtomic(reportPath, report),
    writeJsonAtomic(surfaceFormPath, surfaceFormReport)
  ]);
  console.log(`Imported ${recipes.length} dinners (${localRecipes.length} local + ${importedRecipes.length} TheMealDB).`);
  console.log(`Resolved every ingredient through ${coverage.used} of ${registryFile.ingredients.length} registry entries.`);
}

// Ineligibility is reported, never fatal. A recipe with incomplete fit metadata is a legitimate
// browse-only catalog entry; what would be illegitimate is recommending it. The count is printed
// on every run because a silent drop in eligible recipes is how a curated baseline library quietly
// stops being able to cover the default week.
console.log(`\nBaseline-eligible: ${recipes.length - ineligible.length} of ${recipes.length} recipes.`);
if (ineligible.length) {
  const byReason = new Map();
  for (const entry of ineligible) {
    for (const problem of entry.problems) byReason.set(problem, (byReason.get(problem) ?? 0) + 1);
  }
  for (const [reason, count] of [...byReason].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
    console.log(`  ⚠ ${count}× ${reason}`);
  }
}
