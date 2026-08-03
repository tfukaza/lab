import { RECIPES, type EligibleRecipe } from './recipes';
import { costDemand, type Cart, type ResolvedPantry } from './planner';
import type { Week } from './week';

/**
 * What a week is estimated to cost, delivered — as a RANGE.
 *
 * A single number was one of the two things that sank primary price trust in Round 2. Every package
 * price in this catalog is a category default, not an observed local price (all 613 of them carry
 * `confidence: 'estimate'`), so quoting `$63.41` implies a precision the data does not have.
 *
 * The band below is a STATED ASSUMPTION, not a measurement. It exists so the product cannot claim
 * accuracy it lacks, and it collapses to nothing as real prices arrive: once dd-cli supplies
 * observed or live prices, the spread for those lines goes to zero and the range narrows on its own
 * without this module changing.
 *
 * The estimate is also, always, distinct from a quote. `candidate-y.md` keeps
 * `catalog estimate → fresh quote → cart → provider-confirmed order` as four different kinds of
 * truth, and nothing here may be displayed as a price DoorDash has agreed to.
 */

/** How far a price of each confidence tier may be out, either way. */
export const PRICE_SPREAD = {
  /** A category default. Wide, because it is a guess about a shelf nobody has looked at. */
  estimate: 0.15,
  /** Seen at this store recently. Narrow: real prices still move week to week. */
  observed: 0.05,
  /** From the live provider. The estimate basis IS the quote basis, so no spread. */
  dd: 0
} as const;

export type Money = { low: number; high: number };

const round = (value: number) => Math.round(value * 100) / 100;

export function money(low: number, high: number): Money {
  return { low: round(low), high: round(high) };
}

/** Fee model. Prototype figures, and labelled as such everywhere they surface. */
export const FEES = {
  freeDeliveryThreshold: 35,
  deliveryFee: 3.99,
  bagFee: 0.3,
  tipRate: 0.18,
  tipCap: 10
} as const;

/**
 * Ingredient demand for a whole week.
 *
 * Scales each recipe by `producedPortions / baseServings`. That ratio is only ever a clean multiple
 * or half, because `producedPortions` is drawn from the recipe's own `supportedYields`, which the
 * import pipeline derives rather than infers. This is not the continuous scaling that once ordered
 * 1.5 lemons: fractional ingredient quantities are fine and honest here, because purchasing rounds
 * up to whole packages downstream and reports the carryover.
 */
export function weekDemand(week: Week): Map<string, number> {
  const byId = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));
  const demand = new Map<string, number>();

  for (const cook of week.cooks) {
    const recipe = byId.get(cook.recipeId);
    if (!recipe) continue;
    const scale = cook.producedPortions / recipe.baseServings;
    for (const ingredient of recipe.ingredients) {
      if (ingredient.optional) continue;
      demand.set(ingredient.canonical, (demand.get(ingredient.canonical) ?? 0) + ingredient.amount * scale);
    }
  }
  return demand;
}

export type WeekEstimate = {
  cart: Cart;
  /** Groceries only. */
  subtotal: Money;
  deliveryFee: Money;
  bagFee: number;
  tip: Money;
  /** Everything, which is the only figure a maximum is ever compared against. */
  delivered: Money;
};

/**
 * Prices a week end to end.
 *
 * Fees are computed at each END of the subtotal range rather than from its midpoint, because the
 * free-delivery threshold is a step function: a subtotal range that straddles $35 genuinely means
 * "you may or may not pay $3.99 for delivery", and averaging that away would understate the high
 * bound of the very thing the maximum is checked against.
 */
export function estimateWeek(week: Week, pantry: ResolvedPantry): WeekEstimate {
  const cart = costDemand(weekDemand(week), pantry);
  const spread = PRICE_SPREAD.estimate;
  const subtotal = money(cart.cash * (1 - spread), cart.cash * (1 + spread));

  const deliveryAt = (amount: number) => (amount >= FEES.freeDeliveryThreshold ? 0 : FEES.deliveryFee);
  // Low subtotal implies the HIGHER delivery fee (less likely to clear the threshold), so the
  // bounds cross over. Naming them by which subtotal produced them keeps that visible.
  const deliveryFee = money(deliveryAt(subtotal.high), deliveryAt(subtotal.low));

  const tipAt = (amount: number) => Math.min(FEES.tipCap, amount * FEES.tipRate);
  const tip = money(tipAt(subtotal.low), tipAt(subtotal.high));

  const delivered = money(
    subtotal.low + deliveryFee.low + FEES.bagFee + tip.low,
    subtotal.high + deliveryFee.high + FEES.bagFee + tip.high
  );

  return { cart, subtotal, deliveryFee, bagFee: FEES.bagFee, tip, delivered };
}

// -------------------------------------------------------------------- R2-02: maximum eligibility

/**
 * Where an estimate sits against the active maximum.
 *
 * `candidate-y.md` states the rule for range `[low, high]` and maximum `M`:
 *
 *   low  >  M   ineligible — never recommended
 *   low <= M < high   `May exceed your maximum`, never order-ready
 *   high <= M   `Estimated within maximum`
 */
export type MaximumStatus = 'within' | 'may-exceed' | 'above';

export function maximumStatus(delivered: Money, maxDelivered: number): MaximumStatus {
  if (delivered.low > maxDelivered) return 'above';
  if (delivered.high > maxDelivered) return 'may-exceed';
  return 'within';
}

/**
 * R2-02, stated as a single predicate.
 *
 * The Round 2 finding was that a proposal already known to blow the ceiling could still be
 * recommended, and the user only discovered it at the basket. This is the gate that makes that
 * unrepresentable: a set whose CHEAPEST possible outcome is over the maximum cannot become a
 * recommendation at all.
 *
 * Note what it deliberately does not do. A range that merely overlaps the maximum stays eligible,
 * because refusing those would reject most honest plans on the strength of an assumed price band.
 * It is shown as `May exceed your maximum` and is never called order-ready.
 */
export function isEligibleForMaximum(delivered: Money, maxDelivered: number): boolean {
  return maximumStatus(delivered, maxDelivered) !== 'above';
}

export function describeMaximumStatus(status: MaximumStatus, maxDelivered: number): string {
  switch (status) {
    case 'within': return 'Estimated within maximum';
    case 'may-exceed': return 'May exceed your maximum';
    case 'above': return `Above your $${maxDelivered} maximum`;
  }
}

/** `$61.20–$74.80`, or `$61.20` when the bounds have collapsed onto a real price. */
export function formatMoney({ low, high }: Money): string {
  const format = (value: number) => `$${value.toFixed(2)}`;
  return low === high ? format(low) : `${format(low)}–${format(high)}`;
}

/** Convenience for a set of recipes that has not been laid out into a week yet. */
export function estimateRecipes(recipes: EligibleRecipe[], portions: number[], pantry: ResolvedPantry): WeekEstimate {
  const week: Week = {
    dinners: [],
    cooks: recipes.map((recipe, index) => ({
      id: `probe-${index}`,
      recipeId: recipe.id,
      dinnerId: `probe-dinner-${index}`,
      producedPortions: portions[index],
      feedsAtDinner: portions[index],
      linkedLeftoverDinnerIds: [],
      savedLaterPortions: 0,
      safeUseDays: recipe.fit.safeUseDays
    }))
  };
  return estimateWeek(week, pantry);
}
