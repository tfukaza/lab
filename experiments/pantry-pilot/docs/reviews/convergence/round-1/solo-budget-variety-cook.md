# Round 1 — Solo budget variety cook

## 1. Profile and evidence boundary

**Working model (persona facts only):** I live alone and want three genuinely different dishes, usually two servings each, in about 45 minutes per dinner. I have pasta, canned beans, onions, eggs, and condiments; I will reuse purchases, but not if that makes the meals feel repetitive. My delivered ceiling is $45, refrigerator/freezer space is limited, and I need to spot one-off packages, understand useful leftovers, and replace one dish without losing the other two. I do not want calendar-day commitments. I may discover on a phone and finish checkout on a laptop.

**Evidence boundary:** Blind synthetic evaluation of the current source. The required in-app Browser availability check returned `No browser is available`; therefore this report makes no rendered-layout, responsive, focus-order, or runtime-performance claims. Evidence is source-observed; behavior is labeled as source-grounded prediction or synthetic-user inference. I did not inspect other persona reviews or design rationale.

## 2. Task walkthrough

1. **State what I have.** Source-observed: `/pantry` provides a closed ingredient registry with alias search, quantity, unit, and expiry; vague “condiments” must be entered as specific registry items (`src/routes/pantry/+page.svelte:13-30,83-112`). Pantry data is browser-local (`src/lib/stores/plan.ts:161-186`). Confidence: medium—exact quantities are work, but duplicate pantry quantities are summed and unconvertible units are surfaced rather than silently ignored (`src/lib/planner.ts:238-259`).
2. **Ask for three dishes × two servings.** Source-observed: I can set `Meals = 3` and `Servings per meal = 2`, with literal `3 × 2 = 6 servings` copy and no calendar (`src/routes/meals/+page.svelte:22-42`). Confidence initially high.
3. **Compare candidates.** Source-observed: cards expose title, pantry-rescue reason when present, time, standalone grocery price, and a running *grocery* total (`src/routes/dinners/+page.svelte:81-111,60-62`). Enticement ordering is random; use-it-up ranking is per recipe, not set-level diversity or purchase reuse (`src/lib/recommend.ts:140-186`). Source-grounded prediction: I cannot tell whether three choices are experientially distinct, which bought ingredient they share, or which dish causes a costly one-off before planning. Confidence drops to low.
4. **Reject a costly one-off.** Source-observed: ingredients and whole-package leftovers appear only after plan creation; shopping rows show package bought versus amount needed, while the carryover panel lists at most five leftover amounts (`src/routes/plan/+page.svelte:80-110`; `src/lib/planner.ts:499-503`). There is no dish attribution, shelf-life/storage guidance, or “supports another meal” calculation. Recovery: navigate back and infer which recipe caused it.
5. **Check servings and storage.** Source-grounded prediction: requesting two servings still cooks at least one full recipe batch; plan servings equal `ceil(2 / baseServings) × baseServings` (`src/lib/planner.ts:287-289,464-479`). Catalog audit: 30 recipes yield 2, one yields 3, 59 yield 4, five yield 6, and one yields 8 (`src/lib/data/recipes.generated.json`). Thus the picker can claim 6 selected servings while three base-4 recipes produce 12. The plan eventually discloses each actual yield, but only after quantities and choices were formed.
6. **Check the $45 ceiling.** Source-observed: the picker shows groceries only. Delivered total appears after planning and adds delivery threshold, $0.30 bag fee, and 18% tip (`src/lib/planner.ts:487-491`; `src/routes/plan/+page.svelte:65-77`). Example prediction: a displayed $38 grocery set becomes $45.14 delivered. No budget input, over-budget warning, or cheaper replacement exists.
7. **Swap one dish.** Source-observed: selected IDs persist and removing one recipe removes only that ID (`src/lib/stores/plan.ts:110-117`). At the cap, every unselected card is disabled, so I must remove first, then search/add a replacement and rebuild (`src/routes/dinners/+page.svelte:106-123`). This preserves the other two but prevents side-by-side replacement comparison. Any input change invalidates the existing result/cart (`src/lib/stores/plan.ts:63-71`).
8. **DoorDash unavailable/price-change/failure.** Source-observed: the only plan action calls `/api/cart`; mock and live-read modes return a simulation, while live-order receives no SKU map and therefore marks every line unresolved (`src/routes/plan/+page.svelte:25-34,114-134`; `src/routes/api/cart/+server.ts:6-15`; `src/lib/server/dd.ts:71-100`). The UI never calls `/api/order`. A real DoorDash checkout is not reachable.

## 3. Scorecard

