import { describe, expect, it } from 'vitest';
import {
  cartCost, chooseSKUs, resolvePantry, batchesFor, servingsPerDish, dishesNeeded,
  type PantryItem, type PlanInput
} from './planner';
import { buildGrid } from './recommend';
import { INGREDIENTS, RECIPES } from './recipes';

/**
 * Invariants for adding and removing dishes.
 *
 * Two bugs shipped from this area — "+$16 to add, −$13 to remove", then "removing saves more when
 * the cart is fuller" — and both were only found by a person clicking around. These are the
 * properties that make a cart behave like a cart, asserted from an EMPTY selection because that
 * is where the app now starts and where every one of those bugs was hiding.
 */

const POOL = [
  'honey-chicken', 'lemon-caper', 'buffalo-pasta', 'kale-caesar',
  'med-bowl', 'ginger-beef', 'themealdb-52869'
].filter((id) => RECIPES.some((recipe) => recipe.id === id));

const EMPTY: PantryItem[] = [];
const STOCKED: PantryItem[] = [
  { id: 'k', canonical: 'kale', quantity: 16, unit: 'oz', expiresInDays: 2 },
  { id: 'r', canonical: 'brown rice', quantity: 32, unit: 'oz', expiresInDays: 180 },
  { id: 'c', canonical: 'chicken breast', quantity: 20, unit: 'oz', expiresInDays: 3 }
];

const input = (selectedIds: string[], pantry: PantryItem[]): PlanInput =>
  ({ selectedIds, pantry, meals: 6, servingsPerMeal: 4 });

const cost = (ids: string[], pantry: PantryItem[]) =>
  cartCost(ids, resolvePantry(pantry), input(ids, pantry)).cash;

/** A deterministic sample of subsets — the full powerset of 7 is 128, which is fine to walk. */
function subsets<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let mask = 0; mask < 1 << items.length; mask += 1) {
    out.push(items.filter((_, index) => mask & (1 << index)));
  }
  return out;
}

const ALL_SUBSETS = subsets(POOL);

