# Independent Pantry Pilot product/UX concepts

## Executive summary

### Outcome ladder and product contract

| Level | Outcome |
|---|---|
| Immediate job | Choose food worth eating and determine which ingredients are genuinely missing. |
| Proof of completion | A reviewed, available, correctly sized DoorDash basket whose delivered price and assumptions are explicit, with a safe handoff or a clear recovery path. |
| Higher-level goal | Put appealing meals on the table with less deciding, checking, spending, and discarding—without joining a subscription. |

The target product contract should be: **show a credible meal outcome before asking for a kitchen audit; ask about owned food only when an answer can change the meal or basket; then make price, availability, package leftovers, and DoorDash status inspectable and reversible.** “No subscription” is durable. Pantry-first entry, four numbered routes, statelessness, one recipe per meal, whole-batch surplus handling, and a single waste percentage are implementation hypotheses.

### Recommendation

Select a **craving-first, basket-aware workbench**, synthesized only after comparison from pre-inspection concepts P2 and P3:

1. Start with appetizing meals and lightweight constraints; make recipe details, dietary fit, servings, and an explicitly approximate basket range available before inventory work.
2. Once a meal is shortlisted, ask only ownership questions that can alter its purchases or ranking. “None,” “not sure,” and edit-later remain valid.
3. Move the shortlist into one responsive review surface linking `Want`, `Have`, `Missing`, and `DoorDash quote`. Changes update a visible delivered-cost delta and package leftovers, with undo/history—not four equally loud dashboard panels.
4. Ask for location/store only when a live quote is requested. Distinguish `catalog estimate`, `availability checked`, `DoorDash cart created`, and `order placed`; never style them as one state.
5. Keep local, optional pantry reuse and package-aware multi-meal optimization underneath the interaction. Do not require an account or subscription.

This wins because it combines P2’s fastest route to appetite value with P3’s trust and recoverability, while the current deterministic planner can remain an engine rather than dictate the entry sequence. P8 (cart-gap optimizer) is a strong later fast path for decisive users, not the primary first-run architecture.

### Overall assessment and three highest-leverage actions

Pantry Pilot has a coherent differentiation, a thoughtful deterministic planning core, a safe mock-first ordering boundary, an always-visible grocery running total during selection, and an unusually good recognition-based correction idea at the shopping list. Its current experience nevertheless cannot complete the durable job: it promises “real prices” and a delivered order before store/location context, while all 613 package records are estimates, no ingredient has a verified store mapping, and the visible cart action is simulated. The experience also begins first-time users with invented pantry stock, asks for high-uncertainty quantities and expiry values before showing meal value, and removes free step navigation below 1050 px.

The three most important actions are:

1. **Make the contract truthful now:** remove invented pantry state and silent garlic ownership; label every price by confidence; replace cash/waste claims that the current math cannot support; call the result a planning estimate until a verified DoorDash quote exists.
2. **Prototype the target value order before rebuilding:** compare meal-first plus just-in-time ownership questions against the current pantry-first sequence using the falsification protocol below.
3. **Treat fulfillment as product architecture:** require store/location and verified SKU coverage for an exact quote, surface unresolved/substitution states before commitment, and provide explicit DoorDash handoff and recovery.

## Method and limitations

This is an independent first-principles review dated 2026-08-01. The durable goal supplied in the assignment was the only product input used to generate P1–P8 below. The concept set was written into this file before opening the product plan, routes, stores, planner, recommendation logic, or CSS. After that provenance lock, the review inspected [README.md](../../README.md), [plan.md](../plan.md), [algorithm.md](../algorithm.md), [roadmap.md](../roadmap.md), every user-facing and API route under `src/routes`, the shared store, planner, recommendation and DoorDash boundaries, responsive CSS, catalog/registry summaries, and the test suites. No file under `docs/reviews/` other than this report was read, and no existing review—including `docs/registry-review.md`—was opened. The shared workspace changed during the review; all affected current sources and API probes were refreshed after the final observed edits. Where the draft plan and implementation diverge, this report treats the current implementation as behavior and the plan as intent.

### Browser limitation—material

The available in-app browser workflow was initialized, but its browser inventory was empty. Consequently:

- No desktop or mobile screen was visually rendered or interactively clicked in this review.
- No claim below is presented as observed visual behavior.
- Desktop/mobile findings are source-level inferences from markup and media queries, explicitly labeled as such.
- A local Vite server did answer HTTP 200 for `/`, `/pantry`, `/meals`, `/dinners`, and `/plan`; that proves route delivery, not layout, focus order, or usability.

A rendered follow-up remains required before implementation decisions involving hierarchy, clipping, focus behavior, touch ergonomics, or perceived clarity.

### Scenarios and verification

| Scenario | Evidence exercised | Limitation |
|---|---|---|
| First visit | Store initialization, hydration, pantry markup, empty-pantry recommendation tests | No clean-browser visual run; first-run behavior is inferred from code. |
| Happy path | POSTed six recipes plus expiring kale to `/api/plan`, then its shopping list to `/api/cart` | API observation, not UI interaction. Result: 29 shopping lines, $119.65 estimated delivery total; cart was mock, all 29 unresolved. |
| Empty pantry | Recommendation tests and empty-pantry API inputs | The grid is all seeded-random enticement in logic; perceived variety was not visually assessed. |
| Returning visit | `localStorage`/`sessionStorage` hydration and invalidation paths | Cross-session browser behavior was not executed. |
| Earlier decision changed | `setMeals`, invalidation subscriptions, over-target state, plan empty state | Meal selections are now preserved when the target falls; the unresolved over-target and result-loss behavior is source-observed, not user-observed. |
| Free navigation / direct route | HTTP smoke tests and header/CSS source | Mobile navigation behavior is inferred because the step nav is `display:none` below 1050 px. |
| Empty, zero-result, capped, loading, error, partial success | Empty-plan branch, search empty state, cap disabling, planning label, fetch paths, unresolved mock cart | Network failures were not injected through a browser. |

Two local computational probes add diagnostic evidence, not market evidence:

- Across the 96 catalog recipes planned singly for one two-serving meal with an empty pantry, only 24 produced a prototype total at least 40% below the app’s own meal-kit comparator; 28 were more expensive. These totals use estimated packages and fixed fee/tip rules, so they test claim consistency, not real savings.
- For “Bistek,” adding 12 oz of owned beef produced the same $19.76 subtotal and $27.61 total as an empty pantry while the result displayed $7.00 “Saved by your kitchen.” This follows the difference between consumed reference value and actual package cash delta in the planner.

Engineering checks passed on the refreshed snapshot: 74/74 Vitest tests, zero `svelte-check` diagnostics, and a successful production build. Passing implementation tests do not validate desirability, comprehension, price accuracy, accessibility, or waste reduction. There is no formal user research, production analytics, live inventory/price sample, actual DoorDash purchase, or longitudinal food-waste measurement in scope.

### Pre-inspection concept set

> **Provenance lock — 2026-08-01.** The concepts in this section were generated from only this durable product goal: a person tells the service what food they already have, chooses food they want to eat, and the service determines and sources the missing ingredients through DoorDash, reducing effort, cost, and waste without a subscription. Before recording them, the reviewer read only the now-removed legacy UX/product role prompt (formerly `.agents/roles/ux-product-manager.md`); no product plan, application route, store, planner implementation, CSS, or prior review had been inspected. Later sections distinguish anything changed after inspection. These are product architectures, not screen-style variants. Future reviews use `$review-product-ux`; this historical report did not.

