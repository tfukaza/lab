import type { FulfillmentStatus } from './session';

/**
 * The quote and fulfillment lifecycle — the part of the product that can most easily lie.
 *
 * Everything here exists to keep four different things from being confused with each other:
 *
 *   ESTIMATE   what the catalog says groceries roughly cost. Nobody has been asked.
 *   QUOTE      what DoorDash says, right now, for this exact basket.
 *   CART       a basket sitting in DoorDash. Nothing has been bought.
 *   ORDER      DoorDash has confirmed a purchase. Only DoorDash can say this.
 *
 * candidate-y.md's completion states put it plainly: "A proposal, estimate, partial quote,
 * simulation, cart attempt, handoff click, redirect, timeout, or unknown status is never an order."
 */

export type QuoteState =
  | 'resolving'
  | 'partial'
  | 'failed'
  | 'fresh'
  | 'stale'
  | 'changed';

export type QuoteLine = {
  canonical: string;
  ingredientName: string;
  /** The actual store product. Absent means the line is unresolved and blocks the cart. */
  productName: string | null;
  sku: string | null;
  packageLabel: string;
  count: number;
  /** Whether the purchased quantity covers what the plan needs. */
  covers: boolean;
  availability: 'available' | 'unavailable' | 'replacement-applied' | 'approval-required' | 'no-substitute' | 'unresolved';
  price: number | null;
};

export type Charges = {
  itemSubtotal: number | null;
  deliveryFee: number | null;
  serviceFee: number | null;
  bagFee: number | null;
  tax: number | null;
  tip: number | null;
  /** Anything the provider reported that does not fit above. Kept rather than folded away. */
  other: { label: string; amount: number | null }[];
};

export type Quote = {
  /** The exact plan revision this priced. A newer plan makes it stale, full stop. */
  planRevision: number;
  state: QuoteState;
  merchant: string;
  serviceArea: string;
  checkedAt: string;
  expiresAt: string;
  timezone: string;
  earliestWindow: string | null;
  lines: QuoteLine[];
  charges: Charges;
  deliveredTotal: number | null;
};

/**
 * Every reason cart creation is blocked.
 *
 * Empty means creatable. `candidate-y.md` lists these as absolutes, and they are checked together
 * rather than short-circuited, so the user sees everything wrong at once instead of fixing one
 * thing and discovering the next.
 */
export function cartBlockers(quote: Quote, currentPlanRevision: number, maxDelivered: number): string[] {
  const blockers: string[] = [];

  if (quote.state !== 'fresh') {
    blockers.push(
      quote.state === 'stale' ? 'The quote is out of date and must be refreshed.'
      : quote.state === 'changed' ? 'Prices or products changed since you reviewed them.'
      : quote.state === 'partial' ? 'Some items could not be priced.'
      : quote.state === 'failed' ? 'DoorDash could not be reached.'
      : 'The quote is still being prepared.'
    );
  }

  // A plan edited after the quote was taken means the quote prices a basket that no longer exists.
  if (quote.planRevision !== currentPlanRevision) {
    blockers.push('Your plan changed after this price was checked.');
  }

  for (const line of quote.lines) {
    if (line.availability === 'unresolved' || !line.productName) {
      blockers.push(`${line.ingredientName} has no confirmed product.`);
    } else if (line.availability === 'unavailable' || line.availability === 'no-substitute') {
      blockers.push(`${line.ingredientName} is unavailable.`);
    } else if (line.availability === 'approval-required') {
      blockers.push(`${line.ingredientName} has a replacement you have not approved.`);
    }
    if (!line.covers) blockers.push(`${line.ingredientName} does not cover what the plan needs.`);
    if (line.price === null) blockers.push(`${line.ingredientName} has no price.`);
  }

  // An unknown charge stays UNKNOWN and blocks. Treating it as zero would understate the total the
  // user is agreeing to, which is the one direction that costs them money.
  const unknown = unknownCharges(quote.charges);
  if (unknown.length) blockers.push(`${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not known yet.`);

  if (!quote.earliestWindow) blockers.push('No delivery window is available.');
  if (quote.deliveredTotal === null) blockers.push('The delivered total is not known.');
  else if (quote.deliveredTotal > maxDelivered) {
    blockers.push(`The total is $${(quote.deliveredTotal - maxDelivered).toFixed(2)} above your $${maxDelivered} maximum.`);
  }

  return blockers;
}

