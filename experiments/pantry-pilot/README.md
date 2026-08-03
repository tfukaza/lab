# Pantry Pilot

A local SvelteKit prototype for “meal kits from your grocery cart”. Three steps: say what’s in the fridge, pick what sounds good — or tap “Pick for me” — and send one low-waste grocery order to DoorDash.

## The three steps

| Step | Route | What happens |
| --- | --- | --- |
| 1 · Fridge | `/fridge` | One-tap staples and a typeahead over the closed vocabulary. Entirely skippable. |
| 2 · Pick | `/pick` | One grid, recommendation-ordered: meals that rescue expiring food come first with the reason on the card. Search (the landing hero’s craving lands here), a few data-backed filters, a quiet `Feeds` control, and a secondary **Pick for me** that fills the selection from the engine. |
| 3 · Order | `/order` | The shopping list with one-tap “I already have this”, a delivered total shown as an honest **range**, and two ways out: a DoorDash handoff that creates a *cart, never an order*, and **Copy order for an AI agent**. |

Steps are signposts, not gates — jump anywhere, skip anything. `/details` holds the full breakdown (cook-first sequence, waste forecast, reconciling cost audit, variety check) one link off the fast path.

### Ordering, v1: hand the list to an agent

**Copy order for an AI agent** puts a self-contained markdown brief on the clipboard — the shopping list as embedded JSON (our labels *plus aliases*, needed quantities, package hints, price estimates), the store id, and instructions for any agent with `dd-cli` access. Paste it into the agent you trust and it does the shopping.

This is deliberate, not a stopgap dressed up: our ingredient names are the planner's canonical labels, not the store's product names, and the live-price e2e (`DD_MODE=live-read npx vitest run scripts/dd-prices.spec.mjs`) showed what mechanical matching does with that — a "cornstarch" search confidently returned cornstarch *baby powder*. An agent reading the live catalog resolves names, availability, package sizes and substitutions with judgment. The handoff's instructions carry this repo's own money rule with them: build the cart, report it, and **never place the order without the human's explicit confirmation**.

Direct wiring exists behind its guards for later (`DD_MODE=live-order`, curated item ids required, per-order token in `DD_ORDER_CONFIRMATION`) — see `src/lib/server/dd.ts` and `scripts/lib/dd-adapter.mjs`.

## The CLI

The three steps are also a terminal surface — same engine, same filters, same estimates, so an agent (or a human in a hurry) never needs the browser:

```sh
npm run cli -- recipes --filter seafood                # browse/search the catalog
npm run cli -- plan --count 3 --feeds 2                # recommendation pick + full shopping list
npm run cli -- plan --count 3 --optimize cheapest \
  --fridge "kale:16oz:2d, brown rice:15oz"             # exact-search the cheapest set for YOUR fridge
npm run cli -- plan --count 3 --handoff                # print the dd-cli agent ordering brief
npm run cli -- browse                                  # open the web app; the list returns HERE
```

`--optimize` is the set optimizer: an exhaustive search of every combination over the ~30 best-ranked candidates, scored by **true set cost** (`cartCost` — packages shared across recipes, the fridge claimed exactly once), with pairwise variety as a constraint. Objectives: `cheapest`, `per-serving` (cost efficiency — big batches win), `use-fridge` (urgency-weighted credit for rescuing what's expiring), and `gourmet` (showpiece cooking: ambitious all-entree sets with maximum variety spread — cost reported, not optimized).

On the web, the same objectives are the **plan styles** next to Pick for me: Surprise · Budget · Gourmet · Fridge-first. Every auto-plan obeys the **substance rule**: recipes carry an `entree` / `light` / `side` label, sides never fill a meal slot, and light meals (brothy soups, salads, tofu plates) are capped at one in three — so the Budget plan can't win by proposing three bowls of hummus. Manual picking is deliberately unrestricted. When a filtered pool can't satisfy the rule, the plan is still produced and the waiver is stated. It prints the **top 3 sets with their tradeoffs**, then the full list for the winner — measured against the default pick it roughly *halved* the grocery bill ($36.70 vs $73.16). Search bounds are always stated in the output.

`browse` spawns the local web app, opens `/pick`, and waits: pick meals by hand, press **Finish — send this list to the terminal** on the Order page, and the CLI prints the shopping list and shuts the server down.

The CLI never orders. Output ends at the ingredient list or the `--handoff` brief, and the brief instructs the receiving agent to build a cart, report it, and stop for explicit human confirmation.

An earlier iteration made the planner the primary interface: a natural-language brief, a scheduled week with linked leftover dinners, a four-mode review shell. It closed its review findings and was rolled back for being too much product between a hungry person and their groceries. What survived is everything that cost no interaction: **Pick for me** is the same engine (complete, variety-checked, budget-screened, from bundled data in about a millisecond), estimates are still ranges because every catalog price is a category default, extra portions are shown as `makes 4 · covers 2 meals` instead of being scheduled, and a cart is still never called an order.

## Run locally

```sh
cp .env.example .env
npm run dev --workspace @exist-lab/pantry-pilot
```

Open `http://127.0.0.1:5176`.

`OPENROUTER_API_KEY` is optional. When present, the server normalizes pantry ingredient names with OpenRouter before the deterministic optimizer runs. Without a key—or if the API is unavailable—the app falls back to a small local alias table.

The current grocery catalog and delivery fees are prototype data. A future DoorDash adapter can replace that boundary without changing the planning engine.

## Refresh the recipe catalog

The checked-in catalog contains 96 curated dinners: 18 local seeds and 78 attributed recipes imported through the official TheMealDB API. The app does not fetch recipe data at runtime.

```sh
npm run recipes:import --workspace @exist-lab/pantry-pilot
npm run recipes:validate --workspace @exist-lab/pantry-pilot
```

Importing requires `OPENROUTER_API_KEY` for structured time and serving inference. `THEMEALDB_API_KEY=1` is suitable for local development; configure a supporter key before a public or commercial deployment. Use `-- --dry-run`, `-- --refresh`, `-- --skip-fit`, or `-- --limit=24` to preview, refresh cached inferences, rebuild without re-running the fit pass, or create a smaller development catalog.

Imported nutrition remains `null` unless the source provides verified values. Package prices for unseen ingredients use visibly approximate category defaults until a store catalog adapter replaces them.

### Recipe fit metadata

A second inference pass classifies each recipe's difficulty, critical equipment, verified heat outcome, variety signature, scalability, and leftover safe-use bound. These are shown to people as verified facts before they choose a dinner, so three things are deliberately *not* left to the model:

- **Supported yields are derived, not inferred.** The model rules on whether a recipe halves or doubles; `deriveSupportedYields` produces the numbers. A recipe is never cooked to a yield it cannot produce.
- **Method implies equipment.** A recipe the model classified as roasted requires an oven whether or not it remembered to say so.
- **Chili sets a heat floor.** A dish with a non-optional chili is never labelled `not spicy`, because that label is a filter other people's hard constraints depend on.

Human rulings that override the model live in `scripts/lib/fit-overrides.mjs`, the same propose → review → commit pattern as the ingredient vocabulary. A recipe missing any required field is **baseline-ineligible**: still browsable, never recommended. The 18 local seed recipes carry no instruction text and are ineligible until someone writes it — synthesising cooking steps would put invented technique behind a "verified instructions" claim.