### P1 — Pantry-led guided trip

**Mental model:** “Tell me what is in the kitchen, then help me turn it into dinner.”

1. Capture a rough pantry through search, recent-item reuse, barcode, receipt, photo, or voice.
2. Show meals ranked by owned-ingredient coverage, total missing cost, effort, and likely leftover use.
3. Let the person choose meals and servings.
4. Explain the ingredient gap, substitutions, package-size leftovers, fees, and confidence.
5. Hand a reviewed basket to DoorDash; preserve a reusable pantry snapshot after checkout.

This is the most conventional linear architecture. It makes waste reduction legible, but asks for work before proving value. It could fail if pantry capture is slower than checking the cupboard, if inventory becomes stale, or if ranking on owned-food coverage yields unappealing meals.

### P2 — Craving-first meal market

**Mental model:** “Show me food I would actually like; then make ordering only what I lack painless.”

1. Begin with appetizing meal choices filtered by time, budget, diet, and number of eaters—not pantry entry.
2. After a meal is shortlisted, show its ingredient checklist with likely household staples pre-grouped but not presumed owned.
3. Ask only the minimum ownership questions that materially affect the basket.
4. Compare fulfillment options and expose the final delivered-price range before handoff.
5. Learn confirmed on-hand items for the next visit.

This challenges pantry-first entry. It offers earlier emotional value and demands less speculative data entry. It could fail if pantry benefit feels tacked on, if attractive meals repeatedly become expensive at reconciliation, or if “likely staple” shortcuts create missing-ingredient failures.

### P3 — Persistent dinner workbench

**Mental model:** “Arrange tonight’s constraints, pantry, meal candidates, and basket together.”

This rejects a linear wizard. A single persistent workspace has four linked regions: `Have`, `Want`, `Missing`, and `Delivery`. A user can add or remove an ingredient, meal, serving, substitution, or store option in any order; every change visibly recalculates meal fit, unused food, missing quantities, and estimated delivered cost. The system offers a recommended next move without locking navigation.

It could fail by exposing too much machinery to someone who wants a fast answer, especially on mobile. Constant recalculation may feel unstable, inferred quantity math may appear falsely precise, and four live concepts may overwhelm first-time users.

### P4 — Conversational dinner brief

**Mental model:** “Tell a capable helper the situation in ordinary language.”

This also rejects a linear wizard. The opening prompt accepts statements such as “two adults, 30 minutes, use the spinach and chicken, under $25, nothing spicy.” The service returns two or three concrete dinner plans with owned, missing, substituted, and ordered ingredients shown as editable structured chips. Follow-up commands refine any constraint. A persistent summary and change history keep the conversation inspectable and reversible.

It could fail if free-form interpretation is unreliable, accessibility suffers behind a chat metaphor, users cannot discover supported constraints, or a persuasive tone obscures uncertain inventory, pricing, and substitution assumptions.

### P5 — Waste-rescue queue

**Mental model:** “Save the food most likely to be wasted, when it matters.”

The product opens on an actionable queue of expiring or surplus food, sourced from user confirmation, receipts, or prior sessions. Each item leads to a small set of meals that consume it, ranked by additional spend and effort. The person can ignore the queue and search meals. Delivery fills only the gaps; leftover package quantities return to the queue.

This is neither a conventional wizard nor a complete pantry audit. It could create the strongest waste behavior, but only after reliable inventory and freshness data exist. It could fail at first-use value, feel nagging, encourage bad food-safety judgments, or optimize for saving an ingredient at the expense of an appealing meal.

### P6 — Budget-basket meal composer

**Mental model:** “Give me the best dinner possible for this all-in spend.”

This challenges pantry-first entry. A person starts with a delivered-budget ceiling, time, servings, and dietary constraints. The system proposes complete meal baskets, then offers optional savings by confirming a short list of ingredients that may already be at home. The unit of choice is the meal-plus-delivery outcome, not a recipe alone.

It could fail because DoorDash fees, markups, stock, minimums, and substitutions make strict ceilings hard to honor. Budget optimization can also flatten taste and dietary nuance, while optional pantry confirmation may underdeliver on waste reduction.

### P7 — Meal-board portfolio optimizer

**Mental model:** “Choose several meals whose ingredients and delivery basket work well together.”

This rejects a linear wizard. A board lets the person compare and combine meal cards. Shared ingredients, package reuse, incremental basket cost, effort, and predicted leftovers update across the set. The system proposes swaps such as “choose tacos instead of curry to reuse the remaining cabbage.” Pantry items are one input to the optimization, not necessarily the entry point.

It could reduce per-meal cost and package waste better than single-meal planning, but may solve a weekly-planning problem the user did not ask for. It could fail through choice overload, uncertain future appetite, perishability errors, or an overly abstract optimization score.

### P8 — Cart-gap optimizer

**Mental model:** “I already know roughly what I want; make this order complete and remove waste.”

This challenges pantry-first entry. The user starts from a recipe, pasted meal link, recent meal, or partial DoorDash basket. The service translates it into required quantities, asks about only ambiguous owned items, removes unnecessary purchases, and suggests substitutions or an extra meal that consumes package leftovers before returning the revised basket.

It could have excellent time-to-value for decisive users but weak discovery for undecided users. It depends on reliable recipe parsing and basket interoperability, may inherit poor choices from the starting cart, and risks looking like a checkout utility rather than a repeatable food-planning product.

### Pre-inspection hypotheses to preserve for testing

- The decisive product moment may be seeing an honest **complete meal outcome**—food, missing items, quantities, fees, and leftovers—not finishing pantry entry or selecting a recipe.
- Pantry data probably has asymmetric value: asking whether the person owns six basket-changing ingredients may be valuable; cataloguing forty irrelevant items may not be.
- “Cost” can mean ingredient subtotal, delivered total, incremental spend, cost per serving, or future value of leftovers. The architecture must name which one it optimizes.
- DoorDash is not merely the last button. Availability, package sizes, merchant fragmentation, minimums, fees, substitutions, and handoff recovery can reshape which meal is best.
- Waste prevention may require package-aware multi-meal planning, freshness knowledge, or post-order inventory updates; pantry matching alone does not prove waste reduction.
- No-subscription is a business constraint and trust promise, not by itself a reason for the user to return. Repeat value must arise from saved state and faster/better outcomes without coercive lock-in.

## Current journey map

