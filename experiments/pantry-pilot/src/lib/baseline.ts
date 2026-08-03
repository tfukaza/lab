import { ELIGIBLE_RECIPES, type EligibleRecipe } from './recipes';
import type { ResolvedPantry } from './planner';
import { estimateWeek, isEligibleForMaximum, maximumStatus, type WeekEstimate } from './estimate';
import { checkVariety, type VarietyResult } from './variety';
import { checkCompactStorage, type StorageResult } from './storage';
import { buildWeek, isComplete, type Week } from './week';
import type { TaskSummary } from './task';

/**
 * R2-01 — the primary convergence gate.
 *
 * The Round 2 finding was not "generation is slow". It was that a timeout screen could take the
 * place of the result:
 *
 *   "a complete proposal is not guaranteed by 60 seconds; at 60 seconds Candidate X may enter
 *    `taking too long`."
 *
 * The fix is structural rather than a faster path. A complete week is selected DETERMINISTICALLY
 * FROM BUNDLED DATA, with no network call, no model, and no randomness — so it is available in
 * milliseconds and cannot fail for any reason that a deadline would help with. Slower ranking is
 * then allowed to run, and is allowed to do exactly one thing: replace a complete plan with another
 * complete plan. It can never replace one with a spinner.
 *
 * "Versioned curated library" in target-design-v2 is satisfied by the committed catalog itself: the
 * candidate pool is `ELIGIBLE_RECIPES`, which only contains recipes whose fit metadata a human has
 * accepted, and the selection over it is a pure function. The same catalog always yields the same
 * baseline.
 */

/**
 * How many candidates the search considers.
 *
 * The full combination space of 78 eligible recipes taken 3 at a time is ~76k, and each candidate
 * set has to be priced. Ranking first and searching a window keeps the work bounded and the result
 * deterministic. Declared here rather than buried, because a silent cap is how "we searched
 * everything" quietly stops being true.
 */
export const SEARCH_WINDOW = 14;

/** Soft time preference gets this much slack; a time the user actually stated does not. */
export const ACTIVE_MINUTES_TOLERANCE = 15;

export type NonViableReason =
  | 'no-eligible-recipes'
  | 'no-set-within-maximum'
  | 'no-variety-set'
  | 'no-storage-fit'
  | 'unsupported-yield';

export type NonViable = {
  ok: false;
  reason: NonViableReason;
  message: string;
  /** The cheapest complete set found, even though it was not eligible. Never null when one exists. */
  lowestKnownEstimate: WeekEstimate | null;
  /** One coherent change that would make a plan possible. */
  suggestion: string;
};

export type Baseline = {
  ok: true;
  week: Week;
  recipes: EligibleRecipe[];
  estimate: WeekEstimate;
  variety: VarietyResult;
  storage: StorageResult;
  /** Which catalog produced this. A late improvement for an older revision cannot commit. */
  revision: number;
};

export type BaselineResult = Baseline | NonViable;

// ------------------------------------------------------------------------------ candidate pool

/**
 * Recipes this task could use at all, before any set is considered.
 *
 * Every filter here is a HARD constraint — something the user said they cannot or will not do.
 * Preferences do not belong in this function; they belong in the ranking below. Mixing the two is
 * how a soft preference silently becomes a refusal.
 */
export function candidatesFor(task: TaskSummary, portionsPerCook: number): EligibleRecipe[] {
  const hardTimeLimit = task.activeMinutesPerCook.confidence === 'stated'
    ? task.activeMinutesPerCook.value
    : task.activeMinutesPerCook.value + ACTIVE_MINUTES_TOLERANCE;
  const excluded = new Set(task.excludedEquipment.value);

  return ELIGIBLE_RECIPES.filter((recipe) => {
    // The yield refusal. A recipe that cannot be cooked to exactly what this cook must produce is
    // simply not a candidate — it is never scaled up and the surplus hidden.
    if (!recipe.fit.supportedYields.includes(portionsPerCook)) return false;
    if (recipe.minutes > hardTimeLimit) return false;
    if (recipe.fit.criticalEquipment.some((item) => excluded.has(item))) return false;
    // A hard `not spicy` admits only a verified not-spicy path. `adjustable` is excluded: its
    // written default is not guaranteed to be the mild branch, and guessing is what R2-06 forbids.
    if (task.heat.value === 'not_spicy' && recipe.fit.heat !== 'not_spicy') return false;
    return true;
  });
}

/**
 * Deterministic ranking. No seed, no randomness, no session state.
 *
 * Cheap-and-quick first, because the default task carries a $70 target and a 30-minute preference,
 * and the id tie-break makes the order total. Two runs of the same catalog produce the same
 * baseline, which is what lets a test assert on it at all.
 */
