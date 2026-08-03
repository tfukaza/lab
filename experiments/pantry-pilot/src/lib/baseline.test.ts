import { describe, expect, it } from 'vitest';
import { resolvePantry } from './planner';
import { DEFAULT_TASK, stated, byDefault, type TaskSummary } from './task';
import { generate, reserveBaseline, candidatesFor, ACTIVE_MINUTES_TOLERANCE, type Baseline } from './baseline';
import { estimateWeek, maximumStatus } from './estimate';
import { allocate, describeCook, weekProblems } from './week';
import { checkVariety } from './variety';

/**
 * The two primary convergence gates, plus the invariants that make them mean anything.
 *
 * round-2-assessment.md withholds convergence on exactly two unresolved primary P1s — R2-01 and
 * R2-02 — and notes that Round 2 scored a SPECIFICATION, not a running product:
 *
 *   "They are evidence of stronger contract coverage, not evidence that an implementation now
 *    performs that way."
 *
 * These are that evidence.
 */

const EMPTY_PANTRY = resolvePantry([]);

function ok(result: ReturnType<typeof reserveBaseline>): Baseline {
  if (!result.ok) throw new Error(`expected a baseline, got: ${result.message}`);
  return result;
}

describe('R2-01 — a complete week is guaranteed, not attempted', () => {
  it('produces a complete default week with no network, model, or randomness', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    expect(baseline.week.dinners).toHaveLength(5);
    expect(baseline.week.cooks).toHaveLength(3);
    expect(baseline.week.dinners.filter((dinner) => dinner.type === 'leftover')).toHaveLength(2);
    expect(weekProblems(baseline.week, DEFAULT_TASK)).toEqual([]);
  });

  it('lands far inside the 60-second promise', () => {
    // The promise is 60 seconds. The point of a deterministic bundled baseline is that the real
    // figure is not close to it, so no plausible slowdown can put the guarantee at risk.
    const started = performance.now();
    ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('is deterministic — the same catalog yields the same week every time', () => {
    const first = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    const second = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    expect(second.recipes.map((recipe) => recipe.id)).toEqual(first.recipes.map((recipe) => recipe.id));
  });

  it('keeps the complete week when improvement never finishes', async () => {
    // The exact Round 2 failure: at 60 seconds the user got `taking too long` instead of a plan.
    const generated = await generate(DEFAULT_TASK, EMPTY_PANTRY, {
      improve: () => new Promise(() => {}), // never resolves
      budgetMs: 30
    });
    expect(generated.result.ok).toBe(true);
    expect(generated.status).toBe('improvement-failed');
    expect(generated.notice).toBe('Your complete week is ready; personalization could not finish.');
  });

  it('keeps the complete week when improvement throws', async () => {
    const generated = await generate(DEFAULT_TASK, EMPTY_PANTRY, {
      improve: () => Promise.reject(new Error('network down')),
      budgetMs: 500
    });
    expect(generated.result.ok).toBe(true);
    expect(generated.status).toBe('improvement-failed');
  });

  it('refuses a late improvement answering a superseded revision', async () => {
    // The user edited the task while a slower ranking was in flight. Its answer is to a question
    // nobody is asking any more, and committing it would silently undo their edit.
    const generated = await generate(DEFAULT_TASK, EMPTY_PANTRY, {
      revision: 1,
      currentRevision: () => 2,
      improve: async (baseline) => ({ ...baseline, revision: 1 }),
      budgetMs: 500
    });
    expect(generated.status).toBe('improvement-failed');
    expect(generated.result.ok).toBe(true);
  });

  it('commits an improvement that is complete, eligible, and current', async () => {
    const generated = await generate(DEFAULT_TASK, EMPTY_PANTRY, {
      improve: async (baseline) => baseline,
      budgetMs: 500
    });
    expect(generated.status).toBe('improved');
    expect(generated.notice).toBeNull();
  });
});

describe('R2-02 — a plan known to miss the maximum is never recommended', () => {
  it('never recommends a week whose cheapest outcome is above the maximum', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    expect(baseline.estimate.delivered.low).toBeLessThanOrEqual(DEFAULT_TASK.maxDelivered.value);
    expect(maximumStatus(baseline.estimate.delivered, DEFAULT_TASK.maxDelivered.value)).not.toBe('above');
  });

  it('returns a named nonviable state, not a plan, when every set is over the maximum', () => {
    // Force the failure: a maximum no complete plan can meet.
    const impossible: TaskSummary = { ...DEFAULT_TASK, maxDelivered: stated(5, 'no more than $5') };
    const result = reserveBaseline(impossible, EMPTY_PANTRY);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('no-set-within-maximum');
    expect(result.message).toBe('No dinner plan fits this maximum yet');
    // Not just a refusal — the two things the user needs in order to act.
    expect(result.lowestKnownEstimate).not.toBeNull();
    expect(result.suggestion).toMatch(/Raise the maximum to \$\d+/);
  });

  it('reports the lowest known complete estimate rather than nothing', () => {
    const impossible: TaskSummary = { ...DEFAULT_TASK, maxDelivered: stated(5, 'no more than $5') };
    const result = reserveBaseline(impossible, EMPTY_PANTRY);
    if (result.ok) throw new Error('expected a boundary');
    expect(result.lowestKnownEstimate!.delivered.low).toBeGreaterThan(5);
  });

  it('allows a range that merely overlaps the maximum, labelled as such', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    const tight = baseline.estimate.delivered.low + 0.01;
    expect(maximumStatus(baseline.estimate.delivered, tight)).toBe('may-exceed');
  });
});

