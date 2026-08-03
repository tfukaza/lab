// @ts-nocheck -- Node build tooling; see scripts/lib/validate.mjs for why.
//
// The ONLY thing that talks to dd-cli.
//
// Three modes, and the default is the safe one:
//
//   mock        (DEFAULT) nothing executes. Reads recorded fixtures for searches; simulates carts
//               and orders entirely in memory. Cannot spend money because it cannot reach the CLI.
//   live-read   real dd-cli, READ-ONLY commands only (find-items, item-details,
//               find-nearby-stores). Cart and order calls throw.
//   live-order  everything, including `cart add-items` and `order submit`. Requires BOTH
//               DD_MODE=live-order AND a per-call confirmation token. Never the default, never
//               inferable from config alone.
//
// The guard is structural rather than procedural: in mock and live-read the order function has no
// code path to the CLI at all, so "forgot to set a flag" cannot place an order.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { homedir } from 'node:os';

const run = promisify(execFile);

export const DD_BIN = process.env.DD_CLI_PATH || resolve(homedir(), '.local/bin/dd-cli');
export const DEFAULT_STORE_ID = 1741309; // Safeway, 811 m — see docs/plan.md

/** Commands that cannot change anything. Everything else is gated. */
const READ_ONLY = new Set(['find-items', 'item-details', 'find-nearby-stores', 'store-details', 'search', 'menu']);
/** Commands that spend real money. */
const SPENDING = new Set(['cart', 'order']);

export function currentMode() {
  const mode = process.env.DD_MODE || 'mock';
  if (!['mock', 'live-read', 'live-order'].includes(mode)) {
    throw new Error(`Unknown DD_MODE "${mode}". Use mock | live-read | live-order.`);
  }
  return mode;
}

export class DdRefusal extends Error {}

async function invoke(args) {
  const { stdout } = await run(DD_BIN, ['--json-output', ...args], { maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(stdout);
}

/**
 * Runs a dd-cli command, subject to the mode gate.
 * `confirmation` is only consulted for spending commands and must be the literal order token.
 */
export async function ddCall(command, args, { confirmation = null } = {}) {
  const mode = currentMode();
  const spending = SPENDING.has(command);

  if (mode === 'mock') {
    throw new DdRefusal(`dd-cli is not called in mock mode (attempted: ${command}). Set DD_MODE=live-read for real prices.`);
  }
  if (spending && mode !== 'live-order') {
    throw new DdRefusal(`"${command}" spends real money and is blocked in DD_MODE=${mode}.`);
  }
  if (spending && confirmation !== process.env.DD_ORDER_CONFIRMATION) {
    throw new DdRefusal(`"${command}" requires a confirmation token matching DD_ORDER_CONFIRMATION for this specific order.`);
  }
  if (!spending && !READ_ONLY.has(command)) {
    throw new DdRefusal(`Unknown dd-cli command "${command}" — not on the read-only allowlist.`);
  }
  return invoke([command, ...args]);
}

// ------------------------------------------------------------------------------- searching

const FIXTURE_PATH = resolve(process.cwd(), 'src/lib/data/dd-fixtures/find-items.safeway.json');
let fixtureCache = null;

async function fixtures() {
  if (fixtureCache) return fixtureCache;
  try {
    const raw = JSON.parse(await readFile(FIXTURE_PATH, 'utf8'));
    fixtureCache = raw.structuredContent?.results ?? {};
  } catch {
    fixtureCache = {};
  }
  return fixtureCache;
}

/**
 * Batch item search. `find-items` accepts repeated -q and returns results keyed per query.
 *
 * In mock mode this replays fixtures recorded from a real store, so the parsing, ranking and
 * review code paths are genuinely exercised against real-shaped data rather than invented data.
 */
export async function findItems(queries, { storeId = DEFAULT_STORE_ID } = {}) {
  if (currentMode() === 'mock') {
    const recorded = await fixtures();
    return Object.fromEntries(queries.map((query) => [query, recorded[query] ?? []]));
  }
  const args = ['--store-id', String(storeId)];
  for (const query of queries) args.push('-q', query);
  const payload = await ddCall('find-items', args);
  return payload.structuredContent?.results ?? {};
}

// --------------------------------------------------------------------------- cart & order

/**
 * Builds a cart. In mock mode this returns a simulated cart and touches nothing.
 *
 * Note the asymmetry with `submitOrder`: a cart is reversible, an order is not.
 */
export async function addToCart(items, { storeId = DEFAULT_STORE_ID, menuId = null } = {}) {
  if (currentMode() !== 'live-order') {
    return {
      mock: true,
      storeId,
      itemCount: items.length,
      items,
      cartId: `mock-cart-${items.length}-${Math.round(items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0) * 100)}`,
      note: 'Simulated. No cart was created on DoorDash.'
    };
  }
  const args = ['add-items', '--store-id', String(storeId), '--items-json', JSON.stringify(items)];
  if (menuId) args.push('--menu-id', String(menuId));
  return ddCall('cart', args);
}

/**
 * Places a real order. There is deliberately no mock that "succeeds" — a caller must see an
 * explicit refusal rather than a fake success it might mistake for the real thing.
 */
export async function submitOrder({ cartId, confirmation }) {
  const mode = currentMode();
  if (mode !== 'live-order') {
    throw new DdRefusal(
      `Refusing to place an order in DD_MODE=${mode}. This would spend real money. ` +
      'Set DD_MODE=live-order and pass a confirmation token matching DD_ORDER_CONFIRMATION.'
    );
  }
  return ddCall('order', ['submit', '--cart-id', String(cartId)], { confirmation });
}
