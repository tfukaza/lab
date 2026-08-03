import { ELIGIBLE_RECIPES, RECIPES, type Recipe } from './recipes';
import { cartCost, resolvePantry, scoreRecipe, type PantryItem, type PlanInput } from './planner';
import { producedPortions } from './pick';
import { differingDimensions, MIN_DIFFERING_DIMENSIONS } from './variety';

/**
 * The set optimizer — "find me the cheapest 3 meals given my fridge" as one call.
 *
 * The reason this is a real algorithm and not a sort: the cost of a SET is not the sum of its
 * recipes. Two recipes wanting rice buy one bag; the kale in the fridge can only be claimed once.
 * `cartCost(S, pantry)` already computes that true set cost — package sharing, pantry subtracted
 * exactly once — so the optimizer's job is to search sets against it, which per-recipe scores
 * structurally cannot do. That interaction is exactly the "permutations of ingredients" work the
 * user asked to be taken off the agent's plate.
 *
 * The search is EXACT over a ranked window rather than heuristic over everything. Candidates are
 * ranked cheap-to-add-first, the window is sized so the combination count stays around 20k
 * (measured ≈1s of costing), and every combination in it is priced for real. The window is
 * reported in the result — a bounded search that says its bounds, never a silent cap.
 *
 * The answer is the top N sets, not one winner. `#1 $38.20 · #2 $39.05 · #3 $41.80` is what lets
 * a human or an agent make an informed call in seconds instead of re-deriving the tradeoffs.
 */

export type Objective = 'cheapest' | 'per-serving' | 'use-fridge' | 'gourmet';

// ------------------------------------------------------------------------------ substance rule

/** Auto-plans may carry at most this fraction of `light` meals. ⌊3/3⌋=1, ⌊5/3⌋=1, ⌊7/3⌋=2. */
export function lightCap(count: number): number {
  return Math.floor(count / 3);
}

/**
 * The anti-hummus rule, shared by every auto-plan path (optimizer AND the Surprise pick).
 *
 * Sides are never meals — they are excluded before any set is considered. Light meals are real
 * meals that eat small, so they are capped rather than banned: a Budget week may contain one
 * hearty soup, but not three. Manual picking is deliberately unrestricted — three hummus bowls
 * chosen by hand are somebody's dinner; three proposed by an optimizer are a bug.
 *
 * A recipe with no fit metadata cannot be auto-planned at all (eligibility already excludes it),
 * so `fit` is assumed present by callers.
 */
export function substanceAllows(chosenSubstances: string[], candidate: string, count: number): boolean {
  if (candidate === 'side') return false;
  if (candidate !== 'light') return true;
  const lights = chosenSubstances.filter((substance) => substance === 'light').length;
  return lights < lightCap(count);
}

export type OptimizeOptions = {
  /** Meals wanted. 1–7. */
  count: number;
  /** Servings each meal is cooked to make. */
  feeds: number;
  /** The fridge. This is what makes the optimizer fridge-aware. */
  pantry: PantryItem[];
  /**
   * Allowed recipe ids, in preference order (the caller applies search/filters). Omitted, the
   * whole recommendable catalog is the pool.
   */
  pool?: string[];
  objective?: Objective;
  /** How many ranked sets to return. */
  top?: number;
};

export type RankedSet = {
  ids: string[];
  names: string[];
  /** True set cost of groceries to buy — packages shared, pantry claimed once. */
  cash: number;
  /** cash ÷ total servings the set produces. The cost-efficiency number. */
  perServing: number;
  /** Value of fridge stock this set consumes instead of buying. */
  pantrySavings: number;
  /** Urgency-weighted value of expiring stock the set rescues. */
  wasteCredit: number;
  servingsMade: number;
  /** The number the objective ranked by — depends on the objective chosen. */
  score: number;
};

export type OptimizeResult = {
  objective: Objective;
  sets: RankedSet[];
  /** The stated bounds of the search. */
  searched: { window: number; combos: number };
  /** True when no set of this size could satisfy pairwise variety and the constraint was waived. */
  varietyRelaxed: boolean;
  /** True when the light-meal cap could not hold within the filtered pool and was waived. */
  substanceRelaxed: boolean;
};

/**
 * Window per set size, tuned so C(window, count) stays near 20k true costings (~1s measured).
 * Bigger sets get smaller windows; the ranking makes the window the right slice to search.
 */
const WINDOWS: Record<number, number> = { 1: 40, 2: 36, 3: 30, 4: 24, 5: 20, 6: 18, 7: 16 };

/** Ambition weights for the gourmet objective. */
const DIFFICULTY_WEIGHT: Record<string, number> = { easy: 0, moderate: 1, advanced: 2 };

const round = (value: number) => Math.round(value * 100) / 100;

