// Recipe fit metadata — the closed vocabulary, the yield derivation, and the completeness gate.
//
// target-design-v2.md makes this data load-bearing rather than decorative:
//
//   "Missing required metadata makes a recipe baseline-ineligible."
//
// So the rule this file exists to enforce is that a recipe is either COMPLETE and usable in a
// recommendation, or it is ineligible. There is no partially-trusted middle state, because a cook
// record that shows difficulty and equipment but leaves heat blank is precisely the "cookability
// requirement appears only after selection" failure the novice profile reported (R2-06).
//
// The vocabulary lives in src/lib/data/fit-vocabulary.json, imported by both this module and
// src/lib/recipes.ts, so build-time validation and runtime eligibility cannot disagree.

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const VOCAB = JSON.parse(
  await readFile(resolve(process.cwd(), 'src/lib/data/fit-vocabulary.json'), 'utf8')
);

export const DIFFICULTY = new Set(VOCAB.difficulty.values);
export const EQUIPMENT = new Set(VOCAB.criticalEquipment.values);
export const HEAT = new Set(VOCAB.heat.values);
export const SCALABLE = new Set(VOCAB.scalable.values);
export const SUBSTANCE = new Set(VOCAB.substance.values);
/** @type {(keyof VarietySignature)[]} */
export const SIGNATURE_DIMENSIONS = ['base', 'format', 'flavor', 'method'];
export const SIGNATURE_VALUES = Object.fromEntries(
  SIGNATURE_DIMENSIONS.map((dimension) => [dimension, new Set(VOCAB.varietySignature[dimension].values)])
);
export const MAX_SUPPORTED_YIELD = VOCAB.maxSupportedYield;
export const METHOD_IMPLIES_EQUIPMENT = Object.fromEntries(
  Object.entries(VOCAB.methodImpliesEquipment).filter(([key]) => key !== 'note')
);
export const HOT_INGREDIENTS = new Set(VOCAB.hotIngredients.values);
export const HEAT_FLOOR = VOCAB.hotIngredients.floor;

/**
 * @typedef {{ base: string, format: string, flavor: string, method: string }} VarietySignature
 * @typedef {{ canonical: string, optional: boolean }} Ingredient
 * @typedef {{
 *   difficulty: string,
 *   criticalEquipment: string[],
 *   heat: string,
 *   varietySignature: VarietySignature,
 *   scalable: string,
 *   substance: string,
 *   supportedYields?: number[],
 *   safeUseDays: number,
 *   storageReheat: string,
 *   confidence?: string
 * }} Fit
 * @typedef {{ id: string, baseServings: number, instructions: string, ingredients: Ingredient[], fit?: Fit | null }} FitCandidate
 */

/**
 * The two corrections the model cannot be trusted to make itself.
 *
 * Both were found by cross-checking its own answers against each other and against the recipe's
 * ingredient list, and both fail in the direction that matters: they under-warn. A recipe is
 * classified once by the model and then reconciled here, deterministically, so re-running the pass
 * cannot reintroduce either.
 *
 * Returns a new fit record. Never mutates.
 *
 * @param {Fit} fit
 * @param {Ingredient[]} ingredients
 * @returns {Fit}
 */
export function reconcileFit(fit, ingredients) {
  // 1. Equipment implied by the method the model itself chose. "Vegan Lasagna, no special
  //    equipment" is wrong on the model's own terms.
  const implied = METHOD_IMPLIES_EQUIPMENT[fit.varietySignature?.method];
  const criticalEquipment = implied && !fit.criticalEquipment.includes(implied)
    ? [...fit.criticalEquipment, implied].sort()
    : [...fit.criticalEquipment].sort();

  // 2. Heat floor. A dish built on a non-optional chili is not `not_spicy`, and `not_spicy` is a
  //    filter other people's hard constraints depend on rather than a description.
  const carriesHeat = ingredients.some((item) => !item.optional && HOT_INGREDIENTS.has(item.canonical));
  const heat = carriesHeat && fit.heat === 'not_spicy' ? HEAT_FLOOR : fit.heat;

  return { ...fit, criticalEquipment, heat };
}