The current documented contract is “meal-kit dinners at grocery-store prices”: enter the pantry, size the week, choose dinners, and hand a basket to DoorDash, with an asserted “~40% less” and “nothing rots” promise ([plan.md:7–14](../plan.md#L7)). The intended audience—households who liked meal-kit decision relief but left because of price—is a documented hypothesis, not observed research.

| Stage | User question and requested action | Feedback/state carried | Friction, failure, and recovery |
|---|---|---|---|
| `/` entry | “Is this useful and worth starting?” Click `Build your plan`, or browse a dinner showcase that also links to `/dinners`. | Says no subscription/account, owned food is used first, packages and prices are real, and delivery is included ([landing:46–55](../../src/routes/+page.svelte#L46)). No task state yet. | Value proposition is concise, but its fulfillment and price certainty exceed current capability. Showcase links skip directly to dinner selection without carrying the chosen showcased meal. Recovery is simply leaving. |
| `/pantry` | “What do I own, how much, in what unit, and for how many days?” Edit five preloaded rows, tap staple chips, search a closed registry, or clear all ([pantry:76–123](../../src/routes/pantry/+page.svelte#L76)). | Global pantry updates recommendations and is saved locally after hydration. A prior-browser notice can ask “Still have these?” | First-run stock is invented; exact amount/unit/expiry demands are high-confidence-looking guesses. Unknown ingredients cannot be retained. `Clear all` is the only empty-kitchen path; the documented instant-skip message is absent. Custom picker semantics and repeated generic labels weaken keyboard/screen-reader recovery. |
| `/meals` | “How many meals and servings per meal?” Use two steppers. | Summary states literal arithmetic—six meals × two servings = 12—and asks for six dinners ([meals:20–45](../../src/routes/meals/+page.svelte#L20)). | The input is clear and matches the current plan. Whole recipe batches can still make surplus servings that later appear as extra “meals covered.” Lowering the meal target preserves existing picks but can leave an over-target state for manual cleanup ([store:119–133](../../src/lib/stores/plan.ts#L119)). |
| `/dinners` | “Which dishes sound good?” Search names/areas/categories/ingredients; filter six broad categories; select up to the computed cap. | Cards show image, title, time, occasional `Use it up` reason, and a rounded standalone grocery estimate; a live aggregate grocery subtotal and count/serving progress update ([dinners:45–122](../../src/routes/dinners/+page.svelte#L45)). | No recipe detail, ingredient list, dietary/allergen disclosure, source preview, delivered running total, price-confidence mark, or selected-meal review. Standalone card prices do not equal add/remove deltas or sum to the total. Empty-pantry enticement is random. The computed at-risk banner is not rendered. At cap, all other choices disable until a selected card is found and removed. |
| Build transition | “Turn these picks into a plan.” Press `Plan dinners`. | Button says `Planning…`; `/api/plan` returns a deterministic plan or an inline error. | Input mutation invalidates the prior result immediately. There is no durable draft/resume state beyond pantry data. |
| `/plan` advice | “What do I cook, buy, spend, and leave over?” Review cook sequence, estimated total, fee breakdown, meal-kit comparator, shopping list, pantry saving, and waste forecast. | Sequence is ordered by perishability; shopping lines expose packages and need. Direct visits without an in-memory result show an empty state and link to dinners ([plan:41–111](../../src/routes/plan/+page.svelte#L41)). | The surface mixes estimates, modeled savings, purchase utilization, and delivery language. Refresh loses the plan. The `+` correction has no visible undo; a failed recalculation is ignored and can collapse the result into the empty state. |
| `/plan` fulfillment | “Can DoorDash supply this?” Press `Review DoorDash cart`. | Default response is explicitly labeled simulated, reports unresolved items, and says no money was spent ([plan:114–132](../../src/routes/plan/+page.svelte#L114)). | There is no store/address choice, verified inventory, substitution review, handoff link, or visible order action. In current data, every ingredient lacks a verified DoorDash item ID. The durable job ends before sourcing. |
| Repeat, revise, exit | Return later, change an earlier step, or stop. | Pantry alone is stored locally; meal count, selections, plan, and cart live in memory. Desktop markup offers free step links. No account/subscription is required. | CSS removes step navigation below 1050 px and turns pantry rows into a 620 px horizontal scroller on narrow screens ([app.css:704–777](../../src/app.css#L704)). Backtracking is therefore browser-dependent on mobile; refresh cannot resume the decision. |

The conceptual journey is a funnel despite the “routes, but not a wizard” description. Desktop links make steps addressable, but every primary CTA is `Next`, later outputs depend on earlier state, and the mobile breakpoint removes the only visible free navigation. The strongest existing non-linear behavior is actually the shopping-list `+`: it lets recognition revise pantry assumptions at the moment they matter.

## What already works

- **Clear differentiation worth preserving.** “Use what you have,” no subscription, and one grocery fulfillment outcome are easier to understand than a generic recipe catalog.
- **Deterministic, package-aware core.** Required demand is aggregated before pantry subtraction and package choice, preventing two recipes from spending the same pantry stock ([planner:305–365](../../src/lib/planner.ts#L305)). Whole-batch, order-independence, round-trip, and monotonicity tests provide a sound base for explainable basket changes.
- **Recognition at the decision point.** “I already have this” on a concrete shopping line is lower-recall and better motivated than an exhaustive pantry prompt. The product plan itself calls it the highest-yield pantry input ([plan.md:197–210](../plan.md#L197)); this independently matches pre-inspection P2.
- **Explicit mock safety.** The DoorDash boundary defaults to simulation and refuses real ordering without both live mode and a matching per-order token; unresolved products stop live cart creation ([dd.ts:68–115](../../src/lib/server/dd.ts#L68)). The visible mock result says nothing was sent.
- **Useful state feedback.** Selection counts, capped controls, loading copy, no-result search, empty-plan guidance, unresolved pantry rows, package quantities, and fee lines all acknowledge meaningful system states.
- **Recent revision behavior preserves work.** Lowering the meal target no longer silently slices selected dinners, and dinner selection now exposes the real aggregate grocery subtotal while choices are made ([store:96–130](../../src/lib/stores/plan.ts#L96)).
- **Honest engineering separations.** Ranking score and displayed cash are separate; waste credit is not put on the receipt; estimated-time markers and source attribution exist; imported recipes retain source links.
- **No coercive retention.** There is no account gate, subscription, streak, reminder, or false order success. Optional local convenience is directionally compatible with user control.

## Prioritized findings

### Summary

| ID | Root-cause finding | Severity | Confidence | Type |
|---|---|---:|---:|---|
| F1 | The advertised DoorDash outcome ends at an unresolved simulation | P0 | High | Observed—source/API |
| F2 | Invented and silent pantry assumptions corrupt the very input used to personalize | P1 | High | Observed—source |
| F3 | Price, savings, and waste labels imply precision the current measures do not possess | P1 | High | Observed—source/API |
| F4 | The journey charges its largest cognitive cost before showing appetite value | P1 | High | Observed mechanics + expert interpretation |
| F5 | Dinner selection lacks the information needed to choose food confidently | P1 | High | Observed—source |
| F6 | Revision and resumption lose computed truth and visible navigation, especially at mobile widths | P1 | High | Observed—source; viewport effect inferred |
| F7 | Core input controls are not robustly accessible or mobile-native | P1 | High | Observed—source; interaction effect inferred |
| F8 | Whole-batch surplus can be mislabeled as extra meals the user did not request | P2 | High | Observed—source/API |
| F9 | Failure handling is weakest during recalculation and fulfillment | P2 | High | Observed—source |

### F1 — The advertised DoorDash outcome ends at an unresolved simulation

**Evidence.** The landing promises a low-waste grocery order with “delivery included” and “real prices” ([landing:46–55](../../src/routes/+page.svelte#L46)). The registry contains 208 ingredients, 613 package records all marked `estimate`, and zero `store` mappings (reviewer count from [ingredients.json](../../src/lib/data/ingredients.json)). The server builds a simulated cart unless `DD_MODE=live-order`; in mock mode it has no item IDs ([dd.ts:75–90](../../src/lib/server/dd.ts#L75)). The happy-path probe returned 17 unresolved shopping lines. The UI exposes cart review but no actual order/handoff action.

**Affected user/task.** Anyone expecting the service to source missing ingredients. **Impact.** The durable job cannot complete, so this is a P0 blocker even though the prototype labels the final cart honestly. **Root cause.** Fulfillment was treated as a terminal adapter instead of an input to price, meal feasibility, substitution, and recovery. **Validation.** Run a guarded end-to-end sandbox order with verified SKU coverage, stock changes, substitution, and handoff return; do not count a JSON cart as completion.

### F2 — Invented and silent pantry assumptions corrupt personalization

**Evidence.** First-run state contains rice, vinegar, parsley flakes, kale expiring in two days, and tomatoes expiring in three days specifically to demonstrate recommendations ([store:27–39](../../src/lib/stores/plan.ts#L27)). Hydration subscribes and writes the active pantry to `localStorage` ([store:134–164](../../src/lib/stores/plan.ts#L134)). The registry silently marks garlic as owned ([ingredients.json:2797–2808](../../src/lib/data/ingredients.json#L2797)), even though the plan describes only salt, pepper, and water as safe defaults. The landing says “nothing guessed.”

**Affected user/task.** A first-time or garlic-free household choosing and buying dinner. **Impact.** Recommendations can claim to rescue food that is not present, totals can omit a required ingredient, and demo data can return as apparent prior state. **Root cause.** Demonstration fixtures and optimistic staples share production state. **Validation.** Clean-profile tests must begin empty except explicit, visible defaults; a basket audit must find zero unconfirmed omitted ingredients.

### F3 — Price, savings, and waste labels imply unsupported precision

**Evidence.** Dinner buttons render whole-dollar standalone grocery prices without an approximation mark while a separate aggregate subtotal renders exact cents; by design, the card prices neither express the add/remove delta nor sum to that total ([dinners:53–110](../../src/routes/dinners/+page.svelte#L53)). The plan later adds modeled delivery, a fixed bag fee, and an 18% capped tip ([planner:488–491](../../src/lib/planner.ts#L488)). `pantrySavings` values owned consumption at a reference unit price before checking whether the same package must still be bought ([planner:341–356](../../src/lib/planner.ts#L341)); the Bistek probe displayed $7 saved with no total change. `wasteScore` divides summed numeric quantities across incompatible base units—ounces and counts—and labels the result a precise percentage ([planner:495–497](../../src/lib/planner.ts#L495)). “Useful carryover” does not prove future use.

**Affected user/task.** Price-sensitive meal-kit switchers deciding whether to trust the service. **Impact.** The principal differentiation can be disproved at review or checkout. The 96-recipe probe also showed that the blanket ~40%-less promise does not hold consistently even under the prototype’s own estimates. **Root cause.** Ranking estimates, reference value, cash delta, delivered quote, and waste evidence are presented as variations of money/truth rather than distinct measures. **Validation.** Compare every displayed claim to a verified basket delta and item-level leftover ledger; ban a claim when no external or dimensionally valid measure supports it.

### F4 — The largest cognitive cost arrives before appetite value

**Evidence.** `/pantry` asks every row for ingredient, numeric amount, unit, and days remaining; search accepts only the closed registry and gives “Nothing matches” with no provisional entry ([pantry:84–112](../../src/routes/pantry/+page.svelte#L84)). The plan acknowledges pantry re-entry as an open question but declares the pantry-first cold open settled ([plan.md:278–295](../plan.md#L278)). The best recognition-based correction occurs only after meal choice.

**Affected user/task.** First-timers, empty-kitchen users, and anyone who knows “some rice” but not ounces or expiry. **Impact.** Effort and uncertainty precede any proof that the catalog contains an appealing, affordable dinner. **Root cause.** The interaction gathers optimal algorithm inputs rather than the minimum user knowledge needed for the next decision. **Validation.** Compare pantry-first to meal-first prototypes on time to first viable shortlist, completion, skipped/guessed fields, and basket corrections.

### F5 — Dinner selection does not support a confident food decision

**Evidence.** A card contains title, image, time, optional rescue reason, and standalone grocery estimate. Search internally scans ingredients, but no ingredients, instructions, dietary/allergen facts, servings, package leftovers, or source preview are visible; filters are limited to All, Chicken, Meatless, Seafood, Pasta, and Quick ([dinners:7–25](../../src/routes/dinners/+page.svelte#L7)). Empty-pantry enticement is deliberately random. The new running subtotal helps, but there is no running delivered total or review of selected dishes before planning.

**Affected user/task.** Anyone choosing for taste, allergies, dietary needs, cooking skill, or budget. **Impact.** A visually attractive card can be impossible or unsafe for the household; random is variety generation, not preference help. **Root cause.** Card simplification removed decision evidence along with clutter. **Validation.** Give participants realistic household constraints and ask them to explain why a chosen meal fits before revealing the full recipe; record reversals after detail exposure.

### F6 — Revision and resumption lose computed truth and visible navigation

**Evidence.** Lowering meal count now correctly preserves selected dinners, but can leave `7 of 5` until manual removal; plan creation is still allowed because the action disables only for zero picks or loading ([store:119–130](../../src/lib/stores/plan.ts#L119), [dinners:120–125](../../src/routes/dinners/+page.svelte#L120)). Any input change nulls the plan and cart; only pantry is persisted. Plan refresh/direct entry falls to “Nothing planned yet.” The shopping-list `+` has no visible inverse, and its recalculation error is ignored. Markup exposes desktop step links, but CSS hides all step navigation below 1050 px ([layout:17–28](../../src/routes/+layout.svelte#L17), [app.css:704–710](../../src/app.css#L704)).

**Affected user/task.** Mobile users, interrupted sessions, and anyone correcting meals/servings/pantry. **Impact.** The system promises free navigation but makes browser history the recovery model; it can erase the calculated result or accept a plan exceeding the stated target without an explicit decision. **Root cause.** Derived-state invalidation is correct for math but is exposed as destructive UI state, with no draft transaction or history. **Validation.** Test change-meals, over-target resolution, claim-item, refresh, back/forward, and failure recovery on mobile and desktop; require preservation or explicit confirmation for every consequence.

### F7 — Core controls are not robustly accessible or mobile-native

**Evidence.** The custom pantry picker has no combobox/listbox roles, expanded state, active option, or arrow-key movement; input blur closes it on a timer. Repeated controls are labeled only “Amount,” “Unit,” and “Days until it expires,” not by ingredient ([pantry:88–113](../../src/routes/pantry/+page.svelte#L88)). Search removes its outline with no `:focus-within` replacement; many chips/icon/add controls are 34 px tall; the mobile pantry remains a 620 px horizontal table ([app.css:771–777](../../src/app.css#L771), [app.css:946–1005](../../src/app.css#L946)).

**Affected user/task.** Keyboard, screen-reader, low-vision, motor-impaired, and narrow-screen users entering pantry data or selecting meals. **Impact.** The first required task can be hard to understand or operate. **Root cause.** Desktop visual density and custom interaction were prioritized without a native semantic/mobile model. **Validation.** Keyboard-only and screen-reader task runs plus 320/375 px rendered tests; success requires contextual labels, visible focus, non-closing option navigation, and no two-axis row hunt.

### F8 — Whole-batch surplus can be mislabeled as extra meals

**Evidence.** Current input now correctly asks for literal servings per meal. The planner still rounds each recipe up to a whole base-recipe batch, sums those produced servings, divides by requested servings per meal, and labels the quotient `mealsCovered` ([planner:264–293](../../src/lib/planner.ts#L264), [planner:505–514](../../src/lib/planner.ts#L505)). The refreshed happy-path probe asked for six two-serving meals and returned “covering 7 of 6 meals.”

**Affected user/task.** A household asking for an exact count or deciding what to do with surplus. **Impact.** Whole-batch integrity is sensible, but an accidental remainder becomes an unrequested extra “meal,” distorting comparison value and plan completion. **Root cause.** Physical recipe yield and intended eating occasions share one derived label. **Validation.** Show requested servings, servings made, and surplus separately; test whether users can predict and choose the surplus disposition.

### F9 — Failure handling is weakest during recalculation and fulfillment

**Evidence.** `alreadyHave` awaits `buildPlan()` but discards its error; invalidation has already set the result to null. `reviewCart` has `finally` but no `catch` or response-status branch ([plan:15–34](../../src/routes/plan/+page.svelte#L15)). A failed correction can therefore resemble an empty plan; a network cart failure has no designed visible recovery.

**Affected user/task.** Anyone correcting inventory or requesting a quote on an unreliable connection. **Impact.** The most trust-sensitive action can destroy visible confirmation and offer no retry diagnosis. **Root cause.** Loading was designed, but failure and rollback were not treated as product states. **Validation.** Inject timeouts, 4xx/5xx, malformed data, partial SKU resolution, and price changes; preserve the last good state and expose retry/undo.

## Solution explorations

### Ranked whole-journey portfolio

Ratings are relative product judgments, not research findings. `Implementation risk` describes risk/uncertainty (`Low` is favorable); all other columns use `Strong / Medium / Weak`, and `Time-to-value` uses `Fast / Medium / Slow`. The ordinal rank prioritizes completion of the durable job and trust over proximity to current code.

| Rank | Pre-inspection architecture | User outcome | Time-to-value | Cognitive load | Price trust | Waste impact | Recoverability | Fulfillment fit | Implementation risk | Decisive stress after inspection |
|---:|---|---|---|---|---|---|---|---|---|---|
| 1 | **P2 Craving-first meal market** | Strong | Fast | Low | Strong | Medium | Strong | Strong | Medium | Late reconciliation could turn delight into quote shock; show an honest range early and ask basket-changing ownership questions before commitment. |
| 2 | **P3 Persistent dinner workbench** | Strong | Medium | High unless disclosed progressively | Strong | Strong | Strong | Strong | High | Four simultaneous regions would reproduce the current dense result page on mobile; narrow it to a review state with one primary question at a time. |
| 3 | **P8 Cart-gap optimizer** | Medium–strong | Fast | Low | Strong | Medium | Strong | Strong | High | No store mappings or basket interoperability exist, and it underserves undecided users. Retain as a later fast path. |
| 4 | **P7 Meal-board portfolio optimizer** | Strong for multi-meal users | Slow | High | Strong | Strong | Strong | Strong | High | The planner already benefits from aggregated demand, but a visible optimizer could turn dinner into spreadsheet work. Keep portfolio math under the interface. |
| 5 | **P6 Budget-basket meal composer** | Medium | Fast | Low | Weak until live quote | Weak–medium | Strong | Strong | Medium–high | A hard budget is dishonest without location, stock, fees, and substitutions; use budget as a preference/guard after quoting, not the opening contract. |
| 6 | **P1 Pantry-led guided trip** | Medium | Slow | High | Medium | Strong | Medium | Strong | Low | The present implementation is close to this shape and exposes its core failure: guessed inventory and precise entry effort precede appetite value. |
| 7 | **P5 Waste-rescue queue** | Medium | Slow on first use | Medium | Weak–medium | Strong | Medium | Medium | High | Expiry accuracy and durable inventory are absent; a rescue queue would amplify stale-data and food-safety risk. Use it only as an optional return surface after confirmation. |
| 8 | **P4 Conversational dinner brief** | Medium | Fast | Low apparent, high hidden | Weak | Medium | Weak–medium | Medium | High | Free-form interpretation conflicts with the closed, reviewed vocabulary that protects SKU correctness. Natural language may be an additive input, never the transaction model. |

No concept wins every dimension. P2 wins the opening; P3 wins revision and trust; P7’s set-level optimization wins invisibly under both. The recommendation therefore is not an untested “everything dashboard”: it is P2 until a meal is shortlisted, then a progressively disclosed P3 review surface backed by P7’s existing aggregate-demand logic.

### Incremental, structural, and radical directions

| Direction | Architecture | What it proves | Why it is not the final answer by itself |
|---|---|---|---|
| Incremental | Repair P1: empty pantry by default, expose all assumptions, clarify requested versus produced servings, add recipe detail/delivered-cost context, retain four routes and make mobile navigation persistent. | Whether present mechanics can become trustworthy with limited IA change. | It still asks users to inventory before they know whether any meal is worth the effort. |
| Structural—selected | P2 opening + narrowed P3 workbench + invisible P7 optimizer. | Whether value-first choice and just-in-time ownership improve completion without sacrificing basket accuracy/waste. | Requires a new interaction/state model and disciplined mobile progressive disclosure. |
| Radical | P4 conversational brief or P5 proactive rescue queue. | Whether natural language or urgency can replace catalog browsing as the primary mental model. | Both depend on trust/data capabilities the current system lacks; they are expensive ways to learn a more basic value-order question. |

### Major-problem option matrix

The whole-journey portfolio covers the structural issues; this matrix makes local choices explicit so implementation does not silently collapse back into current mechanics.

| Finding | Approach A | Approach B | Approach C | Selected decision |
|---|---|---|---|---|
| F1 fulfillment | Rename as a planning-only list; no DoorDash promise. | Verified DoorDash quote and cart handoff; DoorDash owns payment/slot. | Full in-product checkout and submission. | A immediately; B is the target contract. Attempt C only after B proves reliable and authorization is explicit. |
| F2/F4 pantry truth and effort | Empty full pantry audit up front. | Ask a shortlist of basket-changing “have this?” questions after meal shortlisting. | Receipt/photo/barcode import with structured confirmation. | B. Offer A as an optional “use something specific” shortcut; defer C until error rates justify it. |
| F3 price trust | Remove all savings and waste claims. | Label estimate ranges and show item-level package/use facts. | Verified delivered quote, actual cash-delta savings, and longitudinal discard evidence. | A for unsupported claims now, B while quoting is incomplete, C before making outcome claims. |
| F5 meal confidence | Expand current card inline. | Accessible detail drawer plus shortlist comparison. | Conversation chooses on the user’s behalf. | B: keep scan-friendly cards, reveal ingredients/allergens/instructions/source/servings without losing place. |
| F6 recovery | Persist every route and add confirmation dialogs. | One review transaction with undo/history and last-good quote. | Treat changes as ephemeral and force a fresh plan each time. | B; route persistence is a fallback, not the recovery model. |
| F7 accessible entry | Native labeled combobox/quantity fields. | Searchable owned/not-owned checklist scoped to the chosen meal. | Voice/photo input with mandatory structured review. | B for the target flow, implemented with native semantics from A; C remains optional. |
| F8 surplus model | Treat whole-batch surplus as an unlabeled bonus. | Show requested, made, and leftover servings as facts. | Let each meal expose requested servings plus an explicit use for unavoidable surplus (repeat dinner, lunch, or unplanned). | C, using B’s factual breakdown; never relabel surplus as requested meals. |

### What changes after repository inspection

| Concept | Pre-inspection origin | Post-inspection change and reason |
|---|---|---|
| P1 | Fully originated before inspection. | Demoted from plausible baseline to incremental control. The current seed, hidden assumptions, and entry burden demonstrate its trust and time-to-value failure. |
| P2 | Fully originated before inspection, including pantry questions only after shortlist. | Strengthened and made more precise: ask only questions that alter SKU/package cash or materially rerank the shortlist; show an estimate range before those questions to prevent late sticker shock. |
| P3 | Fully originated before inspection as a four-region non-wizard workspace. | Narrowed. Current result density and mobile source evidence argue for progressive disclosure, not four equal panes. Undo, last-good quote, and causal deltas became non-negotiable after inspecting invalidation. |
| P4 | Fully originated before inspection. | Rejected as primary architecture. The repository’s closed vocabulary and verified-ID safety boundary show why opaque interpretation is dangerous. |
| P5 | Fully originated before inspection. | Demoted to optional return behavior. The lack of reliable freshness/memory makes a queue unsafe and potentially nagging. |
| P6 | Fully originated before inspection. | Reduced from architecture to a constraint after verified quoting; current fixed fees/estimates cannot honor a ceiling. |
| P7 | Fully originated before inspection. | Moved under the interface. Aggregate-demand and package-sharing code independently confirms its economic value, but not the desirability of a board UI. |
| P8 | Fully originated before inspection. | Promoted to the best secondary fast path, but deferred because the current DoorDash map is empty and user-supplied recipes are not validated. |
| Selected P2+P3 synthesis | The two components originated independently before inspection; their combination as the target was chosen afterward. | Repo evidence explains the synthesis: current review-time recognition supports P2, while fragile revision and price states require P3. |

### Novelty ledger

This ledger records independent matches discovered only after the provenance lock. “Match” does not mean the existing implementation is complete or that prior work validated the concept.

| Independent idea | Where it first appeared here | Repo analogue discovered later | Novelty assessment |
|---|---|---|---|
| Pantry reconciliation only when the basket is concrete | P2 | Step 4’s `I already have this` is described as the highest-yield pantry input ([plan.md:197–204](../plan.md#L197)). | **Independent strong match.** P2 goes further by moving this before final commitment and making it the primary pantry interaction. |
| Non-linear linked `Have / Want / Missing / Delivery` state | P3 | The repo describes freely reachable routes and links shared state to a live aggregate grocery subtotal, but separates concepts and hides navigation on mobile. | **Independent partial match.** Shared intent, different architecture. |
| Waste-rescue entry based on expiring food | P5 | Use-it-up cards, expiry weighting, and a planned at-risk banner. | **Independent strong match.** Current UI uses it as ranking, not the whole entry model. |
| Multi-meal selection that exploits package sharing | P7 | `cartCost` aggregates demand over the selected set before package selection. | **Independent engine-level match.** The board interaction remains novel and is not recommended. |
| Start from delivered budget | P6 | Meal-kit comparison, free-delivery threshold, standalone card prices, and a running grocery subtotal. | **Independent partial match.** Current prices cannot support a hard ceiling. |
| Start from recipe/partial cart | P8 | Shopping-list correction and mock DoorDash cart boundary. | **Independent partial match.** No imported user recipe or cart-origin flow exists. |
| Craving-first primary entry | P2 | The plan explicitly settled pantry-first despite acknowledging the chore ([plan.md:287–295](../plan.md#L287)). | **Independent divergence.** This is the key hypothesis to test. |
| Conversational primary interaction | P4 | No current analogue; runtime LLM normalization was deliberately removed. | **Independent but contraindicated** for the trusted transaction core. |

### Preserve, retire, and deliberately omit

**Preserve:** the no-subscription/no-account stance; deterministic canonical registry; original-pantry scoring separated from aggregate basket truth; whole packages and batch integrity; source attribution; explicit simulation; per-order money guard; search/filters; and the review-time owned-item correction insight.

**Retire as required mechanics:** invented pantry seed, silent assumed garlic, exhaustive pantry-first entry, numbered-step semantics as the primary mental model, random-only enticement, rounded unlabeled standalone estimates, surplus labeled as requested meals, unverified “real price/delivery” copy, dimensionally invalid waste percentage, reference-value “savings,” destructive invalidation, and mobile-hidden navigation.

**Do not add:** subscription retention mechanics, an account requirement, opaque AI autonomy, nutrition tracking, calendar compliance, speculative receipt/photo capture, or full in-product payment until the core meal-to-verified-cart outcome is proven.

## Recommended target journey

### Architecture: choose first, reconcile next, quote together

The target is one continuous decision with stable state, not four gates. URLs may still support shareability and back/forward, but route count should follow recovery needs rather than define the mental model.

| Moment | Primary user question | Product behavior | State and recovery |
|---|---|---|---|
| 1. Understand | “Will this help me get an appealing dinner without a subscription?” | Promise meal choice, missing-ingredient reconciliation, and DoorDash fulfillment in confidence-qualified terms. Show a sample estimate as a sample, never as live savings. Primary CTA: `Find a dinner`. Secondary shortcut: `Use something up`. | No pantry or location required. Empty means genuinely empty. |
| 2. Find food | “What sounds good and fits us?” | Ask only servings plus optional time, dietary/allergen, cuisine, and approximate budget constraints. Show scan-friendly cards; an accessible detail drawer contains ingredients, source/instructions, servings made, dietary evidence, and a catalog-estimate range. | Shortlist one meal immediately; `Add another dinner` keeps the same architecture. Removing or comparing never loses filters or scroll position. |
| 3. Reconcile ownership | “Which of these purchases can I avoid?” | Generate the shortest basket-changing checklist from the shortlist: “Do you have enough of these?” Group likely staples, expensive items, and perishables. Accept `yes`, `no`, `not sure`, rough quantities, and `none of these`; ask expiry only when it changes a waste recommendation. | Each answer previews its cash/package effect or says “no basket change.” Undo is always adjacent. Unanswered means buy it, not assume it. |
| 4. Review the outcome | “What am I cooking, what is missing, what will it cost, and what remains?” | Open a responsive workbench with a compact meal summary, editable servings, missing list, package/use/remainder facts, and one cost summary. A changed assumption highlights exactly what changed and why. Package sharing across meals is automatic. | Keep a last-good estimate/quote. Every edit is undoable. On narrow screens, present one expanded section at a time with a persistent summary and navigation—never a horizontally scrolling data table. |
| 5. Verify DoorDash | “Can I actually buy this near me at this price?” | Ask for location/store context at quote time. Resolve reviewed product IDs, availability, quantities, fees, minimums, substitutions, and package alternatives. Unresolved lines are decisions before cart creation, not footnotes after it. | Quote failure preserves the plan and estimate. Changed/out-of-stock items offer retry, substitute, remove meal, or keep a manual list. |
| 6. Handoff and confirm | “What am I authorizing, and where do I finish?” | Show a final delta-aware review, then create a DoorDash cart with explicit authorization. Either hand off to DoorDash for slot/payment/confirmation or, only if fully supported later, place an order behind the existing per-order confirmation guard. | Distinguish cart creation from order placement. Returning from DoorDash shows verified status, not assumed success. Provide the manual list if handoff fails. |
| 7. Return without lock-in | “Can I do this faster next time without the app pretending it knows my fridge?” | Offer an explicit browser-only snapshot of confirmed owned items and purchased remainders with date/context. On return, show a compact confirmation checklist; do not make freshness claims without confirmation. | No account or subscription. `Start fresh`, `forget this browser`, and item-level removal are permanent, visible choices. |

### Price and fulfillment state model

| State | Permitted display | Prohibited claim |
|---|---|---|
| Catalog estimate | Range, basis, what is excluded, and `estimate` label. Useful for ranking. | “Real price,” exact delivered total, actual savings, or under-budget guarantee. |
| Availability-checked quote | Store/location, checked time, resolved and unresolved lines, item subtotal, known fees, and remaining uncertainty. | “Exact” if tax, tip, substitutions, or checkout fees can still change. |
| DoorDash cart created | Cart identifier/handoff, line-level changes from quote, and where payment/slot selection occurs. | “Ordered,” “confirmed,” or “on its way.” |
| Order confirmed | DoorDash-confirmed order/status and final charged amount when returned by the provider. | Success inferred from leaving Pantry Pilot or clicking the handoff. |

Cash saved should mean **verified basket cash before minus after an ownership correction**, not reference value consumed. Waste should be shown as item facts—`buy 16 oz · use 12 oz · 4 oz remains`—until longitudinal evidence supports a behavioral claim. Existing-pantry food used and newly purchased remainder are separate concepts.

### Key behavioral changes

- **Default to ignorance, not fiction.** No demo pantry in real state and no silently owned ingredients beyond genuinely unavoidable water; even salt/pepper should be visible assumptions if they affect completeness.
- **Let constraints remain fuzzy until precision matters.** “Some rice” can influence discovery without pretending to cover an exact need; exactness is requested at basket review only when it changes a purchase.
- **Explain causality.** Every recalculation states `what changed → which package/fee changed → delivered impact`; do not rely on a moving number alone.
- **Decouple meal fit from fulfillment confidence.** A meal can be appealing while its price is provisional or one ingredient is unresolved. Show both truths.
- **Make revision transactional.** Recompute into a candidate state, keep the last good state visible, then commit; errors never turn a valid plan into “Nothing planned yet.”
- **Use native accessible patterns.** Contextual labels, true combobox/listbox semantics or a native searchable alternative, arrow-key support, visible focus, sufficiently large targets, status announcements that do not chatter on every keystroke, and mobile layouts without two-axis navigation are acceptance requirements.
- **Keep the optimizer invisible until it helps.** Suggest a second meal only with a concrete reason such as using a package remainder or lowering incremental delivered cost; never expose a generic optimization score.

### Staged path to the target

1. **Truth and safety baseline:** empty first-run state, visible assumptions, confidence labels, corrected savings/waste semantics, persistent mobile navigation, non-destructive error handling, and planning-only language while carts are unresolved.
2. **Behavioral prototype:** a no-backend-change meal-first flow for one meal, accessible detail drawer, and generated ownership checklist. Run the value-order falsification test before migrating routes.
3. **Reversible workbench:** one responsive review transaction with last-good state, undo/history, item-level package facts, and existing multi-meal aggregation underneath.
4. **Verified read path:** store/location context, curated high-coverage IDs, stock/price timestamp, partial-resolution handling, and real quote-versus-checkout telemetry.
5. **Fulfillment path:** DoorDash cart handoff and return status; extend to in-product ordering only if operational reliability and explicit authorization meet pre-registered gates.
6. **Optional repeat accelerators:** browser-only confirmation snapshot, P8 recipe/cart import fast path, and evidence-based waste-rescue suggestions.

## Measurement and validation

### Success signals and instrumentation

No baselines exist. Instrument the current control and target prototype before setting launch thresholds.

| Outcome | Event/study needed | Primary signal | Guardrail |
|---|---|---|---|
| Earlier value | `journey_started`, `meal_list_seen`, `meal_detail_opened`, `meal_shortlisted` with monotonic timestamps | Time and completion to first meal the user says they would cook | Do not improve speed by increasing post-detail reversals. |
| Lower input burden | `ownership_question_shown/answered/skipped/not_sure`, `pantry_bulk_entry_started` | Questions and active time before an order-ready basket | Duplicate/missing-ingredient audit cannot worsen. |
| Decision confidence | Post-task “why does this fit?” interview, `meal_removed_after_detail`, `constraint_conflict_seen` | Correct explanation of servings, fit, price state, and next step | Dietary/allergen misses are zero-tolerance defects. |
| Price trust | `estimate_seen`, `quote_requested/resolved/partial/failed`, `quote_line_changed`, `cart_created`, `checkout_returned` | Estimate-to-quote and quote-to-checkout deltas; confidence comprehension | Never hide unresolved lines or average away extreme errors. |
| Recoverability | `assumption_changed`, `recalculation_failed`, `undo_used`, `draft_resumed`, `handoff_returned` | Successful task completion after induced change/failure | Last-good plan preservation and no silent selection loss. |
| Fulfillment | `sku_resolved/unresolved/substituted`, `handoff_started`, `cart_verified`, `order_confirmed` | Share of intended baskets that reach a verified DoorDash cart/order | Cart creation is never counted as order confirmation. |
| Waste outcome | Item-level buy/use/remainder records plus opt-in 2–4 week discard diary or receipt/photo audit | Purchased perishables discarded and owned at-risk food consumed | Do not infer disposal from package remainder or app inactivity. |
| Repeat value | Browser-local `confirmation_snapshot_offered/used/cleared`, repeat-session study | Repeat completion time and correction burden | Stale snapshot error and user surprise. |
| Accessibility | Keyboard/screen-reader audit and task completion at 320, 375, 768, and desktop widths | Same task completion and recovery without precision pointer/color | No hidden navigation, clipped controls, or focus loss. |

### Required usability tasks

1. With an empty kitchen and a time constraint, find one dinner, understand its ingredients, and reach a reviewed basket.
2. With expiring kale but no exact quantity, find a meal that uses it without fabricating an ounce count.
3. Choose for a household with a dietary exclusion; explain what evidence made the choice safe.
4. Shortlist two meals, then change servings and remove one; verify every consequence and undo the change.
5. Mark an item as owned when doing so reintroduces a delivery fee; explain why the delivered total changed and undo it.
6. Encounter an unavailable SKU and a large quote change; substitute, choose another meal, or preserve a manual list.
7. Lose network during ownership recalculation and DoorDash quote; recover without losing the last good plan.
8. Refresh, leave/return from DoorDash, and resume on both mobile and desktop.
9. Complete pantry reconciliation and meal selection with keyboard only and with a screen reader.
10. On a repeat visit, judge whether the browser-only snapshot is helpful, stale, or intrusive; clear it.

### Falsification tests—conditions that overturn the recommendation

These are decision tests, not validation theater. Comparison margins and sample exclusions should be pre-registered after a small instrumentation pilot, before looking at the full result.

| Falsifier | Test design | Result that overturns P2+P3 | Direction to take instead |
|---|---|---|---|
| **Pantry-first genuinely earns its up-front cost** | Randomize first-time and repeat users between repaired P1 and the meal-first target on matched dinner/order tasks. Measure shortlist time, end-to-end completion, active input time, basket correctness, confidence, and abandonment. | Pantry-first is faster or non-inferior end to end, produces materially fewer duplicate/missing corrections, and does not reduce meal appeal or completion in both first and repeat sessions. | Choose repaired P1; keep late reconciliation only as recovery. |
| **Late ownership questions destabilize the choice** | Log whether each answer changes ranking, package, delivered price, or meal selection; compare with a full pantry control. | Meal-first causes materially more quote shock, meal reversals, or abandonment after reconciliation, or cannot reach pantry-first basket accuracy with fewer questions. | Move the highest-impact pantry questions before meal selection or adopt P1. |
| **The workbench is cognitively worse than guided review** | Counterbalance P3 review and a simple guided review. Inject serving change, owned-item correction, out-of-stock line, and network failure on mobile and desktop. | A majority cannot identify the current truth, find the changed cause, or restore the prior state; completion/errors are worse than guided review despite training effects. | Keep P2 entry but replace P3 with a short, reversible guided review. |
| **Users arrive with a known recipe/cart more often than a craving** | Run a diary/intercept study that records the artifact users possess at task start: vague need, chosen recipe, pantry item, partial cart, or weekly plan. | Known-recipe/partial-cart starts are the clear majority and P8 completes faster with equal basket accuracy and repeat intent. | Make P8 cart-gap optimizer primary; retain discovery as a secondary path. |
| **Weekly portfolio value dominates single-meal speed** | Compare P2 shortlist-add-more with a P7 meal board over real multi-meal baskets. Measure package sharing, delivered cost, perishable remainder, decision time, and plan adherence. | P7 materially improves verified spend/remainder and users complete it with no meaningful cognitive or abandonment penalty. | Promote P7 to the primary architecture for the validated audience. |
| **Waste rescue is the real repeat-use trigger** | After reliable freshness data exists, compare ordinary meal-first return sessions with a confirmed-item P5 rescue queue. | P5 drives substantially higher repeat completion and lower measured discard without increased food-safety errors, guilt, or stale-data corrections. | Make P5 the return home while preserving P2 for empty/new sessions. |
| **Waste reduction does not occur** | Run a multi-week controlled field study using actual discarded-item records, not the current utilization score. | The target does not reduce discarded perishables or dollars versus a meal-first experience with no pantry optimization, or reporting reliability is too low to establish an effect. | Remove waste from the core promise and ranking; optimize effort and verified cost until new evidence exists. |
| **Verified DoorDash quoting is operationally unfit** | Pilot a bounded store/zip catalog; record resolution coverage, stock churn, latency, quote-to-cart delta, substitutions, and failed handoffs. Set gates before the pilot. | Coverage, latency, or checkout delta repeatedly misses the pre-registered gates, or unresolved items remain common enough that users must manually reconstruct baskets. | Reframe as a transparent planning/list product or change fulfillment partner; do not ship a “verified order” contract. |
| **Recipe detail does not improve decisions** | Compare concise cards alone with an accessible detail drawer for dietary, skill, and ingredient-sensitive tasks. | Detail adds time and abandonment without improving fit comprehension, constraint correctness, or reversal rate. | Preserve concise cards and expose only the specific evidence users actually used. |
| **Optional local memory creates more harm than speed** | Test repeat visits with explicit browser snapshot versus fresh start, including deliberately stale quantities. | Snapshot users take no less time or make more missing/duplicate errors and report lower control/trust. | Drop memory entirely; keep just-in-time reconciliation stateless. |

### Unresolved research questions

- Is the actual high-frequency job “tonight,” several dinners, or a full week? The current audience and weekly framing are unvalidated.
- Which five to ten household constraints most often reverse a meal choice, and which can remain filters rather than onboarding questions?
- What ownership-answer precision changes a package decision enough to justify asking quantity?
- Do users understand incremental grocery cost versus delivered-total change, especially around free-delivery thresholds?
- What verified DoorDash coverage, response time, substitution behavior, and handoff affordances are available in the intended launch market?
- When whole batches exceed requested servings, do households prefer a repeat dinner, lunches, another serving count, or simply a clearly labeled remainder?
- Can actual waste be measured with acceptable burden, or should Pantry Pilot limit itself to package remainder facts?
- Does the no-account promise permit browser-local drafts in users’ understanding, and how visible should expiry/clear controls be?

## Prioritized action list

| Priority | Action | Dependency | Acceptance outcome |
|---|---|---|---|
| P0 | **Reset the public contract to current truth.** Remove “real prices,” “delivery included,” “all shoppable,” blanket ~40% savings, and “nothing rots” until verified. Distinguish planning estimate, quote, cart, and order. | None | A first-time comprehension test can state what is estimated, what DoorDash has checked, and what action—if any—spent money. |
| P0 | **Remove corrupt defaults.** Start with no demo pantry, make every assumed-owned ingredient visible/editable, and stop treating garlic as guaranteed. Ensure demo fixtures cannot persist as user state. | None | A clean profile sends no unconfirmed owned-food claim into ranking/cart; no required ingredient is omitted silently. |
| P0 | **Gate fulfillment claims on verified coverage.** Build a bounded store/location quote path with reviewed item IDs, availability, unresolved-line handling, substitution, timestamp, and handoff status. Preserve the per-order guard. | Product/SKU operations; DoorDash capability validation | A representative basket reaches a verified cart with every line resolved or explicitly decided; cart creation and order confirmation are distinct. |
| P1 | **Run the meal-first falsification prototype before route reconstruction.** Build P1 control and P2 target for one-meal tasks with identical data/visual quality. | Truth baseline and event definitions | A pre-registered study selects the entry order using time, completion, correctness, appeal, and trust—not stakeholder preference. |
| P1 | **Create accessible meal evidence.** Add dietary/allergen status, ingredient/source/instruction preview, servings made, estimate basis, and shortlist comparison using a focus-managed detail pattern. | Catalog evidence audit | Constraint-sensitive participants choose correctly and can explain why; keyboard/screen-reader flows retain context. |
| P1 | **Replace invalid money/waste measures.** Define catalog estimate, delivered quote, actual basket delta, owned value used, purchased remainder, and measured discard as separate fields. | Price state model | No dollar “saved” appears without a real cash delta; no cross-unit aggregate is labeled waste percentage. |
| P1 | **Build reversible review state.** Keep last-good plan/quote, transactionally recompute changes, add undo/history, persist a draft intentionally, and make mobile navigation visible. | Target prototype validated | Serving, meal, over-target, pantry, failure, refresh, and handoff-return tasks preserve state or request an explicit resolution; current selections remain intact. |
| P1 | **Replace the pantry table interaction.** Use contextual native semantics, visible focus, arrow-key/assistive support, adequate targets, and a narrow-screen checklist/card layout. | Target ownership-question model | Keyboard, screen-reader, 320 px, and 375 px acceptance tasks complete without horizontal row hunting or focus loss. |
| P2 | **Make repeat convenience explicit and falsifiable.** Offer dated browser-only confirmation snapshots with `Start fresh` and `Forget`. Never infer freshness. | Reversible state; privacy copy | Repeat study shows lower effort without higher stale-state correction; otherwise remove it. |
| P2 | **Expose package remainder facts and causal suggestions.** Show buy/use/remain per item and suggest another meal only when it materially reuses a remainder. | Correct quantity and verified package data | Users can explain a suggestion and decline it without changing their current meal; waste language stays factual. |
| P2 | **Design failure and partial-success states.** Quote timeout, partial SKU resolution, stock change, substitution, price change, DoorDash return, and manual-list fallback. | Verified read path | Every injected failure retains the last useful state and offers retry, edit, substitute, or export. |
| P2 | **Instrument the outcome funnel.** Implement the events above with explicit confidence/status fields and no sensitive pantry content in analytics by default. | Privacy review | Funnel, quote delta, recovery, and fulfillment can be measured without conflating cart creation/order or collecting raw pantry text. |
| P3 | **Evaluate P8 as a secondary fast path.** Prototype paste/import only after mapping reliability is adequate. | Verified SKU and recipe parsing coverage | Decisive users reach the same trusted review faster; failures fall back to structured correction. |
| P3 | **Perform rendered visual/accessibility QA.** Inspect hierarchy, clipping, focus, motion, contrast, and touch behavior across required viewports. | Browser access; target UI | No source-only inference remains for launch-critical mobile/desktop behavior. |
