# Round 1 — Meticulous plan auditor

## 1. Profile and evidence boundary

### Pre-inspection working model

This is a laptop planner for a two-adult household who wants four deliberately different recipes: two quick dinners for two, one dinner for four so it creates leftovers, and one lunch for two. They maintain pantry quantities and expirations, target an $80 delivered total, and will compare cost per serving, shared-package reuse, and leftover package quantity. They are an advanced cook and will accept one substitution only when its quantity, price, and recipe effect are explicit. Success means they can trace every basket item to recipes and pantry deductions, distinguish recipe yield from selected servings and purchased packages, audit every estimate and fee, make an ingredient-level edit without disturbing unrelated decisions, and see all dependent totals reconcile before DoorDash. A global serving control, silent rounding or staple assumptions, opaque waste/savings claims, or non-transactional totals causes abandonment.

### Evidence boundary

- **Browser limitation:** the required in-app Browser availability check returned “No browser is available.” I did not use standalone Playwright and make no claims about rendered appearance, layout, focus behavior, or actual clicks.
- **Source-observed:** statements about routes, controls, state, algorithms, catalog records, and DoorDash modes come from the current files under `src/`.
- **Source-grounded prediction:** the walkthrough predicts what the current Svelte markup and stores would expose when run. These predictions are labeled; they are not rendered observations.
- **Synthetic-user inference:** confidence, likely abandonment, and prioritization are simulated judgments from this supplied profile, not user-research findings.
- **Concrete fixture:** to exercise the profile without inventing a preference, I use four catalog recipes selected only for their yields and shared ingredients: Beef & Broccoli Stir-Fry (base yield 2), Creamy Tomato Spinach Pasta (2), Beef Banh Mi Bowls with Sriracha Mayo, Carrot & Pickled Cucumber (4), and Baked salmon with fennel & tomatoes (2). The first two are quick dinners for two, the third is the four-serving leftovers dinner, and the fourth is the two-serving lunch. Beef & Broccoli and Beef Banh Mi both require soy sauce.
- I did not inspect other persona evaluations or any review/consensus artifact.

**Round 1 verdict: reject.** The product can calculate a deterministic package-aware estimate, but this profile cannot state the required per-recipe serving plan, audit shared-ingredient lineage or substitutions, reconcile a DoorDash-grade delivered total, or reach a resolved DoorDash cart.

## 2. Task walkthrough

