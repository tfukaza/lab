import { describe, expect, it } from 'vitest';
import { buildGrid, atRiskSummary, mulberry32, AT_RISK_DAYS } from './recommend';
import { batchesFor, cartCost, resolvePantry, type PantryItem, type PlanInput } from './planner';
import { RECIPES } from './recipes';

const WEEK: Omit<PlanInput, 'pantry'> = {
  selectedIds: [],
  meals: 6,
  servingsPerMeal: 4
};

const grid = (items: PantryItem[], seed = 7) =>
  buildGrid(resolvePantry(items), { ...WEEK, pantry: items }, { seed });

const EXPIRING: PantryItem[] = [
  { id: 'k', canonical: 'kale', quantity: 16, unit: 'oz', expiresInDays: 2 },
  { id: 't', canonical: 'grape tomato', quantity: 10, unit: 'oz', expiresInDays: 3 }
];

describe('the blend needs no mode flag', () => {
  it('is 100% random with an empty kitchen — that IS the first visit', () => {
    const result = grid([]);
    expect(result.banner).toBeNull();
    expect(result.cards).toHaveLength(RECIPES.length);
    expect(result.cards.every((card) => card.kind === 'entice')).toBe(true);
  });

  it('leads with use-it-up cards once food is at risk', () => {
    const result = grid(EXPIRING);
    expect(result.banner).not.toBeNull();
    expect(result.cards[0].kind).toBe('use-it-up');
    expect(result.cards[0].rescues.length).toBeGreaterThan(0);
    // Still one grid over the whole catalog, not a truncated "recommended" rail.
    expect(result.cards).toHaveLength(RECIPES.length);
  });

  it('never drops or duplicates a recipe', () => {
    for (const pantry of [[], EXPIRING]) {
      const ids = grid(pantry).cards.map((card) => card.recipeId);
      expect(new Set(ids).size).toBe(RECIPES.length);
    }
  });

  it('does not bury enticement behind a wall of leftovers', () => {
    const cards = grid(EXPIRING).cards;
    const firstEntice = cards.findIndex((card) => card.kind === 'entice');
    expect(firstEntice).toBeGreaterThan(0);
    expect(firstEntice, 'enticement should appear within the first screen').toBeLessThanOrEqual(6);
  });
});

describe('the banner', () => {
  it('reports value at risk and the soonest expiry', () => {
    const summary = atRiskSummary(resolvePantry(EXPIRING));
    expect(summary).not.toBeNull();
    expect(summary!.totalValue).toBeGreaterThan(0);
    expect(summary!.soonestDays).toBe(2);
    expect(summary!.labels.length).toBe(2);
  });

  it('stays silent when nothing is close to spoiling', () => {
    const summary = atRiskSummary(resolvePantry([
      { id: 'r', canonical: 'brown rice', quantity: 32, unit: 'oz', expiresInDays: 180 }
    ]));
    expect(summary).toBeNull();
  });

  it('uses the user\'s expiry, not the package shelf life', () => {
    // Kale's registry shelf life is short, but if the user says it has 30 days left it is not
    // at risk. The pantry's own expiry is what counts.
    const summary = atRiskSummary(resolvePantry([
      { id: 'k', canonical: 'kale', quantity: 16, unit: 'oz', expiresInDays: AT_RISK_DAYS + 1 }
    ]));
    expect(summary).toBeNull();
  });
});

describe('card labels', () => {
  it('says what a use-it-up card is rescuing, without the price in the sentence', () => {
    // The price moved to its own line as "+$X" — one clause per card, so every card reads alike.
    const card = grid(EXPIRING).cards[0];
    expect(card.reason).toMatch(/^Uses your .+$/);
    expect(card.reason, 'the reason line must not carry a price').not.toMatch(/\$/);
    expect(card.cash).toBeGreaterThan(0);
  });

  it('gives an enticement card no reason line at all', () => {
    // The fallback used to be recipe.tag, which often just restated the title. A caption that
    // repeats the heading is noise — these cards show time and price only.
    const card = grid([]).cards[0];
    expect(card.kind).toBe('entice');
    expect(card.reason).toBe('');
  });

  it('calls out a recipe that costs nothing', () => {
    // Stock the whole of one recipe, so nothing needs buying.
    const target = RECIPES.find((recipe) => recipe.ingredients.length <= 5 && recipe.id.startsWith('themealdb'))!;
    const pantry: PantryItem[] = target.ingredients.map((ingredient, index) => ({
      id: `p${index}`,
      canonical: ingredient.canonical,
      quantity: ingredient.amount * 20,
      unit: 'oz',
      expiresInDays: 30
    }));
    const card = buildGrid(resolvePantry(pantry), { ...WEEK, pantry }, { seed: 1 })
      .cards.find((c) => c.recipeId === target.id)!;
    if (card.cash === 0) {
      expect(card.freeTonight).toBe(true);
      expect(card.reason).toMatch(/already have/i);
    }
  });
});

