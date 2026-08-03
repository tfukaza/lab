import { RECIPES } from './recipes';
import type { Cart } from './planner';
import { allocate, type Week } from './week';
import type { WeekEstimate } from './estimate';

/**
 * R2-08 — the cost audit.
 *
 * The meticulous profile's finding was that "auditable cost per serving is undefined". Not missing
 * — UNDEFINED. Anyone can divide a total by a number of servings; the question that had no answer
 * was WHICH total and WHICH servings, and whether the parts add back up.
 *
 * So the two rules that make this an audit rather than a statistic:
 *
 *   EVERY NUMERATOR AND DENOMINATOR IS VISIBLE. A figure whose inputs are hidden cannot be checked,
 *   and an unc heckable figure is decoration.
 *
 *   IT RECONCILES EXACTLY, OR IT IS AN ERROR. `candidate-y.md`: "A nonzero reconciliation delta is
 *   an error and blocks a current audit state." Not a rounding note, not a footnote — the audit
 *   refuses to present itself.
 *
 * The subtle part is leftover packages. You buy a whole bag of rice and use a third of it. Charging
 * the cook for the whole bag overstates what the meal cost; charging it for a third leaves cash
 * unaccounted for. Both are wrong, so the remainder gets its own line — UNALLOCATED PACKAGE CASH —
 * and is never silently pushed onto a cook.
 */

const round = (value: number) => Math.round(value * 100) / 100;

/** Below this, a reconciliation difference is display rounding rather than a real error. */
export const RECONCILIATION_TOLERANCE = 0.005;

export type LineAllocation = {
  canonical: string;
  name: string;
  /** What was actually paid for the packages bought. */
  lineCash: number;
  /** Quantity the plan requires. */
  required: number;
  /** Quantity purchased — always at least `required`, usually more. */
  purchased: number;
  /** `lineCash × required / purchased`. The share of the package this plan actually eats. */
  consumedCash: number;
  /** `lineCash − consumedCash`. Real money, attributed to nobody. */
  unallocatedCash: number;
  /** cook id -> the cash attributed to that cook from this line. */
  byCook: Record<string, number>;
};

export type CookAudit = {
  cookId: string;
  label: string;
  recipeName: string;
  producedPortions: number;
  /** Groceries attributed to this cook. */
  itemCash: number;
  /** This cook's share of delivery, service, bag and tip. */
  chargeCash: number;
  totalCash: number;
  /** `totalCash ÷ producedPortions`. */
  perProducedPortion: number;
};

export type CostAudit = {
  /** Every portion the plan intends someone to eat: dinner-assigned plus explicitly saved. */
  intentionalPortions: number;
  /** The cash basis being divided. Named so the user knows WHICH total. */
  basis: 'catalog estimate (low bound)' | 'fresh quote';
  totalCash: number;
  perIntentionalPortion: number;
  lines: LineAllocation[];
  cooks: CookAudit[];
  unallocatedPackageCash: number;
  allocatedCharges: number;
  /** Must be zero at display precision, or the audit is not shown. */
  reconciliationDelta: number;
  reconciles: boolean;
};

/**
 * Builds the audit for a week.
 *
 * Uses the LOW bound of the estimate as its basis, and says so. Auditing a range would mean every
 * figure below became a range too, which makes the reconciliation check meaningless — you cannot
 * tell whether a low-bound part belongs to a high-bound whole. One bound, named explicitly, is
 * checkable; a blur is not.
 */
