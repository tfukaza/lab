import { describe, expect, it } from 'vitest';
import { buildAgentHandoff } from './handoff';
import { pickForMe, weekFromSelection } from './pick';
import { optimizePlan, resolvePantry } from './planner';
import { estimateWeek } from './estimate';
import { RECIPES } from './recipes';

/**
 * The handoff is a contract with an agent we don't control, so the tests pin the parts that keep
 * it safe and usable: the data parses, every line is present, the naming caveat is stated, and —
 * above all — it instructs the agent NOT to place the order without human confirmation.
 */

function sample() {
  const ids = pickForMe({ count: 3 });
  const result = optimizePlan({ selectedIds: ids, pantry: [], meals: ids.length, servingsPerMeal: 2 });
  const estimate = estimateWeek(weekFromSelection(ids, 2, resolvePantry([])), resolvePantry([]));
  const mealNames = ids.map((id) => RECIPES.find((recipe) => recipe.id === id)!.name);
  return { handoff: buildAgentHandoff({ result, mealNames, feeds: 2, estimate, storeId: 1741309 }), result, mealNames };
}

describe('the agent handoff', () => {
  it('embeds a JSON block that parses back to the full shopping list', () => {
    const { handoff, result } = sample();
    const block = handoff.match(/```json\n([\s\S]*?)\n```/);
    expect(block).not.toBeNull();
    const payload = JSON.parse(block![1]);
    expect(payload.items).toHaveLength(result.shoppingList.length);
    for (const item of payload.items) {
      expect(item.name).toBeTruthy();
      expect(item.need).toBeTruthy();
      expect(typeof item.estimated_price_usd).toBe('number');
    }
  });

  it('names the meals and the feeds count', () => {
    const { handoff, mealNames } = sample();
    for (const name of mealNames) expect(handoff).toContain(name);
    expect(handoff).toContain('feeding 2');
  });

  it('warns that names are the planner\'s labels, not the store\'s', () => {
    const { handoff } = sample();
    expect(handoff).toMatch(/not the store's product names/);
    // The concrete cautionary tale survives, because "search relevance is poor" is easy to skim past.
    expect(handoff).toContain('baby powder');
  });

  it('tells the agent to build the cart, stop, and never order without confirmation', () => {
    const { handoff } = sample();
    expect(handoff).toContain('cart add-items');
    expect(handoff).toContain('Do not place the order');
    expect(handoff).toMatch(/explicit\s*confirmation/);
  });

  it('gives the agent the batching hint and the store', () => {
    const { handoff } = sample();
    expect(handoff).toContain('find-items');
    expect(handoff).toMatch(/repeated `-q`/);
    expect(handoff).toContain('1741309');
  });
});
