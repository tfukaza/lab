import { json } from '@sveltejs/kit';
import { buildCart, ddMode, OrderRefused } from '$lib/server/dd';
import type { ShoppingItem } from '$lib/planner';
import type { RequestHandler } from './$types';

/** Builds a cart from a shopping list. Simulated unless DD_MODE=live-order. */
export const POST: RequestHandler = async ({ request }) => {
  const { shoppingList } = await request.json() as { shoppingList: ShoppingItem[] };
  if (!Array.isArray(shoppingList) || !shoppingList.length) {
    return json({ error: 'Nothing to add to a cart.' }, { status: 400 });
  }
  try {
    return json(await buildCart(shoppingList));
  } catch (cause) {
    if (cause instanceof OrderRefused) return json({ error: cause.message, mode: ddMode() }, { status: 409 });
    throw cause;
  }
};