/**
 * Derives the yields a recipe may actually be cooked to.
 *
 * DELIBERATELY NOT INFERRED. The model rules on the qualitative property (`scalable`); the numbers
 * come from arithmetic here. Asking a model for a list of serving counts invites it to emit a
 * plausible-looking yield the recipe cannot produce, and `candidate-y.md` is explicit that
 * "Unsupported recipe yields are never rounded or silently replaced" — a wrong number here would
 * be laundered into the plan as a verified fact.
 *
 * @param {number} baseServings
 * @param {string} scalable
 * @returns {number[]}
 */
export function deriveSupportedYields(baseServings, scalable) {
  const base = Math.round(baseServings);
  if (!Number.isFinite(base) || base < 1) return [];

  const yields = new Set([base]);
  if (scalable === 'whole-multiples' || scalable === 'freely') {
    yields.add(base * 2);
    yields.add(base * 3);
  }
  if (scalable === 'freely') {
    // Halving only produces a supported yield when it lands on a whole serving. A "1.5 servings"
    // option is not something a person can be fed.
    if (base % 2 === 0) yields.add(base / 2);
    if ((base * 3) % 2 === 0) yields.add((base * 3) / 2);
  }
  return [...yields]
    .filter((value) => Number.isInteger(value) && value >= 1 && value <= MAX_SUPPORTED_YIELD)
    .sort((a, b) => a - b);
}

/**
 * Every reason this recipe cannot appear in a recommendation, as human-readable strings.
 *
 * An empty array means baseline-eligible. Callers must not partially accept a recipe with a
 * non-empty result.
 *
 * @param {FitCandidate} recipe
 * @returns {string[]}
 */
export function fitProblems(recipe) {
  /** @type {string[]} */
  const problems = [];
  const fit = recipe.fit;
  if (!fit) return ['no fit metadata'];

  if (typeof recipe.instructions !== 'string' || recipe.instructions.trim().length < 40) {
    // v2 requires "verified recipe instructions" on every cook. A recipe nobody can follow is not a
    // dinner, however well-priced it is.
    problems.push('missing or too-short instructions');
  }
  if (!DIFFICULTY.has(fit.difficulty)) problems.push(`difficulty ${JSON.stringify(fit.difficulty)} outside vocabulary`);
  if (!HEAT.has(fit.heat)) problems.push(`heat ${JSON.stringify(fit.heat)} outside vocabulary`);

  if (!Array.isArray(fit.criticalEquipment)) {
    problems.push('criticalEquipment is not a list');
  } else {
    // An empty list is valid and common — it means "nothing beyond a pan and a stovetop", which is
    // itself useful information on a cook record.
    for (const item of fit.criticalEquipment) {
      if (!EQUIPMENT.has(item)) problems.push(`equipment ${JSON.stringify(item)} outside vocabulary`);
    }
    if (new Set(fit.criticalEquipment).size !== fit.criticalEquipment.length) {
      problems.push('criticalEquipment repeats an item');
    }
  }

  const signature = fit.varietySignature;
  if (!signature || typeof signature !== 'object') {
    problems.push('missing varietySignature');
  } else {
    for (const dimension of SIGNATURE_DIMENSIONS) {
      if (!SIGNATURE_VALUES[dimension].has(signature[dimension])) {
        problems.push(`varietySignature.${dimension} ${JSON.stringify(signature[dimension])} outside vocabulary`);
      }
    }
  }

  // The reconciliation rules re-checked as invariants, so a hand-edited catalog cannot quietly
  // reintroduce what reconcileFit() exists to remove.
  const implied = METHOD_IMPLIES_EQUIPMENT[signature?.method];
  if (implied && Array.isArray(fit.criticalEquipment) && !fit.criticalEquipment.includes(implied)) {
    problems.push(`method "${signature.method}" requires equipment "${implied}"`);
  }
  const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  if (fit.heat === 'not_spicy' && ingredients.some((item) => !item.optional && HOT_INGREDIENTS.has(item.canonical))) {
    problems.push('heat "not_spicy" contradicts a non-optional chili ingredient');
  }

  if (!SCALABLE.has(fit.scalable)) problems.push(`scalable ${JSON.stringify(fit.scalable)} outside vocabulary`);
  if (!SUBSTANCE.has(fit.substance)) problems.push(`substance ${JSON.stringify(fit.substance)} outside vocabulary`);

  if (!Array.isArray(fit.supportedYields) || !fit.supportedYields.length) {
    problems.push('no supported yields');
  } else if (!fit.supportedYields.includes(recipe.baseServings)) {
    problems.push(`supportedYields ${JSON.stringify(fit.supportedYields)} omits baseServings ${recipe.baseServings}`);
  }

  // The leftover safe-use bound. Every linked leftover dinner in a plan must fall inside it, so an
  // absent value cannot default to something permissive.
  if (!Number.isInteger(fit.safeUseDays) || fit.safeUseDays < 1 || fit.safeUseDays > 5) {
    problems.push(`safeUseDays ${JSON.stringify(fit.safeUseDays)} outside 1-5`);
  }
  if (typeof fit.storageReheat !== 'string' || fit.storageReheat.trim().length < 10) {
    problems.push('missing storage and reheat guidance');
  }

  return problems;
}

