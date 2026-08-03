import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { ELIGIBLE_RECIPES, INGREDIENT_REGISTRY, PANTRY_OPTIONS, RECIPES, type PantryUnit, type Recipe } from '../lib/recipes';
import { optimizePlan, resolvePantry, type PantryItem } from '../lib/planner';
import { buildGrid } from '../lib/recommend';
import { pickForMe, weekFromSelection, coversMeals } from '../lib/pick';
import { estimateWeek, formatMoney } from '../lib/estimate';
import { optimizeSet, type Objective } from '../lib/optimize';
import { buildAgentHandoff, HANDOFF_STORE_ID } from '../lib/handoff';

/**
 * pantry-pilot — the app's three steps as a terminal surface, for agents and for humans in a hurry.
 *
 *   recipes   browse/search the catalog (step 2's grid, as text)
 *   plan      an ideal combination + full ingredient list — the whole flow, headless
 *   browse    spawn the web app, pick by hand, get the list back in the terminal
 *
 * Everything below the argument parsing reuses the web app's engine verbatim: same filters, same
 * recommendation ranking, same optimizer, same estimates, same agent handoff. The CLI is a THIRD
 * client of the engine, not a second implementation of it.
 *
 * What the CLI will not do is order. Its output ends at the ingredient list or the dd-cli agent
 * brief, and the brief carries the no-order-without-explicit-confirmation rule with it.
 */

// ------------------------------------------------------------------------------ arg parsing

export type Args = {
  command: string;
  flags: Map<string, string | true>;
};

/** `--flag value` and `--flag` both supported; unknown flags surface as errors at use sites. */
export function parseArgs(argv: string[]): Args {
  const [command = 'help', ...rest] = argv;
  const flags = new Map<string, string | true>();
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token.startsWith('--')) continue;
    const name = token.slice(2);
    const next = rest[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags.set(name, next);
      index += 1;
    } else {
      flags.set(name, true);
    }
  }
  return { command, flags };
}

function intFlag(flags: Args['flags'], name: string, fallback: number): number {
  const raw = flags.get(name);
  if (raw === undefined || raw === true) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : fallback;
}

// ------------------------------------------------------------------------------ fridge spec

/**
 * `--fridge "kale:16oz:2d, brown rice:15oz, egg:6count"` → PantryItem[].
 *
 * Names resolve through the registry's labels AND aliases — the same closed vocabulary the web
 * fridge uses. An unknown name is an ERROR that names close options; a guessed ingredient would
 * silently remove something from the order, which is the one failure that breaks a dinner.
 */