| Stage | What I am trying to answer | Source-grounded predicted behavior | Burden, confidence, and recovery |
|---|---|---|---|
| 1. Start | “Can this build an auditable four-recipe, $80 delivered plan?” | The landing route promises pantry use, whole packages, “real prices,” and delivery. The global footer qualifies prices as estimates. | The promise is relevant, but “real prices” and “estimates” conflict. **Confidence before continuing: 3/5.** |
| 2. Establish an accurate pantry | “Is every listed food actually mine, in the right quantity and expiration window?” | On a fresh state, the store is preloaded with five foods: brown rice, balsamic vinegar, parsley flake, kale, and grape tomato (`src/lib/stores/plan.ts:27-39`). The pantry route exposes ingredient, amount, unit, expiration days, remove, add, and clear controls (`src/routes/pantry/+page.svelte:83-123`). Previous-browser data is labeled and can be confirmed. | I must notice that the five initial rows are demonstration data, although the route does not label them as such, and clear or correct them before trusting any shortfall. **Confidence: 2/5.** Recovery exists through “Clear all,” but a missed seed can cause under-ordering. |
| 2a. Empty state | “What if I truly have none of the required ingredients?” | “Clear all” produces an empty pantry, yet “Next” remains available. The planner then buys packages for required, non-assumed ingredients. | This is a workable empty-pantry path. I must still know about hidden `assumedOwned` ingredients. **Confidence: 2/5.** |
| 3. State meal quantities | “Can I request servings [2, 2, 4, 2]?” | The Meals route has only “Meals” and one global “Servings per meal” stepper (`src/routes/meals/+page.svelte:22-42`); the state model contains a single `servingsPerMeal` value (`src/lib/stores/plan.ts:40-42, 73-76`). There is no recipe-level serving field. | I cannot encode the requested plan. Setting 2 reports 4 × 2 = 8 target servings, not the desired 10. Setting 4 makes every recipe target four. **Confidence: 1/5.** There is no recovery within the product. |
| 3a. Yield stress | “Does selected serving quantity remain distinct from recipe yield?” | With the concrete fixture and global servings set to 2, `batchesFor` rounds each recipe up to an integer batch. The four base yields therefore make 2 + 2 + 4 + 2 = 10 servings, while the model still sets `servingsNeeded` to 4 × 2 = 8 and computes 5 meals covered out of 4 (`src/lib/planner.ts:266-292, 445-479, 505-511`). The plan row exposes only produced servings, not requested servings versus source yield. | The output happens to make 10 portions but for the wrong model: it treats the four-serving recipe as two identical two-serving meals rather than one intentional leftovers dinner. I cannot explain the assumption. **Confidence: 1/5.** |
| 4. Compare and choose recipes | “Which four best meet time, serving, pantry, waste, and cost-per-serving constraints?” | Search and category/quick filters are available. Each card exposes name, time, a short pantry-use reason when applicable, and a whole-dollar standalone grocery price; an aggregate selected-cart subtotal appears separately (`src/routes/dinners/+page.svelte:45-70, 81-113`). The card does not expose base yield, selected servings, ingredient list, package leftovers, cost per serving, or a comparison view. Card prices intentionally do not add to the running total. | I must remember which recipe is lunch, which is leftovers, and why a card price differs from cart impact. I cannot efficiently compare the required assumptions before selection. **Confidence: 1/5.** Recovery is manual search/removal; there is no selected-plan audit drawer. |
| 5. Inspect the computed plan | “Why is each item present, and what do I use versus keep?” | The plan predicts an ordered recipe sequence and produced servings. The shopping list shows one aggregate row per missing ingredient with package label, aggregate need, and price (`src/routes/plan/+page.svelte:47-93`). Demand is aggregated across recipes before pantry stock is subtracted once (`src/lib/planner.ts:313-367`). That aggregate is mathematically useful, but recipe contributions are not retained in `ShoppingItem` or exposed. | For shared soy sauce, I can see one combined need but not the amount from Beef & Broccoli, the amount from Beef Banh Mi, the pantry deduction, or how the remainder is assigned. I would have to open external recipe pages and reconstruct it. **Confidence: 1/5.** |
| 5a. Cost, fees, and estimate confidence | “Does the delivered total reconcile under $80?” | The plan shows grocery subtotal, one combined “Delivery + service” line, bag estimate, tip, pantry savings, and an estimated total. The algorithm uses a fixed delivery threshold, $0.30 bag fee, and 18% tip capped at $10; tax and a distinct service fee are absent from the total formula (`src/lib/planner.ts:487-491`; `src/routes/plan/+page.svelte:65-77`). A catalog audit finds all 613 package records marked `estimate` and zero ingredient records with a DoorDash store mapping, while item-level confidence is not propagated to the plan. | I cannot distinguish tax from $0, missing, or unknown; cannot identify price source/store/as-of time; and cannot reconcile the estimate to DoorDash. Cost per serving is also absent. **Confidence: 1/5.** There is no price-refresh or price-change path. |
| 5b. Waste and savings | “Can I reproduce the waste and pantry-savings claims?” | The plan displays one percent “of what you buy gets used,” a carryover dollar value, up to five leftover lines, and “Saved by your kitchen” (`src/routes/plan/+page.svelte:103-110`). The percentage divides global consumed units by purchased units after summing ingredient quantities even though registry units can be ounces or counts (`src/lib/planner.ts:334-356, 493-503`). Pantry savings values used pantry quantity at the cheapest catalog unit price, without an exposed ledger. | The percent is not dimensionally auditable across counts and ounces, and neither claim exposes a full numerator, denominator, or ingredient reconciliation. This matches the profile’s explicit abandonment condition. **Confidence: 1/5.** |
| 6. Override a package or substitution | “Can I choose one alternative and see only its dependent changes?” | There is no package chooser, substitute control, or partial pantry override. The only ingredient action is “I already have this,” which replaces that pantry entry with the entire parsed missing amount and immediately rebuilds (`src/routes/plan/+page.svelte:9-23, 80-90`). | The required stress case is unreachable. I cannot show the accepted substitute’s quantity, price, or recipe effect, and cannot preserve an audit trail of the before/after decision. **Confidence: 0/5.** |
| 6a. Revision | “If I change one serving or pantry quantity, do totals update transactionally?” | Any pantry, meal, serving, or selection change immediately sets both result and cart to null (`src/lib/stores/plan.ts:63-71`). The Plan route then predicts “Nothing planned yet” and sends me back to Dinners; it has no rebuild action (`src/routes/plan/+page.svelte:136-141`). Selected recipes are preserved, but the before/after result is not. | I lose the result I am trying to compare and must navigate back and rebuild. There is no transaction, diff, undo, or protection of unrelated calculated lines. **Confidence: 1/5.** |
| 7. Unavailable item and DoorDash handoff | “Can I resolve every missing item into a reviewable DoorDash cart?” | “Review DoorDash cart” defaults to a clearly labeled simulation. The route calls `buildCart(shoppingList)` without a SKU map; `buildCart` defaults to an empty map, marks every line unresolved, simulates outside `live-order`, and refuses a live cart when unresolved items exist (`src/routes/api/cart/+server.ts:6-15`; `src/lib/server/dd.ts:51-100`). The UI shows only the unresolved count, not the item names or alternatives (`src/routes/plan/+page.svelte:114-134`). No client code calls `/api/order`. | No missing ingredient is actually sourced via DoorDash. I cannot resolve an unavailable item, compare a substitute, inspect current line prices, or proceed to an order review. **Confidence: 0/5.** |
| 8. Failure recovery | “What happens if planning or cart creation fails?” | An empty selection disables plan creation, and direct navigation to Plan has a Dinners recovery link. Planning fetch failures surface text beside the plan button. Cart review uses `try/finally` without a catch, so a rejected fetch has no explicit in-page error path; structured API errors are rendered when a response arrives. | Empty selection recovery is adequate. A network-level cart failure can strand the handoff without guidance or retry state. **Confidence: 2/5.** |