/** @param {FitCandidate} recipe */
export function isBaselineEligible(recipe) {
  return fitProblems(recipe).length === 0;
}

/** The JSON schema handed to the model. Mirrors the vocabulary above; keep the two in step. */
export function fitInferenceSchema() {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['recipes'],
    properties: {
      recipes: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'difficulty', 'criticalEquipment', 'heat', 'varietySignature', 'scalable', 'substance', 'safeUseDays', 'storageReheat', 'confidence'],
          properties: {
            id: { type: 'string' },
            difficulty: { type: 'string', enum: [...DIFFICULTY] },
            criticalEquipment: { type: 'array', items: { type: 'string', enum: [...EQUIPMENT] } },
            heat: { type: 'string', enum: [...HEAT] },
            varietySignature: {
              type: 'object',
              additionalProperties: false,
              required: SIGNATURE_DIMENSIONS,
              properties: Object.fromEntries(
                SIGNATURE_DIMENSIONS.map((dimension) => [dimension, { type: 'string', enum: [...SIGNATURE_VALUES[dimension]] }])
              )
            },
            scalable: { type: 'string', enum: [...SCALABLE] },
            substance: { type: 'string', enum: [...SUBSTANCE] },
            safeUseDays: { type: 'integer', minimum: 1, maximum: 5 },
            storageReheat: { type: 'string', minLength: 10, maxLength: 160 },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] }
          }
        }
      }
    }
  };
}

export const FIT_SYSTEM_PROMPT = [
  'You classify weeknight dinner recipes for a meal-planning tool. Every answer must come from the supplied instructions and ingredients, never from the dish name alone.',
  '',
  'difficulty: "easy" needs no technique beyond chopping and heating. "moderate" involves timing several components, a dough, an emulsion, or shallow frying. "advanced" needs a technique a confident home cook could still get wrong.',
  '',
  'criticalEquipment: list ONLY equipment a kitchen might not own. Never list a knife, pan, pot, bowl, or stovetop. Return an empty list when nothing special is needed.',
  '',
  'heat: the outcome of the instructions AS WRITTEN. "not_spicy" means no chili heat at all. "mild" means detectable warmth. "spicy" means pronounced heat. "adjustable" ONLY when the instructions themselves name the chili as optional or to taste.',
  '',
  'varietySignature: pick the single dominant value per dimension. base is what bulks the plate. format is how it is served. flavor is the dominant family, not every note present. method is the main cooking action.',
  '',
  'scalable: "as-written" when quantities do not divide or multiply cleanly (a whole fish, one pastry case, one loaf). "whole-multiples" when it doubles but does not halve. "freely" when it both halves and doubles.',
  '',
  'substance: whether this can BE dinner. "entree" carries a dinner alone: substantial protein or starch, a full plate. "light" is a genuine meal that eats small: brothy soups, salads even with protein, simple tofu or egg plates. "side" is an accompaniment that nobody would call dinner: dips, spreads, breads, plain vegetable dishes. Judge from the instructions and ingredient quantities, not the name. When torn between entree and light, choose light — under-claiming substance is the safe error.',
  '',
  'safeUseDays: how many days cooked leftovers stay safe refrigerated. Cooked seafood and cooked rice dishes get 2 at most; most cooked meat and vegetable dishes get 3; robust stews and braises may get 4.',
  '',
  'storageReheat: one short sentence a cook can act on.',
  '',
  'Use "low" confidence whenever the instructions do not settle the answer. A low-confidence recipe is withheld from recommendations rather than guessed at, so under-claiming is always the safer error.'
].join('\n');
