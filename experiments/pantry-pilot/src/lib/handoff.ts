import { getIngredient } from './recipes';
import type { PlanResult } from './planner';
import type { WeekEstimate } from './estimate';

/**
 * The agent handoff — the order, packaged for any AI agent that has dd-cli.
 *
 * Why this exists instead of (for now) wiring the order button straight to `cart add-items`: the
 * live price e2e showed exactly where direct automation is weak. Our ingredient names are OUR
 * canonical labels, not the store's — a bare "cornstarch" search returned cornstarch BABY POWDER,
 * "peanut" returned M&M's — and token matching can't tell those apart. An agent reading the store's
 * actual catalog can, and can handle availability, substitutions, and package sizes with judgment.
 * So the human copies this, pastes it to whatever agent they trust, and the agent does the
 * shopping.
 *
 * One markdown document with the machine-readable list embedded as a fenced JSON block — readable
 * by a person, parseable by a program, no format toggle needed.
 *
 * The instructions embed the same money rule this repo holds itself to: BUILD the cart, REPORT it,
 * and never place the order without the human explicitly confirming. A handoff that told the agent
 * "order it" would be laundering away the confirmation step we refuse to skip ourselves.
 */

/** The store the catalog's estimates were modelled on — Safeway, 811 m (docs/plan.md). */
export const HANDOFF_STORE_ID = 1741309;

export type HandoffInput = {
  result: PlanResult;
  mealNames: string[];
  feeds: number;
  estimate: WeekEstimate;
  /** The store the catalog's prices were modelled on. The agent may pick a nearer one. */
  storeId: number;
};

export function buildAgentHandoff({ result, mealNames, feeds, estimate, storeId }: HandoffInput): string {
  const items = result.shoppingList.map((item) => {
    const definition = getIngredient(item.canonical);
    return {
      // The honest naming caveat, encoded per line rather than only prose: `name` is our label,
      // not the store's. `aliases` give the agent more surface to match against.
      name: definition.label,
      aliases: definition.aliases?.slice(0, 4) ?? [],
      category: definition.category,
      need: item.needLabel,
      suggested_packages: item.totalLabel,
      estimated_price_usd: item.cash
    };
  });

  const payload = {
    source: 'Pantry Pilot (local meal planner)',
    task: 'grocery order via dd-cli',
    store_id_hint: storeId,
    meals: mealNames,
    feeds_per_meal: feeds,
    estimated_grocery_subtotal_usd: { low: estimate.subtotal.low, high: estimate.subtotal.high },
    items
  };

  const lines: string[] = [];
  lines.push('# Grocery order for an AI agent with dd-cli');
  lines.push('');
  lines.push(`Buy the ingredients below for ${mealNames.length} home-cooked ${mealNames.length === 1 ? 'meal' : 'meals'}`
    + ` (${mealNames.join(', ')}), each feeding ${feeds}.`);
  lines.push('');
  lines.push('## Instructions');
  lines.push('');
  lines.push('1. Use `dd-cli --json-output` for structured results. Search with `find-items` — it accepts');
  lines.push(`   repeated \`-q\` flags, so batch all queries into one call. Store ${storeId} matches the price`);
  lines.push('   estimates below, but a closer store is fine.');
  lines.push('2. **Item names are this planner\'s labels, not the store\'s product names.** Find the real');
  lines.push('   product that matches each ingredient. Search relevance is poor — verify the product is');
  lines.push('   actually the ingredient (a "cornstarch" search can return cornstarch baby powder). Use the');
  lines.push('   aliases when the primary name finds nothing.');
  lines.push('3. Cover the `need` quantity with real package sizes — prefer the smallest sufficient package,');
  lines.push('   cheapest on ties. `suggested_packages` shows what the planner assumed, as a hint only.');
  lines.push('4. If an item is unavailable, substitute like-for-like where obvious (any brand of the same');
  lines.push('   food); otherwise skip it and say so. Never substitute across foods.');
  lines.push('5. Build the cart with `cart add-items`. Then STOP and report: each matched product with its');
  lines.push('   price, anything skipped or substituted, and the cart total against the estimate below.');
  lines.push('6. **Do not place the order.** Ordering spends real money and needs the human\'s explicit');
  lines.push('   confirmation AFTER they have seen your cart report.');
  lines.push('');
  lines.push('## Order data');
  lines.push('');
  lines.push('```json');
  lines.push(JSON.stringify(payload, null, 2));
  lines.push('```');
  lines.push('');
  lines.push(`Estimated grocery subtotal: $${estimate.subtotal.low.toFixed(2)}–$${estimate.subtotal.high.toFixed(2)}. `
    + 'Flag anything that pushes the cart far above the high bound.');

  return lines.join('\n');
}