export function parseFridge(spec: string): { pantry: PantryItem[]; errors: string[] } {
  const pantry: PantryItem[] = [];
  const errors: string[] = [];
  const entries = spec.split(',').map((entry) => entry.trim()).filter(Boolean);

  for (const [index, entry] of entries.entries()) {
    const [rawName, rawAmount, rawDays] = entry.split(':').map((part) => part.trim());
    const name = (rawName ?? '').toLowerCase();

    // Exact match on canonical, label, or alias first; then SUBSTRING match, but only when it is
    // unambiguous — "scallion" matches the alias "scallions" and nothing else, so it resolves;
    // "pepper" matches several and is an error listing them. This mirrors the web fridge's
    // substring typeahead while keeping the guess-averse rule: ambiguity is a question back to
    // the user, never a coin flip that silently removes something from the order.
    const exact =
      PANTRY_OPTIONS.find((option) => option.canonical === name || option.label.toLowerCase() === name) ??
      PANTRY_OPTIONS.find((option) => option.aliases?.some((alias) => alias.toLowerCase() === name));
    const partial = exact ? [] : PANTRY_OPTIONS.filter((option) =>
      option.label.toLowerCase().includes(name) ||
      option.aliases?.some((alias) => alias.toLowerCase().includes(name))
    );
    const match = exact ?? (partial.length === 1 ? partial[0] : undefined);
    if (!match) {
      errors.push(`"${rawName}" is not in the ingredient vocabulary.`
        + (partial.length ? ` Did you mean: ${partial.slice(0, 4).map((option) => option.label).join(', ')}?` : ''));
      continue;
    }

    const definition = INGREDIENT_REGISTRY.get(match.canonical)!;
    let quantity = definition.unit === 'count' ? 2 : 8;
    let unit: PantryUnit = definition.unit;
    if (rawAmount) {
      const parsed = rawAmount.match(/^([\d.]+)\s*(oz|lb|count|cup|tbsp|tsp)?$/);
      if (!parsed) {
        errors.push(`"${entry}": amount "${rawAmount}" should look like 16oz, 1.5lb, or 6count.`);
        continue;
      }
      quantity = Number.parseFloat(parsed[1]);
      unit = (parsed[2] as PantryUnit) ?? definition.unit;
    }

    let expiresInDays = Math.min(definition.shelfLifeDays, 30);
    if (rawDays) {
      const parsed = rawDays.match(/^(\d+)\s*d?$/);
      if (parsed) expiresInDays = Number.parseInt(parsed[1], 10);
      else errors.push(`"${entry}": days "${rawDays}" should look like 2d or 2.`);
    }

    pantry.push({ id: `cli-${index}`, canonical: match.canonical, quantity, unit, expiresInDays });
  }
  return { pantry, errors };
}

// ------------------------------------------------------------------------------ pools & filters

export const FILTERS = ['meatless', 'chicken', 'seafood', 'quick', 'easy'] as const;

/** Mirrors /pick's chips exactly, so the CLI and the web agree on what "seafood" means. */
export function matchesFilter(recipe: Recipe, filter: string): boolean {
  switch (filter) {
    case 'meatless': return recipe.vegetarian;
    case 'chicken': return recipe.category === 'Chicken';
    case 'seafood': return recipe.category === 'Seafood';
    case 'quick': return recipe.minutes <= 15;
    case 'easy': return recipe.fit?.difficulty === 'easy';
    default: return true;
  }
}

export function matchesSearch(recipe: Recipe, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [recipe.name, recipe.area, recipe.category, ...recipe.ingredients.map((item) => item.canonical)]
    .some((value) => value.toLowerCase().includes(q));
}

/** The filtered catalog in recommendation order — same ranking the /pick grid shows. */
export function buildPool(options: { search?: string; filter?: string; pantry: PantryItem[]; feeds: number }): string[] {
  const resolved = resolvePantry(options.pantry);
  const input = { selectedIds: [], pantry: options.pantry, meals: 3, servingsPerMeal: options.feeds };
  const grid = buildGrid(resolved, input, { seed: 1 });
  const rank = new Map(grid.cards.map((card, index) => [card.recipeId, index]));

  return RECIPES
    .filter((recipe) => matchesSearch(recipe, options.search ?? ''))
    .filter((recipe) => !options.filter || matchesFilter(recipe, options.filter))
    .sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999))
    .map((recipe) => recipe.id);
}

// ------------------------------------------------------------------------------ output

function fitLine(recipe: Recipe): string {
  const parts = [`${recipe.minutesEstimated ? '~' : ''}${recipe.minutes} min`];
  if (recipe.fit) {
    parts.push(recipe.fit.difficulty);
    if (recipe.fit.heat !== 'not_spicy') parts.push(recipe.fit.heat.replace('_', ' '));
    if (recipe.fit.substance !== 'entree') parts.push(recipe.fit.substance);
  } else {
    parts.push('browse-only');
  }
  return parts.join(' · ');
}

