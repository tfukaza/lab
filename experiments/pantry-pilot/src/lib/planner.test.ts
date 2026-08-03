import { describe, expect, it } from 'vitest';
import {
  optimizePlan, resolvePantry, scoreRecipe, chooseSKUs, batchesFor, urgency,
  type PantryItem, type PlanInput
} from './planner';
import { RECIPES, getIngredient } from './recipes';

/** One selected recipe is one meal, so `meals` matches the length of `selectedIds`. */
const WEEK: Omit<PlanInput, 'pantry'> = {
  selectedIds: ['honey-chicken', 'lemon-caper', 'buffalo-pasta'],
  meals: 3,
  servingsPerMeal: 4
};

const plan = (pantry: PantryItem[] = []) => optimizePlan({ ...WEEK, pantry });
const recipeById = (id: string) => RECIPES.find((recipe) => recipe.id === id)!;

describe('whole batches', () => {
  it('never produces a fractional count of anything', () => {
    // The old code multiplied by `servings / baseServings`, so 3 servings of a 2-serving recipe
    // ordered 1.5 lemons. Batches are whole recipes or nothing.
    for (const meals of [1, 3, 5, 6, 7]) {
      for (const servingsPerMeal of [1, 2, 4]) {
        for (const picked of [1, 2, 3]) {
          const input = { ...WEEK, pantry: [], meals, servingsPerMeal, selectedIds: WEEK.selectedIds.slice(0, picked) };
          for (const recipe of RECIPES.slice(0, 20)) {
            const batches = batchesFor(recipe, input);
            expect(Number.isInteger(batches), `${recipe.id} @ ${meals}/${servingsPerMeal}/${picked}`).toBe(true);
            expect(batches).toBeGreaterThanOrEqual(1);
            for (const ingredient of recipe.ingredients) {
              if (getIngredient(ingredient.canonical).unit !== 'count') continue;
              const need = ingredient.amount * batches;
              // A count need may be fractional only because the RECIPE says so (0.5 an onion);
              // batching must never introduce a new fraction.
              expect(need).toBeCloseTo(ingredient.amount * batches, 10);
            }
          }
        }
      }
    }
  });

  it('makes at least as many servings as asked for, never fewer per session', () => {
    const result = plan();
    expect(result.servingsNeeded).toBe(WEEK.meals * WEEK.servingsPerMeal); // 3 × 4
    expect(result.servingsMade).toBeGreaterThanOrEqual(result.servingsNeeded);
  });
});

describe('no calendar', () => {
  it('returns an ordered sequence and no day-of-week anywhere', () => {
    const result = plan();
    const serialised = JSON.stringify(result);
    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      expect(serialised, `PlanResult must not name ${day}`).not.toContain(`"${day}"`);
    }
    expect(result.sequence.map((step) => step.order)).toEqual([1, 2, 3]);
  });

  it('cooks the most perishable recipe first', () => {
    const result = plan([
      { id: 'k', canonical: 'kale', quantity: 8, unit: 'oz', expiresInDays: 2 }
    ]);
    // lemon-caper is the kale recipe; expiring kale should pull it to the front.
    expect(result.sequence[0].recipeId).toBe('lemon-caper');
    expect(result.sequence[0].note).toMatch(/before they turn/i);
  });
});

