import { describe, expect, it } from 'vitest';
import { INGREDIENT_REGISTRY, RECIPES } from './recipes';
import { optimizePlan } from './planner';

describe('generated recipe catalog', () => {
  it('publishes the curated 96-dinner catalog with stable provider attribution', () => {
    expect(RECIPES).toHaveLength(96);
    expect(new Set(RECIPES.map((recipe) => recipe.id)).size).toBe(96);
    expect(RECIPES.filter((recipe) => recipe.source === 'TheMealDB')).toHaveLength(78);
    expect(RECIPES.filter((recipe) => recipe.vegetarian).length).toBeGreaterThanOrEqual(24);
    expect(RECIPES.every((recipe) => recipe.image && recipe.ingredients.length >= 4)).toBe(true);
  });

  it('resolves every required recipe ingredient through the purchasing registry', () => {
    for (const recipe of RECIPES) {
      for (const ingredient of recipe.ingredients) {
        const definition = INGREDIENT_REGISTRY.get(ingredient.canonical);
        expect(definition, `${recipe.id}: ${ingredient.canonical}`).toBeDefined();
        expect(ingredient.unit).toBe(definition?.unit);
        expect(ingredient.amount).toBeGreaterThan(0);
      }
    }
  });

  it('keeps unavailable nutrition null and plans an imported recipe end to end', () => {
    const imported = RECIPES.find((recipe) => recipe.source === 'TheMealDB');
    expect(imported).toBeDefined();
    expect(imported?.calories).toBeNull();
    expect(imported?.protein).toBeNull();

    const result = optimizePlan({
      selectedIds: [imported!.id],
      pantry: [],
      meals: 2,
      servingsPerMeal: 4
    });

    expect(result.shoppingList.length).toBeGreaterThan(0);
    expect(result.sequence[0].name).toBe(imported?.name);
    expect(result.sequence[0].sourceUrl).toBe(imported?.sourceUrl);
    expect(result.sequence[0].order).toBe(1);
  });
});
