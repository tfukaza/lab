import {
  INGREDIENT_REGISTRY, RECIPES, getIngredient, toRegistryUnit,
  type Category, type IngredientDefinition, type PantryUnit, type Package, type Recipe
} from './recipes';

const EPSILON = 0.001;
const round = (value: number) => Math.round(value * 100) / 100;

/** What a serving costs from a meal-kit box. The number this product is selling against. */
export const MEAL_KIT_PER_SERVING = 13.16;

/**
 * `canonical` is required: the pantry is a dropdown over the registry, so the client always knows
 * which ingredient it means. Free-text names, and the runtime LLM call that used to normalise
 * them, are gone.
 */
export type PantryItem = {
  id: string;
  canonical: string;
  quantity: number;
  unit: PantryUnit;
  expiresInDays: number;
};

/**
 * Two counts, no days of the week.
 *
 * Naming Monday and Wednesday implies a schedule the user is agreeing to — exactly the commitment
 * this product refuses to ask for. If the output is advice, what matters is how much food exists,
 * not which night is which.
 *
 * Both counts are stated by the user and nothing is inferred from them. `people` used to sit here
 * and get silently doubled by a `NIGHTS_PER_DISH = 2` constant, so a screen labelled "Servings
 * each: 2" cooked dishes to four servings — two different servings figures on one card. One meal
 * is now one selected recipe, cooked to exactly `servingsPerMeal`.
 */
export type PlanInput = {
  selectedIds: string[];
  pantry: PantryItem[];
  /** How many meals the user wants. One selected recipe covers one meal. */
  meals: number;
  /** How many servings each of those meals should make. */
  servingsPerMeal: number;
};

/** How many dishes are chosen. Display only — it no longer affects any quantity. */
export function cookSessions(input: PlanInput): number {
  return input.selectedIds.length;
}

export type ShoppingItem = {
  canonical: string;
  name: string;
  packages: { count: number; label: string; price: number }[];
  totalLabel: string;
  needLabel: string;
  /**
   * The quantity actually being PAID for — the shortfall after the pantry, not the recipe's full
   * requirement. The cost audit needs this as a number: reconciling against the recipe requirement
   * charges the plan for food the user already owned.
   */
  missing: number;
  cash: number;
  category: Category;
  /** Bought this week but not used this week. Carryover, or waste. */
  leftover: number;
};

export type CookStep = {
  order: number;
  recipeId: string;
  name: string;
  batches: number;
  servings: number;
  /** Meals this batch covers, given `servingsPerMeal`. */
  coversMeals: number;
  minutes: number;
  minutesEstimated: boolean;
  sourceUrl: string | null;
  /** Why it sits here in the sequence. */
  note: string;
};

export type PlanResult = {
  summary: string;
  /** An ordered sequence, never a calendar. */
  sequence: CookStep[];
  servingsNeeded: number;
  servingsMade: number;
  mealsCovered: number;
  shoppingList: ShoppingItem[];
  subtotal: number;
  deliveryFee: number;
  bagFee: number;
  tip: number;
  total: number;
  pantrySavings: number;
  mealKitEquivalent: number;
  /** Share of purchased quantity actually used this week, 0-100. Unclamped: a bad week reads bad. */
  wasteScore: number;
  carryoverValue: number;
  carryovers: string[];
  /** Pantry rows whose units could not be converted — surfaced, never silently dropped. */
  unresolvedPantry: string[];
  /** How close to free delivery, when it is close. Stated plainly rather than gamed. */
  freeDeliveryGap: number | null;
};

// ---------------------------------------------------------------------------- weights

/**
 * How much a recipe is rewarded for eating food that is about to spoil.
 * Input is the user's `expiresInDays` — collected in the UI since day one and, until now, never
 * read. NOT the registry's `shelfLifeDays`, which describes a freshly bought package.
 */
export function urgency(daysLeft: number): number {
  if (daysLeft <= 2) return 1.5;
  if (daysLeft <= 4) return 1.0;
  if (daysLeft <= 7) return 0.6;
  return 0.1;
}

/** How likely a leftover package is to be wasted rather than carried over. */
export function spoilRisk(shelfLifeDays: number): number {
  if (shelfLifeDays <= 7) return 0.8;
  if (shelfLifeDays <= 21) return 0.4;
  if (shelfLifeDays <= 90) return 0.1;
  return 0;
}