function rankCandidates(candidates: EligibleRecipe[], task: TaskSummary): EligibleRecipe[] {
  const preferredMinutes = task.activeMinutesPerCook.value;
  return [...candidates].sort((a, b) => {
    const overA = Math.max(0, a.minutes - preferredMinutes);
    const overB = Math.max(0, b.minutes - preferredMinutes);
    if (overA !== overB) return overA - overB;
    if (a.ingredients.length !== b.ingredients.length) return a.ingredients.length - b.ingredients.length;
    return a.id.localeCompare(b.id);
  });
}

/** Every combination of `size` from `pool`, in index order, so the search is reproducible. */
function* combinations<T>(pool: T[], size: number): Generator<T[]> {
  const indices = Array.from({ length: size }, (_, index) => index);
  if (size > pool.length) return;
  while (true) {
    yield indices.map((index) => pool[index]);
    let position = size - 1;
    while (position >= 0 && indices[position] === pool.length - size + position) position -= 1;
    if (position < 0) return;
    indices[position] += 1;
    for (let next = position + 1; next < size; next += 1) indices[next] = indices[next - 1] + 1;
  }
}

// ------------------------------------------------------------------------------ the baseline

/**
 * Selects one complete, eligible week. Synchronous, pure, and bundled-data only.
 *
 * The order of checks is the order of the product's commitments: a set that cannot be laid out into
 * a valid week is rejected before it is priced, a set over the maximum never becomes a
 * recommendation (R2-02), and variety and storage failures block completeness rather than being
 * reported afterwards.
 */
export function reserveBaseline(task: TaskSummary, pantry: ResolvedPantry, revision = 0): BaselineResult {
  const cookCount = task.cookCount.value;
  const leftoversPerCook = task.leftoverDinners.value;
  const savedPerCook = Math.ceil(task.savedLaterPortions.value / Math.max(1, cookCount));
  // What the first cooks must produce. Cooks differ only when leftovers or saved portions do not
  // divide evenly, and buildWeek re-derives per cook — this is the pool filter, not the truth.
  const portionsPerCook = task.peopleFed.value * (1 + (leftoversPerCook > 0 ? 1 : 0)) + savedPerCook;

  const pool = candidatesFor(task, portionsPerCook);
  if (pool.length < cookCount) {
    return {
      ok: false,
      reason: pool.length === 0 ? 'no-eligible-recipes' : 'unsupported-yield',
      message: `Only ${pool.length} recipe(s) can be cooked to ${portionsPerCook} portions within your constraints; `
        + `${cookCount} are needed`,
      lowestKnownEstimate: null,
      suggestion: pool.length === 0
        ? 'Relax the heat, equipment, or active-time constraint, or ask for fewer people per dinner.'
        : `Ask for ${pool.length} ${pool.length === 1 ? 'cook' : 'cooks'} instead of ${cookCount}.`
    };
  }

  const ranked = rankCandidates(pool, task).slice(0, SEARCH_WINDOW);

  // Tracked so a refusal can still name the cheapest complete plan that exists. R2-02 requires the
  // boundary to show "the lowest known complete estimate", not just "nothing fits".
  let lowestComplete: WeekEstimate | null = null;
  let sawVarietyFailure = false;
  let sawStorageFailure = false;

  for (const recipes of combinations(ranked, cookCount)) {
    const week = buildWeek(task, recipes);
    if (!week || !isComplete(week, task)) continue;

    const estimate = estimateWeek(week, pantry);
    if (!lowestComplete || estimate.delivered.low < lowestComplete.delivered.low) lowestComplete = estimate;

    // R2-02. A set whose cheapest possible outcome already exceeds the maximum is not a candidate
    // for recommendation at any point — it does not get to be shown and then withdrawn at Basket.
    if (!isEligibleForMaximum(estimate.delivered, task.maxDelivered.value)) continue;

    const variety = checkVariety(recipes);
    if (!variety.passes) { sawVarietyFailure = true; continue; }

    const storage = checkCompactStorage(week, estimate.cart, task.compactColdStorage.value, task.peopleFed.value);
    if (!storage.passes) { sawStorageFailure = true; continue; }

    return { ok: true, week, recipes, estimate, variety, storage, revision };
  }

  // Nothing eligible. Name the binding constraint precisely rather than saying "no plan found" —
  // the difference between "your maximum is too low" and "these recipes are too alike" is the
  // difference between a user who can act and a user who is stuck.
  if (lowestComplete && !isEligibleForMaximum(lowestComplete.delivered, task.maxDelivered.value)) {
    const shortfall = Math.ceil(lowestComplete.delivered.low - task.maxDelivered.value);
    return {
      ok: false,
      reason: 'no-set-within-maximum',
      message: 'No dinner plan fits this maximum yet',
      lowestKnownEstimate: lowestComplete,
      suggestion: `The cheapest complete plan starts at $${lowestComplete.delivered.low.toFixed(2)} delivered. `
        + `Raise the maximum to $${task.maxDelivered.value + shortfall}, or ask for fewer dinners.`
    };
  }
  // Reported DEEPEST-FAILURE-FIRST, which is the reverse of the order the checks run in.
  //
  // The checks are ordered cheapest-first, so a set can be eliminated by variety and never reach
  // storage. That makes the last check a set actually reached the binding one: if some set got past
  // variety and died on storage, telling the user about a variety problem in a different set sends
  // them to change the wrong thing.
  if (sawStorageFailure) {
    return {
      ok: false,
      reason: 'no-storage-fit',
      message: 'No dinner plan fits compact cold storage yet',
      lowestKnownEstimate: lowestComplete,
      suggestion: 'Turn off compact cold storage, or ask for fewer saved portions.'
    };
  }
  if (sawVarietyFailure) {
    return {
      ok: false,
      reason: 'no-variety-set',
      message: 'No dinner plan fits this maximum with enough variety yet',
      lowestKnownEstimate: lowestComplete,
      suggestion: 'Allow one more cook, or raise the maximum so more distinct recipes come into range.'
    };
  }
  return {
    ok: false,
    reason: 'no-eligible-recipes',
    message: 'No complete dinner plan fits these constraints yet',
    lowestKnownEstimate: lowestComplete,
    suggestion: 'Relax the active-time, equipment, or heat constraint.'
  };
}