## 3. Scorecard

| Dimension | Score | Rationale |
|---|---:|---|
| Task completion | **1/5** | The exact serving plan, ingredient override, and DoorDash sourcing outcome are unreachable. |
| Time and interaction effort | **2/5** | The four-step route is short, but audit work requires external recipe pages, manual arithmetic, backtracking, and repeated rebuilds. |
| Mental-model clarity | **2/5** | Global target servings, rounded recipe-card estimates, actual batch yields, aggregate cart cost, and delivered estimate answer different questions without an inspectable bridge. |
| Meal/serving control | **1/5** | One household-level serving value cannot represent [2, 2, 4, 2] or separate selected portions from source yield and purchased packages. |
| Price and fee trust | **1/5** | All catalog package prices are estimates; source, store, timestamp, tax, separate service fee, and final DoorDash reconciliation are absent. |
| Pantry and waste trust | **2/5** | Quantity/expiration entry and aggregate pantry subtraction are useful, but demo stock, silent assumed-owned garlic, and an opaque mixed-unit waste percentage break auditability. |
| Revision and recovery | **1/5** | There is no package/substitute/partial-quantity override, and input changes invalidate rather than transactionally update the visible result. |
| DoorDash handoff confidence | **1/5** | Default behavior is simulated, every route-built line lacks a verified product ID, live cart creation refuses unresolved lines, and order review is not exposed. |
| Accessibility for stated interaction needs | **3/5** | Source includes semantic buttons, explicit numeric/select labels, search labeling, and action aria-labels. The custom picker lacks combobox/listbox state semantics, dynamic totals/errors are not live regions, and rendered keyboard/focus behavior could not be verified. |