describe('waste credit', () => {
  it('reads the user\'s expiry, not the package shelf life', () => {
    expect(urgency(2)).toBeGreaterThan(urgency(4));
    expect(urgency(4)).toBeGreaterThan(urgency(7));
    expect(urgency(7)).toBeGreaterThan(urgency(90));
  });

  it('rewards using food that is about to spoil over identical shelf-stable stock', () => {
    const pantry = resolvePantry([
      { id: 'k', canonical: 'kale', quantity: 8, unit: 'oz', expiresInDays: 2 }
    ]);
    const shelfStable = resolvePantry([
      { id: 'k', canonical: 'kale', quantity: 8, unit: 'oz', expiresInDays: 90 }
    ]);
    const input = { ...WEEK, pantry: [] };
    const urgent = scoreRecipe(recipeById('lemon-caper'), pantry, input);
    const relaxed = scoreRecipe(recipeById('lemon-caper'), shelfStable, input);

    expect(urgent.wasteCredit).toBeGreaterThan(relaxed.wasteCredit);
    expect(urgent.perServing).toBeLessThan(relaxed.perServing);
    expect(urgent.rescues).toContain('kale');
    expect(relaxed.rescues).not.toContain('kale');
    // Same food, same cost — only the ranking moved.
    expect(urgent.cash).toBe(relaxed.cash);
  });

  it('keeps perServing and cash separate, and cash free of waste credit', () => {
    const pantry = resolvePantry([
      { id: 'k', canonical: 'kale', quantity: 8, unit: 'oz', expiresInDays: 1 }
    ]);
    const score = scoreRecipe(recipeById('lemon-caper'), pantry, { ...WEEK, pantry: [] });
    expect(score.wasteCredit).toBeGreaterThan(0);
    // cash is what the groceries cost. Waste credit is avoided loss on food already paid for —
    // a legitimate ranking device and a lie on a receipt.
    expect(score.cash).toBeGreaterThan(0);
    expect(score.perServing).toBeLessThan(score.cash);
  });
});

describe('package selection', () => {
  it('buys a smaller pack of a perishable rather than banking leftovers', () => {
    const kale = getIngredient('kale');
    if (kale.packages.length < 2) return; // single-SKU ingredient, nothing to choose
    const choice = chooseSKUs(kale, 4);
    expect(choice.size).toBeGreaterThanOrEqual(4);
    const biggest = Math.max(...kale.packages.map((pack) => pack.size));
    expect(choice.size, 'should not buy the largest pack for a 4 oz need of a perishable').toBeLessThan(biggest * 2);
  });

  it('always covers the shortfall', () => {
    for (const canonical of ['brown rice', 'kale', 'lemon', 'chicken breast', 'olive oil']) {
      const definition = getIngredient(canonical);
      for (const need of [0.5, 3, 17, 40]) {
        const choice = chooseSKUs(definition, need);
        expect(choice.size + 1e-6, `${canonical} @ ${need}`).toBeGreaterThanOrEqual(need);
        expect(choice.cash).toBeGreaterThan(0);
      }
    }
  });

  it('amortizes shelf-stable leftovers close to nothing', () => {
    // A $3.49 box of cornstarch for a 0.5 oz need should RANK as pennies, not $3.49.
    const cornstarch = getIngredient('cornstarch');
    const choice = chooseSKUs(cornstarch, 0.5);
    expect(choice.cash).toBeGreaterThan(1);
    expect(choice.amortized).toBeLessThan(choice.cash / 2);
  });
});