// ------------------------------------------------------------------------------ improvement

export type GenerationStatus = 'baseline' | 'improved' | 'improvement-failed';

export type Generated = {
  result: BaselineResult;
  status: GenerationStatus;
  /** Shown verbatim when improvement did not finish. Never replaces the plan. */
  notice: string | null;
};

/** How long improvement is allowed to run. Well inside the 60-second promise, and never load-bearing. */
export const IMPROVEMENT_BUDGET_MS = 8000;

/**
 * Produces the plan for a task, optionally letting a slower ranking try to better it.
 *
 * The contract this function exists to keep, from target-design-v2:
 *
 *   "By 60 seconds the complete baseline is visible even if improvement fails. The product may
 *    announce `Your complete week is ready; personalization could not finish` without replacing the
 *    result. A late response cannot overwrite a newer revision."
 *
 * So the baseline is reserved FIRST and unconditionally. `improve` is raced against a budget, and
 * three separate things are checked before its output is allowed to commit: it finished in time, it
 * produced a complete eligible plan of its own, and it is answering the revision that is still
 * current. Any of those failing leaves the baseline exactly as it was.
 */
export async function generate(
  task: TaskSummary,
  pantry: ResolvedPantry,
  options: {
    revision?: number;
    currentRevision?: () => number;
    improve?: (baseline: Baseline) => Promise<BaselineResult>;
    budgetMs?: number;
  } = {}
): Promise<Generated> {
  const revision = options.revision ?? 0;
  const baseline = reserveBaseline(task, pantry, revision);

  // A non-viable task is a boundary, not something improvement can rescue: the constraints
  // themselves rule out every complete plan, so there is nothing to improve on.
  if (!baseline.ok || !options.improve) {
    return { result: baseline, status: 'baseline', notice: null };
  }

  const budget = options.budgetMs ?? IMPROVEMENT_BUDGET_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolveDeadline) => {
    timer = setTimeout(() => resolveDeadline(null), budget);
  });

  try {
    const improved = await Promise.race([
      options.improve(baseline).catch(() => null),
      deadline
    ]);

    if (!improved || !improved.ok) {
      return {
        result: baseline,
        status: 'improvement-failed',
        notice: 'Your complete week is ready; personalization could not finish.'
      };
    }
    // The stale-response check. A user who edited the task while improvement was in flight has a
    // newer revision, and an answer to the old question must not overwrite it.
    const current = options.currentRevision?.() ?? revision;
    if (improved.revision !== current) {
      return {
        result: baseline,
        status: 'improvement-failed',
        notice: 'Your complete week is ready; personalization could not finish.'
      };
    }
    return { result: improved, status: 'improved', notice: null };
  } finally {
    clearTimeout(timer);
  }
}
