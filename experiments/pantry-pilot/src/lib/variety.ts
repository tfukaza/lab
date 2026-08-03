import type { EligibleRecipe, VarietySignature } from './recipes';

/**
 * R2-13: three different recipe titles do not guarantee three different eating experiences.
 *
 * The variety cook's finding was that a set can pass every other check — different names, different
 * prices, different cuisines on paper — and still be three bowls of the same thing on three nights.
 * A title is not evidence. So every recipe carries a four-dimension signature, and the set is
 * checked pairwise on the signature rather than on anything the user reads.
 *
 * The rule: for three or more cooks, EVERY PAIR must differ on at least two of primary base, dish
 * format, dominant flavor family, and cooking method. Pairwise rather than set-wide on purpose —
 * a set-wide count of distinct values would pass a set of three where two are identical and the
 * third supplies all the variety, which is exactly the week this exists to prevent.
 */

export const DIMENSIONS: (keyof VarietySignature)[] = ['base', 'format', 'flavor', 'method'];

/** Below three cooks there is no set to check; two different dinners are two different dinners. */
export const MIN_COOKS_FOR_CHECK = 3;
export const MIN_DIFFERING_DIMENSIONS = 2;

export type VarietyOverlap = {
  recipeIds: [string, string];
  recipeNames: [string, string];
  /** The dimensions on which these two are the same. */
  sharedDimensions: (keyof VarietySignature)[];
};

export type VarietyResult = {
  /** False only when a pair is too similar. A set too small to check passes. */
  passes: boolean;
  checked: boolean;
  overlaps: VarietyOverlap[];
  /** The one sentence Week shows. */
  summary: string;
};

export function differingDimensions(a: VarietySignature, b: VarietySignature): (keyof VarietySignature)[] {
  return DIMENSIONS.filter((dimension) => a[dimension] !== b[dimension]);
}

export function checkVariety(recipes: EligibleRecipe[]): VarietyResult {
  if (recipes.length < MIN_COOKS_FOR_CHECK) {
    return {
      passes: true,
      checked: false,
      overlaps: [],
      summary: `Variety check: not needed for ${recipes.length} ${recipes.length === 1 ? 'cook' : 'cooks'}`
    };
  }

  const overlaps: VarietyOverlap[] = [];
  for (let i = 0; i < recipes.length; i += 1) {
    for (let j = i + 1; j < recipes.length; j += 1) {
      const differing = differingDimensions(recipes[i].fit.varietySignature, recipes[j].fit.varietySignature);
      if (differing.length >= MIN_DIFFERING_DIMENSIONS) continue;
      overlaps.push({
        recipeIds: [recipes[i].id, recipes[j].id],
        recipeNames: [recipes[i].name, recipes[j].name],
        sharedDimensions: DIMENSIONS.filter((dimension) => !differing.includes(dimension))
      });
    }
  }

  if (overlaps.length) {
    const first = overlaps[0];
    return {
      passes: false,
      checked: true,
      overlaps,
      summary: `Variety check: ${first.recipeNames[0]} and ${first.recipeNames[1]} share `
        + `${listDimensions(first.sharedDimensions)}`
    };
  }

  // Name what the set actually varies on rather than saying "passed". The variety cook's complaint
  // was about experience, and "3 cooks differ across format, flavor, and method" is a claim a person
  // can check against the week in front of them.
  const varied = DIMENSIONS.filter((dimension) =>
    new Set(recipes.map((recipe) => recipe.fit.varietySignature[dimension])).size > 1
  );
  return {
    passes: true,
    checked: true,
    overlaps: [],
    summary: `Variety check: ${recipes.length} cooks differ across ${listDimensions(varied)}`
  };
}

const LABELS: Record<keyof VarietySignature, string> = {
  base: 'base',
  format: 'format',
  flavor: 'flavor',
  method: 'method'
};

function listDimensions(dimensions: (keyof VarietySignature)[]): string {
  const words = dimensions.map((dimension) => LABELS[dimension]);
  if (words.length === 0) return 'nothing';
  if (words.length === 1) return words[0];
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(', ')}, and ${words[words.length - 1]}`;
}

/**
 * Orders candidates so the most materially different one comes first.
 *
 * Used by `Swap cook`, where v2 requires the first alternative to be labelled `Recommended` only
 * when it genuinely best satisfies the constraints — including variety. Sorting by how much a
 * candidate differs from everything already in the set is what makes that label earned.
 */
export function rankByDistinctness(candidates: EligibleRecipe[], existing: EligibleRecipe[]): EligibleRecipe[] {
  const minDistance = (candidate: EligibleRecipe) => Math.min(
    ...existing
      .filter((recipe) => recipe.id !== candidate.id)
      .map((recipe) => differingDimensions(candidate.fit.varietySignature, recipe.fit.varietySignature).length),
    DIMENSIONS.length
  );
  return [...candidates].sort((a, b) => minDistance(b) - minDistance(a));
}
