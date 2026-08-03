import registryFile from './data/ingredients.json';
import recipeData from './data/recipes.generated.json';

/**
 * `tbsp` is deliberately absent. It is a recipe MEASURE, not a way to buy anything — no package is
 * ever "6 tablespoons". Recipe text may still say tbsp; the importer converts it to oz.
 */
export type Unit = 'oz' | 'count';
export type Category = 'produce' | 'meat' | 'pantry' | 'dairy';
export type PriceConfidence = 'estimate' | 'observed' | 'dd';

/** Units a user may type into the pantry. Wider than `Unit` on purpose — people think in cups. */
export type PantryUnit = 'oz' | 'lb' | 'count' | 'cup' | 'tbsp' | 'tsp';
export const PANTRY_UNITS: PantryUnit[] = ['oz', 'lb', 'count', 'cup', 'tbsp', 'tsp'];

export type RecipeIngredient = {
  canonical: string;
  amount: number;
  unit: Unit;
  optional: boolean;
};

export type Package = {
  size: number;
  label: string;
  price: number;
  confidence: PriceConfidence;
};

export type IngredientDefinition = {
  canonical: string;
  label: string;
  unit: Unit;
  /** Ounces in one unit. Present iff `unit === 'count'`. The count<->oz bridge. */
  eachOunces?: number;
  category: Category;
  shelfLifeDays: number;
  aliases: string[];
  /** Assumed already in every kitchen, so never added to the cart. Salt, pepper, water only. */
  assumedOwned: boolean;
  packages: Package[];
  /** Phase 2: verified dd-cli item ids, keyed by store id. */
  store: Record<string, { itemId: string; menuId?: string; verifiedAt?: string }>;
};

export type Difficulty = 'easy' | 'moderate' | 'advanced';
export type HeatOutcome = 'not_spicy' | 'mild' | 'spicy' | 'adjustable';
export type Scalable = 'as-written' | 'whole-multiples' | 'freely';
/**
 * Whether a recipe can BE a meal or merely accompany one. Exists so a cost optimizer cannot win
 * by proposing three bowls of hummus: auto-plans exclude `side` and cap `light` at one in three.
 */
export type Substance = 'entree' | 'light' | 'side';

/**
 * The four dimensions of the variety check.
 *
 * R2-13: three different recipe titles do not guarantee three different eating experiences. A
 * recommended set of three or more cooks must differ on at least two of these for every pair, so
 * every value comes from the closed vocabulary in `fit-vocabulary.json` — free text could not be
 * compared.
 */
export type VarietySignature = {
  base: string;
  format: string;
  flavor: string;
  method: string;
};

/**
 * What a person needs to know BEFORE they choose a dinner.
 *
 * target-design-v2 §4 requires difficulty, critical equipment and a verified heat outcome to be
 * visible on the cook record before any detail opens, and makes a recipe missing any of it
 * ineligible for recommendation rather than partially usable. `null` means exactly that: browsable,
 * never recommended.
 */
export type RecipeFit = {
  difficulty: Difficulty;
  /** Only equipment a kitchen might not own. Empty is normal and is itself worth showing. */
  criticalEquipment: string[];
  /** The outcome of the one preparation path this recipe ships — not a preference. */
  heat: HeatOutcome;
  varietySignature: VarietySignature;
  scalable: Scalable;
  /** Can this be dinner on its own? Auto-plans exclude sides and cap light meals. */
  substance: Substance;
  /** Derived in code from `scalable` and `baseServings`; never inferred. */
  supportedYields: number[];
  /** Days cooked leftovers stay safe. Bounds every linked leftover dinner. */
  safeUseDays: number;
  storageReheat: string;
  confidence: 'high' | 'medium';
};

export type Recipe = {
  id: string;
  name: string;
  source: string;
  sourceUrl: string | null;
  providerId: string | null;
  providerUrl: string | null;
  tag: string;
  category: string;
  area: string;
  vegetarian: boolean;
  minutes: number;
  minutesEstimated: boolean;
  calories: number | null;
  protein: number | null;
  baseServings: number;
  image: string;
  ingredients: RecipeIngredient[];
  /** Verified cooking steps. Empty means the catalog has none, which makes the recipe ineligible. */
  instructions: string;
  fit: RecipeFit | null;
};

