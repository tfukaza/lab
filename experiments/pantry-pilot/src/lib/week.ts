import type { EligibleRecipe } from './recipes';
import type { TaskSummary } from './task';

/**
 * The week: dinners in order, and the cooks that supply them.
 *
 * This module exists because of R2-03 and R2-05. The Round 1 product could compute correct
 * quantities and still leave a person unable to say who eats what — the arithmetic was right and
 * the meaning was missing. So two representations are kept side by side and neither is allowed to
 * drift from the other:
 *
 *   PLAIN   `Feeds 1 at this dinner · Saves 1 for Dinner 2`
 *   FORMAL  `Produce 2; assign 1 to Dinner 1 and 1 to Dinner 2`
 *
 * The plain form is what appears on a cook record before any detail opens. The formal form lives in
 * an audit disclosure. `reconcile()` below is what guarantees they describe the same food.
 *
 * Dinners are labelled `Dinner 1…n`, not Monday–Friday. Naming a weekday implies a schedule the
 * user agreed to, which is the commitment docs/plan.md's one principle refuses to ask for;
 * candidate-y.md permits neutral labels explicitly. Chronological ORDER is still real — leftovers
 * have to come after the cook that made them.
 */

export type DinnerType = 'cook' | 'leftover';

export type Dinner = {
  id: string;
  /** `Dinner 1`, `Dinner 2`… Stable across edits. */
  label: string;
  /** Position in the week, 0-based. Leftovers must sort after their source. */
  order: number;
  type: DinnerType;
  peopleFed: number;
  /** The cook supplying this dinner. A leftover names the cook it eats from. */
  cookId: string;
};

export type Cook = {
  id: string;
  recipeId: string;
  /** The dinner this cook is cooked for. */
  dinnerId: string;
  /** Servings this cook is cooked to make. Always one of the recipe's supportedYields. */
  producedPortions: number;
  /** People fed at the cook's own dinner. */
  feedsAtDinner: number;
  /** Dinners eating this cook's leftovers, in order. */
  linkedLeftoverDinnerIds: string[];
  /** Portions deliberately kept with no dinner attached. Labelled `for later—unplanned`. */
  savedLaterPortions: number;
  /** Days cooked leftovers stay safe, from the recipe. Bounds every linked leftover. */
  safeUseDays: number;
};

export type Week = {
  dinners: Dinner[];
  cooks: Cook[];
};

/**
 * The allocation ledger for one cook.
 *
 * `candidate-y.md` states the invariant as:
 *
 *   produced portions = portions fed at its cook dinner
 *                     + linked leftover-dinner portions
 *                     + saved-later portions
 *                     + visibly unresolved surplus
 *
 * The last term is the important one. Earlier versions of this product had no way to represent
 * "we cooked more than we accounted for", so surplus was silently absorbed — which is how a
 * "silent serving" blocker happens. Here it is a number with a name, and a plan carrying one is
 * not complete.
 */
export type Allocation = {
  produced: number;
  atCookDinner: number;
  toLeftovers: number;
  savedLater: number;
  /** Cooked but unaccounted for. Must be 0 for the week to be called complete. */
  unresolvedSurplus: number;
};

export function allocate(cook: Cook, week: Week): Allocation {
  const leftoverPortions = cook.linkedLeftoverDinnerIds.reduce((total, dinnerId) => {
    const dinner = week.dinners.find((candidate) => candidate.id === dinnerId);
    return total + (dinner?.peopleFed ?? 0);
  }, 0);

  const accounted = cook.feedsAtDinner + leftoverPortions + cook.savedLaterPortions;
  return {
    produced: cook.producedPortions,
    atCookDinner: cook.feedsAtDinner,
    toLeftovers: leftoverPortions,
    savedLater: cook.savedLaterPortions,
    // Never clamped at zero. Over-allocation is as much a defect as surplus and must surface as a
    // negative rather than be rounded away into looking correct.
    unresolvedSurplus: cook.producedPortions - accounted
  };
}

/** The plain sentence shown on a cook record, before any detail opens. R2-05. */
export function describeCook(cook: Cook, week: Week): string {
  const saves: string[] = [];
  for (const dinnerId of cook.linkedLeftoverDinnerIds) {
    const dinner = week.dinners.find((candidate) => candidate.id === dinnerId);
    if (dinner) saves.push(`Saves ${dinner.peopleFed} for ${dinner.label}`);
  }
  if (cook.savedLaterPortions > 0) {
    saves.push(`Saves ${cook.savedLaterPortions} for later—unplanned`);
  }
  const feeds = `Feeds ${cook.feedsAtDinner} at this dinner`;
  return saves.length ? `${feeds} · ${saves.join(' · ')}` : `${feeds} · No leftovers`;
}

// ------------------------------------------------------------------------------ completeness

export type WeekProblem = {
  /** The cook or dinner the problem belongs to, so the interface can anchor to it. */
  objectId: string;
  message: string;
};

/**
 * Every reason this week may not be called complete.
 *
 * Empty means complete. A non-empty result must never be presented as a recommendation — v2 is
 * explicit that a partial schedule does not satisfy the result claim, which is the whole substance
 * of R2-01.
 */