## 4. What worked

- Pantry entry captures quantity, unit, and expiration, keeps persistence browser-local, and surfaces unconvertible pantry rows instead of silently treating them as zero.
- Recipe selection is reversible, capped to the requested recipe count, searchable, and paired with a live aggregate grocery subtotal.
- Required demand is aggregated before pantry quantity is deducted once, so two recipes do not independently spend the same pantry stock.
- Package selection is deterministic and the plan exposes aggregate need, purchased package label, item cash, and leftover lines.
- The DoorDash safety boundary does not pretend a mock cart is real or spend money without deliberate server configuration and confirmation.

These are meaningful foundations, but they do not compensate for the profile’s P0 completion blockers.

## 5. Prioritized findings

### F-01 — P0: Per-recipe servings and yield are not representable

- **Exact evidence:** `PlanInput` and the store contain one `servingsPerMeal`; the Meals route renders one global stepper; `batchesFor` integer-rounds that value against each recipe’s base yield; the plan row shows only produced servings. The fixture at global 2 produces 10 while the model targets 8 and reports 5 of 4 meals.
- **Profile constraint violated:** different serving counts for different recipes; recipe yield separated from selected servings and purchased package quantity; no silent rounding; totals reconcile after serving edits.
- **Minimum acceptable outcome:** each selected recipe has an editable desired-serving value, exposes original yield and any scaling/rounding, and drives its ingredient demand. The plan must preserve [2, 2, 4, 2] as four distinct intents totaling 10 selected servings.
- **Falsification test:** select the four fixture recipes; set servings to [2, 2, 4, 2]; verify every plan row retains desired servings and source yield, the selected-serving total is 10, and shopping quantities derive from those values. Change only the four-serving recipe to 3; only its ingredient contributions and dependent shared-package totals may change.

### F-02 — P0: A resolved DoorDash cart is unreachable through the product

- **Exact evidence:** `/api/cart` calls `buildCart` without SKU mappings; `buildCart` defaults to an empty map, so each line has `itemId: null`. Non-live modes simulate; `live-order` refuses unresolved lines. The current ingredient registry has zero non-empty `store` mappings. The Plan route has no order-review action beyond cart simulation.
- **Profile constraint violated:** source only missing ingredients via DoorDash and verify quantities/costs before DoorDash.
- **Minimum acceptable outcome:** every shopping-list line can resolve to a reviewable, current DoorDash store item with exact package, quantity, and price; unresolved/unavailable lines identify themselves and offer a deliberate resolution path. Building the cart must not submit an order.
- **Falsification test:** from the fixture plan, build a DoorDash cart in a non-spending live-read/review mode. Every line must have a verified item ID and current price, and cart package counts must match the plan. Mark soy sauce unavailable; the flow must name it, allow a reviewed alternative or removal, and recompute the delivered total without changing unrelated lines.

### F-03 — P1: Price provenance and delivered-total composition are insufficient

- **Exact evidence:** all 613 package entries are marked `estimate`; `ShoppingItem` drops package confidence; the plan combines delivery and service, omits tax, uses fixed fee/tip formulas, and labels the result an estimated delivery total. Recipe cards round solo estimates to whole dollars even though they intentionally do not sum to the aggregate subtotal.
- **Profile constraint violated:** provenance for prices and fees; distinction among item subtotal, fees, tip, taxes, and estimate confidence; $80 delivered target; totals reconcile.
- **Minimum acceptable outcome:** expose store, product/package, price source, as-of time, and confidence per line; show item subtotal, promotions, delivery, service, bag, tax, and tip separately; mark unknown values as unknown rather than zero; make the displayed total an explicit sum that reconciles to the DoorDash review.
- **Falsification test:** independently sum every displayed line and fee to the cent. Change one DoorDash item price and tip; the affected line, subtotal, tax/fees where dependent, and final total must update, while the pantry deduction and unrelated prices remain unchanged.

### F-04 — P1: Shared-ingredient lineage and ingredient-level revision are missing