/** Cheapest per-unit price across an ingredient's packages. Used to VALUE, not to purchase. */
export function referencePrice(definition: IngredientDefinition): number {
  return Math.min(...definition.packages.map((pack) => pack.price / pack.size));
}

// ------------------------------------------------------------------- package selection

export type SkuChoice = {
  picks: { pack: Package; count: number }[];
  size: number;
  /** What it actually costs. Displayable. */
  cash: number;
  /** Consumed value plus shelf-life-discounted remainder. For RANKING only. */
  amortized: number;
  leftover: number;
};

/**
 * Chooses which packages to buy for a given shortfall.
 *
 * This used to be `packages[0]` — the first package, always. Real shelves offer several sizes, and
 * which is right depends on perishability rather than price alone: 26 oz of leftover rice costs
 * about nothing and is genuine carryover, while 8 oz of leftover kale is trash in five days.
 *
 * Coin-change over at most three package types. The search is tiny (a few thousand combinations at
 * worst), so it is brute-forced rather than approximated.
 */
export function chooseSKUs(definition: IngredientDefinition, missing: number): SkuChoice {
  const packs = [...definition.packages].sort((a, b) => a.size - b.size).slice(0, 3);
  const unitPrice = referencePrice(definition);
  const risk = spoilRisk(definition.shelfLifeDays);
  const limits = packs.map((pack) => Math.min(12, Math.ceil(missing / pack.size) + 1));

  let best: SkuChoice | null = null;
  let bestCash = Infinity;
  let bestPenalty = Infinity;
  const counts = new Array(packs.length).fill(0);

  const consider = () => {
    let size = 0;
    let cash = 0;
    for (let i = 0; i < packs.length; i += 1) {
      size += packs[i].size * counts[i];
      cash += packs[i].price * counts[i];
    }
    if (size + EPSILON < missing) return;
    const leftover = size - missing;
    // Excess is charged once, HERE. It is deliberately not credited again when a later recipe
    // consumes it — that would count the same ounces from both directions.
    const penalty = leftover * unitPrice * risk;

    // CASH FIRST, waste penalty only to break ties.
    //
    // This minimised `cash + penalty` as a single objective, which is not monotone in `missing`:
    // a bigger need can select a larger, cheaper-per-unit pack that the penalty had ruled out at
    // the smaller need. Measured on the real registry it fired on three ingredients — snow pea
    // cost $3.98 for 2 oz but $3.49 for 4, spinach $4.48 for 12 but $3.99 for 16 — i.e. the
    // penalty was making us pay MORE to avoid leftovers, and it let a superset cart cost less
    // than its subset.
    //
    // Ranking cash first restores monotonicity by construction (a larger need has a strictly
    // smaller feasible set, so its minimum cash can only rise) and costs almost nothing in
    // practice: bigger packs are rarely cheaper in absolute terms, so the smallest sufficient
    // combination is usually the perishable-friendly one anyway.
    if (cash > bestCash + EPSILON) return;
    if (Math.abs(cash - bestCash) <= EPSILON && penalty >= bestPenalty) return;
    bestCash = Math.min(bestCash, cash);
    bestPenalty = penalty;
    best = {
      picks: packs.map((pack, i) => ({ pack, count: counts[i] })).filter((pick) => pick.count > 0),
      size,
      cash: round(cash),
      amortized: round(missing * unitPrice + penalty),
      leftover: round(leftover)
    };
  };

  const walk = (index: number) => {
    if (index === packs.length) { consider(); return; }
    for (let n = 0; n <= limits[index]; n += 1) {
      counts[index] = n;
      walk(index + 1);
    }
    counts[index] = 0;
  };
  walk(0);

  if (!best) {
    // Unreachable while every ingredient has at least one package, but never guess silently.
    const fallback = packs[packs.length - 1];
    const count = Math.max(1, Math.ceil(missing / fallback.size));
    const size = fallback.size * count;
    return {
      picks: [{ pack: fallback, count }],
      size,
      cash: round(fallback.price * count),
      amortized: round(missing * unitPrice),
      leftover: round(size - missing)
    };
  }
  return best;
}

// -------------------------------------------------------------------------- the pantry