describe('R2-03 and R2-05 — who eats what, in plain words', () => {
  it('accounts for every cooked portion, with no silent surplus', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    for (const cook of baseline.week.cooks) {
      const ledger = allocate(cook, baseline.week);
      expect(ledger.unresolvedSurplus, `cook ${cook.id}`).toBe(0);
      expect(ledger.produced).toBe(ledger.atCookDinner + ledger.toLeftovers + ledger.savedLater);
    }
  });

  it('says feeds and saves before any detail opens', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    const [first] = baseline.week.cooks;
    expect(describeCook(first, baseline.week)).toBe('Feeds 1 at this dinner · Saves 1 for Dinner 2');
    const last = baseline.week.cooks[baseline.week.cooks.length - 1];
    expect(describeCook(last, baseline.week)).toBe('Feeds 1 at this dinner · No leftovers');
  });

  it('handles "two dinners for one, make two servings each, save one after each for later"', () => {
    // The exact quick-order fixture from the round-2 decision log (R2-03).
    const task: TaskSummary = {
      ...DEFAULT_TASK,
      raw: 'two dinners for one; make two servings each and save one after each dinner for later',
      dinners: stated(2, 'two dinners'),
      peopleFed: stated(1, 'for one'),
      cookCount: stated(2, 'make two servings each'),
      leftoverDinners: stated(0, 'save one after each dinner for later'),
      savedLaterPortions: stated(2, 'save one after each dinner for later'),
      maxDelivered: stated(45, '$45 maximum')
    };
    const baseline = ok(reserveBaseline(task, EMPTY_PANTRY));

    expect(baseline.week.cooks).toHaveLength(2);
    for (const cook of baseline.week.cooks) {
      expect(describeCook(cook, baseline.week)).toBe('Feeds 1 at this dinner · Saves 1 for later—unplanned');
      expect(allocate(cook, baseline.week).unresolvedSurplus).toBe(0);
    }
    // A saved portion is never scheduled as lunch — there are exactly two dinners and no more.
    expect(baseline.week.dinners).toHaveLength(2);
  });

  it('never links a leftover past the recipe safe-use bound', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    for (const cook of baseline.week.cooks) {
      const source = baseline.week.dinners.find((dinner) => dinner.id === cook.dinnerId)!;
      for (const leftoverId of cook.linkedLeftoverDinnerIds) {
        const leftover = baseline.week.dinners.find((dinner) => dinner.id === leftoverId)!;
        expect(leftover.order).toBeGreaterThan(source.order);
        expect(leftover.order - source.order).toBeLessThanOrEqual(cook.safeUseDays);
      }
    }
  });
});

