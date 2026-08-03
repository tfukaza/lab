import { describe, expect, it } from 'vitest';
import registryFile from './data/ingredients.json';
import ingredientMap from './data/ingredient-map.json';
import { validateRegistry } from '../../scripts/lib/validate.mjs';
import { INGREDIENTS, INGREDIENT_REGISTRY, RECIPES, PANTRY_OPTIONS } from './recipes';

describe('ingredient registry', () => {
  it('passes every registry check on its own terms', () => {
    // The whole point: this judges the registry WITHOUT reference to the recipes. The old
    // validator only checked that recipe canonicals had registry entries — but the registry was
    // generated from those recipes, so it could never fail and `of scallion` passed.
    const errors = validateRegistry(registryFile);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  it('holds a closed vocabulary: every mapped raw string resolves to a real ingredient', () => {
    const dangling = [...new Set(Object.values(ingredientMap.map))]
      .filter((canonical) => !INGREDIENT_REGISTRY.has(canonical as string));
    expect(dangling).toEqual([]);
  });

  it('carries no unreviewed proposals', () => {
    const unreviewed = INGREDIENTS.filter((item) => '_review' in item).map((item) => item.canonical);
    expect(unreviewed).toEqual([]);
  });

  it('uses only count and oz, with a weight bridge on every count item', () => {
    for (const ingredient of INGREDIENTS) {
      expect(['count', 'oz']).toContain(ingredient.unit);
      if (ingredient.unit === 'count') expect(ingredient.eachOunces, ingredient.canonical).toBeGreaterThan(0);
    }
  });

  it('prices every ingredient with at least one package', () => {
    for (const ingredient of INGREDIENTS) {
      expect(ingredient.packages.length, ingredient.canonical).toBeGreaterThan(0);
      expect(ingredient.packages[0].price, ingredient.canonical).toBeGreaterThan(0);
    }
  });

  it('resolves every recipe ingredient, with matching units', () => {
    for (const recipe of RECIPES) {
      for (const ingredient of recipe.ingredients) {
        const definition = INGREDIENT_REGISTRY.get(ingredient.canonical);
        expect(definition, `${recipe.id}: ${ingredient.canonical}`).toBeDefined();
        expect(ingredient.unit, `${recipe.id}: ${ingredient.canonical}`).toBe(definition?.unit);
        expect(ingredient.amount).toBeGreaterThan(0);
      }
    }
  });

  it('keeps deliberately distinct products separate', () => {
    // Each of these was merged at some point and would have put the wrong item in a cart.
    const pairs: [string, string][] = [
      ['red pepper', 'bell pepper'],
      ['black pepper', 'bell pepper'],
      ['ground beef', 'beef'],
      ['greek yogurt', 'yogurt'],
      ['parsley', 'parsley flake'],
      ['breadcrumb', 'bread'],
      ['sardine', 'fish']
    ];
    for (const [a, b] of pairs) {
      expect(INGREDIENT_REGISTRY.has(a), `${a} should exist`).toBe(true);
      expect(INGREDIENT_REGISTRY.has(b), `${b} should exist`).toBe(true);
      expect(a).not.toBe(b);
    }
  });

  it('files canned goods as shelf-stable, not as 3-day fresh meat', () => {
    for (const canonical of ['sardine', 'pilchard']) {
      const definition = INGREDIENT_REGISTRY.get(canonical);
      expect(definition?.shelfLifeDays, canonical).toBeGreaterThan(180);
    }
  });

  it('offers a pantry dropdown that excludes assumed-owned staples', () => {
    expect(PANTRY_OPTIONS.length).toBeGreaterThan(150);
    expect(PANTRY_OPTIONS.every((option) => !option.assumedOwned)).toBe(true);
  });
});