export type ResolvedPantry = {
  /** canonical -> quantity in the registry's unit, duplicates SUMMED. */
  have: Map<string, number>;
  /** canonical -> most urgent expiry among the rows for it. */
  expiresInDays: Map<string, number>;
  unresolved: string[];
};

/**
 * Duplicate rows are SUMMED. Building a Map from entries meant a second "rice" row silently
 * replaced the first, so half the pantry vanished.
 */
export function resolvePantry(items: PantryItem[]): ResolvedPantry {
  const have = new Map<string, number>();
  const expiresInDays = new Map<string, number>();
  const unresolved: string[] = [];

  for (const item of items) {
    const definition = INGREDIENT_REGISTRY.get(item.canonical);
    if (!definition) { unresolved.push(item.canonical); continue; }
    const converted = toRegistryUnit(item.quantity, item.unit, definition);
    if (converted === null) {
      unresolved.push(`${definition.label} (${item.quantity} ${item.unit})`);
      continue;
    }
    have.set(item.canonical, (have.get(item.canonical) ?? 0) + converted);
    const current = expiresInDays.get(item.canonical);
    expiresInDays.set(item.canonical, current === undefined ? item.expiresInDays : Math.min(current, item.expiresInDays));
  }
  return { have, expiresInDays, unresolved };
}

// ------------------------------------------------------------------------------ batches

/**
 * Servings one dish is cooked to produce — exactly what the user asked for, nothing derived.
 *
 * This was `people × NIGHTS_PER_DISH`, a hardcoded "cook once, eat twice" rule. It made the number
 * on screen disagree with the number in the model, and it decided on the user's behalf how long
 * their food should last. If someone wants leftovers they can say so by asking for more servings.
 */
export function servingsPerDish(input: PlanInput): number {
  return Math.max(1, input.servingsPerMeal);
}

/**
 * Batches for one dish — **deliberately independent of the rest of the selection.**
 *
 * It used to spread a fixed total across whatever was chosen, so dishes shrank each other. That
 * made the cart non-monotonic: {honey, lemon, buffalo} cost $82.33 while {honey, buffalo} cost
 * $83.85, because dropping to two dishes forced the survivors from two batches to three. A superset
 * cost less than its subset, so removing a dish could charge you.
 *
 * Depending only on `servingsPerMeal` keeps adding strictly additive: a new dish can only raise
 * required quantities, so it can only raise the total. Monotonicity by construction rather than by
 * luck. `meals` is a target you fill, never a pot that gets divided.
 */
export function batchesFor(recipe: Recipe, input: PlanInput): number {
  return Math.max(1, Math.ceil(servingsPerDish(input) / recipe.baseServings));
}

/** One selected recipe is one meal, so the target IS the meal count. The cap in step 03. */
export function dishesNeeded(input: PlanInput): number {
  return Math.max(1, input.meals);
}

// ---------------------------------------------------------------------------- the cart

export type Cart = {
  items: ShoppingItem[];
  cash: number;
  purchasedUnits: number;
  consumedUnits: number;
  carryoverValue: number;
  pantrySavings: number;
};

/**
 * The cart is a pure function of the SET of selected recipes.
 *
 * Demand is aggregated across the whole set and the pantry is subtracted exactly ONCE, which is
 * what stops two recipes both claiming the same 8 oz of kale. No threaded state, no mutation, and
 * therefore no way for a scorer and a committer to drift apart.
 */
export function cartCost(recipeIds: string[], pantry: ResolvedPantry, input: PlanInput): Cart {
  const recipes = RECIPES.filter((recipe) => recipeIds.includes(recipe.id));
  const demand = new Map<string, number>();

  // Batches are sized from the set being COSTED, not from whatever is currently selected.
  //
  // This used `input` directly, so `batchesFor` read `input.selectedIds.length` for the session
  // count — meaning a hypothetical cart ("what would adding this cost?") was batched against the
  // real selection instead of the hypothetical one. cartCost was therefore not a pure function of
  // its set argument, despite being documented as one.
  const setInput: PlanInput = { ...input, selectedIds: recipeIds };

  for (const recipe of recipes) {
    const batches = batchesFor(recipe, setInput);
    for (const ingredient of recipe.ingredients) {
      if (ingredient.optional) continue;
      demand.set(ingredient.canonical, (demand.get(ingredient.canonical) ?? 0) + ingredient.amount * batches);
    }
  }

  return costDemand(demand, pantry);
}