export function buildCostAudit(week: Week, estimate: WeekEstimate): CostAudit {
  const byId = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));
  const cart: Cart = estimate.cart;

  // --- what each cook requires of each ingredient --------------------------------------------
  const requiredByLine = new Map<string, number>();
  const requiredByCookLine = new Map<string, Map<string, number>>();

  for (const cook of week.cooks) {
    const recipe = byId.get(cook.recipeId);
    if (!recipe) continue;
    const scale = cook.producedPortions / recipe.baseServings;
    const perCook = new Map<string, number>();
    for (const ingredient of recipe.ingredients) {
      if (ingredient.optional) continue;
      const amount = ingredient.amount * scale;
      perCook.set(ingredient.canonical, (perCook.get(ingredient.canonical) ?? 0) + amount);
      requiredByLine.set(ingredient.canonical, (requiredByLine.get(ingredient.canonical) ?? 0) + amount);
    }
    requiredByCookLine.set(cook.id, perCook);
  }

  /*
   * Every component is stated at the SAME bound as the total being audited.
   *
   * The catalog's list price for a line is `item.cash`, but the delivered figure being reconciled
   * against is the LOW bound of the estimate range — which is `cart.cash × (1 − spread)`. Mixing
   * the two makes the audit fail to reconcile by exactly the spread, which is not a rounding error
   * and is not the user's problem to interpret. One bound, applied consistently, all the way down.
   */
  const boundFactor = cart.cash > 0 ? estimate.subtotal.low / cart.cash : 1;

  /*
   * Line cash, with the residue absorbed by the last line.
   *
   * Rounding each line independently and then summing gives a total that misses the displayed
   * subtotal by a cent or two — 20 lines of sub-cent drift. That is invisible on any single line
   * and fatal to a reconciliation check, which is exactly the kind of error an audit exists to
   * make impossible. The last line carries whatever is left so the column adds up to the figure
   * actually on screen.
   */
  const lineCashById = new Map<string, number>();
  let allocatedSoFar = 0;
  cart.items.forEach((item, index) => {
    const isLast = index === cart.items.length - 1;
    const value = isLast ? round(estimate.subtotal.low - allocatedSoFar) : round(item.cash * boundFactor);
    allocatedSoFar = round(allocatedSoFar + value);
    lineCashById.set(item.canonical, value);
  });

  // --- line allocation -------------------------------------------------------------------------
  const lines: LineAllocation[] = [];
  const itemCashByCook = new Map<string, number>();
  let unallocatedPackageCash = 0;

  for (const item of cart.items) {
    const required = requiredByLine.get(item.canonical) ?? 0;
    /*
     * The ratio is over what was BOUGHT, not what the recipes need.
     *
     * When the pantry already covers part of a line, only the shortfall is purchased — so charging
     * the plan against the full recipe requirement bills the user for food they already owned, and
     * the audit then fails to reconcile by exactly that amount.
     */
    const purchased = round(item.missing + item.leftover);
    const ratio = purchased > 0 ? Math.min(item.missing / purchased, 1) : 0;
    const lineCash = lineCashById.get(item.canonical) ?? round(item.cash * boundFactor);
    const consumedCash = round(lineCash * ratio);
    const unallocated = round(lineCash - consumedCash);

    const byCook: Record<string, number> = {};
    /*
     * Attributed by each cook's share of the total REQUIREMENT, because the pantry is a shared pool
     * — no cook has a better claim on the free portion than any other. The shares are summed and
     * the last one absorbs the rounding residue, so the per-line total is exact rather than
     * approximately right; without that, twenty lines of half-cent drift become a visible
     * reconciliation failure.
     */
    const contributors = week.cooks
      .map((cook) => ({ cook, need: requiredByCookLine.get(cook.id)?.get(item.canonical) ?? 0 }))
      .filter((entry) => entry.need > 0);

    let assigned = 0;
    contributors.forEach((entry, index) => {
      const isLast = index === contributors.length - 1;
      const share = isLast
        ? round(consumedCash - assigned)
        : round(consumedCash * (entry.need / required));
      assigned = round(assigned + share);
      byCook[entry.cook.id] = share;
      itemCashByCook.set(entry.cook.id, (itemCashByCook.get(entry.cook.id) ?? 0) + share);
    });

    unallocatedPackageCash += unallocated;
    lines.push({
      canonical: item.canonical,
      name: item.name,
      lineCash,
      required: round(required),
      purchased: round(purchased),
      consumedCash,
      unallocatedCash: unallocated,
      byCook
    });
  }
  unallocatedPackageCash = round(unallocatedPackageCash);

  // --- order-level charges ---------------------------------------------------------------------
  const charges = round(
    estimate.deliveryFee.low + estimate.bagFee + estimate.tip.low
  );

  const totalItemCash = round([...itemCashByCook.values()].reduce((sum, value) => sum + value, 0));

  const intentionalPortions = week.cooks.reduce((sum, cook) => {
    const ledger = allocate(cook, week);
    return sum + ledger.atCookDinner + ledger.toLeftovers + ledger.savedLater;
  }, 0);

  // --- per cook --------------------------------------------------------------------------------
  /*
   * Charges follow attributed item cash, with the last cook absorbing the residue for the same
   * reason the lines do: the parts have to sum to the charge actually displayed.
   *
   * The stated fallback matters too. When nothing is attributed — an entirely pantry-covered plan —
   * dividing by zero would produce NaN, so the convention switches to an even split per cook and
   * the audit says which rule it used rather than quietly presenting a different arithmetic.
   */
  let chargesAssigned = 0;
  const cooks: CookAudit[] = week.cooks.map((cook, index) => {
    const recipe = byId.get(cook.recipeId);
    const dinner = week.dinners.find((candidate) => candidate.id === cook.dinnerId);
    const itemCash = round(itemCashByCook.get(cook.id) ?? 0);
    const isLast = index === week.cooks.length - 1;

    const chargeCash = isLast
      ? round(charges - chargesAssigned)
      : totalItemCash > 0
        ? round(charges * (itemCash / totalItemCash))
        : round(charges / Math.max(1, week.cooks.length));
    chargesAssigned = round(chargesAssigned + chargeCash);

    const totalCash = round(itemCash + chargeCash);
    return {
      cookId: cook.id,
      label: dinner?.label ?? cook.id,
      recipeName: recipe?.name ?? cook.recipeId,
      producedPortions: cook.producedPortions,
      itemCash,
      chargeCash,
      totalCash,
      perProducedPortion: round(totalCash / Math.max(1, cook.producedPortions))
    };
  });

  const allocatedCharges = round(cooks.reduce((sum, cook) => sum + cook.chargeCash, 0));
  const totalCash = estimate.delivered.low;

  /*
   * The reconciliation.
   *
   *   sum of cook item cash + unallocated package cash + allocated charges = delivered total
   *
   * Anything else means money was invented or lost somewhere above, and the audit must not be
   * displayed as current.
   */
  const reconstructed = round(totalItemCash + unallocatedPackageCash + allocatedCharges);
  const reconciliationDelta = round(reconstructed - totalCash);

  return {
    intentionalPortions,
    basis: 'catalog estimate (low bound)',
    totalCash,
    perIntentionalPortion: round(totalCash / Math.max(1, intentionalPortions)),
    lines,
    cooks,
    unallocatedPackageCash,
    allocatedCharges,
    reconciliationDelta,
    reconciles: Math.abs(reconciliationDelta) <= RECONCILIATION_TOLERANCE
  };
}
