import { json } from '@sveltejs/kit';
import { placeOrder, ddMode, OrderRefused } from '$lib/server/dd';
import type { RequestHandler } from './$types';

/**
 * The only endpoint in the project that can spend money — and it cannot, unless someone has
 * deliberately set DD_MODE=live-order AND supplied a matching per-order confirmation token.
 * In every other mode it refuses loudly rather than pretending to succeed.
 */
export const POST: RequestHandler = async ({ request }) => {
  const { cartId, confirmation } = await request.json() as { cartId?: string; confirmation?: string };
  if (!cartId) return json({ error: 'cartId is required.' }, { status: 400 });
  try {
    return json({ placed: true, mode: ddMode(), result: await placeOrder(cartId, confirmation ?? null) });
  } catch (cause) {
    if (cause instanceof OrderRefused) {
      return json({ placed: false, refused: true, mode: ddMode(), error: cause.message }, { status: 403 });
    }
    throw cause;
  }
};
