import { describe, expect, it } from 'vitest';
import { cartBlockers, canApplyUpdate, displayAmount, unknownCharges, type Fulfillment, type Quote } from './quote';

/**
 * P1-9 and the fulfillment truth rules.
 *
 * The audit's finding was that `cancelled` covered both "the user closed the checkout tab" and
 * "DoorDash cancelled a confirmed order" — states with opposite implications for whether food is
 * coming and whether money moved. These tests fix each state's meaning in place.
 */

const CHARGES = {
  itemSubtotal: 42, deliveryFee: 0, serviceFee: 3.5, bagFee: 0.3, tax: 3.9, tip: 7, other: []
};

const FRESH: Quote = {
  planRevision: 4,
  state: 'fresh',
  merchant: 'Safeway',
  serviceArea: '94110',
  checkedAt: '2026-08-02T10:00:00.000Z',
  expiresAt: '2026-08-02T10:15:00.000Z',
  timezone: 'America/Los_Angeles',
  earliestWindow: 'Today 6:00–6:30 PM',
  lines: [
    { canonical: 'kale', ingredientName: 'Kale', productName: 'Organic Kale Bunch', sku: 'SKU1', packageLabel: '1 bunch', count: 1, covers: true, availability: 'available', price: 3.49 }
  ],
  charges: CHARGES,
  deliveredTotal: 56.7
};

describe('cart creation is blocked until everything is known', () => {
  it('allows a complete fresh quote for the current plan', () => {
    expect(cartBlockers(FRESH, 4, 90)).toEqual([]);
  });

  it('blocks when the plan changed after the price was checked', () => {
    // The quote prices a basket that no longer exists.
    expect(cartBlockers(FRESH, 5, 90)).toContain('Your plan changed after this price was checked.');
  });

  it('blocks a stale or changed quote', () => {
    expect(cartBlockers({ ...FRESH, state: 'stale' }, 4, 90).length).toBeGreaterThan(0);
    expect(cartBlockers({ ...FRESH, state: 'changed' }, 4, 90).length).toBeGreaterThan(0);
  });

  it('blocks an unresolved, unavailable, or unapproved line', () => {
    for (const availability of ['unresolved', 'unavailable', 'approval-required', 'no-substitute'] as const) {
      const quote = { ...FRESH, lines: [{ ...FRESH.lines[0], availability }] };
      expect(cartBlockers(quote, 4, 90).length, availability).toBeGreaterThan(0);
    }
  });

  it('blocks a line that does not cover what the plan needs', () => {
    const quote = { ...FRESH, lines: [{ ...FRESH.lines[0], covers: false }] };
    expect(cartBlockers(quote, 4, 90)).toContain('Kale does not cover what the plan needs.');
  });

  it('treats an unknown charge as unknown, never as zero', () => {
    // Treating it as zero understates the total the user is agreeing to — the one direction of
    // error that costs them money.
    const quote = { ...FRESH, charges: { ...CHARGES, serviceFee: null } };
    expect(unknownCharges(quote.charges)).toEqual(['Service fee']);
    expect(cartBlockers(quote, 4, 90).some((blocker) => blocker.includes('Service fee'))).toBe(true);
  });

  it('blocks a total above the active maximum and names the overage', () => {
    const quote = { ...FRESH, deliveredTotal: 95.4 };
    expect(cartBlockers(quote, 4, 90)).toContain('The total is $5.40 above your $90 maximum.');
  });

  it('blocks when there is no delivery window', () => {
    expect(cartBlockers({ ...FRESH, earliestWindow: null }, 4, 90)).toContain('No delivery window is available.');
  });

  it('reports every blocker at once rather than the first one', () => {
    const quote: Quote = {
      ...FRESH,
      state: 'stale',
      earliestWindow: null,
      deliveredTotal: 120,
      lines: [{ ...FRESH.lines[0], availability: 'unavailable', covers: false, price: null }]
    };
    expect(cartBlockers(quote, 9, 90).length).toBeGreaterThanOrEqual(5);
  });
});

describe('provider state cannot be walked backwards', () => {
  const base: Fulfillment = {
    status: 'cart_created_no_order',
    providerCartId: 'cart_1',
    providerOrderId: null,
    providerSequence: 5,
    reviewedTotal: 56.7,
    confirmedTotal: null,
    lastCheckedAt: '2026-08-02T10:05:00.000Z'
  };

  it('ignores a callback that arrived late', () => {
    expect(canApplyUpdate(base, { providerSequence: 4, status: 'order_confirmed' })).toBe(false);
    expect(canApplyUpdate(base, { providerSequence: 6, status: 'order_confirmed' })).toBe(true);
  });

  it('never downgrades a confirmed order back to a cart', () => {
    // This would tell someone their groceries were never ordered when they were.
    const confirmed: Fulfillment = { ...base, status: 'order_confirmed', providerSequence: 7 };
    expect(canApplyUpdate(confirmed, { providerSequence: 8, status: 'cart_created_no_order' })).toBe(false);
    expect(canApplyUpdate(confirmed, { providerSequence: 8, status: 'checkout_abandoned_no_order' })).toBe(false);
  });

  it('allows a confirmed order to be cancelled afterwards', () => {
    const confirmed: Fulfillment = { ...base, status: 'order_confirmed', providerSequence: 7 };
    expect(canApplyUpdate(confirmed, { providerSequence: 8, status: 'order_cancelled_after_confirmation' })).toBe(true);
  });

  it('treats a cancelled order as final', () => {
    const cancelled: Fulfillment = { ...base, status: 'order_cancelled_after_confirmation', providerSequence: 9 };
    expect(canApplyUpdate(cancelled, { providerSequence: 10, status: 'order_confirmed' })).toBe(false);
  });
});

describe('a reviewed total is not a paid total', () => {
  const base: Fulfillment = {
    status: 'cart_created_no_order',
    providerCartId: 'cart_1',
    providerOrderId: null,
    providerSequence: 1,
    reviewedTotal: 56.7,
    confirmedTotal: null,
    lastCheckedAt: '2026-08-02T10:05:00.000Z'
  };

  it('labels a reviewed amount as reviewed, not paid', () => {
    expect(displayAmount(base)).toEqual({ amount: 56.7, label: 'Amount you reviewed — not a payment' });
  });

  it('uses the provider figure once an order is confirmed', () => {
    const confirmed: Fulfillment = { ...base, status: 'order_confirmed', confirmedTotal: 58.12 };
    expect(displayAmount(confirmed)).toEqual({ amount: 58.12, label: 'Confirmed by DoorDash' });
  });

  it('refuses to present the reviewed total as confirmed when the provider is silent', () => {
    // The tempting bug: an order marked confirmed with no provider amount, showing the quote total
    // as though DoorDash had agreed to it.
    const unclear: Fulfillment = { ...base, status: 'order_confirmed', confirmedTotal: null };
    expect(displayAmount(unclear).label).toBe('Amount you reviewed — not a payment');
  });

  it('claims nothing when there is no amount at all', () => {
    const unknown: Fulfillment = { ...base, status: 'status_unknown', reviewedTotal: null };
    expect(displayAmount(unknown)).toEqual({ amount: null, label: 'No amount confirmed' });
  });
});
