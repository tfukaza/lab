import { describe, expect, it } from 'vitest';
import { deriveSupportedYields, reconcileFit, fitProblems } from '../../scripts/lib/fit-vocabulary.mjs';
import { RECIPES, ELIGIBLE_RECIPES, isBaselineEligible, supportsYield } from './recipes';

/**
 * The fit metadata is the only data in the product that is shown to a person as a VERIFIED fact
 * before they commit to cooking something. target-design-v2 hangs three separate guarantees on it:
 * a recipe missing any of it is baseline-ineligible rather than partially usable; a hard `not
 * spicy` constraint admits only recipes whose displayed path satisfies it; and an unsupported yield
 * is never rounded or silently replaced.
 *
 * A model produced the first draft of every one of these values. These tests cover the parts that
 * a model must NOT be the final authority on.
 */

const RECIPE_STUB = {
  id: 'test',
  baseServings: 4,
  instructions: 'Chop everything, then cook it until it is done, which takes about twenty minutes.',
  ingredients: []
};

const FIT_STUB = {
  difficulty: 'easy',
  criticalEquipment: [],
  heat: 'not_spicy',
  varietySignature: { base: 'vegetable', format: 'plate', flavor: 'fresh-herb', method: 'simmer' },
  scalable: 'freely',
  substance: 'entree',
  supportedYields: [2, 4, 6, 8, 12],
  safeUseDays: 3,
  storageReheat: 'Keeps three days refrigerated; reheat gently.',
  confidence: 'high'
};

describe('supported yields are derived, never inferred', () => {
  it('offers only the written yield when the recipe does not divide', () => {
    // One whole fish, one pastry case. Halving or doubling is not a supported outcome, and the
    // planner must not be handed a number the recipe cannot produce.
    expect(deriveSupportedYields(4, 'as-written')).toEqual([4]);
  });

  it('doubles but never halves a whole-multiples recipe', () => {
    expect(deriveSupportedYields(4, 'whole-multiples')).toEqual([4, 8, 12]);
  });

  it('halves a freely scalable recipe only when the half is a whole serving', () => {
    expect(deriveSupportedYields(4, 'freely')).toEqual([2, 4, 6, 8, 12]);
    // 3 servings halves to 1.5, which is not a person. It is dropped rather than rounded.
    expect(deriveSupportedYields(3, 'freely')).toEqual([3, 6, 9]);
  });

  it('never exceeds the maximum supported yield', () => {
    expect(deriveSupportedYields(8, 'freely').every((value) => value <= 12)).toBe(true);
  });
});

describe('reconciliation overrides the model', () => {
  it('adds the equipment the recipe method already implies', () => {
    // The model said "roast" and "no special equipment" in the same breath for four recipes. On its
    // own terms that is a contradiction, and it fails in the direction that strands a cook.
    const roasted = { ...FIT_STUB, varietySignature: { ...FIT_STUB.varietySignature, method: 'roast' } };
    expect(reconcileFit(roasted, []).criticalEquipment).toEqual(['oven']);
  });

  it('does not duplicate equipment the model already listed', () => {
    const grilled = {
      ...FIT_STUB,
      criticalEquipment: ['grill'],
      varietySignature: { ...FIT_STUB.varietySignature, method: 'grill' }
    };
    expect(reconcileFit(grilled, []).criticalEquipment).toEqual(['grill']);
  });

  it('refuses to call a dish built on chili not spicy', () => {
    // `not_spicy` is a filter that other people's hard constraints depend on, not a description.
    const ingredients = [{ canonical: 'red chilli', optional: false }];
    expect(reconcileFit(FIT_STUB, ingredients).heat).toBe('mild');
  });

  it('leaves heat alone when the chili is optional', () => {
    const ingredients = [{ canonical: 'red chilli', optional: true }];
    expect(reconcileFit(FIT_STUB, ingredients).heat).toBe('not_spicy');
  });

  it('does not invent a hotter claim than it can support', () => {
    // The floor raises not_spicy to mild and stops. Declining to claim is defensible; upgrading a
    // dish to "spicy" on the strength of one ingredient is not.
    const ingredients = [{ canonical: 'scotch bonnet', optional: false }];
    expect(reconcileFit({ ...FIT_STUB, heat: 'mild' }, ingredients).heat).toBe('mild');
  });
});

describe('the committed catalog', () => {
  it('has at least one eligible recipe, or nothing can ever be recommended', () => {
    expect(ELIGIBLE_RECIPES.length).toBeGreaterThan(0);
  });

  it('carries no partially-trusted fit record', () => {
    // The whole point of the eligibility gate: a recipe is complete and recommendable, or it is
    // browsable and never recommended. There is no third state.
    for (const recipe of ELIGIBLE_RECIPES) {
      expect(fitProblems(recipe), `${recipe.id}: ${fitProblems(recipe).join('; ')}`).toEqual([]);
    }
  });

  it('agrees with the derivation on every supported yield', () => {
    for (const recipe of ELIGIBLE_RECIPES) {
      expect(recipe.fit.supportedYields, recipe.id)
        .toEqual(deriveSupportedYields(recipe.baseServings, recipe.fit.scalable));
    }
  });

  it('treats a recipe with no instructions as ineligible rather than incomplete', () => {
    const withoutInstructions = RECIPES.filter((recipe) => (recipe.instructions ?? '').length < 40);
    for (const recipe of withoutInstructions) expect(isBaselineEligible(recipe)).toBe(false);
  });

  it('carries a substance label on every eligible recipe, with enough entrees to plan from', () => {
    for (const recipe of ELIGIBLE_RECIPES) {
      expect(['entree', 'light', 'side']).toContain(recipe.fit.substance);
    }
    // The anti-hummus rule needs entrees to fill an auto-plan. If the catalog ever drifts below
    // this, Budget/Gourmet plans stop being constructible before any user sees why.
    const entrees = ELIGIBLE_RECIPES.filter((recipe) => recipe.fit.substance === 'entree');
    expect(entrees.length).toBeGreaterThanOrEqual(6);
  });

  it('can cover the default week: three cooks that each feed one and save one', () => {
    // The default task is five dinners, three cooks, two linked leftovers — so each cook must
    // produce exactly 2 portions. If no recipe supports a yield of 2 there is no baseline to build.
    const twoPortion = ELIGIBLE_RECIPES.filter((recipe) => supportsYield(recipe, 2));
    expect(twoPortion.length).toBeGreaterThanOrEqual(3);
  });
});
