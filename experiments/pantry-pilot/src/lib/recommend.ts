import { RECIPES, getIngredient, type Recipe } from './recipes';
import {
  scoreRecipe, urgency, referencePrice,
  type PlanInput, type ResolvedPantry
} from './planner';

/**
 * Step 02: which recipes to show, and why.
 *
 * Two sources, one grid. "Use what you have" ranks by what it saves from the bin; "something
 * you'd want" is **pure random** — no model, no preference learning, nothing to tune.
 *
 * The blend needs no mode flag. With an empty kitchen there is no at-risk food, so the use-it-up
 * half is empty and the grid is entirely random — which IS the first-visit experience, produced by
 * the same code path as every other visit.
 */

export type CardKind = 'use-it-up' | 'entice';

export type RecipeCard = {
  recipeId: string;
  name: string;
  image: string;
  tag: string;
  minutes: number;
  minutesEstimated: boolean;
  category: string;
  vegetarian: boolean;
  kind: CardKind;
  /**
   * What this dish costs on its own, against the kitchen as it is. **The price on the card.**
   *
   * Deliberately context-free: it is a pure function of (recipe, pantry, servingsPerMeal) and does
   * not move when other dishes are selected.
   *
   * The card used to show the true marginal instead — `cartCost(S ∪ {id}) − cartCost(S)` — which is
   * a more accurate answer to a question users were not asking. Because the pantry is a finite pool
   * and packages are shared, that number genuinely swings both ways: measured on the seed pantry,
   * Lemon Caper Chicken quoted $26.44 from an empty cart, $22.47 once Teriyaki Casserole was picked
   * (shared chicken breast and cornstarch), and $29.23 once Kale Caesar was picked as well, because
   * Kale Caesar claims the pantry's 16 oz of kale and the second dish to want it has to buy a bunch.
   * Every one of those figures was correct, and watching a dish's price change when you touched a
   * different dish still read as a bug.
   *
   * The accepted trade: card prices no longer sum to the cart. `cartCost` remains the only truth,
   * so the dinners route shows the real running total beside the cards rather than letting the
   * difference surface at checkout.
   */
  cash: number;
  /** Labels of at-risk pantry stock this recipe would use up. */
  rescues: string[];
  /** Value of that at-risk stock, in dollars. */
  rescueValue: number;
  /** The one line under the title. */
  reason: string;
  /** Everything is already in the kitchen. Worth saying loudly. */
  freeTonight: boolean;
};

export type AtRiskSummary = {
  totalValue: number;
  soonestDays: number;
  labels: string[];
};

export type Grid = {
  cards: RecipeCard[];
  /** Non-null when there is meaningful at-risk food. Drives the "$9 goes bad in 3 days" banner. */
  banner: AtRiskSummary | null;
};

/** Below this, "uses your X" is not worth a card slot or a claim. */
export const MIN_RESCUE_VALUE = 0.4;
/** At-risk means the user's own expiry, not the package shelf life. */
export const AT_RISK_DAYS = 7;

// ------------------------------------------------------------------------------- rng

/**
 * Seeded so the grid is stable within a session and deterministic in tests. Reshuffling on every
 * render would move cards under the user's cursor each time they select one.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// -------------------------------------------------------------------------- at risk

export function atRiskSummary(pantry: ResolvedPantry): AtRiskSummary | null {
  let totalValue = 0;
  let soonestDays = Infinity;
  const labels: string[] = [];

  for (const [canonical, quantity] of pantry.have) {
    const daysLeft = pantry.expiresInDays.get(canonical) ?? 999;
    if (daysLeft > AT_RISK_DAYS || quantity <= 0) continue;
    const definition = getIngredient(canonical);
    totalValue += quantity * referencePrice(definition);
    soonestDays = Math.min(soonestDays, daysLeft);
    labels.push(definition.label);
  }
  if (!labels.length || totalValue < MIN_RESCUE_VALUE) return null;
  return {
    totalValue: Math.round(totalValue * 100) / 100,
    soonestDays,
    labels: labels.sort()
  };
}

// ---------------------------------------------------------------------------- grid

export type GridOptions = {
  /** Session seed. Same seed → same grid ORDER, so cards do not jump while browsing. */
  seed?: number;
  /** How many use-it-up cards lead the grid before enticement starts interleaving. */
  lead?: number;
};

/**
 * Builds the full ordered card list for step 02.
 *
 * Every recipe gets a card — the user can still browse the whole catalog — but the ORDER carries
 * the recommendation, and each card says why it is where it is.
 */
