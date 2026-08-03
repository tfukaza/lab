// Fills the mechanical half of the registry review: package sizes/prices, and ounces-per-unit for
// count items. Both are ingredient knowledge rather than product judgement, so they are proposed
// by the model and marked confidence:"estimate" — dd-cli replaces every price in phase 2.
//
// Idempotent: only touches entries that are still missing the data. Leaves AMBIGUOUS_MAPPING and
// MODEL_UNSURE review blocks alone — those are genuine human calls.
//
// Usage: node scripts/propose-packages.mjs [--file src/lib/data/ingredients.proposed.json]

import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { BOUNDS } from './lib/vocabulary-hints.mjs';

const root = process.cwd();
const env = loadEnv('development', root, '');
const args = process.argv.slice(2);
const fileArg = args.find((a) => a.startsWith('--file='))?.split('=')[1] ?? 'src/lib/data/ingredients.proposed.json';
const targetPath = resolve(root, fileArg);
const model = env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';
const apiKey = env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error('OPENROUTER_API_KEY is required.');

const SYSTEM = `You supply realistic US supermarket packaging for grocery ingredients.

For each ingredient give the SMALLEST typical retail package a shopper would buy, plus larger sizes where they genuinely exist (at most 3 total).

- size is in the ingredient's own unit. For unit "oz" it is ounces; for unit "count" it is how many units are in the package (a single lemon is size 1, a bunch of 6 green onions is size 6).
- label is what a shopper would recognise: "16 oz bag", "each", "5.3 oz cup", "1 bunch", "15 oz can", ".25 oz jar".
- price is a plausible 2026 US supermarket price in dollars for that package.
- eachOunces is required for unit "count": the weight of ONE unit in ounces (a lemon ~3, an avocado ~6, a garlic clove ~0.18, a green onion ~0.5, a corn tortilla ~1.2).

Be realistic about small quantities: dried herbs and spices come in 0.25-1.5 oz jars for $2-5, not pound bags. Fresh herbs come in ~0.5-1 oz packs.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ingredients'],
  properties: {
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['canonical', 'eachOunces', 'packages'],
        properties: {
          canonical: { type: 'string' },
          eachOunces: { type: ['number', 'null'] },
          packages: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['size', 'label', 'price'],
              properties: {
                size: { type: 'number' },
                label: { type: 'string' },
                price: { type: 'number' }
              }
            }
          }
        }
      }
    }
  }
};

async function callModel(user, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://127.0.0.1:5176',
        'X-OpenRouter-Title': 'Pantry Pilot Package Proposer'
      },
      body: JSON.stringify({
        model, temperature: 0,
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }],
        response_format: { type: 'json_schema', json_schema: { name: 'packages', strict: true, schema: SCHEMA } }
      })
    });
    if (!response.ok) {
      if (attempt === maxRetries) throw new Error(`OpenRouter ${response.status}: ${(await response.text()).slice(0, 300)}`);
      await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
      continue;
    }
    const content = (await response.json()).choices?.[0]?.message?.content;
    if (content) return JSON.parse(content);
  }
  throw new Error('unreachable');
}

const registry = JSON.parse(await readFile(targetPath, 'utf8'));
const needing = registry.ingredients.filter(
  (item) => !item.packages?.length || (item.unit === 'count' && !(item.eachOunces > 0))
);
console.log(`${needing.length} of ${registry.ingredients.length} entries need packages or eachOunces.`);

const byCanonical = new Map();
const batchSize = 30;
for (let index = 0; index < needing.length; index += batchSize) {
  const batch = needing.slice(index, index + batchSize);
  const result = await callModel(JSON.stringify({
    ingredients: batch.map((i) => ({ canonical: i.canonical, unit: i.unit, category: i.category }))
  }));
  for (const item of result.ingredients ?? []) byCanonical.set(item.canonical.toLowerCase().trim(), item);
  console.log(`  ${Math.min(index + batch.length, needing.length)}/${needing.length}`);
}

let filledPackages = 0;
let filledEach = 0;
const stillMissing = [];

for (const item of registry.ingredients) {
  const proposed = byCanonical.get(item.canonical);
  if (!proposed) continue;

  if (!item.packages?.length && proposed.packages?.length) {
    item.packages = proposed.packages
      .filter((p) => p.size > 0 && p.price > 0 && p.label)
      .sort((a, b) => a.size - b.size)
      .slice(0, 3)
      .map((p) => ({ size: p.size, label: p.label, price: Math.round(p.price * 100) / 100, confidence: 'estimate' }));
    if (item.packages.length) filledPackages += 1;
  }

  if (item.unit === 'count' && !(item.eachOunces > 0) && proposed.eachOunces > 0) {
    const [min, max] = BOUNDS.eachOunces;
    if (proposed.eachOunces >= min && proposed.eachOunces <= max) {
      item.eachOunces = proposed.eachOunces;
      filledEach += 1;
    }
  }
}

// Clear the review reasons we just satisfied; keep the genuine judgement calls.
const MECHANICAL = new Set(['NEEDS_PACKAGE', 'MISSING_EACH_OUNCES']);
for (const item of registry.ingredients) {
  if (!item._review) continue;
  item._review = item._review.filter((review) => {
    if (!MECHANICAL.has(review.reason)) return true;
    if (review.reason === 'NEEDS_PACKAGE') return !item.packages?.length;
    return item.unit === 'count' && !(item.eachOunces > 0);
  });
  if (!item._review.length) delete item._review;
}

for (const item of registry.ingredients) {
  if (!item.packages?.length) stillMissing.push(`${item.canonical} (no package)`);
  else if (item.unit === 'count' && !(item.eachOunces > 0)) stillMissing.push(`${item.canonical} (no eachOunces)`);
}

const temporary = `${targetPath}.tmp`;
await writeFile(temporary, `${JSON.stringify(registry, null, 2)}\n`);
await rename(temporary, targetPath);

const remaining = registry.ingredients.filter((i) => i._review).length;
console.log(`\nFilled packages for ${filledPackages} and eachOunces for ${filledEach} ingredients.`);
console.log(`Still incomplete: ${stillMissing.length}${stillMissing.length ? ` -> ${stillMissing.slice(0, 10).join(', ')}` : ''}`);
console.log(`Entries still needing human review: ${remaining} (judgement calls only).`);
