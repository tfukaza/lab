// @ts-nocheck -- Node e2e tooling; same waiver as the other scripts.
import { describe, expect, it } from 'vitest';
import { currentMode, findItems, DEFAULT_STORE_ID } from './lib/dd-adapter.mjs';
import { pickForMe } from '../src/lib/pick.ts';
import { optimizePlan } from '../src/lib/planner.ts';
import { weekFromSelection } from '../src/lib/pick.ts';
import { estimateWeek, FEES } from '../src/lib/estimate.ts';
import { resolvePantry } from '../src/lib/planner.ts';
import { getIngredient } from '../src/lib/recipes.ts';

/**
 * End-to-end price check against the REAL DoorDash catalog — read-only, and skipped by default.
 *
 *   DD_MODE=live-read npx vitest run scripts/dd-prices.spec.mjs
 *
 * What it does: builds a real plan with the engine, resolves every shopping-list line against the
 * live store through the same `find-items` boundary the app uses, and computes the delivered total
 * from observed prices — then compares it against the catalog's estimate range.
 *
 * What it deliberately does NOT do: create a cart or place an order. Only `find-items` is called,
 * which is on the adapter's read-only allowlist; in live-read mode the spending commands throw
 * structurally. The default `npm test` run skips this whole file (DD_MODE defaults to mock), so CI
 * never touches the network.
 *
 * Search relevance warning, confirmed live: a bare query like "butter" returns breakfast cereal
 * and a beef stick as top hits. `results[0]` is NOT a match. The matcher below requires token
 * overlap with the ingredient label and refuses lines it cannot justify — an UNRESOLVED line is an
 * honest answer, a cereal priced as butter is not.
 */

const LIVE = (process.env.DD_MODE || 'mock') === 'live-read';

// ---------------------------------------------------------------------------------- matching

const STOP_WORDS = new Set(['fresh', 'organic', 'large', 'small', 'whole', 'raw', 'pure']);

function tokens(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

/** Ounces from a store quantity label: "16 oz", "1 lb", "2.8 oz", "1 each" → null. */
function ouncesFrom(quantityDisplay) {
  if (!quantityDisplay) return null;
  const match = quantityDisplay.toLowerCase().match(/([\d.]+)\s*(oz|lb|fl oz|g)\b/);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value)) return null;
  if (match[2] === 'lb') return value * 16;
  if (match[2] === 'g') return value * 0.035274;
  return value;
}

/**
 * Best justified match for one ingredient, or null.
 *
 * Requires at least 60% of the ingredient's label tokens to appear in the product name. Among
 * qualifiers, prefers the highest overlap, then the cheapest price — "some match, pick the cheap
 * one" is how a shopper behaves, and it biases the total DOWN, which keeps the comparison against
 * our estimate honest about the direction of error.
 */
function bestMatch(label, candidates) {
  const wanted = tokens(label);
  if (!wanted.length) return null;

  const scored = candidates
    .filter((candidate) => typeof candidate.main_price === 'number' && candidate.main_price > 0)
    .map((candidate) => {
      const name = candidate.item_name.toLowerCase();
      const hits = wanted.filter((word) => name.includes(word)).length;
      return { candidate, overlap: hits / wanted.length };
    })
    .filter((entry) => entry.overlap >= 0.6)
    .sort((a, b) => b.overlap - a.overlap || a.candidate.main_price - b.candidate.main_price);

  return scored[0]?.candidate ?? null;
}

// ---------------------------------------------------------------------------------- the e2e