export function formatRecipes(options: { search?: string; filter?: string; json: boolean }): string {
  const eligible = new Set(ELIGIBLE_RECIPES.map((recipe) => recipe.id));
  const matched = RECIPES
    .filter((recipe) => matchesSearch(recipe, options.search ?? ''))
    .filter((recipe) => !options.filter || matchesFilter(recipe, options.filter))
    .sort((a, b) => Number(eligible.has(b.id)) - Number(eligible.has(a.id)) || a.name.localeCompare(b.name));

  if (options.json) {
    return JSON.stringify(matched.map((recipe) => ({
      id: recipe.id,
      name: recipe.name,
      category: recipe.category,
      minutes: recipe.minutes,
      difficulty: recipe.fit?.difficulty ?? null,
      heat: recipe.fit?.heat ?? null,
      substance: recipe.fit?.substance ?? null,
      recommendable: eligible.has(recipe.id)
    })), null, 2);
  }

  const lines = [`${matched.length} recipes` + (options.filter ? ` · ${options.filter}` : '') + (options.search ? ` · "${options.search}"` : '')];
  for (const recipe of matched) {
    lines.push(`  ${recipe.id.padEnd(20)} ${recipe.name.slice(0, 44).padEnd(46)} ${fitLine(recipe)}`);
  }
  return lines.join('\n');
}

export type PlanOutput = {
  meals: { id: string; name: string; covers: string }[];
  shoppingList: { name: string; buy: string; need: string; estimated: number }[];
  groceries: { low: number; high: number };
  delivered: { low: number; high: number };
  alternatives?: { rank: number; names: string[]; cash: number; perServing: number; pantrySavings: number }[];
  varietyRelaxed?: boolean;
  substanceRelaxed?: boolean;
  searched?: { window: number; combos: number };
};

/** The complete headless plan: selection → list → totals, plus the optimizer's comparison table. */
export function computePlan(options: {
  count: number;
  feeds: number;
  search?: string;
  filter?: string;
  pantry: PantryItem[];
  optimize?: Objective | null;
  top: number;
  salt: number;
  selectedIds?: string[];
}): { output: PlanOutput; ids: string[] } {
  const pool = buildPool(options);
  let ids: string[];
  let alternatives: PlanOutput['alternatives'];
  let varietyRelaxed: boolean | undefined;
  let substanceRelaxed: boolean | undefined;
  let searched: PlanOutput['searched'];

  if (options.selectedIds?.length) {
    ids = options.selectedIds;
  } else if (options.optimize) {
    const result = optimizeSet({
      count: options.count,
      feeds: options.feeds,
      pantry: options.pantry,
      pool,
      objective: options.optimize,
      top: options.top
    });
    ids = result.sets[0]?.ids ?? [];
    alternatives = result.sets.map((set, index) => ({
      rank: index + 1,
      names: set.names,
      cash: set.cash,
      perServing: set.perServing,
      pantrySavings: set.pantrySavings
    }));
    varietyRelaxed = result.varietyRelaxed;
    substanceRelaxed = result.substanceRelaxed;
    searched = result.searched;
  } else {
    ids = pickForMe({ count: options.count, pool, salt: options.salt });
  }

  const result = optimizePlan({
    selectedIds: ids,
    pantry: options.pantry,
    meals: Math.max(1, ids.length),
    servingsPerMeal: options.feeds
  });
  const estimate = estimateWeek(weekFromSelection(ids, options.feeds, resolvePantry(options.pantry)), resolvePantry(options.pantry));

  const output: PlanOutput = {
    meals: ids.map((id) => {
      const recipe = RECIPES.find((candidate) => candidate.id === id)!;
      return { id, name: recipe.name, covers: coversMeals(recipe, options.feeds).label };
    }),
    shoppingList: result.shoppingList.map((item) => ({
      name: item.name,
      buy: item.totalLabel,
      need: item.needLabel,
      estimated: item.cash
    })),
    groceries: estimate.subtotal,
    delivered: estimate.delivered,
    alternatives,
    varietyRelaxed,
    substanceRelaxed,
    searched
  };
  return { output, ids };
}

