import { ELIGIBLE_RECIPES, RECIPES, type Recipe } from './recipes';
import { batchesFor, type PlanInput, type ResolvedPantry } from './planner';
import { mulberry32 } from './recommend';
import { differingDimensions, MIN_DIFFERING_DIMENSIONS } from './variety';
import { substanceAllows } from './optimize';
import type { Week } from './week';

/**
 * The thin layer between the three-step UI and the planning engine.
 *
 * The engine (baseline.ts, estimate.ts, week.ts, audit.ts) still speaks in tasks, weeks and cooks
 * — the vocabulary the v2 gates were proven in. The three-step UI speaks in a selection and a
 * feeds count. This module translates so that neither side has to change: the R2-01/R2-02
 * guarantees keep their tests, and the UI never renders a "cook", a "linked leftover" or a
 * "produced portion".
 */

/** The default "Pick for me" size. Three meals is the default week's cook count. */
export const PICK_FOR_ME_COUNT = 3;

export type PickForMeOptions = {
  /** How many meals to pick. The UI exposes this; clamped to what the pool can supply. */
  count?: number;
  /**
   * Recipe ids allowed, in PREFERENCE ORDER — the pick page passes its filtered, recommendation-
   * ranked list, which is what makes Pick for me respect the active search and filter chips
   * instead of ignoring them. Omitted, the whole recommendable catalog is the pool.
   */
  pool?: string[];
  /**
   * Varies the outcome. Same salt and pool → the same picks (deterministic, testable); each press
   * of the button bumps the salt, which is what "choose again" means. Salt 0 is special: no
   * shuffle at all, so the FIRST press gives the best-ranked picks rather than a random draw.
   */
  salt?: number;
};

/**
 * "I don't care — pick for me."
 *
 * Picks `count` meals from the pool: recommendable recipes only (verified fit metadata), variety
 * enforced pairwise where signatures allow, recommendation order respected on the first press and
 * seeded variation on every press after. Returns fewer than `count` when the pool genuinely
 * cannot supply that many — an honest short answer, never padding from outside the user's filters.
 *
 * The candidate WINDOW is the top slice of the pool rather than all of it, so a reroll shuffles
 * among good options instead of dredging up the recommendation engine's last choices.
 */
export function pickForMe(options: PickForMeOptions = {}): string[] {
  const count = Math.max(1, Math.min(7, options.count ?? PICK_FOR_ME_COUNT));
  const salt = options.salt ?? 0;

  const eligible = new Set(ELIGIBLE_RECIPES.map((recipe) => recipe.id));
  const orderedPool = (options.pool ?? ELIGIBLE_RECIPES.map((recipe) => recipe.id))
    .filter((id) => eligible.has(id));

  const window = orderedPool.slice(0, Math.max(count * 4, 16));
  const sequence = salt === 0 ? window : seededShuffle(window, salt);

  const byId = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));

  // First pass: greedy, variety- AND substance-enforced. Every pair of picks must differ on at
  // least two signature dimensions (R2-13), and the anti-hummus rule holds: no sides, at most one
  // light meal in three — the same `substanceAllows` the optimizer uses, so Surprise and Budget
  // agree on what counts as a dinner.
  const chosen: string[] = [];
  for (const id of sequence) {
    if (chosen.length >= count) break;
    const fit = byId.get(id)?.fit;
    if (!fit) continue;
    const substances = chosen.map((pickedId) => byId.get(pickedId)?.fit?.substance ?? 'entree');
    if (!substanceAllows(substances, fit.substance, count)) continue;
    const distinct = chosen.every((pickedId) => {
      const other = byId.get(pickedId)?.fit;
      return !other || differingDimensions(fit.varietySignature, other.varietySignature).length >= MIN_DIFFERING_DIMENSIONS;
    });
    if (distinct) chosen.push(id);
  }

  // Second pass: if variety cannot be satisfied within this pool (say, the Seafood filter is on
  // and everything is a fish plate), fill the remainder anyway — but sides still never fill a
  // meal slot. A user who asked for five seafood meals should get five seafood meals, not three
  // and a shrug; nobody asked for a bowl of dip as dinner.
  for (const id of sequence) {
    if (chosen.length >= count) break;
    if (chosen.includes(id)) continue;
    if (byId.get(id)?.fit?.substance === 'side') continue;
    chosen.push(id);
  }

  return chosen;
}

/** Fisher–Yates with the shared seeded RNG, so a given salt always deals the same hand. */
function seededShuffle(ids: string[], salt: number): string[] {
  const random = mulberry32(0x9e3779b9 ^ (salt * 2654435761));
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * A manual selection as a degenerate Week, so `estimateWeek` and `buildCostAudit` work unchanged.
 *
 * Every meal is its own cook; there are no leftover dinners to schedule. The surplus a whole-batch
 * cook produces beyond one meal's `feeds` is recorded as `savedLaterPortions` — which keeps the
 * allocation ledger at zero unresolved surplus and, in the cost audit, divides the money over
 * every portion actually produced. "Makes 4, covers 2 meals" stays true in the arithmetic, not
 * just the copy.
 */
export function weekFromSelection(selectedIds: string[], feeds: number, pantry: ResolvedPantry): Week {
  void pantry; // demand and pricing happen downstream in estimateWeek; kept for call-site symmetry
  const byId = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));
  const people = Math.max(1, feeds);

  const dinners: Week['dinners'] = [];
  const cooks: Week['cooks'] = [];
  let order = 0;

  for (const id of selectedIds) {
    const recipe = byId.get(id);
    if (!recipe) continue;
    const produced = producedPortions(recipe, people);
    const cookId = `cook-${order + 1}`;
    const dinnerId = `meal-${order + 1}`;
    dinners.push({
      id: dinnerId,
      label: `Meal ${order + 1}`,
      order,
      type: 'cook',
      peopleFed: people,
      cookId
    });
    cooks.push({
      id: cookId,
      recipeId: recipe.id,
      dinnerId,
      producedPortions: produced,
      feedsAtDinner: people,
      linkedLeftoverDinnerIds: [],
      savedLaterPortions: produced - people,
      safeUseDays: recipe.fit?.safeUseDays ?? 3
    });
    order += 1;
  }
  return { dinners, cooks };
}

/**
 * Portions one selected meal actually produces, from the same `batchesFor` math the cart prices.
 *
 * Using anything else here would make the card's "makes N" disagree with what gets bought.
 */
export function producedPortions(recipe: Recipe, feeds: number): number {
  const input: PlanInput = { selectedIds: [recipe.id], pantry: [], meals: 1, servingsPerMeal: Math.max(1, feeds) };
  return batchesFor(recipe, input) * recipe.baseServings;
}

/** The one line of leftover information the UI shows: `makes 4 · covers 2 meals`. */
export function coversMeals(recipe: Recipe, feeds: number): { makes: number; covers: number; label: string } {
  const people = Math.max(1, feeds);
  const makes = producedPortions(recipe, people);
  const covers = Math.max(1, Math.floor(makes / people));
  const label = covers > 1 ? `makes ${makes} · covers ${covers} meals` : `makes ${makes}`;
  return { makes, covers, label };
}