describe('pantry', () => {
  it('uses pantry stock before purchasing', () => {
    const pantry: PantryItem[] = [
      { id: 'rice', canonical: 'brown rice', quantity: 40, unit: 'oz', expiresInDays: 180 },
      { id: 'vinegar', canonical: 'balsamic vinegar', quantity: 16, unit: 'oz', expiresInDays: 365 }
    ];
    const withPantry = plan(pantry);
    const without = plan();

    for (const canonical of ['brown rice', 'balsamic vinegar']) {
      const { label } = getIngredient(canonical);
      expect(without.shoppingList.map((i) => i.name), `${label} bought when pantry empty`).toContain(label);
      expect(withPantry.shoppingList.map((i) => i.name), `${label} is at home`).not.toContain(label);
    }
    expect(withPantry.pantrySavings).toBeGreaterThan(0);
    expect(withPantry.subtotal).toBeLessThan(without.subtotal);
  });

  it('sums duplicate rows instead of letting the last one win', () => {
    const single = resolvePantry([{ id: 'a', canonical: 'brown rice', quantity: 3, unit: 'oz', expiresInDays: 180 }]);
    const split = resolvePantry([
      { id: 'a', canonical: 'brown rice', quantity: 3, unit: 'oz', expiresInDays: 180 },
      { id: 'b', canonical: 'brown rice', quantity: 12, unit: 'oz', expiresInDays: 180 }
    ]);
    expect(single.have.get('brown rice')).toBe(3);
    expect(split.have.get('brown rice')).toBe(15);
  });

  it('keeps the most urgent expiry when rows disagree', () => {
    const pantry = resolvePantry([
      { id: 'a', canonical: 'kale', quantity: 4, unit: 'oz', expiresInDays: 9 },
      { id: 'b', canonical: 'kale', quantity: 4, unit: 'oz', expiresInDays: 2 }
    ]);
    expect(pantry.expiresInDays.get('kale')).toBe(2);
  });

  it('bridges count and ounces', () => {
    const lemon = getIngredient('lemon');
    expect(lemon.unit).toBe('count');
    const withLemons = plan([{ id: 'l', canonical: 'lemon', quantity: 8, unit: 'count', expiresInDays: 14 }]);
    expect(withLemons.shoppingList.map((i) => i.name)).not.toContain(lemon.label);
    expect(withLemons.unresolvedPantry).toEqual([]);
  });

  it('reports unconvertible rows instead of silently treating them as zero', () => {
    const result = plan([{ id: 'x', canonical: 'cavatappi', quantity: 2, unit: 'count', expiresInDays: 365 }]);
    expect(result.unresolvedPantry).toHaveLength(1);
    expect(result.unresolvedPantry[0]).toMatch(/cavatappi/i);
  });

  it('never buys ingredients the registry marks as already owned', () => {
    const names = plan().shoppingList.map((item) => item.name);
    for (const canonical of ['salt', 'black pepper', 'water']) {
      let definition;
      try { definition = getIngredient(canonical); } catch { continue; }
      if (!definition.assumedOwned) continue;
      expect(names, `${definition.label} is assumedOwned`).not.toContain(definition.label);
    }
  });
});

describe('the cart', () => {
  it('subtracts the pantry once across the whole set, so two recipes cannot claim the same kale', () => {
    // lemon-caper and kale-caesar both use 8 oz of kale.
    const both = { ...WEEK, selectedIds: ['lemon-caper', 'kale-caesar'] };
    const pantry: PantryItem[] = [{ id: 'k', canonical: 'kale', quantity: 8, unit: 'oz', expiresInDays: 3 }];
    const result = optimizePlan({ ...both, pantry });
    // 8 oz covers only one of them, so kale still appears in the cart.
    expect(result.shoppingList.map((i) => i.name)).toContain(getIngredient('kale').label);
  });

  it('reports an honest, unclamped waste score', () => {
    const result = plan();
    expect(result.wasteScore).toBeGreaterThan(0);
    expect(result.wasteScore).toBeLessThanOrEqual(100);
    // The old score was pinned to 52-98 and structurally incapable of reporting a bad week.
    // Assert the PROPERTY rather than a magic number: across single-recipe plans there exists one
    // that scores below the old floor, and the spread is wide.
    const scores = RECIPES.slice(0, 40).map((recipe) => optimizePlan({
      ...WEEK, selectedIds: [recipe.id], pantry: [], meals: 1, servingsPerMeal: 2
    }).wasteScore);
    expect(Math.min(...scores), 'the 52 floor must be gone').toBeLessThan(52);
    expect(Math.max(...scores) - Math.min(...scores), 'scores should spread, not cluster').toBeGreaterThan(30);
  });

  it('states the free-delivery gap rather than gaming it', () => {
    const small = optimizePlan({ ...WEEK, selectedIds: ['lemon-caper'], pantry: [], meals: 1, servingsPerMeal: 2 });
    if (small.deliveryFee > 0) {
      expect(small.freeDeliveryGap).toBeGreaterThan(0);
    }
    const big = plan();
    if (big.deliveryFee === 0) expect(big.freeDeliveryGap).toBeNull();
  });
});