| Dimension | Score | Evidence-based rationale |
|---|---:|---|
| Task completion | **1/5** | Planning is possible; sourcing missing items through a reachable real DoorDash flow is not. |
| Time and interaction effort | **3/5** | Four direct routes and search help; one-off diagnosis and swapping require plan → dinners → remove → find/add → rebuild. |
| Mental-model clarity | **2/5** | Literal `3 × 2` copy conflicts with full base-batch yields; card prices do not expose reuse or delivered cost. |
| Meal/serving control | **2/5** | Only one global servings value exists, and most recipes cannot honor two servings without undisclosed prepared-food excess. |
| Price and fee trust | **2/5** | Fees are itemized later, but the $45 delivered constraint cannot guide selection and prices are explicitly prototype estimates. |
| Pantry and waste trust | **2/5** | Pantry subtraction and packages are modeled, but SKU choice is cash-first with waste only a tie-break (`src/lib/planner.ts:176-190`); storage and next-meal utility are absent. |
| Revision and recovery | **3/5** | One dish can be removed without resetting the set, but replacement is remove-first and destroys the reviewed plan/cart. |
| DoorDash handoff confidence | **1/5** | Default is simulated; the current live path has no resolved product IDs and no reachable confirmation action. |
| Accessibility for stated needs | **3/5** | Source includes semantic buttons/labels, but visual/mobile behavior is unverified and only pantry—not selections/cart—is portable, and only within one browser. |

**Overall synthetic fit: 2/5.** The product can construct an explainable missing-ingredient estimate, but it cannot yet let this user make the budget/variety/storage tradeoff truthfully or complete the DoorDash outcome.

## 4. What worked

- Pantry demand is aggregated once across the selected set and subtracted once, which protects shared stock from double use (`src/lib/planner.ts:307-378`).
- Meals and requested servings are explicit and calendar-free; the cook order is advice rather than dated commitment.
- The running grocery total is recomputed for the complete set, so package sharing is reflected even though it is not explained (`src/lib/stores/plan.ts:96-104`).
- Plan rows distinguish whole packages from recipe need; fees, tip, pantry savings, unresolved pantry units, and simulation status are stated rather than hidden.
- Selection identity survives navigation, and individual removal does not reset the other dishes.

## 5. Prioritized findings

### P0 — A real DoorDash cart/order is unreachable

- **Exact evidence:** `/plan` only posts the shopping list to `/api/cart` (`src/routes/plan/+page.svelte:25-34,117-134`). That route calls `buildCart(shoppingList)` without SKU mappings (`src/routes/api/cart/+server.ts:7-14`); `buildCart` defaults to an empty map, simulates outside `live-order`, and refuses live creation when unresolved items exist (`src/lib/server/dd.ts:71-100`). `/api/order` exists but has no UI caller.
- **Violated constraint:** durable job—source only missing ingredients via DoorDash.
- **Minimum acceptable outcome:** every missing line resolves to a current DoorDash product/package and price or an explicit per-line substitute; pantry-covered items stay absent; the user can edit, explicitly confirm, and reach a real DoorDash cart/order without a false-success state.
- **Falsification test:** run the three-dish persona pantry through the UI in a safe live test account. Pass only if all and only missing ingredients appear with resolved product IDs/current availability, unresolved lines block with recovery, and explicit confirmation reaches a real DoorDash handoff. A simulated cart does not pass.

### P1 — “Two servings” can become four, six, or eight per dish

- **Exact evidence:** selection arithmetic uses requested servings (`src/routes/dinners/+page.svelte:49-52`), but `batchesFor` floors output at one full base batch and the plan reports `batches × baseServings` (`src/lib/planner.ts:287-289,464-479`). Sixty-six of 96 catalog recipes have a base yield above two.
- **Violated constraint:** three dishes, generally two servings each; limited cold storage; per-recipe serving control.
- **Minimum acceptable outcome:** before selection, show actual yield for each recipe at the requested size and either scale it to two or explicitly quantify prepared-food leftovers; allow a per-recipe serving adjustment without changing the other dishes.
- **Falsification test:** set 3 × 2, then select base-2, base-4, and base-6 recipes. Pass only if picker, ingredient demand, plan, and DoorDash quantities agree on each actual yield and any excess/storage burden is disclosed before adding.

### P1 — The $45 delivered ceiling cannot govern choices

- **Exact evidence:** selection exposes only `cartTotal` as “groceries so far” (`src/routes/dinners/+page.svelte:60-62`). Delivery, bag fee, and tip are computed only in the final plan (`src/lib/planner.ts:487-491`); there is no budget state or lower-cost alternative. A $38 grocery subtotal computes to $45.14 delivered.
- **Violated constraint:** hard $45 delivered target and abandonment when over budget without an alternative.
- **Minimum acceptable outcome:** accept a delivered budget; project delivered total with transparent fee/tip assumptions during selection; mark overage before planning; offer a replacement for one dish while retaining the other two.
- **Falsification test:** create a $38-subtotal three-dish set. Pass only if it is identified pre-plan as $0.14 over under the same assumptions, and a cheaper single-dish swap brings the delivered projection to ≤$45 without resetting the set.