/**
 * Prices an explicit ingredient demand against the pantry.
 *
 * Split out of `cartCost` so the v2 week — where each cook states the portions it produces, rather
 * than having a batch count derived for it — can be priced by the same code. Everything that makes
 * `cartCost` trustworthy lives here: the pantry is subtracted exactly once across the whole demand,
 * packages are chosen for the aggregate shortfall rather than per recipe, and the function is pure
 * in its arguments. Two callers, one arithmetic, so the invariants in invariants.test.ts hold for
 * both.
 */
export function costDemand(demand: Map<string, number>, pantry: ResolvedPantry): Cart {
  const items: ShoppingItem[] = [];
  let cash = 0;
  let purchasedUnits = 0;
  let consumedUnits = 0;
  let carryoverValue = 0;
  let pantrySavings = 0;

  for (const [canonical, need] of demand) {
    const definition = getIngredient(canonical);
    const unitPrice = referencePrice(definition);
    const have = pantry.have.get(canonical) ?? 0;
    pantrySavings += Math.min(need, have) * unitPrice;

    const missing = Math.max(0, need - have);
    // `assumedOwned` replaces a hardcoded staples Set: salt, pepper and water only, capped and
    // checked by validation instead of quietly making every total look better.
    if (missing <= EPSILON || definition.assumedOwned) continue;

    const sku = chooseSKUs(definition, missing);
    cash += sku.cash;
    purchasedUnits += sku.size;
    consumedUnits += missing;
    carryoverValue += sku.leftover * unitPrice;

    items.push({
      canonical,
      name: definition.label,
      packages: sku.picks.map((pick) => ({ count: pick.count, label: pick.pack.label, price: pick.pack.price })),
      totalLabel: sku.picks.map((pick) => `${pick.count} × ${pick.pack.label}`).join(' + '),
      needLabel: `${round(missing)} ${definition.unit}`,
      missing: round(missing),
      cash: sku.cash,
      category: definition.category,
      leftover: sku.leftover
    });
  }

  items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return {
    items,
    cash: round(cash),
    purchasedUnits,
    consumedUnits,
    carryoverValue: round(carryoverValue),
    pantrySavings: round(pantrySavings)
  };
}

// ----------------------------------------------------------------------- recipe scoring

export type RecipeScore = {
  recipeId: string;
  /** RANKING ONLY. Amortized, minus waste credit, over servings made. Never render this. */
  perServing: number;
  /** What the ingredients actually cost. This is the displayable number. */
  cash: number;
  wasteCredit: number;
  batches: number;
  made: number;
  /** Canonicals of at-risk pantry stock this recipe would use up. */
  rescues: string[];
};

/**
 * Scores one recipe against the ORIGINAL pantry, always.
 *
 * Card prices must not move because the user selected a different card. The cost of that choice is
 * that card prices are per-recipe estimates and do NOT sum to the cart — `cartCost` is the truth,
 * and the difference gets reported at selection time rather than discovered at checkout.
 */
export function scoreRecipe(recipe: Recipe, pantry: ResolvedPantry, input: PlanInput): RecipeScore {
  const batches = batchesFor(recipe, input);
  const made = batches * recipe.baseServings;
  let amortized = 0;
  let cash = 0;
  let wasteCredit = 0;
  const rescues: string[] = [];

  for (const ingredient of recipe.ingredients) {
    if (ingredient.optional) continue;
    const definition = getIngredient(ingredient.canonical);
    const unitPrice = referencePrice(definition);
    const need = ingredient.amount * batches;

    const have = pantry.have.get(ingredient.canonical) ?? 0;
    const taken = Math.min(need, have);
    if (taken > EPSILON) {
      const daysLeft = pantry.expiresInDays.get(ingredient.canonical) ?? 999;
      wasteCredit += taken * unitPrice * urgency(daysLeft);
      if (daysLeft <= 7) rescues.push(ingredient.canonical);
    }

    const missing = Math.max(0, need - have);
    if (missing <= EPSILON || definition.assumedOwned) continue;
    const sku = chooseSKUs(definition, missing);
    amortized += sku.amortized;
    cash += sku.cash;
  }

  return {
    recipeId: recipe.id,
    perServing: round((amortized - wasteCredit) / Math.max(1, made)),
    cash: round(cash),
    wasteCredit: round(wasteCredit),
    batches,
    made,
    rescues
  };
}

