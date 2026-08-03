// Human rulings that override the LLM fit pass.
//
// Same contract as vocabulary-overrides.mjs: the model is a good proposer and an unreliable
// decider, so a correction made during review is recorded here as code rather than re-prompted for
// and hoped about. Every entry survives `--refresh`.
//
// This matters more here than it does for ingredient identity, because these fields are shown to
// the user as VERIFIED facts before they choose a dinner. `heat: "not_spicy"` is not a description;
// under target-design-v2 it is the thing that makes a recipe eligible against a hard `not spicy`
// constraint. If a human disagrees with the model, the human's ruling is the fact.

/**
 * recipe id -> partial fit record. Merged shallowly over the inferred record, except
 * `varietySignature`, which merges one dimension at a time so a single corrected dimension does
 * not require restating the other three.
 *
 * Governing test for an entry: WOULD A COOK BE MISLED? Only override when the model's answer would
 * change whether someone can or should cook this dish, not to polish wording.
 */
export const FIT_OVERRIDES = {
  // Nothing yet. Add entries during review of recipes.fit-inference.json, e.g.
  //
  //   'themealdb-52819': {
  //     heat: 'spicy',                          // model said "mild"; the recipe uses two scotch bonnets
  //     varietySignature: { flavor: 'chili-heat' }
  //   },
};

/**
 * Instructions for recipes the provider does not supply them for.
 *
 * The 18 local seed recipes in recipes.raw.json carry no instruction text — they predate the
 * requirement. Rather than synthesise cooking steps (which would put invented technique behind a
 * "verified recipe instructions" claim), they stay baseline-ineligible until a human writes them
 * here. They remain browsable in the catalog; they cannot be recommended.
 *
 * recipe id -> instruction text.
 */
export const INSTRUCTION_OVERRIDES = {};

const SIGNATURE_KEY = 'varietySignature';

/** Applies rulings over an inferred fit record. Returns a new object; never mutates the input. */
export function applyFitOverrides(recipeId, inferred) {
  const override = FIT_OVERRIDES[recipeId];
  if (!override) return inferred;
  const merged = { ...inferred, ...override };
  if (override[SIGNATURE_KEY]) {
    merged[SIGNATURE_KEY] = { ...inferred?.[SIGNATURE_KEY], ...override[SIGNATURE_KEY] };
  }
  return merged;
}

export function overriddenInstructions(recipeId) {
  return INSTRUCTION_OVERRIDES[recipeId] ?? null;
}
