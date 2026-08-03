import { describe, expect, it } from 'vitest';
import { optimizeSet, lightCap } from './optimize';
import { pickForMe } from './pick';
import { cartCost, resolvePantry, type PantryItem } from './planner';
import { ELIGIBLE_RECIPES, RECIPES, getIngredient } from './recipes';
import { checkVariety } from './variety';

/**
 * The optimizer's promise is narrow and checkable: an EXACT search of the stated window against
 * the TRUE set cost. So the tests compare it against the things it must beat (the default pick),
 * confirm the fridge actually steers it, and pin determinism and the stated bounds.
 */

const EMPTY: PantryItem[] = [];

describe('cheapest objective', () => {
  it('never costs more than the default recommendation pick', () => {
    const picked = pickForMe({ count: 3 });
    const pickedCash = cartCost(picked, resolvePantry([]), { selectedIds: picked, pantry: [], meals: 3, servingsPerMeal: 2 }).cash;
    const best = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY }).sets[0];
    expect(best.cash).toBeLessThanOrEqual(pickedCash);
  });

  it('reports the true set cost, not a sum of card prices', () => {
    const best = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY }).sets[0];
    const recomputed = cartCost(best.ids, resolvePantry([]), { selectedIds: best.ids, pantry: [], meals: 3, servingsPerMeal: 2 });
    expect(best.cash).toBe(recomputed.cash);
  });

  it('ranks the returned sets by cost, best first', () => {
    const { sets } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, top: 3 });
    expect(sets).toHaveLength(3);
    for (let i = 1; i < sets.length; i += 1) expect(sets[i].score).toBeGreaterThanOrEqual(sets[i - 1].score);
  });
});

describe('fridge awareness', () => {
  it('a stocked fridge lowers the winning cost', () => {
    const bare = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY }).sets[0];
    // Stock the fridge with the winner's three priciest ingredients, generously.
    const stock: PantryItem[] = bare.ids
      .flatMap((id) => RECIPES.find((recipe) => recipe.id === id)!.ingredients.filter((item) => !item.optional))
      .slice(0, 6)
      .map((item, index) => ({
        id: `p${index}`,
        canonical: item.canonical,
        quantity: 999,
        unit: getIngredient(item.canonical).unit,
        expiresInDays: 30
      }));
    const stocked = optimizeSet({ count: 3, feeds: 2, pantry: stock }).sets[0];
    expect(stocked.cash).toBeLessThan(bare.cash);
  });

  it('use-fridge steers toward expiring stock', () => {
    // A fridge full of kale about to turn: the use-fridge winner should consume it (wasteCredit
    // > 0) even when a marginally cheaper kale-free set exists.
    const expiring: PantryItem[] = [
      { id: 'k', canonical: 'kale', quantity: 16, unit: 'oz', expiresInDays: 2 },
      { id: 't', canonical: 'grape tomato', quantity: 10, unit: 'oz', expiresInDays: 2 }
    ];
    const result = optimizeSet({ count: 3, feeds: 2, pantry: expiring, objective: 'use-fridge' });
    expect(result.sets[0].wasteCredit).toBeGreaterThan(0);
  });
});

describe('per-serving objective', () => {
  it('optimizes cash per serving, not cash', () => {
    const cheap = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'cheapest' }).sets[0];
    const efficient = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'per-serving' }).sets[0];
    expect(efficient.perServing).toBeLessThanOrEqual(cheap.perServing);
    expect(efficient.perServing).toBe(Math.round((efficient.cash / efficient.servingsMade) * 100) / 100);
  });
});

describe('constraints and bounds', () => {
  it('respects the pool', () => {
    const seafood = ELIGIBLE_RECIPES.filter((recipe) => recipe.category === 'Seafood').map((recipe) => recipe.id);
    const { sets } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, pool: seafood });
    for (const id of sets[0].ids) expect(seafood).toContain(id);
  });

  it('holds pairwise variety on the open catalog', () => {
    const { sets, varietyRelaxed } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY });
    expect(varietyRelaxed).toBe(false);
    const recipes = sets[0].ids.map((id) => ELIGIBLE_RECIPES.find((recipe) => recipe.id === id)!);
    expect(checkVariety(recipes).passes).toBe(true);
  });

  it('states its search bounds', () => {
    const { searched } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY });
    expect(searched.window).toBeGreaterThan(0);
    expect(searched.combos).toBeGreaterThan(0);
  });

  it('is deterministic', () => {
    const a = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY });
    const b = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY });
    expect(a.sets[0].ids).toEqual(b.sets[0].ids);
  });

  it('finishes a count-5 search inside the stated budget', () => {
    const started = performance.now();
    optimizeSet({ count: 5, feeds: 2, pantry: EMPTY });
    expect(performance.now() - started).toBeLessThan(2500);
  });
});