describe('R2-13 — three titles are not three dinners', () => {
  it('passes the recommended set and says what it varies on', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    expect(baseline.variety.passes).toBe(true);
    expect(baseline.variety.summary).toMatch(/^Variety check: 3 cooks differ across /);
  });

  it('rejects a set whose recipes share three signature dimensions', () => {
    const signature = { base: 'rice', format: 'bowl', flavor: 'soy-ginger', method: 'stir-fry' };
    const near = (id: string, method: string) => ({
      id,
      name: `Dish ${id}`,
      fit: { varietySignature: { ...signature, method } }
    }) as never;

    // Three different titles, three different cooking methods — and nothing else different.
    const result = checkVariety([near('a', 'stir-fry'), near('b', 'fry'), near('c', 'steam')]);
    expect(result.passes).toBe(false);
    expect(result.overlaps.length).toBeGreaterThan(0);
    expect(result.summary).toMatch(/share base, format, and flavor/);
  });

  it('does not check a set too small to have a variety problem', () => {
    const baseline = ok(reserveBaseline({ ...DEFAULT_TASK, dinners: stated(2, 'two dinners'), cookCount: stated(1, 'cook once'), leftoverDinners: stated(1, 'one leftover') }, EMPTY_PANTRY));
    expect(baseline.variety.checked).toBe(false);
    expect(baseline.variety.passes).toBe(true);
  });
});

describe('hard constraints are refusals, not preferences', () => {
  it('admits only verified not-spicy recipes under a hard not-spicy constraint', () => {
    const task: TaskSummary = { ...DEFAULT_TASK, heat: stated('not_spicy', 'not spicy') };
    const baseline = ok(reserveBaseline(task, EMPTY_PANTRY));
    for (const recipe of baseline.recipes) expect(recipe.fit.heat).toBe('not_spicy');
  });

  it('never selects a recipe needing equipment the user excluded', () => {
    const task: TaskSummary = { ...DEFAULT_TASK, excludedEquipment: stated(['oven'], 'no oven') };
    const baseline = ok(reserveBaseline(task, EMPTY_PANTRY));
    for (const recipe of baseline.recipes) expect(recipe.fit.criticalEquipment).not.toContain('oven');
  });

  it('treats a time the user stated as hard', () => {
    const task: TaskSummary = { ...DEFAULT_TASK, activeMinutesPerCook: stated(20, 'under 20 minutes') };
    const baseline = ok(reserveBaseline(task, EMPTY_PANTRY));
    for (const recipe of baseline.recipes) expect(recipe.minutes).toBeLessThanOrEqual(20);
  });

  it('treats an unstated time as a preference with slack, not a hidden refusal', () => {
    // If "about 30" silently meant "at most 30", the phrase would be a lie and the candidate pool
    // would shrink for a limit the user never set. Asserted as the difference between the two
    // confidences rather than against a wall-clock figure, because the committed catalog happens to
    // top out at 30 minutes — an assertion about recipe minutes would pass for the wrong reason.
    const soft = candidatesFor({ ...DEFAULT_TASK, activeMinutesPerCook: byDefault(15) }, 2);
    const hard = candidatesFor({ ...DEFAULT_TASK, activeMinutesPerCook: stated(15, 'under 15 minutes') }, 2);

    expect(hard.every((recipe) => recipe.minutes <= 15)).toBe(true);
    expect(soft.every((recipe) => recipe.minutes <= 15 + ACTIVE_MINUTES_TOLERANCE)).toBe(true);
    expect(soft.length).toBeGreaterThan(hard.length);
  });

  it('never cooks a recipe to a yield it does not support', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    for (const cook of baseline.week.cooks) {
      const recipe = baseline.recipes.find((candidate) => candidate.id === cook.recipeId)!;
      expect(recipe.fit.supportedYields).toContain(cook.producedPortions);
    }
  });
});

describe('the estimate is a range, and the range is used', () => {
  it('never collapses an estimate to a single false-precision number', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    expect(baseline.estimate.delivered.high).toBeGreaterThan(baseline.estimate.delivered.low);
  });

  it('prices the pantry in — claiming food at home lowers the estimate', () => {
    const baseline = ok(reserveBaseline(DEFAULT_TASK, EMPTY_PANTRY));
    const owned = baseline.estimate.cart.items.slice(0, 3).map((item, index) => ({
      id: `p${index}`,
      canonical: item.canonical,
      quantity: 999,
      unit: 'oz' as const,
      expiresInDays: 30
    }));
    const stocked = estimateWeek(baseline.week, resolvePantry(owned));
    expect(stocked.delivered.low).toBeLessThan(baseline.estimate.delivered.low);
  });
});