export function formatPlan(output: PlanOutput, options: { json: boolean }): string {
  if (options.json) return JSON.stringify(output, null, 2);

  const lines: string[] = [];
  if (output.alternatives?.length) {
    lines.push(`Top sets (searched ${output.searched?.combos ?? '?'} combinations over the ${output.searched?.window ?? '?'} best candidates):`);
    for (const alt of output.alternatives) {
      lines.push(`  #${alt.rank}  $${alt.cash.toFixed(2)} groceries · $${alt.perServing.toFixed(2)}/serving`
        + (alt.pantrySavings > 0 ? ` · fridge saves $${alt.pantrySavings.toFixed(2)}` : '')
        + `  ${alt.names.join(' + ')}`);
    }
    if (output.varietyRelaxed) lines.push('  (variety constraint waived — the filtered pool is too alike)');
    if (output.substanceRelaxed) lines.push('  (light-meal cap waived — the filtered pool has too few full entrees)');
    lines.push('');
  }

  lines.push('Meals:');
  for (const meal of output.meals) lines.push(`  ${meal.name}  (${meal.covers})`);
  lines.push('');
  lines.push(`Shopping list (${output.shoppingList.length} items):`);
  for (const item of output.shoppingList) {
    lines.push(`  ${item.name.padEnd(22)} ${item.buy.padEnd(24)} need ${item.need.padEnd(12)} ~$${item.estimated.toFixed(2)}`);
  }
  lines.push('');
  lines.push(`Groceries ${formatMoney(output.groceries)} · delivered ${formatMoney(output.delivered)} (catalog estimates)`);
  return lines.join('\n');
}

// ------------------------------------------------------------------------------ browse mode

/**
 * The app directory, injected by bin/pantry-pilot.mjs.
 *
 * NOT derived from import.meta.url here: this file executes as the esbuild bundle at
 * dist/cli.mjs — one level shallower than its source at src/cli/main.ts — so a relative
 * resolution silently lands one directory too high and vite spawns against nothing. The bin
 * script is the one file that runs from its real location, so it owns the path.
 */
let APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function waitFor(url: string, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function openBrowser(url: string) {
  const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  spawn(command, [url], { stdio: 'ignore', detached: true }).unref();
}

/**
 * Spawns the web app, waits for the human to pick and press Finish on /order, and returns their
 * selection. The dev server's lifetime IS the session: killed on completion, SIGINT, or timeout.
 */
async function browse(options: { port: number; open: boolean; timeoutMs: number }): Promise<{ selectedIds: string[]; feeds: number; pantry: PantryItem[] } | null> {
  const base = `http://127.0.0.1:${options.port}`;
  let child: ChildProcess | null = null;

  const cleanup = () => { child?.kill(); };
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  try {
    child = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(options.port), '--strictPort'], {
      cwd: APP_DIR,
      stdio: 'ignore'
    });

    if (!(await waitFor(base, 30_000))) {
      console.error(`The app did not come up on port ${options.port}. Is something else using it?`);
      return null;
    }

    const pickUrl = `${base}/pick?cli=1`;
    if (options.open) openBrowser(pickUrl);
    console.error(`Pick your meals in the browser: ${pickUrl}`);
    console.error('When you are done, press "Finish — send this list to the terminal" on the Order page.');

    const deadline = Date.now() + options.timeoutMs;
    while (Date.now() < deadline) {
      try {
        const response = await fetch(`${base}/api/cli-handoff`);
        const payload = await response.json();
        if (payload.ready) {
          return { selectedIds: payload.selectedIds, feeds: payload.feeds, pantry: payload.pantry ?? [] };
        }
      } catch { /* server hiccup — keep polling */ }
      await new Promise((r) => setTimeout(r, 500));
    }
    console.error('Timed out waiting for the browser session.');
    return null;
  } finally {
    cleanup();
  }
}

// ------------------------------------------------------------------------------ entry