// --------------------------------------------------------------------------------- plan

export function optimizePlan(input: PlanInput): PlanResult {
  const pantry = resolvePantry(input.pantry);
  const recipes = RECIPES.filter((recipe) => input.selectedIds.includes(recipe.id));
  const cart = cartCost(input.selectedIds, pantry, input);
  const servingsNeeded = Math.max(1, input.meals) * servingsPerDish(input);
  const sessions = cookSessions(input);

  // A sequence, not a calendar: most perishable first, so fresh things get eaten before they turn.
  // Prefers the pantry's own expiry where we have it, falling back to the package shelf life.
  const perishability = (recipe: Recipe) => Math.min(
    ...recipe.ingredients.map((ingredient) => {
      const fromPantry = pantry.expiresInDays.get(ingredient.canonical);
      if (fromPantry !== undefined) return fromPantry;
      return INGREDIENT_REGISTRY.get(ingredient.canonical)?.shelfLifeDays ?? 365;
    })
  );

  const ordered = [...recipes].sort((a, b) => perishability(a) - perishability(b) || a.minutes - b.minutes);

  let servingsMade = 0;
  const sequence: CookStep[] = ordered.map((recipe, index) => {
    const batches = batchesFor(recipe, input);
    const servings = batches * recipe.baseServings;
    servingsMade += servings;
    const score = scoreRecipe(recipe, pantry, input);
    const note = score.rescues.length
      ? `Cook first — uses ${score.rescues.slice(0, 2).map((canonical) => getIngredient(canonical).label.toLowerCase()).join(' and ')} before they turn`
      : index === 0 ? 'Start here' : 'Keeps well — cook later in the week';
    return {
      order: index + 1,
      recipeId: recipe.id,
      name: recipe.name,
      batches,
      servings,
      coversMeals: Math.floor(servings / servingsPerDish(input)),
      minutes: recipe.minutes,
      minutesEstimated: recipe.minutesEstimated,
      sourceUrl: recipe.sourceUrl ?? recipe.providerUrl,
      note
    };
  });

  const subtotal = cart.cash;
  const deliveryFee = subtotal >= 35 ? 0 : 3.99;
  const bagFee = 0.3;
  const tip = Math.min(10, round(subtotal * 0.18));
  const total = round(subtotal + deliveryFee + bagFee + tip);

  // Honest, and unclamped. The old score was pinned to 52-98 and structurally incapable of
  // reporting a bad week. This is simply the share of what you buy that you actually use.
  const wasteScore = cart.purchasedUnits > 0
    ? Math.round((cart.consumedUnits / cart.purchasedUnits) * 100)
    : 100;

  const carryovers = cart.items
    .filter((item) => item.leftover > 0)
    .sort((a, b) => b.leftover - a.leftover)
    .slice(0, 5)
    .map((item) => `${item.name}: ${round(item.leftover)} ${getIngredient(item.canonical).unit} left over`);

  const mealsCovered = Math.floor(servingsMade / servingsPerDish(input));
  const shortfall = servingsNeeded - servingsMade;

  return {
    summary: `${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'} over ${sessions} cook `
      + `${sessions === 1 ? 'session' : 'sessions'}, covering ${mealsCovered} of ${input.meals} meals`
      + (shortfall > 0 ? ` — ${shortfall} servings short.` : '.'),
    sequence,
    servingsNeeded,
    servingsMade,
    mealsCovered,
    shoppingList: cart.items,
    subtotal,
    deliveryFee,
    bagFee,
    tip,
    total,
    pantrySavings: cart.pantrySavings,
    mealKitEquivalent: round(servingsMade * MEAL_KIT_PER_SERVING),
    wasteScore,
    carryoverValue: cart.carryoverValue,
    carryovers,
    unresolvedPantry: pantry.unresolved,
    // Stated plainly rather than gamed. Claiming a pantry item can push the total back under $35
    // and re-add the delivery fee; that is accepted, because padding the cart to hold the
    // threshold is exactly the waste this product exists to prevent.
    freeDeliveryGap: deliveryFee > 0 && subtotal > 0 ? round(35 - subtotal) : null
  };
}