### P1 — Variety, reuse, and costly one-offs are not comparable as a set

- **Exact evidence:** use-it-up scoring considers each recipe against pantry stock, while the remaining grid is shuffled (`src/lib/recommend.ts:140-186`). Cards show no ingredient list or selected-set relationship (`src/routes/dinners/+page.svelte:81-111`). Shared demand is aggregated internally, but neither reuse nor one-off ownership is exposed (`src/lib/planner.ts:314-367`).
- **Violated constraint:** variety by dish experience, visible cross-recipe reuse, and rejection of specialty ingredients used once.
- **Minimum acceptable outcome:** for the selected three, identify meaningful dish-experience overlap, shared bought ingredients, and package ingredients used by only one dish; show the cost/leftover consequence of replacing exactly one dish.
- **Falsification test:** compare (A) three recipes sharing a base/cooking style and (B) three experientially different recipes with equal spend but reusable purchases; inject one costly one-off. Pass only if the user can identify the more varied/reusable set and swap the one-off dish while the other two remain selected.

### P1 — Package carryover does not answer the storage or “another meal” question

- **Exact evidence:** package selection optimizes cash first and considers spoilage only on equal-cash choices (`src/lib/planner.ts:152-190`). The output limits carryovers to five amount strings (`src/lib/planner.ts:499-503`), rendered with aggregate usage percent/value but no shelf life, storage location/volume, or recipe coverage (`src/routes/plan/+page.svelte:103-110`).
- **Violated constraint:** limited refrigerator/freezer space; leftovers must be sensible for one person and support another meal rather than become one-off waste.
- **Minimum acceptable outcome:** expose every material package remainder, where/how long it stores, and whether it covers a concrete additional serving/meal; flag disproportionate perishables and offer a smaller package or one-dish replacement.
- **Falsification test:** use a recipe needing 1 oz from a 16 oz short-life package. Pass only if the 15 oz remainder is flagged before checkout and the product either proves a credible use within shelf life/storage capacity or offers a lower-waste alternative without rebuilding the set.

**P2 — Swap is recoverable but remove-first.** At cap, alternatives are disabled until a selected dish is removed. Preserve the other two, but allow comparison/replace as one reversible action from the reviewed basket.

**P2 — Phone-to-laptop continuation is absent.** Pantry persistence is local-browser only and selection/cart state is memory-only. A share/transfer mechanism would support the stated optional device handoff without requiring an account.

## 6. Three rejection arguments

1. “You told me 3 × 2, then several recipes made four or more portions; I cannot fit that prepared food.”
2. “I cannot see whether I bought variety or merely three versions of the same meal, nor which dish caused the one-use package, until after committing the set.”
3. “The total can cross $45 after fees, and the DoorDash button still ends in a simulation/unresolved cart.”

## 7. Preserve / change / reject

- **Preserve:** pantry subtraction across the whole set, with unresolved-unit warnings instead of guessed ownership.
- **Preserve:** calendar-free quantities, whole-package/need disclosure, transparent fee lines, and individual selection identity.
- **Highest-value change:** make the missing-ingredient list an editable, product-resolved, current-price DoorDash cart with explicit confirmation and honest unavailable/substitution recovery.
- **Deliberately reject:** adding a weekly calendar or assigning meals to days; cook-order guidance is enough and the persona explicitly rejects schedule commitment.

## 8. Acceptance tasks for the next round

1. Complete the P0 DoorDash falsification test with only missing ingredients and recoverable unavailable lines.
2. Make 3 × 2 internally consistent for base-2/4/6 recipes, including ingredient quantities and prepared-food leftovers.
3. Add and exercise a $45 delivered cap during selection, including threshold/fee changes and a one-dish cheaper replacement.
4. Show selected-set dish-experience overlap, purchased-ingredient reuse, and costly one-offs before plan creation.
5. Demonstrate the 1-of-16-oz perishable case with shelf life, storage burden, another-meal utility, and a lower-waste recovery.
6. Swap the flagged dish in one reversible flow; verify the other two selections and their shared-package accounting remain unchanged.

## 9. Synthetic-research limitation

This is one simulated persona and a source-only evaluation after Browser was unavailable. It cannot establish real preference, comprehension, mobile usability, accessibility, DoorDash behavior, or representative convergence. The next round requires rendered task testing with representative solo cooks, including observed budget decisions, fridge-space interpretation, one-dish swaps, and safe DoorDash test-account handoff.