- **Exact evidence:** `cartCost` aggregates demand into `Map<canonical, number>` before creating `ShoppingItem`; that output retains no per-recipe contribution or pantry-allocation ledger. The Plan UI offers only an all-or-nothing “already have” action, not package, quantity, or substitution controls. Store invalidation removes the current result on ordinary edits.
- **Profile constraint violated:** explain why each item is in the basket and which recipes use it; inspect a shared ingredient; override a package or one acceptable substitution without recomputing unrelated decisions; transactional totals.
- **Minimum acceptable outcome:** an ingredient ledger must show per-recipe required quantity, pantry quantity consumed, missing quantity, selected package(s), leftover, and price. Package, partial pantry, and substitution edits must preview affected recipes and costs, preserve unrelated decisions, and support undo.
- **Falsification test:** expand soy sauce for Beef & Broccoli and Beef Banh Mi and reconcile both recipe contributions + pantry use = aggregate need. Swap only its package or approved substitute; verify its recipe effects and every dependent subtotal, fee, waste, and total, while an unrelated salmon line remains byte-for-byte unchanged. Undo must restore the prior plan.

### F-05 — P1: Silent assumed-owned ingredients can under-order

- **Exact evidence:** `cartCost` drops any missing ingredient whose registry record has `assumedOwned: true` (`src/lib/planner.ts:341-350`). Current data marks garlic assumed owned as well as black pepper, salt, and water; the pantry route simultaneously presents garlic as a toggleable staple. Removing garlic from the pantry therefore does not make the planner buy it.
- **Profile constraint violated:** no silent staple assumptions; source only genuinely missing ingredients; every basket exclusion explainable.
- **Minimum acceptable outcome:** assumptions are explicit, user-confirmable, and included in the ingredient ledger. Any ingredient the user says they do not have must become a shortfall or an acknowledged exclusion.
- **Falsification test:** start with an empty pantry, select a garlic recipe, and explicitly mark garlic absent. Garlic must appear as missing or the plan must block on an explicit acknowledged assumption; toggling garlic present/absent must have an explainable effect.

### F-06 — P1: Waste and pantry-savings claims are not reproducible

- **Exact evidence:** the waste percentage divides totals that sum `oz` quantities and `count` quantities together, then exposes only the final percentage. Carryover details are truncated to five items. Pantry savings uses the cheapest catalog unit price, but the UI exposes only a dollar claim, not the ingredient calculation.
- **Profile constraint violated:** visible waste/savings calculations, package-waste evaluation, reuse across recipes, and the ability to explain what remains.
- **Minimum acceptable outcome:** expose a complete ingredient/package ledger whose purchased, used, and leftover quantities reconcile within each unit; define any cross-cart score using a valid common measure such as cost or ingredient-level weighted ratios; disclose the valuation rule for pantry savings and carryover.
- **Falsification test:** for a cart containing both count- and ounce-based products, independently recompute every ingredient’s used quantity, remainder, remainder value, and pantry savings. The displayed aggregate must equal a documented roll-up, and changing only a package must update exactly the affected components.

### F-07 — P2: Unlabeled first-run seed pantry creates correctable trust risk

- **Evidence:** the store starts with five pantry rows for demonstration, while the pantry route presents them as “already at home” and reserves the “Still have these?” notice for restored browser data.
- **Minimum outcome:** fresh storage starts empty, or demonstration data is unmistakably labeled and excluded until accepted.
- **Test:** clear site storage and enter Pantry; no food affects recommendations or totals before explicit confirmation.

### F-08 — P2: Recipe comparison omits the variables this profile compares

- **Evidence:** recipe cards show name, time, optional pantry-use reason, and rounded solo price; no base yield, desired servings, ingredient/package view, cost per serving, leftover package effect, or efficient selected-set comparison is exposed.
- **Minimum outcome:** before committing, the user can efficiently compare the four selected recipes on desired servings versus yield, time, aggregate/marginal cost, pantry use, and package carryover. This may be progressive disclosure; it need not crowd every card.
- **Test:** ask the user to identify which selected recipe creates leftovers, which two share soy sauce, and which choice pushes delivered cost above $80 without opening external sites or doing manual arithmetic.

