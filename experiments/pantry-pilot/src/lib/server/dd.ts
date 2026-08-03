import { env } from '$env/dynamic/private';
import type { ShoppingItem } from '$lib/planner';

/**
 * Server-side DoorDash boundary.
 *
 * MOCK IS THE DEFAULT, and the guard is structural rather than procedural: in every mode except
 * `live-order` there is no code path from here to a spending command, so forgetting a flag cannot
 * place an order. Enabling real ordering takes two independent, deliberate acts — setting
 * DD_MODE=live-order AND supplying a confirmation token that matches DD_ORDER_CONFIRMATION for
 * that specific order.
 *
 * See scripts/lib/dd-adapter.mjs for the build-time half (search and price resolution).
 */

export type DdMode = 'mock' | 'live-read' | 'live-order';

export function ddMode(): DdMode {
  const mode = (env.DD_MODE || 'mock') as DdMode;
  return (['mock', 'live-read', 'live-order'] as const).includes(mode) ? mode : 'mock';
}

export type CartLine = {
  canonical: string;
  name: string;
  quantity: number;
  packageLabel: string;
  price: number;
  /** Verified DoorDash item id, when one has been curated for this ingredient. */
  itemId: string | null;
};

export type CartResult = {
  mode: DdMode;
  /** True when nothing left this process. Always true unless someone deliberately enabled ordering. */
  simulated: boolean;
  cartId: string;
  storeId: number;
  lines: CartLine[];
  itemCount: number;
  subtotal: number;
  /** Ingredients with no curated item id — they cannot be ordered for real yet. */
  unresolved: string[];
  message: string;
};

export const DEFAULT_STORE_ID = 1741309;

export class OrderRefused extends Error {}

function toLines(items: ShoppingItem[], skus: Map<string, { itemId: string }>): CartLine[] {
  return items.flatMap((item) =>
    item.packages.map((pack) => ({
      canonical: item.canonical,
      name: item.name,
      quantity: pack.count,
      packageLabel: pack.label,
      price: pack.price,
      itemId: skus.get(item.canonical)?.itemId ?? null
    }))
  );
}

/**
 * Builds a cart from a shopping list.
 *
 * In mock mode nothing is sent anywhere. The returned shape matches the live one so the UI and
 * the calling code are genuinely exercised — the difference is `simulated`, which the UI states
 * plainly rather than hiding.
 */
export async function buildCart(
  items: ShoppingItem[],
  skus: Map<string, { itemId: string }> = new Map()
): Promise<CartResult> {
  const mode = ddMode();
  const lines = toLines(items, skus);
  const subtotal = Math.round(lines.reduce((sum, line) => sum + line.price * line.quantity, 0) * 100) / 100;
  const unresolved = [...new Set(lines.filter((line) => !line.itemId).map((line) => line.name))];

  if (mode !== 'live-order') {
    return {
      mode,
      simulated: true,
      cartId: `mock-${lines.length}-${Math.round(subtotal * 100)}`,
      storeId: DEFAULT_STORE_ID,
      lines,
      itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
      subtotal,
      unresolved,
      message: 'Simulated cart. Nothing was sent to DoorDash and no money can be spent in this mode.'
    };
  }

  // Reached only when someone has deliberately set DD_MODE=live-order.
  const { addToCart } = await import('../../../scripts/lib/dd-adapter.mjs');
  if (unresolved.length) {
    throw new OrderRefused(
      `${unresolved.length} ingredient(s) have no curated DoorDash item id: ${unresolved.slice(0, 5).join(', ')}. ` +
      'Resolve them with scripts/dd-resolve.mjs and commit the review before ordering.'
    );
  }
  const response = await addToCart(
    lines.map((line) => ({ item_id: line.itemId, item_name: line.name, quantity: line.quantity })),
    { storeId: DEFAULT_STORE_ID }
  );
  return {
    mode,
    simulated: false,
    cartId: String(response?.structuredContent?.cart_id ?? response?.cartId ?? 'unknown'),
    storeId: DEFAULT_STORE_ID,
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal,
    unresolved: [],
    message: 'Live cart created on DoorDash. No order has been submitted.'
  };
}

/**
 * Places a real order.
 *
 * There is deliberately NO mock that reports success. A caller in mock mode gets an explicit
 * refusal, never a fake confirmation it might mistake for the real thing.
 */
export async function placeOrder(cartId: string, confirmation: string | null): Promise<never | Record<string, unknown>> {
  const mode = ddMode();
  if (mode !== 'live-order') {
    throw new OrderRefused(
      `Refusing to place an order in mode "${mode}". This would spend real money. ` +
      'Ordering requires DD_MODE=live-order and a confirmation token for this specific order.'
    );
  }
  if (!confirmation || confirmation !== env.DD_ORDER_CONFIRMATION) {
    throw new OrderRefused('Order confirmation token missing or does not match DD_ORDER_CONFIRMATION.');
  }
  const { submitOrder } = await import('../../../scripts/lib/dd-adapter.mjs');
  return submitOrder({ cartId, confirmation });
}
