// @ts-nocheck -- Node build tooling.
//
// Proposes a DoorDash item_id for each registry ingredient. CURATION, not runtime resolution.
//
// `find-items -q "brown rice"` returns rice VINEGAR as its top two hits at our Safeway. Taking
// results[0] would silently put the wrong product in a cart someone pays for — the single biggest
// integration risk in the project (docs/plan.md, open question 1).
//
// So: search proposes, code scores, a human adjudicates, the result is committed. Runtime never
// searches; it reads committed item_ids. Same shape as the ingredient vocabulary.
//
// Usage:
//   node scripts/dd-resolve.mjs                 # mock: replays recorded fixtures
//   DD_MODE=live-read node scripts/dd-resolve.mjs   # real read-only search
//
// Never calls a spending command. It physically cannot: findItems only reaches `find-items`.

import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { findItems, currentMode, DEFAULT_STORE_ID } from './lib/dd-adapter.mjs';

const root = process.cwd();
const dataDir = resolve(root, 'src/lib/data');
const registryPath = resolve(dataDir, 'ingredients.json');
const outPath = resolve(dataDir, 'ingredient-skus.proposed.json');

const args = new Set(process.argv.slice(2));
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.split('=')[1] ?? 0);

async function writeJsonAtomic(path, value) {
  const tmp = `${path}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(tmp, path);
}

const registry = JSON.parse(await readFile(registryPath, 'utf8'));
let ingredients = registry.ingredients.filter((item) => !item.assumedOwned);
if (limit) ingredients = ingredients.slice(0, limit);

console.log(`Mode: ${currentMode()} · resolving ${ingredients.length} ingredients against store ${DEFAULT_STORE_ID}`);

// -------------------------------------------------------------- scoring search results

const STOPWORDS = new Set(['organic', 'signature', 'select', 'brand', 'fresh', 'natural', 'the', 'of', 'and']);
const words = (text) => String(text).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !STOPWORDS.has(w));

/** Parses "32 oz" / "12 fl oz" / "1 lb" out of quantity_display. `fl oz` is NOT weight oz. */
function parseQuantity(display) {
  const text = String(display ?? '').toLowerCase();
  const match = text.match(/([\d.]+)\s*(fl oz|oz|lb|ct|count|each|g|kg|ml|l)\b/);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2];
  if (unit === 'lb') return { size: value * 16, unit: 'oz' };
  if (unit === 'oz') return { size: value, unit: 'oz' };
  if (unit === 'fl oz') return { size: value, unit: 'fl oz' };
  if (unit === 'g') return { size: value * 0.035274, unit: 'oz' };
  if (unit === 'kg') return { size: value * 35.274, unit: 'oz' };
  if (unit === 'ml') return { size: value * 0.033814, unit: 'fl oz' };
  if (unit === 'l') return { size: value * 33.814, unit: 'fl oz' };
  return { size: value, unit: 'count' };
}

/**
 * Scores a candidate against the ingredient. Deliberately conservative: it is better to flag an
 * ingredient for review than to auto-accept a plausible-looking wrong product.
 */
function scoreCandidate(ingredient, item) {
  const target = new Set(words(ingredient.canonical));
  const name = words(item.item_name);
  const nameSet = new Set(name);

  let overlap = 0;
  for (const word of target) if (nameSet.has(word)) overlap += 1;
  const coverage = target.size ? overlap / target.size : 0;

  // Every word of the ingredient must appear. "brown rice" must not match "rice vinegar".
  if (coverage < 1) return { score: -1, reason: 'missing a word from the ingredient name' };

  // Extra nouns usually mean a different product: rice -> rice VINEGAR, tomato -> tomato PASTE.
  const extras = name.filter((word) => !target.has(word));
  // Widened after the first run auto-accepted "Nestle Outshine Lemon Fruit Ice Bars" for `lemon`
  // — the one ingredient it resolved without review, and it was wrong. A word appearing in a
  // product name is not evidence that the product IS that ingredient.
  const SUSPECT = ['vinegar', 'sauce', 'paste', 'powder', 'juice', 'oil', 'seasoning', 'mix',
    'soup', 'flavored', 'flavour', 'flavor', 'snack', 'chips', 'crackers', 'candy', 'dressing',
    'marinade', 'syrup', 'bar', 'bars', 'ice', 'frozen', 'dessert', 'cookie', 'cookies', 'cake',
    'drink', 'soda', 'tea', 'juice', 'jam', 'jelly', 'pie', 'yogurt', 'cereal', 'bread', 'chip',
    'scented', 'cleaner', 'soap', 'supplement', 'vitamin', 'extract', 'essence'];
  const wrongProduct = extras.find((word) => SUSPECT.includes(word) && !target.has(word));
  if (wrongProduct) return { score: -1, reason: `looks like a different product ("${wrongProduct}")` };

  const parsed = parseQuantity(item.quantity_display);
  let score = 100 - extras.length * 6;
  if (!parsed) score -= 25;
  if (parsed && ingredient.unit === 'oz' && parsed.unit === 'count') score -= 20;
  if (item.main_price > 0) score += 5;
  return { score, reason: null, parsed };
}

// ------------------------------------------------------------------------------ resolve

const proposals = [];
const BATCH = 12;
for (let index = 0; index < ingredients.length; index += BATCH) {
  const batch = ingredients.slice(index, index + BATCH);
  const results = await findItems(batch.map((item) => item.canonical));

  for (const ingredient of batch) {
    const hits = results[ingredient.canonical] ?? [];
    const ranked = hits
      .map((item) => ({ item, ...scoreCandidate(ingredient, item) }))
      .filter((entry) => entry.score >= 0)
      .sort((a, b) => b.score - a.score);

    const top = ranked[0];
    const runnerUp = ranked[1];
    const review = [];

    if (!hits.length) review.push({ reason: 'NO_RESULTS', question: `No search results for "${ingredient.canonical}". Try a different query term.` });
    else if (!top) review.push({ reason: 'ALL_REJECTED', question: `${hits.length} results, none matched. Top was "${hits[0].item_name}".` });
    else {
      if (runnerUp && top.score - runnerUp.score < 10) {
        review.push({ reason: 'AMBIGUOUS', question: `"${top.item.item_name}" vs "${runnerUp.item.item_name}" — scores within 10.` });
      }
      // A correct match is named after the ingredient, not merely containing it. "Lemon" or
      // "Large Lemons" is fine; "Nestle Outshine Lemon Fruit Ice Bars" is a different product
      // that happens to share a word. Anything wordy goes to a human.
      const extras = words(top.item.item_name).filter((word) => !new Set(words(ingredient.canonical)).has(word));
      if (extras.length > 2) {
        review.push({ reason: 'MANY_EXTRAS', question: `"${top.item.item_name}" adds ${extras.length} words (${extras.slice(0, 5).join(', ')}) — is it really ${ingredient.canonical}?` });
      }
      const parsed = top.parsed;
      if (parsed && ingredient.unit === 'oz' && parsed.unit === 'fl oz') {
        review.push({ reason: 'FLUID_VS_WEIGHT', question: `"${top.item.item_name}" is ${top.item.quantity_display} — fluid ounces are not weight ounces.` });
      }
      if (!parsed) review.push({ reason: 'UNPARSED_SIZE', question: `Could not read a size from "${top.item.quantity_display}".` });
    }

    proposals.push({
      canonical: ingredient.canonical,
      label: ingredient.label,
      unit: ingredient.unit,
      storeId: DEFAULT_STORE_ID,
      itemId: top?.item.item_id ?? null,
      itemName: top?.item.item_name ?? null,
      price: top?.item.main_price ?? null,
      quantityDisplay: top?.item.quantity_display ?? null,
      parsedSize: top?.parsed?.size ?? null,
      parsedUnit: top?.parsed?.unit ?? null,
      confidence: top?.score ?? null,
      alternatives: ranked.slice(1, 4).map((entry) => ({
        itemId: entry.item.item_id, itemName: entry.item.item_name,
        price: entry.item.main_price, quantityDisplay: entry.item.quantity_display, score: entry.score
      })),
      ...(review.length ? { _review: review } : {})
    });
  }
  console.log(`  ${Math.min(index + BATCH, ingredients.length)}/${ingredients.length}`);
}

const resolved = proposals.filter((p) => p.itemId && !p._review).length;
const flagged = proposals.filter((p) => p._review).length;

await writeJsonAtomic(outPath, {
  note: 'PROPOSED DoorDash item ids. Adjudicate every _review block and DELETE it, then rename to ingredient-skus.json. Nothing here reaches a cart until it is reviewed and committed.',
  generatedAt: new Date().toISOString(),
  mode: currentMode(),
  storeId: DEFAULT_STORE_ID,
  counts: { total: proposals.length, resolved, flagged, unresolved: proposals.filter((p) => !p.itemId).length },
  skus: proposals
});

console.log(`\n${resolved} auto-resolved · ${flagged} need review · ${proposals.filter((p) => !p.itemId).length} unresolved`);
console.log(`  -> ${outPath.replace(`${root}/`, '')}`);
if (currentMode() === 'mock') {
  console.log('\nMock mode: only ingredients present in the recorded fixtures could resolve.');
  console.log('Run with DD_MODE=live-read to search the real store (read-only, no cart, no order).');
}