describe('adding and removing', () => {
  it('an empty cart costs exactly nothing', () => {
    for (const pantry of [EMPTY, STOCKED]) expect(cost([], pantry)).toBe(0);
  });

  it('adding a dish never lowers the total', () => {
    // The bug this exists for: {honey, lemon, buffalo} cost $82.33 while {honey, buffalo} cost
    // $83.85 — a superset cheaper than its subset, because dishes used to shrink each other.
    for (const pantry of [EMPTY, STOCKED]) {
      for (const set of ALL_SUBSETS) {
        const before = cost(set, pantry);
        for (const id of POOL) {
          if (set.includes(id)) continue;
          const after = cost([...set, id], pantry);
          expect(after, `{${set.join(',')}} + ${id}: ${before} -> ${after}`).toBeGreaterThanOrEqual(before - 1e-9);
        }
      }
    }
  });

  it('removing a dish never raises the total', () => {
    for (const pantry of [EMPTY, STOCKED]) {
      for (const set of ALL_SUBSETS) {
        const before = cost(set, pantry);
        for (const id of set) {
          const after = cost(set.filter((x) => x !== id), pantry);
          expect(after, `{${set.join(',')}} − ${id}: ${before} -> ${after}`).toBeLessThanOrEqual(before + 1e-9);
        }
      }
    }
  });

  it('add then remove returns to the exact starting total', () => {
    for (const pantry of [EMPTY, STOCKED]) {
      for (const set of ALL_SUBSETS) {
        const start = cost(set, pantry);
        for (const id of POOL) {
          if (set.includes(id)) continue;
          const added = [...set, id];
          expect(cost(added.filter((x) => x !== id), pantry)).toBeCloseTo(start, 6);
        }
      }
    }
  });

  it('depends only on the set, never on the order things were picked', () => {
    const perms = (items: string[]): string[][] =>
      items.length <= 1 ? [items]
        : items.flatMap((item, i) => perms([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
    for (const pantry of [EMPTY, STOCKED]) {
      for (const set of ALL_SUBSETS.filter((s) => s.length >= 2 && s.length <= 4)) {
        const reference = cost(set, pantry);
        for (const order of perms(set)) {
          expect(cost(order, pantry), `order ${order.join(',')}`).toBeCloseTo(reference, 6);
        }
      }
    }
  });

  it('empties back to zero however you got there', () => {
    for (const pantry of [EMPTY, STOCKED]) {
      for (const set of ALL_SUBSETS.filter((s) => s.length && s.length <= 4)) {
        let remaining = [...set];
        for (const id of set) {
          remaining = remaining.filter((x) => x !== id);
        }
        expect(cost(remaining, pantry)).toBe(0);
      }
    }
  });
});

describe('dish size', () => {
  it('does not depend on what else is selected', () => {
    // The old allocation spread a fixed total across the selection, so a dish shrank whenever
    // another was added. Everything downstream inherited that instability.
    for (const recipe of RECIPES.slice(0, 25)) {
      const alone = batchesFor(recipe, input([recipe.id], EMPTY));
      for (const set of ALL_SUBSETS.filter((s) => s.length <= 4)) {
        expect(batchesFor(recipe, input([...set, recipe.id], EMPTY)), `${recipe.id} with {${set.join(',')}}`)
          .toBe(alone);
      }
    }
  });

  it('cooks exactly the servings that were asked for, with nothing doubled behind the scenes', () => {
    // `servingsPerDish` was `people × NIGHTS_PER_DISH`, so a UI reading "Servings each: 2" produced
    // four. Whatever the user types is now what a dish is cooked to.
    for (const servingsPerMeal of [1, 2, 4, 8]) {
      const plan = { ...input([], EMPTY), servingsPerMeal };
      expect(servingsPerDish(plan)).toBe(servingsPerMeal);
      for (const recipe of RECIPES.slice(0, 25)) {
        const made = batchesFor(recipe, plan) * recipe.baseServings;
        expect(made, `${recipe.id} @ ${servingsPerMeal}`).toBeGreaterThanOrEqual(servingsPerMeal);
      }
    }
  });

  it('needs exactly one dish per meal', () => {
    for (const meals of [1, 3, 6, 14]) {
      expect(dishesNeeded({ ...input([], EMPTY), meals })).toBe(meals);
    }
  });
});

describe('the number on the card never moves', () => {
  /**
   * The card shows a dish's STANDALONE cost, so it must be identical for every possible selection.
   *
   * The bug this replaces: the card showed the true marginal, which is context-dependent by nature.
   * Lemon Caper Chicken quoted $26.44 alone, $22.47 alongside Teriyaki Casserole (shared chicken
   * breast and cornstarch), and $29.23 alongside Kale Caesar, which claims the pantry's 16 oz of
   * kale first. All three were correct. All three on one card still read as broken.
   */
  it('is the same across all 128 subsets', () => {
    for (const pantry of [EMPTY, STOCKED]) {
      const resolved = resolvePantry(pantry);
      const reference = new Map(
        buildGrid(resolved, input([], pantry), { seed: 5 }).cards.map((card) => [card.recipeId, card.cash])
      );
      for (const set of ALL_SUBSETS) {
        for (const card of buildGrid(resolved, input(set, pantry), { seed: 5 }).cards) {
          expect(card.cash, `${card.recipeId} from {${set.join(',')}}`).toBe(reference.get(card.recipeId));
        }
      }
    }
  });

  it('is the same going in as coming out', () => {
    // Add/remove round-trip is trivially exact once the price is context-free, but this is the
    // property a person actually notices, so it is asserted rather than assumed.
    for (const pantry of [EMPTY, STOCKED]) {
      const resolved = resolvePantry(pantry);
      for (const id of POOL) {
        const out = buildGrid(resolved, input([], pantry), { seed: 5 }).cards.find((c) => c.recipeId === id)!;
        const inn = buildGrid(resolved, input([id], pantry), { seed: 5 }).cards.find((c) => c.recipeId === id)!;
        expect(inn.cash, `${id}: $${out.cash} to add, $${inn.cash} to remove`).toBe(out.cash);
      }
    }
  });

  it('never quotes a negative price', () => {
    for (const pantry of [EMPTY, STOCKED]) {
      for (const card of buildGrid(resolvePantry(pantry), input([], pantry), { seed: 5 }).cards) {
        expect(card.cash, `${card.recipeId}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('package selection', () => {
  it('never gets cheaper when you need more of something', () => {
    // chooseSKUs minimises `cash + leftover x unitPrice x spoilRisk`, NOT cash. In principle a
    // larger need can select a bigger, cheaper-per-unit pack that the leftover penalty had ruled
    // out at the smaller need — which would break cart monotonicity from underneath. Swept over
    // the whole registry rather than assumed either way.
    const failures: string[] = [];
    for (const definition of INGREDIENTS) {
      let previous = 0;
      for (const need of [0.25, 0.5, 1, 2, 4, 8, 12, 16, 24, 32, 48, 64]) {
        const cash = chooseSKUs(definition, need).cash;
        if (cash + 1e-9 < previous) {
          failures.push(`${definition.canonical}: need ${need} costs $${cash}, less than the smaller need's $${previous}`);
        }
        previous = Math.max(previous, cash);
      }
    }
    expect(failures, failures.slice(0, 8).join('\n')).toEqual([]);
  });

  it('always covers the shortfall', () => {
    for (const definition of INGREDIENTS.slice(0, 60)) {
      for (const need of [0.3, 5, 19, 51]) {
        expect(chooseSKUs(definition, need).size + 1e-6, definition.canonical).toBeGreaterThanOrEqual(need);
      }
    }
  });
});

describe('the narrative a person would follow', () => {
  it('adds and removes three dishes from empty, and the numbers read sensibly', () => {
    const pantry = STOCKED;
    const resolved = resolvePantry(pantry);
    const steps = ['lemon-caper', 'themealdb-52869', 'honey-chicken'].filter((id) =>
      RECIPES.some((recipe) => recipe.id === id));

    let selected: string[] = [];
    expect(cost(selected, pantry)).toBe(0);

    const priceOf = (id: string, from: string[]) => buildGrid(resolved, input(from, pantry), { seed: 5 })
      .cards.find((card) => card.recipeId === id)!.cash;
    const opening = new Map(steps.map((id) => [id, priceOf(id, [])]));

    for (const id of steps) {
      // The quoted price does not budge as the cart fills, which is the entire point.
      expect(priceOf(id, selected), `${id} quoted differently once other dishes were picked`)
        .toBe(opening.get(id));
      expect(opening.get(id), `${id} should cost something`).toBeGreaterThan(0);

      const before = cost(selected, pantry);
      selected = [...selected, id];
      // The real cart still only ever goes up. It is NOT bounded by the card price in either
      // direction — see the divergence test below.
      const moved = cost(selected, pantry) - before;
      expect(moved, `adding ${id} moved the total by ${moved}`).toBeGreaterThanOrEqual(0);
    }

    // Remove in a different order; still stable, still lands back on zero.
    for (const id of [...steps].reverse()) {
      expect(priceOf(id, selected), `${id} quoted differently on the way out`).toBe(opening.get(id));
      const before = cost(selected, pantry);
      selected = selected.filter((x) => x !== id);
      expect(cost(selected, pantry)).toBeLessThanOrEqual(before + 1e-9);
    }

    expect(selected).toEqual([]);
    expect(cost(selected, pantry), 'emptying the cart must return exactly zero').toBe(0);
  });

  /**
   * Card prices do not sum to the cart, and they miss in BOTH directions. This is the accepted cost
   * of making them stable, pinned to real numbers so it stays a known trade rather than a surprise.
   *
   * Two opposing forces, neither of which a standalone price can see:
   *   packages are shared      → the cart is CHEAPER than the sum
   *   the pantry is claimed once → the cart is DEARER than the sum
   *
   * The second is much the larger, because every card is priced as though it had the whole pantry
   * to itself. Three dishes that all want the same 16 oz of kale and 20 oz of chicken quote $50.87
   * between them and actually cost $71.65. That is why `/dinners` shows the real running total: the
   * pleasant direction can be left to be discovered, the unpleasant one cannot.
   */
  it('cards do not sum to the cart, and miss in both directions', () => {
    const set = ['lemon-caper', 'kale-caesar', 'honey-chicken'].filter((id) =>
      RECIPES.some((recipe) => recipe.id === id));

    const gap = (pantry: PantryItem[]) => {
      const resolved = resolvePantry(pantry);
      const cards = buildGrid(resolved, input([], pantry), { seed: 5 }).cards;
      const sumOfCards = set.reduce((total, id) => total + cards.find((c) => c.recipeId === id)!.cash, 0);
      return cost(set, pantry) - sumOfCards;
    };

    // Empty kitchen: nothing to contend over, so only package sharing acts. Cart comes in under.
    expect(gap(EMPTY), 'with no pantry, sharing should make the cart cheaper than the sum').toBeLessThan(0);

    // Stocked kitchen: three dishes competing for the same kale and chicken. Cart runs over, hard.
    expect(gap(STOCKED), 'contended pantry should make the cart dearer than the sum').toBeGreaterThan(0);

    expect(cost(set, STOCKED), 'a three-dish cart should not be free').toBeGreaterThan(0);
  });
});
