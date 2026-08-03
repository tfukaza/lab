import { describe, expect, it } from 'vitest';
import { parseArgs, parseFridge, buildPool, matchesFilter, formatRecipes, computePlan } from './main';
import { ELIGIBLE_RECIPES, RECIPES } from '../lib/recipes';

/**
 * The CLI is a third client of the engine, and these tests pin the seams where it could drift
 * from the web app: filter semantics, the closed fridge vocabulary, and the plan output that
 * agents will parse.
 */

describe('argument parsing', () => {
  it('separates command, valued flags, and boolean flags', () => {
    const { command, flags } = parseArgs(['plan', '--count', '4', '--json', '--filter', 'seafood']);
    expect(command).toBe('plan');
    expect(flags.get('count')).toBe('4');
    expect(flags.get('json')).toBe(true);
    expect(flags.get('filter')).toBe('seafood');
  });

  it('defaults to help with no arguments', () => {
    expect(parseArgs([]).command).toBe('help');
  });
});

describe('fridge spec parsing', () => {
  it('parses name, amount+unit, and days', () => {
    const { pantry, errors } = parseFridge('kale:16oz:2d, brown rice:15oz, egg:6count');
    expect(errors).toEqual([]);
    expect(pantry).toHaveLength(3);
    expect(pantry[0]).toMatchObject({ canonical: 'kale', quantity: 16, unit: 'oz', expiresInDays: 2 });
    expect(pantry[1]).toMatchObject({ canonical: 'brown rice', quantity: 15, unit: 'oz' });
    expect(pantry[2]).toMatchObject({ canonical: 'egg', quantity: 6, unit: 'count' });
  });

  it('resolves aliases through the same closed vocabulary as the fridge page', () => {
    // "scallion" is an alias for green onion in the registry.
    const { pantry, errors } = parseFridge('scallion:2count');
    expect(errors).toEqual([]);
    expect(pantry[0].canonical).toBe('green onion');
  });

  it('rejects unknown names with suggestions rather than guessing', () => {
    // A wrong guess silently removes something from the order — the one error that breaks dinner.
    const { pantry, errors } = parseFridge('kail:16oz');
    expect(pantry).toHaveLength(0);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('not in the ingredient vocabulary');
  });

  it('rejects malformed amounts with the expected shape named', () => {
    const { errors } = parseFridge('kale:sixteen');
    expect(errors[0]).toContain('should look like');
  });

  it('applies sensible defaults when only a name is given', () => {
    const { pantry, errors } = parseFridge('kale');
    expect(errors).toEqual([]);
    expect(pantry[0].quantity).toBeGreaterThan(0);
  });
});

describe('pool building matches the web app', () => {
  it('applies the same filter semantics as /pick', () => {
    const pool = buildPool({ filter: 'seafood', pantry: [], feeds: 2 });
    for (const id of pool) {
      const recipe = RECIPES.find((candidate) => candidate.id === id)!;
      expect(matchesFilter(recipe, 'seafood'), recipe.name).toBe(true);
    }
  });

  it('search narrows by name, area, category, and ingredient', () => {
    const pool = buildPool({ search: 'tofu', pantry: [], feeds: 2 });
    expect(pool.length).toBeGreaterThan(0);
    for (const id of pool) {
      const recipe = RECIPES.find((candidate) => candidate.id === id)!;
      const haystack = [recipe.name, recipe.category, ...recipe.ingredients.map((item) => item.canonical)].join(' ').toLowerCase();
      expect(haystack).toContain('tofu');
    }
  });
});

describe('plan output', () => {
  it('produces meals, a full shopping list, and range totals', () => {
    const { output } = computePlan({ count: 3, feeds: 2, pantry: [], top: 3, salt: 0, optimize: null });
    expect(output.meals).toHaveLength(3);
    expect(output.shoppingList.length).toBeGreaterThan(5);
    expect(output.groceries.high).toBeGreaterThan(output.groceries.low);
    expect(output.delivered.low).toBeGreaterThan(output.groceries.low);
  });

  it('optimized plans carry the comparison table and stated bounds', () => {
    const { output } = computePlan({ count: 3, feeds: 2, pantry: [], top: 3, salt: 0, optimize: 'cheapest' });
    expect(output.alternatives).toHaveLength(3);
    expect(output.searched!.combos).toBeGreaterThan(0);
    // The winner is the first alternative — the table and the plan must agree.
    const winner = output.alternatives![0];
    expect(output.meals.map((meal) => meal.name)).toEqual(winner.names);
  });

  it('gourmet plans are all-entree through the CLI path too', () => {
    const { output } = computePlan({ count: 3, feeds: 2, pantry: [], top: 3, salt: 0, optimize: 'gourmet' });
    for (const meal of output.meals) {
      const recipe = ELIGIBLE_RECIPES.find((candidate) => candidate.id === meal.id)!;
      expect(recipe.fit.substance).toBe('entree');
    }
  });

  it('no auto-plan ever contains a side', () => {
    for (const optimize of [null, 'cheapest', 'gourmet'] as const) {
      const { output } = computePlan({ count: 3, feeds: 2, pantry: [], top: 3, salt: 0, optimize });
      for (const meal of output.meals) {
        const recipe = ELIGIBLE_RECIPES.find((candidate) => candidate.id === meal.id);
        expect(recipe?.fit.substance).not.toBe('side');
      }
    }
  });

  it('recipes listing marks browse-only entries and honours --json', () => {
    const text = formatRecipes({ json: false });
    expect(text).toContain('browse-only');
    const parsed = JSON.parse(formatRecipes({ json: true }));
    expect(parsed).toHaveLength(RECIPES.length);
    expect(parsed.filter((entry: { recommendable: boolean }) => entry.recommendable)).toHaveLength(ELIGIBLE_RECIPES.length);
  });
});
