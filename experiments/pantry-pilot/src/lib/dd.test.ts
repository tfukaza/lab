import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * The safety tests. Everything else in this project can be wrong and cost someone an afternoon;
 * this file is the one that stands between a bug and someone's money.
 */

const envMock = { DD_MODE: undefined as string | undefined, DD_ORDER_CONFIRMATION: undefined as string | undefined };
vi.mock('$env/dynamic/private', () => ({ env: envMock }));

const items = [
  {
    canonical: 'kale', name: 'Kale', category: 'produce' as const,
    packages: [{ count: 1, label: '16 oz bag', price: 4.99 }],
    totalLabel: '1 × 16 oz bag', needLabel: '8 oz', missing: 8, cash: 4.99, leftover: 8
  }
];

beforeEach(() => {
  envMock.DD_MODE = undefined;
  envMock.DD_ORDER_CONFIRMATION = undefined;
  vi.resetModules();
});

const load = () => import('./server/dd');

describe('the default is safe', () => {
  it('defaults to mock with no configuration at all', async () => {
    const { ddMode } = await load();
    expect(ddMode()).toBe('mock');
  });

  it('falls back to mock for an unrecognised DD_MODE rather than guessing', async () => {
    envMock.DD_MODE = 'yolo';
    const { ddMode } = await load();
    expect(ddMode()).toBe('mock');
  });

  it('simulates the cart, and says so', async () => {
    const { buildCart } = await load();
    const cart = await buildCart(items);
    expect(cart.simulated).toBe(true);
    expect(cart.mode).toBe('mock');
    expect(cart.message).toMatch(/no money/i);
    expect(cart.subtotal).toBe(4.99);
  });

  it('reports ingredients with no curated item id instead of inventing one', async () => {
    const { buildCart } = await load();
    const cart = await buildCart(items);
    expect(cart.unresolved).toEqual(['Kale']);
    expect(cart.lines[0].itemId).toBeNull();
  });
});

describe('placing an order', () => {
  it('refuses in mock mode', async () => {
    const { placeOrder, OrderRefused } = await load();
    await expect(placeOrder('mock-1', 'anything')).rejects.toBeInstanceOf(OrderRefused);
  });

  it('refuses in live-read mode — real prices must not imply real ordering', async () => {
    envMock.DD_MODE = 'live-read';
    const { placeOrder, OrderRefused } = await load();
    await expect(placeOrder('cart-1', 'anything')).rejects.toBeInstanceOf(OrderRefused);
  });

  it('refuses in live-order mode without a confirmation token', async () => {
    envMock.DD_MODE = 'live-order';
    envMock.DD_ORDER_CONFIRMATION = 'secret-token';
    const { placeOrder, OrderRefused } = await load();
    await expect(placeOrder('cart-1', null)).rejects.toBeInstanceOf(OrderRefused);
  });

  it('refuses in live-order mode when the token does not match', async () => {
    envMock.DD_MODE = 'live-order';
    envMock.DD_ORDER_CONFIRMATION = 'secret-token';
    const { placeOrder, OrderRefused } = await load();
    await expect(placeOrder('cart-1', 'wrong-token')).rejects.toBeInstanceOf(OrderRefused);
  });

  it('refuses when live-order is set but no confirmation is configured — an unset env var must not be a bypass', async () => {
    envMock.DD_MODE = 'live-order';
    envMock.DD_ORDER_CONFIRMATION = undefined;
    const { placeOrder, OrderRefused } = await load();
    // The dangerous shape: confirmation === env.DD_ORDER_CONFIRMATION where both are undefined.
    await expect(placeOrder('cart-1', undefined as unknown as string)).rejects.toBeInstanceOf(OrderRefused);
    await expect(placeOrder('cart-1', null)).rejects.toBeInstanceOf(OrderRefused);
    await expect(placeOrder('cart-1', '')).rejects.toBeInstanceOf(OrderRefused);
  });

  it('never reports a fake success — refusal is an exception, not a falsy result', async () => {
    const { placeOrder } = await load();
    let threw = false;
    try { await placeOrder('mock-1', 'x'); } catch { threw = true; }
    expect(threw, 'a mock order must never resolve as if it had been placed').toBe(true);
  });
});

describe('live-order still refuses an uncurated cart', () => {
  it('will not order ingredients whose item ids were never reviewed', async () => {
    envMock.DD_MODE = 'live-order';
    envMock.DD_ORDER_CONFIRMATION = 'secret-token';
    const { buildCart, OrderRefused } = await load();
    // `items` has no curated item id, so even fully enabled the cart is refused.
    await expect(buildCart(items)).rejects.toBeInstanceOf(OrderRefused);
  });
});