export function buildGrid(pantry: ResolvedPantry, input: PlanInput, options: GridOptions = {}): Grid {
  const random = mulberry32(options.seed ?? 1);
  const lead = options.lead ?? 3;
  const banner = atRiskSummary(pantry);

  const atRisk = new Set(
    [...pantry.have.keys()].filter((canonical) => (pantry.expiresInDays.get(canonical) ?? 999) <= AT_RISK_DAYS)
  );

  // Prune: only recipes that touch at-risk stock can be use-it-up candidates. With nothing at
  // risk this set is empty and the whole grid falls through to random — no branch required.
  const candidates = atRisk.size
    ? RECIPES.filter((recipe) => recipe.ingredients.some((ingredient) => atRisk.has(ingredient.canonical)))
    : [];

  const scored = candidates.map((recipe) => ({ recipe, score: scoreRecipe(recipe, pantry, input) }));

  let useItUp = scored
    .filter((entry) => rescueValueOf(entry.score.rescues, pantry) >= MIN_RESCUE_VALUE)
    .sort((a, b) => a.score.perServing - b.score.perServing);

  // Fallback: at-risk food exists but nothing uses enough of it to earn a claim. Surface the
  // recipes needing the FEWEST added purchases rather than the ones using the most — a recipe
  // that eats your kale but needs $30 of other groceries is not a rescue.
  if (atRisk.size && !useItUp.length) {
    useItUp = scored.sort((a, b) => a.score.cash - b.score.cash).slice(0, lead);
  }

  const claimed = new Set(useItUp.map((entry) => entry.recipe.id));
  const rest = shuffle(RECIPES.filter((recipe) => !claimed.has(recipe.id)), random);

  const useItUpCards = useItUp.map((entry) => toCard(entry.recipe, entry.score, pantry, 'use-it-up'));
  const enticeCards = rest.map((recipe) => toCard(recipe, scoreRecipe(recipe, pantry, input), pantry, 'entice'));

  // Lead with the most urgent, then interleave. A solid wall of use-it-up cards is what makes a
  // grid feel like it is selling you leftovers; alternating after the lead keeps the urgency
  // visible without making the whole screen about the fridge.
  const cards: RecipeCard[] = [...useItUpCards.slice(0, lead)];
  const remainingUse = useItUpCards.slice(lead);
  let u = 0;
  let e = 0;
  while (u < remainingUse.length || e < enticeCards.length) {
    if (u < remainingUse.length) cards.push(remainingUse[u++]);
    if (e < enticeCards.length) cards.push(enticeCards[e++]);
  }

  return { cards, banner };
}

function rescueValueOf(rescues: string[], pantry: ResolvedPantry): number {
  let value = 0;
  for (const canonical of rescues) {
    const quantity = pantry.have.get(canonical) ?? 0;
    const daysLeft = pantry.expiresInDays.get(canonical) ?? 999;
    value += quantity * referencePrice(getIngredient(canonical)) * urgency(daysLeft);
  }
  return value;
}

function toCard(
  recipe: Recipe,
  score: ReturnType<typeof scoreRecipe>,
  pantry: ResolvedPantry,
  kind: CardKind
): RecipeCard {
  const rescueLabels = score.rescues.map((canonical) => getIngredient(canonical).label.toLowerCase());
  const rescueValue = Math.round(rescueValueOf(score.rescues, pantry) * 100) / 100;
  const freeTonight = score.cash <= 0;

  // A reason line only when there IS a reason.
  //
  // This used to fall back to `recipe.tag`, which for many recipes just restated the title —
  // "Vegan Lasagna" captioned "Vegan lasagna", "Avocado dip with new potatoes" captioned
  // "Avocado dip". A caption that repeats the heading is noise, so enticement cards carry none
  // and show only their time and price.
  const reason = freeTonight
    ? 'You already have everything for this'
    : rescueLabels.length
      ? `Uses your ${rescueLabels.slice(0, 2).join(' + ')}`
      : '';

  return {
    recipeId: recipe.id,
    name: recipe.name,
    image: recipe.image,
    tag: recipe.tag,
    minutes: recipe.minutes,
    minutesEstimated: recipe.minutesEstimated,
    category: recipe.category,
    vegetarian: recipe.vegetarian,
    kind,
    cash: score.cash,
    rescues: rescueLabels,
    rescueValue,
    reason,
    freeTonight
  };
}
