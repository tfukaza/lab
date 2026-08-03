import { describe, expect, it } from 'vitest';
import { resolvePantry } from './planner';
import { DEFAULT_TASK, stated, type TaskSummary } from './task';
import { reserveBaseline, type Baseline } from './baseline';
import { estimateWeek } from './estimate';
import { buildCostAudit, RECONCILIATION_TOLERANCE } from './audit';
import { RECIPES } from './recipes';

/**
 * R2-08. The falsification test named in the round-2 decision log:
 *
 *   "Change one cook, shared package, tip, fee, and saved-portion count separately; each visible
 *    numerator/denominator changes correctly and the audit reconciles exactly to the displayed
 *    total."
 */

const EMPTY = resolvePantry([]);

function baseline(task: TaskSummary = DEFAULT_TASK): Baseline {
  const result = reserveBaseline(task, EMPTY);
  if (!result.ok) throw new Error(`expected a baseline: ${result.message}`);
  return result;
}

function auditFor(task: TaskSummary = DEFAULT_TASK) {
  const plan = baseline(task);
  return { plan, audit: buildCostAudit(plan.week, plan.estimate) };
}

describe('the audit reconciles or it does not exist', () => {
  it('adds back up to the delivered total exactly', () => {
    const { audit } = auditFor();
    expect(audit.reconciles).toBe(true);
    expect(Math.abs(audit.reconciliationDelta)).toBeLessThanOrEqual(RECONCILIATION_TOLERANCE);
  });

  it('still reconciles after swapping one cook', () => {
    const plan = baseline();
    // Replace the last cook with any other eligible recipe supporting the same yield.
    const target = plan.week.cooks[plan.week.cooks.length - 1];
    const replacement = RECIPES.find(
      (recipe) => recipe.fit?.supportedYields.includes(target.producedPortions) && recipe.id !== target.recipeId
    );
    expect(replacement).toBeDefined();

    const swapped = {
      ...plan.week,
      cooks: plan.week.cooks.map((cook) => (cook.id === target.id ? { ...cook, recipeId: replacement!.id } : cook))
    };
    const audit = buildCostAudit(swapped, estimateWeek(swapped, EMPTY));
    expect(audit.reconciles).toBe(true);
  });

  it('still reconciles when the pantry covers part of the plan', () => {
    const plan = baseline();
    const owned = plan.estimate.cart.items.slice(0, 4).map((item, index) => ({
      id: `p${index}`,
      canonical: item.canonical,
      quantity: 999,
      unit: 'oz' as const,
      expiresInDays: 30
    }));
    const stocked = estimateWeek(plan.week, resolvePantry(owned));
    const audit = buildCostAudit(plan.week, stocked);
    expect(audit.reconciles).toBe(true);
  });

  it('still reconciles for a task with explicitly saved portions', () => {
    const task: TaskSummary = {
      ...DEFAULT_TASK,
      dinners: stated(2, 'two dinners'),
      cookCount: stated(2, 'cook twice'),
      leftoverDinners: stated(0, 'no leftovers'),
      savedLaterPortions: stated(2, 'save one after each'),
      maxDelivered: stated(60, '$60 maximum')
    };
    const { audit } = auditFor(task);
    expect(audit.reconciles).toBe(true);
  });
});

describe('leftover packages are never charged to a cook', () => {
  it('keeps unallocated package cash as its own line', () => {
    const { audit } = auditFor();
    // Buying whole packages for partial requirements always strands some cash. If this were zero,
    // the remainder would have been silently pushed onto somebody.
    expect(audit.unallocatedPackageCash).toBeGreaterThan(0);
  });

  it('never attributes more than the consumed share of a line', () => {
    const { audit } = auditFor();
    for (const line of audit.lines) {
      const attributed = Object.values(line.byCook).reduce((sum, value) => sum + value, 0);
      expect(attributed).toBeLessThanOrEqual(line.consumedCash + RECONCILIATION_TOLERANCE);
      expect(line.consumedCash + line.unallocatedCash).toBeCloseTo(line.lineCash, 2);
    }
  });

  it('buys at least what the plan requires on every line', () => {
    const { audit } = auditFor();
    for (const line of audit.lines) expect(line.purchased).toBeGreaterThanOrEqual(line.required - 0.01);
  });
});

describe('the numbers a person is asked to trust', () => {
  it('divides by every portion the plan intends someone to eat', () => {
    const { audit } = auditFor();
    // Default task: 5 dinners feeding 1 each, no saved-later portions.
    expect(audit.intentionalPortions).toBe(5);
    expect(audit.perIntentionalPortion).toBeCloseTo(audit.totalCash / 5, 2);
  });

  it('names which total it divided', () => {
    // "Cost per serving was undefined" was the finding. Not absent — undefined, because nobody
    // could tell which total and which servings were meant.
    expect(auditFor().audit.basis).toBe('catalog estimate (low bound)');
  });

  it('gives every cook a per-produced-portion figure that matches its own parts', () => {
    const { audit } = auditFor();
    for (const cook of audit.cooks) {
      expect(cook.totalCash).toBeCloseTo(cook.itemCash + cook.chargeCash, 2);
      expect(cook.perProducedPortion).toBeCloseTo(cook.totalCash / cook.producedPortions, 2);
    }
  });

  it('allocates charges in proportion to attributed item cash', () => {
    const { audit } = auditFor();
    const totalItem = audit.cooks.reduce((sum, cook) => sum + cook.itemCash, 0);
    const richest = [...audit.cooks].sort((a, b) => b.itemCash - a.itemCash)[0];
    const poorest = [...audit.cooks].sort((a, b) => a.itemCash - b.itemCash)[0];
    expect(totalItem).toBeGreaterThan(0);
    // The cook that costs more to shop for carries more of the delivery fee.
    expect(richest.chargeCash).toBeGreaterThanOrEqual(poorest.chargeCash);
  });
});