export function optimizeSet(options: OptimizeOptions): OptimizeResult {
  const count = Math.max(1, Math.min(7, options.count));
  const objective: Objective = options.objective ?? 'cheapest';
  const top = Math.max(1, Math.min(10, options.top ?? 3));
  const feeds = Math.max(1, options.feeds);

  const byId = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));
  const pantry = resolvePantry(options.pantry);
  const input: PlanInput = { selectedIds: [], pantry: options.pantry, meals: count, servingsPerMeal: feeds };

  // Pool: recommendable recipes only, caller's order preserved as the tiebreak of last resort.
  const eligible = new Set(ELIGIBLE_RECIPES.map((recipe) => recipe.id));
  const pool = (options.pool ?? ELIGIBLE_RECIPES.map((recipe) => recipe.id)).filter((id) => eligible.has(id));

  // Sides never fill a meal slot — out before anything is ranked or priced.
  const mealWorthy = pool.filter((id) => byId.get(id)?.fit?.substance !== 'side');

  // Rank cheap-to-add-first. scoreRecipe is already fridge-aware (pantry stock reduces cash), so
  // a stocked fridge pulls the recipes that use it toward the window with no special casing.
  // wasteCredit is captured in the same pass for the use-fridge objective.
  //
  // Gourmet inverts the ranking: ambition-first (difficulty desc, then variety comes from the
  // enumeration), so its window holds the showpiece candidates rather than the cheap ones.
  const scored = mealWorthy
    .map((id) => {
      const recipe = byId.get(id)!;
      const score = scoreRecipe(recipe, pantry, input);
      return { id, recipe, cash: score.cash, wasteCredit: score.wasteCredit };
    })
    .sort((a, b) => {
      if (objective === 'gourmet') {
        const ambition = (entry: typeof a) => DIFFICULTY_WEIGHT[entry.recipe.fit?.difficulty ?? 'easy'];
        if (ambition(b) !== ambition(a)) return ambition(b) - ambition(a);
      }
      return a.cash - b.cash || a.id.localeCompare(b.id);
    });

  const windowSize = Math.min(WINDOWS[count] ?? 20, scored.length);
  const window = scored.slice(0, windowSize);

  const varietyOk = (candidate: Recipe, others: Recipe[]) =>
    others.every((other) => {
      if (!candidate.fit || !other.fit) return true;
      return differingDimensions(candidate.fit.varietySignature, other.fit.varietySignature).length
        >= MIN_DIFFERING_DIMENSIONS;
    });

  /**
   * The gourmet score: ambition first, then how far apart the meals are, then cuisine spread.
   * Negated so lower-is-better matches the other objectives. Cost never enters the score — it is
   * REPORTED on every set so the tradeoff stays visible, but a showpiece week is allowed to be
   * expensive.
   */
  const gourmetScore = (entries: { recipe: Recipe }[]) => {
    let ambition = 0;
    let spread = 0;
    for (const entry of entries) ambition += DIFFICULTY_WEIGHT[entry.recipe.fit?.difficulty ?? 'easy'];
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const a = entries[i].recipe.fit;
        const b = entries[j].recipe.fit;
        if (a && b) spread += differingDimensions(a.varietySignature, b.varietySignature).length;
      }
    }
    const areas = new Set(entries.map((entry) => entry.recipe.area)).size;
    return -(3 * ambition + spread + areas);
  };

  /** One full enumeration pass; constraints optional so the relaxed retries reuse the same code. */
  const enumerate = (enforceVariety: boolean, enforceSubstance: boolean) => {
    const results: RankedSet[] = [];
    let combos = 0;
    const indices: number[] = [];

    const walk = (start: number) => {
      if (indices.length === count) {
        combos += 1;
        const entries = indices.map((index) => window[index]);
        const ids = entries.map((entry) => entry.id);
        const cart = cartCost(ids, pantry, { ...input, selectedIds: ids });
        const servingsMade = entries.reduce((sum, entry) => sum + producedPortions(entry.recipe, feeds), 0);
        const wasteCredit = round(entries.reduce((sum, entry) => sum + entry.wasteCredit, 0));
        const perServing = round(cart.cash / Math.max(1, servingsMade));
        const score =
          objective === 'cheapest' ? cart.cash
          : objective === 'per-serving' ? perServing
          : objective === 'gourmet' ? gourmetScore(entries)
          : round(cart.cash - wasteCredit);
        results.push({
          ids,
          names: entries.map((entry) => entry.recipe.name),
          cash: cart.cash,
          perServing,
          pantrySavings: cart.pantrySavings,
          wasteCredit,
          servingsMade,
          score
        });
        return;
      }
      for (let index = start; index < window.length; index += 1) {
        const candidate = window[index].recipe;
        if (enforceSubstance) {
          const chosenSubstances = indices.map((chosen) => window[chosen].recipe.fit?.substance ?? 'entree');
          const candidateSubstance = candidate.fit?.substance ?? 'entree';
          // Gourmet is stricter: a showpiece week is all entrees, no light meals at all.
          if (objective === 'gourmet' && candidateSubstance !== 'entree') continue;
          if (!substanceAllows(chosenSubstances, candidateSubstance, count)) continue;
        }
        if (enforceVariety) {
          const others = indices.map((chosen) => window[chosen].recipe);
          if (!varietyOk(candidate, others)) continue;
        }
        indices.push(index);
        walk(index + 1);
        indices.pop();
      }
    };
    walk(0);
    return { results, combos };
  };

  // Constraints are relaxed one at a time, variety first — variety is a quality preference, the
  // substance rule is the anti-gaming guard, so the guard is the last thing to give way. Either
  // relaxation is flagged in the result rather than silently pretending the constraint held.
  let { results, combos } = enumerate(true, true);
  let varietyRelaxed = false;
  let substanceRelaxed = false;
  if (!results.length && windowSize >= count) {
    ({ results, combos } = enumerate(false, true));
    varietyRelaxed = true;
  }
  if (!results.length && windowSize >= count) {
    ({ results, combos } = enumerate(false, false));
    substanceRelaxed = true;
  }

  results.sort((a, b) => a.score - b.score || a.cash - b.cash || a.ids.join().localeCompare(b.ids.join()));

  return {
    objective,
    sets: results.slice(0, top),
    searched: { window: windowSize, combos },
    varietyRelaxed,
    substanceRelaxed
  };
}