const HELP = `pantry-pilot — meal planning from the terminal

  recipes  [--search q] [--filter meatless|chicken|seafood|quick|easy] [--json]
  plan     [--count N] [--feeds N] [--search q] [--filter f]
           [--fridge "kale:16oz:2d, brown rice:15oz"]
           [--optimize [cheapest|per-serving|use-fridge|gourmet]] [--top N]
           [--salt N] [--json | --handoff]
  browse   [--feeds N] [--port 5199] [--no-open] [--json | --handoff]

plan picks meals for you: recommendation-ranked by default, or --optimize to search exhaustively for
the cheapest / most cost-efficient / most fridge-using set. --handoff prints an ordering brief for
an AI agent with dd-cli; the brief forbids placing an order without your explicit confirmation.
browse opens the web app so you pick by hand; the list comes back to this terminal.`;

export async function run(argv: string[], options: { appDir?: string } = {}): Promise<number> {
  if (options.appDir) APP_DIR = options.appDir;
  const { command, flags } = parseArgs(argv);
  const json = flags.has('json');

  if (command === 'help' || flags.has('help')) {
    console.log(HELP);
    return 0;
  }

  if (command === 'recipes') {
    console.log(formatRecipes({
      search: typeof flags.get('search') === 'string' ? String(flags.get('search')) : undefined,
      filter: typeof flags.get('filter') === 'string' ? String(flags.get('filter')) : undefined,
      json
    }));
    return 0;
  }

  if (command === 'plan' || command === 'browse') {
    let pantry: PantryItem[] = [];
    let selectedIds: string[] | undefined;
    let feeds = intFlag(flags, 'feeds', 2);

    if (command === 'plan') {
      const fridgeSpec = flags.get('fridge');
      if (typeof fridgeSpec === 'string') {
        const parsed = parseFridge(fridgeSpec);
        if (parsed.errors.length) {
          for (const error of parsed.errors) console.error(`fridge: ${error}`);
          return 1;
        }
        pantry = parsed.pantry;
      }
    } else {
      const session = await browse({
        port: intFlag(flags, 'port', 5199),
        open: !flags.has('no-open'),
        timeoutMs: 15 * 60 * 1000
      });
      if (!session) return 1;
      selectedIds = session.selectedIds;
      feeds = session.feeds;
      pantry = session.pantry;
    }

    const optimizeFlag = flags.get('optimize');
    const objective: Objective | null =
      optimizeFlag === undefined ? null
      : optimizeFlag === true ? 'cheapest'
      : (['cheapest', 'per-serving', 'use-fridge', 'gourmet'].includes(String(optimizeFlag)) ? String(optimizeFlag) as Objective : null);
    if (optimizeFlag !== undefined && objective === null) {
      console.error(`--optimize must be cheapest, per-serving, use-fridge, or gourmet (got "${optimizeFlag}").`);
      return 1;
    }

    const { output, ids } = computePlan({
      count: intFlag(flags, 'count', 3),
      feeds,
      search: typeof flags.get('search') === 'string' ? String(flags.get('search')) : undefined,
      filter: typeof flags.get('filter') === 'string' ? String(flags.get('filter')) : undefined,
      pantry,
      optimize: objective,
      top: intFlag(flags, 'top', 3),
      salt: intFlag(flags, 'salt', 0),
      selectedIds
    });

    if (flags.has('handoff')) {
      const result = optimizePlan({ selectedIds: ids, pantry, meals: Math.max(1, ids.length), servingsPerMeal: feeds });
      const estimate = estimateWeek(weekFromSelection(ids, feeds, resolvePantry(pantry)), resolvePantry(pantry));
      const mealNames = ids.map((id) => RECIPES.find((recipe) => recipe.id === id)!.name);
      console.log(buildAgentHandoff({ result, mealNames, feeds, estimate, storeId: HANDOFF_STORE_ID }));
    } else {
      console.log(formatPlan(output, { json }));
    }
    return 0;
  }

  console.error(`Unknown command "${command}".\n`);
  console.log(HELP);
  return 1;
}