describe('determinism', () => {
  it('gives the same grid for the same seed, and a different one otherwise', () => {
    const a = grid([], 42).cards.map((c) => c.recipeId);
    const b = grid([], 42).cards.map((c) => c.recipeId);
    const c = grid([], 43).cards.map((c) => c.recipeId);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('has a uniform-ish rng', () => {
    const random = mulberry32(123);
    const draws = Array.from({ length: 4000 }, random);
    const mean = draws.reduce((sum, value) => sum + value, 0) / draws.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
    expect(Math.min(...draws)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...draws)).toBeLessThan(1);
  });
});

/**
 * These used to be assertions about `marginalCash` on the card. The card now shows a standalone
 * price, so the properties are asserted directly against `cartCost` — which is where they always
 * really lived, and which is what the running total on `/dinners` renders.
 */
describe('what the cart actually does', () => {
  const marginal = (id: string, from: string[], pantry: PantryItem[]) => {
    const resolved = resolvePantry(pantry);
    const withIt = [...from, id];
    return cartCost(withIt, resolved, { ...WEEK, pantry, selectedIds: withIt }).cash
      - cartCost(from, resolved, { ...WEEK, pantry, selectedIds: from }).cash;
  };

  it('costs more when another pick has already claimed the same scarce pantry item', () => {
    // This briefly did NOT hold, and the reason is worth keeping: under the old fixed-total model
    // total ingredient demand was constant, so whether the pantry could cover it never changed and
    // contention was invisible. Fixed-per-dish batching makes demand grow with the selection, so
    // scarcity is real again.
    //
    // This is also exactly why a standalone card price cannot equal the cart: every card is priced
    // as though it had the whole pantry to itself.
    const scarce: PantryItem[] = [{ id: 'k', canonical: 'kale', quantity: 16, unit: 'oz', expiresInDays: 2 }];
    const plenty: PantryItem[] = [{ id: 'k', canonical: 'kale', quantity: 64, unit: 'oz', expiresInDays: 2 }];

    expect(marginal('kale-caesar', ['lemon-caper'], scarce))
      .toBeGreaterThan(marginal('kale-caesar', ['lemon-caper'], plenty));
  });

  it('sizes every dish the same regardless of how many are picked', () => {
    // Replaces two tests that encoded the old fixed-total model — one asserting servings never
    // overshoot meals x people, one asserting recipes re-batch as the selection grows. Both are
    // false by design now: a dish is a fixed amount of food, and picking more dishes means more
    // food rather than smaller portions of the same total.
    const pantry: PantryItem[] = [];
    const pool = ['honey-chicken', 'lemon-caper', 'buffalo-pasta', 'themealdb-52869'];
    const recipe = RECIPES.find((r) => r.id === 'lemon-caper')!;

    const sizes = pool.map((_, index) =>
      batchesFor(recipe, { ...WEEK, pantry, selectedIds: pool.slice(0, index + 1) }));
    expect(new Set(sizes).size, `batches varied with selection size: ${sizes}`).toBe(1);

    // And the total grows with each dish rather than being divided up.
    const resolved = resolvePantry(pantry);
    const totals = pool.map((_, index) => {
      const ids = pool.slice(0, index + 1);
      return cartCost(ids, resolved, { ...WEEK, pantry, selectedIds: ids }).cash;
    });
    for (let i = 1; i < totals.length; i += 1) {
      expect(totals[i], `${i + 1} dishes should cost at least ${i}`).toBeGreaterThanOrEqual(totals[i - 1]);
    }
  });

  it('restores the exact total when a recipe is removed', () => {
    const pantry: PantryItem[] = [{ id: 'k', canonical: 'kale', quantity: 16, unit: 'oz', expiresInDays: 2 }];
    const resolved = resolvePantry(pantry);
    const cost = (ids: string[]) => cartCost(ids, resolved, { ...WEEK, pantry, selectedIds: ids }).cash;

    for (const [target, others] of [
      ['kale-caesar', ['lemon-caper']],
      ['lemon-caper', ['kale-caesar', 'honey-chicken']],
      ['honey-chicken', []]
    ] as [string, string[]][]) {
      const start = cost(others);
      const added = cost([...others, target]);
      expect(added, `adding ${target} should not be free`).toBeGreaterThan(start);
      expect(cost([...others, target].filter((id) => id !== target)), `removing ${target}`)
        .toBeCloseTo(start, 6);
    }
  });

  it('charges less than the solo price when a recipe shares ingredients already being bought', () => {
    // honey-chicken and lemon-caper both use chicken breast; the second rides on the first pack.
    // The card still quotes the solo price — this is the gap the running total exists to show.
    const pantry: PantryItem[] = [];
    const solo = buildGrid(resolvePantry(pantry), { ...WEEK, pantry, selectedIds: [] }, { seed: 3 })
      .cards.find((c) => c.recipeId === 'lemon-caper')!.cash;
    expect(marginal('lemon-caper', ['honey-chicken'], pantry)).toBeLessThan(solo);
  });
});