export const INGREDIENTS = (registryFile as { ingredients: IngredientDefinition[] }).ingredients;
export const INGREDIENT_REGISTRY = new Map(INGREDIENTS.map((ingredient) => [ingredient.canonical, ingredient]));
export const RECIPES = recipeData as Recipe[];

/** A recipe the planner is allowed to recommend. The narrowing is what makes `fit` non-null. */
export type EligibleRecipe = Recipe & { fit: RecipeFit };

/**
 * Whether a recipe may appear in a recommendation.
 *
 * Deliberately a coarse presence check rather than a second copy of the build-time rules in
 * `scripts/lib/fit-vocabulary.mjs`. The importer already refuses to write a `fit` record that
 * violates the vocabulary, and `recipes:validate` re-checks the committed catalog — duplicating
 * those rules here would create two authorities that can disagree. What runtime needs is the type
 * narrowing and one guard against a recipe whose metadata never arrived.
 */
export function isBaselineEligible(recipe: Recipe): recipe is EligibleRecipe {
  // Field-presence checks rather than `recipe.fit !== null`, because the thing being guarded
  // against is a catalog written before these fields existed — where `fit` and `instructions` are
  // absent rather than null, and assuming the shape would throw at module load.
  return Boolean(recipe.fit)
    && typeof recipe.instructions === 'string'
    && recipe.instructions.length >= 40
    && Array.isArray(recipe.fit?.supportedYields)
    && recipe.fit.supportedYields.length > 0;
}

/** The recommendation pool. Everything else stays browsable and unrecommendable. */
export const ELIGIBLE_RECIPES: EligibleRecipe[] = RECIPES.filter(isBaselineEligible);

/** Whether this recipe can be cooked to exactly `servings` — never rounded, never approximated. */
export function supportsYield(recipe: EligibleRecipe, servings: number): boolean {
  return recipe.fit.supportedYields.includes(servings);
}

/** Sorted for the pantry dropdown — users pick from here, so nothing needs normalizing later. */
export const PANTRY_OPTIONS = [...INGREDIENTS]
  .filter((ingredient) => !ingredient.assumedOwned)
  .sort((a, b) => a.label.localeCompare(b.label));

export function getIngredient(canonical: string): IngredientDefinition {
  const ingredient = INGREDIENT_REGISTRY.get(canonical);
  if (!ingredient) throw new Error(`Missing ingredient registry entry: ${canonical}`);
  return ingredient;
}

/** Cheapest package, used until dd-cli supplies real SKUs in phase 2. */
export function defaultPackage(definition: IngredientDefinition): Package {
  return definition.packages[0];
}

/**
 * Converts a pantry quantity into the registry's unit for that ingredient.
 *
 * Returns `null` when the conversion is impossible, never 0. The old implementation returned 0 for
 * every unhandled pair, which silently meant "you have none of this" and bought a duplicate of
 * something already in the kitchen.
 */
export function toRegistryUnit(
  quantity: number,
  from: PantryUnit,
  definition: IngredientDefinition
): number | null {
  const to = definition.unit;
  if (from === to) return quantity;

  // Everything reduces to ounces first.
  let ounces: number | null = null;
  if (from === 'oz') ounces = quantity;
  else if (from === 'lb') ounces = quantity * 16;
  else if (from === 'cup') ounces = quantity * 8;
  else if (from === 'tbsp') ounces = quantity * 0.5;
  else if (from === 'tsp') ounces = quantity / 6;
  else if (from === 'count') {
    if (!definition.eachOunces) return null; // no per-unit weight — cannot bridge
    ounces = quantity * definition.eachOunces;
  }
  if (ounces === null) return null;

  if (to === 'oz') return ounces;
  if (!definition.eachOunces) return null;
  return ounces / definition.eachOunces;
}