export function unknownCharges(charges: Charges): string[] {
  const unknown: string[] = [];
  if (charges.itemSubtotal === null) unknown.push('Item subtotal');
  if (charges.deliveryFee === null) unknown.push('Delivery fee');
  if (charges.serviceFee === null) unknown.push('Service fee');
  if (charges.tax === null) unknown.push('Tax');
  for (const item of charges.other) if (item.amount === null) unknown.push(item.label);
  return unknown;
}

// ------------------------------------------------------------------------------ fulfillment

export type Fulfillment = {
  status: FulfillmentStatus;
  /** DoorDash's identifier. Ours is never presented as theirs. */
  providerCartId: string | null;
  providerOrderId: string | null;
  /** Provider sequence, so an older callback cannot overwrite newer truth. */
  providerSequence: number;
  /** The amount the user REVIEWED. Never labelled as paid unless the provider confirms it. */
  reviewedTotal: number | null;
  /** Only ever set from an authoritative provider response. */
  confirmedTotal: number | null;
  lastCheckedAt: string;
};

export const FULFILLMENT_COPY: Record<FulfillmentStatus, { heading: string; explain: string; tone: 'info' | 'success' | 'warning' }> = {
  cart_created_no_order: {
    heading: 'DoorDash cart created — no order placed',
    explain: 'Your groceries are waiting in DoorDash. Nothing has been bought and no payment has been taken. You have to complete checkout there.',
    tone: 'info'
  },
  checkout_abandoned_no_order: {
    // NOT "cancelled". Nothing existed to cancel, and saying otherwise implies an order was lost.
    heading: 'Checkout not completed — no order confirmation received',
    explain: 'You left DoorDash before finishing. No order was placed and nothing was charged. Your cart may still be there.',
    tone: 'warning'
  },
  order_confirmed: {
    heading: 'Order confirmed',
    explain: 'DoorDash has confirmed your order. Manage it in DoorDash from here — Pantry Pilot cannot change it.',
    tone: 'success'
  },
  order_cancelled_after_confirmation: {
    // Distinct from abandonment: an order DID exist, and pretending otherwise hides a refund.
    heading: 'Order cancelled after confirmation',
    explain: 'This order was confirmed and then cancelled. Any refund is handled by DoorDash.',
    tone: 'warning'
  },
  status_unknown: {
    heading: 'Order status could not be confirmed',
    explain: 'Pantry Pilot could not reach DoorDash to check. This does NOT mean the order failed, and it does not mean it succeeded — check DoorDash directly.',
    tone: 'warning'
  }
};

/**
 * Whether an incoming provider update may be applied.
 *
 * Two independent guards. A stale callback arriving out of order cannot roll back newer state, and
 * a confirmed order can only ever advance to cancellation — never back to "cart created", which
 * would tell someone their groceries were never ordered when they were.
 */
export function canApplyUpdate(current: Fulfillment, incoming: { providerSequence: number; status: FulfillmentStatus }): boolean {
  if (incoming.providerSequence <= current.providerSequence) return false;
  if (current.status === 'order_confirmed') {
    return incoming.status === 'order_cancelled_after_confirmation' || incoming.status === 'order_confirmed';
  }
  if (current.status === 'order_cancelled_after_confirmation') return false;
  return true;
}

/**
 * The amount to display, and what it may be called.
 *
 * The distinction is the entire point: a reviewed total is what the user agreed to, and it becomes
 * a PAID total only when the provider says so. Showing the reviewed figure under the word "paid"
 * would be a lie the product tells confidently.
 */
export function displayAmount(fulfillment: Fulfillment): { amount: number | null; label: string } {
  if (fulfillment.status === 'order_confirmed' && fulfillment.confirmedTotal !== null) {
    return { amount: fulfillment.confirmedTotal, label: 'Confirmed by DoorDash' };
  }
  if (fulfillment.reviewedTotal !== null) {
    return { amount: fulfillment.reviewedTotal, label: 'Amount you reviewed — not a payment' };
  }
  return { amount: null, label: 'No amount confirmed' };
}