describe('the anti-hummus rule', () => {
  const substanceOf = (id: string) => ELIGIBLE_RECIPES.find((recipe) => recipe.id === id)!.fit.substance;

  it('sides never appear in any auto-plan', () => {
    for (const objective of ['cheapest', 'per-serving', 'use-fridge', 'gourmet'] as const) {
      const { sets } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective, top: 3 });
      for (const set of sets) for (const id of set.ids) expect(substanceOf(id)).not.toBe('side');
    }
  });

  it('caps light meals at one in three, at every count', () => {
    for (const count of [3, 5, 7]) {
      const { sets, substanceRelaxed } = optimizeSet({ count, feeds: 2, pantry: EMPTY, top: 3 });
      expect(substanceRelaxed).toBe(false);
      for (const set of sets) {
        const lights = set.ids.filter((id) => substanceOf(id) === 'light').length;
        expect(lights, `count ${count}: ${set.names.join(', ')}`).toBeLessThanOrEqual(Math.floor(count / 3));
      }
    }
  });

  it('lightCap arithmetic matches the stated rule', () => {
    expect(lightCap(1)).toBe(0);
    expect(lightCap(3)).toBe(1);
    expect(lightCap(5)).toBe(1);
    expect(lightCap(7)).toBe(2);
  });

  it('the budget winner is a real dinner plan, not three salads', () => {
    // The concrete case the rule exists for: the pre-substance budget winner contained Silken
    // Tofu, Papaya salad and Sauerkraut & Fish Salad — all now labelled light. The constrained
    // winner may cost slightly more; it must not be majority-light.
    const { sets } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'cheapest' });
    const lights = sets[0].ids.filter((id) => substanceOf(id) === 'light').length;
    expect(lights).toBeLessThanOrEqual(1);
  });

  it('flags relaxation instead of failing when the pool is all light', () => {
    const allLight = ELIGIBLE_RECIPES.filter((recipe) => recipe.fit.substance === 'light').map((recipe) => recipe.id);
    const wanted = Math.min(3, allLight.length);
    const result = optimizeSet({ count: wanted, feeds: 2, pantry: EMPTY, pool: allLight });
    expect(result.sets[0].ids).toHaveLength(wanted);
    expect(result.substanceRelaxed).toBe(true);
  });
});

describe('the gourmet objective', () => {
  it('picks only entrees', () => {
    const { sets } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'gourmet' });
    for (const id of sets[0].ids) {
      expect(ELIGIBLE_RECIPES.find((recipe) => recipe.id === id)!.fit.substance).toBe('entree');
    }
  });

  it('is at least as ambitious as the budget pick', () => {
    const weight = { easy: 0, moderate: 1, advanced: 2 } as const;
    const ambition = (ids: string[]) =>
      ids.reduce((sum, id) => sum + weight[ELIGIBLE_RECIPES.find((recipe) => recipe.id === id)!.fit.difficulty], 0);
    const gourmet = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'gourmet' }).sets[0];
    const budget = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'cheapest' }).sets[0];
    expect(ambition(gourmet.ids)).toBeGreaterThanOrEqual(ambition(budget.ids));
  });

  it('reports the honest cash figure it deliberately did not optimize', () => {
    const { sets } = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'gourmet' });
    expect(sets[0].cash).toBeGreaterThan(0);
  });

  it('is deterministic like every other objective', () => {
    const a = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'gourmet' });
    const b = optimizeSet({ count: 3, feeds: 2, pantry: EMPTY, objective: 'gourmet' });
    expect(a.sets[0].ids).toEqual(b.sets[0].ids);
  });
});