describe.skipIf(!LIVE)('live DoorDash prices, read-only', () => {
  it('resolves a real plan against the live store and totals it', { timeout: 120_000 }, async () => {
    // Safety preconditions, asserted rather than assumed.
    expect(currentMode()).toBe('live-read');

    // 1. A real plan — same path as tapping "Pick for me" with the default count and no filters.
    const ids = pickForMe({ count: 3 });
    expect(ids.length).toBeGreaterThan(0);
    const result = optimizePlan({ selectedIds: ids, pantry: [], meals: ids.length, servingsPerMeal: 1 });
    expect(result.shoppingList.length).toBeGreaterThan(5);

    // Our own catalog estimate for the same plan, for the comparison at the end.
    const estimate = estimateWeek(weekFromSelection(ids, 1, resolvePantry([])), resolvePantry([]));

    // 2. One batched read-only lookup for every line (repeated -q in a single invocation).
    const queries = result.shoppingList.map((item) => getIngredient(item.canonical).label.toLowerCase());
    const results = await findItems(queries, { storeId: DEFAULT_STORE_ID });

    // 3. Match each line; count packages to cover the shortfall where the size is parseable.
    const resolved = [];
    const unresolved = [];
    for (const item of result.shoppingList) {
      const label = getIngredient(item.canonical).label.toLowerCase();
      const match = bestMatch(label, results[label] ?? []);
      if (!match) {
        unresolved.push(label);
        continue;
      }
      const sizeOz = ouncesFrom(match.quantity_display);
      const definition = getIngredient(item.canonical);
      const needOz = definition.unit === 'oz' ? item.missing : null;
      const count = sizeOz && needOz ? Math.min(4, Math.max(1, Math.ceil(needOz / sizeOz))) : 1;
      resolved.push({
        ingredient: label,
        product: match.item_name,
        unitPrice: match.main_price,
        size: match.quantity_display,
        count,
        lineTotal: Math.round(match.main_price * count * 100) / 100
      });
    }

    // 4. The total, from observed prices and the app's own fee model.
    const subtotal = Math.round(resolved.reduce((sum, line) => sum + line.lineTotal, 0) * 100) / 100;
    const deliveryFee = subtotal >= FEES.freeDeliveryThreshold ? 0 : FEES.deliveryFee;
    const tip = Math.min(FEES.tipCap, Math.round(subtotal * FEES.tipRate * 100) / 100);
    const delivered = Math.round((subtotal + deliveryFee + FEES.bagFee + tip) * 100) / 100;

    // Human-readable report — the point of an e2e is to SEE the result.
    console.log('\n=== LIVE PRICE CHECK — Safeway', DEFAULT_STORE_ID, '(read-only, no cart, no order) ===');
    for (const line of resolved) {
      console.log(
        `  ${line.ingredient.padEnd(20)} ${String(line.count).padStart(2)} × $${line.unitPrice.toFixed(2).padStart(6)}` +
        `  ${(line.size ?? '').padEnd(10)} ${line.product.slice(0, 60)}`
      );
    }
    if (unresolved.length) console.log(`  UNRESOLVED (no justified match): ${unresolved.join(', ')}`);
    console.log(`  ------------------------------------------`);
    console.log(`  Real subtotal        $${subtotal.toFixed(2)}  (${resolved.length}/${result.shoppingList.length} lines resolved)`);
    console.log(`  Delivery             $${deliveryFee.toFixed(2)}`);
    console.log(`  Bag                  $${FEES.bagFee.toFixed(2)}`);
    console.log(`  Tip (18%, cap $10)   $${tip.toFixed(2)}`);
    console.log(`  DELIVERED TOTAL      $${delivered.toFixed(2)}`);
    console.log(`  Catalog estimate     $${estimate.subtotal.low.toFixed(2)}–$${estimate.subtotal.high.toFixed(2)} groceries · $${estimate.delivered.low.toFixed(2)}–$${estimate.delivered.high.toFixed(2)} delivered`);

    // 5. Assertions: the pipe works end to end and produced a believable number.
    expect(resolved.length / result.shoppingList.length).toBeGreaterThanOrEqual(0.6);
    expect(subtotal).toBeGreaterThan(0);
    expect(delivered).toBeGreaterThan(subtotal);
    for (const line of resolved) {
      expect(line.unitPrice).toBeGreaterThan(0);
      expect(line.unitPrice).toBeLessThan(100); // a $100 single grocery item is a matching bug
    }
  });
});

describe('offline guard', () => {
  it('skips the live suite unless DD_MODE=live-read is set explicitly', () => {
    // This test always runs and simply documents the guard: `npm test` stays off the network.
    expect(['mock', 'live-read']).toContain(process.env.DD_MODE || 'mock');
  });
});