### F-09 — P2: Cart failure and unavailable-item recovery is incomplete

- **Evidence:** a structured cart refusal is rendered, but a rejected cart fetch has no explicit catch/state; the unresolved UI reports only a count and has no item-level retry, replace, or remove action.
- **Minimum outcome:** preserve the plan, name each failed/unavailable line, explain whether price or availability is stale, and offer retry, replace, remove, and return paths.
- **Test:** inject a network rejection and a separate one-item unavailable response; each must produce a distinct actionable state without clearing the plan.

## 6. Three rejection arguments

1. **“This is not my plan.”** A single serving value cannot encode two dinners for two, one dinner for four, and one lunch for two. An accidental batch overage is not an intentional, auditable leftovers decision.
2. **“I cannot prove the $80 or waste claims.”** Every package price is estimated, tax is absent, delivery and service are conflated, price confidence disappears, shared ingredient contributions are hidden, and the waste percentage mixes units without an inspectable calculation.
3. **“DoorDash is a dead end.”** The only reachable cart is simulated, all route-built lines are unresolved, unavailable items cannot be repaired, and no product-facing order review exists.

## 7. Preserve / change / reject

### Preserve

1. Preserve quantity/unit/expiration pantry entry, explicit unresolved-unit reporting, and aggregate pantry subtraction exactly once.
2. Preserve deterministic whole-package calculation and the safety behavior that labels simulated carts and refuses to spend without deliberate confirmation.

### Highest-value single change

Make servings an editable property of each selected recipe and use that per-recipe ledger as the sole source of ingredient demand, while exposing original yield and any rounding. Correct quantities are the prerequisite for every later package, waste, price, and DoorDash claim.

### Deliberately reject

Reject a request to put every audit datum permanently on every recipe card. This profile explicitly accepts progressive disclosure; details must be findable, consistent, comparable, and editable before purchase, not forced onto the first grid at the cost of scanability.

## 8. Acceptance tasks for the next round

- [ ] Represent and persist per-recipe servings [2, 2, 4, 2], original recipe yield, scaling/rounding, and the 10-serving total; add a one-recipe edit reconciliation test.
- [ ] Add an inspectable ingredient ledger for per-recipe contribution → pantry deduction → missing amount → selected package → leftover → price, including shared-soy-sauce reconciliation.
- [ ] Support a package override, partial pantry override, and one explicit substitution with quantity, price, affected recipes, before/after totals, stable unrelated lines, and undo.
- [ ] Replace fixed opaque delivery estimates with line-level price provenance/confidence and separate subtotal, promotions, delivery, service, bag, tax, and tip; make unknowns explicit and reconcile to a DoorDash review total.
- [ ] Remove or require confirmation for silent assumed-owned ingredients, especially garlic; make fresh-start demonstration pantry data opt-in.
- [ ] Define waste and savings with a complete reproducible calculation that never adds incompatible units and shows all leftovers, not only the five largest.
- [ ] Resolve each missing line to a verified DoorDash store item in a non-spending review flow; add named unavailable-item replacement/removal and network retry states.
- [ ] Run the full fixture in a rendered laptop browser, including keyboard-only pantry selection, focus after route changes, live announcements for recalculated totals/errors, empty/revision/price-change/unavailable/network states, and screenshots before Round 2.

**Round 2 acceptance gate:** all P0 and P1 falsification tests above pass, the four-recipe plan reconciles from recipe quantities through a resolved DoorDash review cart, and no required audit relies on an external recipe page or manual arithmetic.

## 9. Synthetic-research limitation

This is one disciplined simulation of one supplied profile, grounded in current source because a rendered browser was unavailable. It cannot establish prevalence, usability, visual clarity, actual keyboard behavior, performance, DoorDash inventory behavior, or representative user preference. Simulated convergence must not replace rendered product QA or usability research with representative participants; it should only define risks and falsifiable next-round checks.