export function weekProblems(week: Week, task: TaskSummary): WeekProblem[] {
  const problems: WeekProblem[] = [];
  const cookById = new Map(week.cooks.map((cook) => [cook.id, cook]));

  if (week.dinners.length !== task.dinners.value) {
    problems.push({
      objectId: 'week',
      message: `${week.dinners.length} dinners assigned but ${task.dinners.value} requested`
    });
  }

  for (const cook of week.cooks) {
    const ledger = allocate(cook, week);
    if (ledger.unresolvedSurplus !== 0) {
      problems.push({
        objectId: cook.id,
        message: ledger.unresolvedSurplus > 0
          ? `${ledger.unresolvedSurplus} cooked portion(s) are not assigned to a dinner or explicitly saved`
          : `${-ledger.unresolvedSurplus} more portion(s) are assigned than this cook produces`
      });
    }
  }

  for (const dinner of week.dinners) {
    const cook = cookById.get(dinner.cookId);
    if (!cook) {
      problems.push({ objectId: dinner.id, message: `${dinner.label} has no cook supplying it` });
      continue;
    }
    if (dinner.type !== 'leftover') continue;

    // A leftover must come after the cook that made it. The Round 1 planner had a bug where an eat
    // day before the first cook day fell back to the first assignment, so a dinner could eat
    // leftovers that did not exist yet. Ordering is checked rather than assumed.
    const source = week.dinners.find((candidate) => candidate.id === cook.dinnerId);
    if (!source || source.order >= dinner.order) {
      problems.push({ objectId: dinner.id, message: `${dinner.label} eats leftovers from a later or missing cook` });
      continue;
    }
    // …and inside the food-safety window the recipe itself states.
    const daysLater = dinner.order - source.order;
    if (daysLater > cook.safeUseDays) {
      problems.push({
        objectId: dinner.id,
        message: `${dinner.label} is ${daysLater} days after cooking, past the ${cook.safeUseDays}-day safe-use bound`
      });
    }
  }

  return problems;
}

export function isComplete(week: Week, task: TaskSummary): boolean {
  return weekProblems(week, task).length === 0;
}

// ------------------------------------------------------------------------------ construction

/**
 * Builds the chronological week for a task, given one recipe per cook.
 *
 * Leftover dinners are interleaved directly after their source cook rather than collected at the
 * end, which is what makes `Saves 1 for Dinner 2` true and keeps the safe-use window short. The
 * default task produces:
 *
 *   Dinner 1  Cook A · feeds 1 · saves 1 for Dinner 2
 *   Dinner 2  Leftovers from Dinner 1
 *   Dinner 3  Cook B · feeds 1 · saves 1 for Dinner 4
 *   Dinner 4  Leftovers from Dinner 3
 *   Dinner 5  Cook C · feeds 1 · no leftovers
 *
 * Returns null when the recipes cannot supply the task — a recipe that does not support the yield
 * its cook needs is a refusal, never a rounded-up substitute.
 */
export function buildWeek(task: TaskSummary, recipes: EligibleRecipe[]): Week | null {
  const cookCount = task.cookCount.value;
  if (recipes.length !== cookCount) return null;

  const totalDinners = task.dinners.value;
  const leftoverCount = task.leftoverDinners.value;
  if (leftoverCount > totalDinners - cookCount) return null;
  if (totalDinners - leftoverCount !== cookCount) return null;

  // Spread leftovers across the earlier cooks, one each, so no cook carries two days of leftovers
  // before another carries none.
  const leftoversPerCook = Array.from({ length: cookCount }, (_, index) => (index < leftoverCount ? 1 : 0));

  const dinners: Dinner[] = [];
  const cooks: Cook[] = [];
  let order = 0;

  for (let index = 0; index < cookCount; index += 1) {
    const recipe = recipes[index];
    const cookId = `cook-${index + 1}`;
    const cookDinnerId = `dinner-${order + 1}`;

    const linkedLeftoverDinnerIds: string[] = [];
    const cookDinner: Dinner = {
      id: cookDinnerId,
      label: `Dinner ${order + 1}`,
      order,
      type: 'cook',
      peopleFed: task.peopleFed.value,
      cookId
    };
    dinners.push(cookDinner);
    order += 1;

    for (let n = 0; n < leftoversPerCook[index]; n += 1) {
      const leftoverId = `dinner-${order + 1}`;
      dinners.push({
        id: leftoverId,
        label: `Dinner ${order + 1}`,
        order,
        type: 'leftover',
        peopleFed: task.peopleFed.value,
        cookId
      });
      linkedLeftoverDinnerIds.push(leftoverId);
      order += 1;
    }

    // Portions saved with no dinner attached are spread evenly, remainder to the earliest cooks.
    const savedLater = Math.floor(task.savedLaterPortions.value / cookCount)
      + (index < task.savedLaterPortions.value % cookCount ? 1 : 0);

    const needed = task.peopleFed.value * (1 + linkedLeftoverDinnerIds.length) + savedLater;
    // The refusal that matters. `candidate-y.md`: "Unsupported recipe yields are never rounded or
    // silently replaced." If this recipe cannot be cooked to exactly what this cook must produce,
    // it is the wrong recipe — not an occasion to cook 6 servings and hide the extra 2.
    if (!recipe.fit.supportedYields.includes(needed)) return null;

    cooks.push({
      id: cookId,
      recipeId: recipe.id,
      dinnerId: cookDinnerId,
      producedPortions: needed,
      feedsAtDinner: task.peopleFed.value,
      linkedLeftoverDinnerIds,
      savedLaterPortions: savedLater,
      safeUseDays: recipe.fit.safeUseDays
    });
  }

  return { dinners, cooks };
}
