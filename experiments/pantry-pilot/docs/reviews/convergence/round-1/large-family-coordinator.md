# Round 1 synthetic-user evaluation — Large-family coordinator

## 1. Profile and evidence boundary

### Working model

Written before inspecting the candidate: I am coordinating three weekday dinners for two adults and four children. One dinner must make six standard servings, one must make eight servings so there are leftovers, and one must divide into mild and spicy finishes without cooking the whole recipe twice. A child's peanut allergy is a hard constraint, not a preference. The pantry is large but quantities can be stale because several people use it. I will accept a delivered total up to $160 when quantities and quality are defensible, but I will abandon if servings are globally fixed, allergy handling is merely advisory, work disappears between laptop and phone, or a substitution changes allergen, quantity, or preparation without confirmation. Active weekday time should remain below 40 minutes.

### Evidence boundary

- **Source-observed** means directly present in the current routes, stores, planner, recipe/ingredient data, or DoorDash boundary.
- **Source-grounded prediction** means the interaction outcome follows from that source, but was not rendered.
- **Synthetic-user inference** means the likely decision or confidence of this supplied persona; it is not a claim about real families.
- The skill-required in-app browser inventory check returned **“No browser is available.”** I therefore made no claims about rendered appearance, actual focus order, hit targets, browser persistence, network timing, or live DoorDash behavior. I did not use standalone Playwright.
- This was a blind review of the current candidate. I did not inspect other persona files, other persona evaluations, design rationales, accepted/rejected feedback logs, or convergence summaries.
- The current automated suite passed: 74 tests across 6 files. That verifies existing coded invariants; it does not cover this profile's allergen, per-recipe yield, cross-device, or substitution outcomes.

**Round 1 verdict: reject for this profile.** The core path is understandable, but the specified family plan cannot be represented, peanut safety is neither captured nor preserved, and the current DoorDash boundary cannot make a verified cart.

## 2. Task walkthrough

Concrete stress plan: three dinners totaling 20 portions—6 standard, 8 with leftovers, and 6 divided into 4 mild plus 2 spicy. I use **Sheet-Pan Sausage & Peppers** (base yield 2), **Mediterranean Chickpea Bowl** (base yield 2), and **Sichuan Eggplant** (base yield 4) as test vehicles, not as inferred family preferences. The last recipe also exposes the allergy-provenance problem: its upstream record calls for peanut oil, while the app's generated recipe calls it cooking oil.

| Stage | What I am trying to answer and expect | Source-grounded outcome | Confidence and recovery |
|---|---|---|---|
| 1. Start / empty state | I expect a clean pantry or clearly labeled sample data, then a quick way to describe a large, imperfect pantry. | **Observed:** a fresh store starts with five pantry rows, including 15 oz brown rice, 16 oz kale, and 10 oz grape tomatoes (`src/lib/stores/plan.ts:27-39`). The pantry route presents them under “What's already at home?” with no sample-data label. “Clear all” is available (`src/routes/pantry/+page.svelte:117-120`). | **Inference:** 2/5. I can recover by clearing everything, but failure to notice one sample row can subtract food I do not own and create a cook-time shortage. |
| 2. Pantry uncertainty | I know brown rice exists but not whether there is enough. I expect to mark it uncertain and be prompted to verify before checkout. | **Observed:** a pantry row has only ingredient, quantity, unit, and expiry (`src/lib/planner.ts:17-23`); the route exposes only those fields (`src/routes/pantry/+page.svelte:83-112`). There is no certainty state. Restored pantry gets one aggregate “Still have these?” prompt, saved “in this browser only” (`src/routes/pantry/+page.svelte:67-72`). **Predicted:** I must guess a quantity or omit it. Later, “I already have this” replaces the row with the full amount currently needed (`src/routes/plan/+page.svelte:15-22`), which is not verification. | **Inference:** 1/5. Guess high risks under-ordering; omit risks waste. The only safe recovery is a manual kitchen check outside the product before proceeding. |
| 3. Express 6 / 8 / 6 servings | I set three dinners, then expect a serving target on each selected recipe. | **Observed:** Step 2 provides one global “Servings per meal” stepper and calculates `meals × servingsPerMeal` (`src/routes/meals/+page.svelte:22-42`). `PlanInput` likewise has one `servingsPerMeal` number (`src/lib/planner.ts:37-44`). Three meals at 6 gives 18 portions; three at 8 gives 24. There is no representation for 20 or for which dinner supplies leftovers. | **Inference:** 0/5. This matches an explicit abandonment condition. No in-product recovery exists. |
| 4. Choose safe, timely dinners | Before adding, I expect to see base yield, scaled yield, active time, ingredients, and a peanut-safety result. | **Observed:** cards expose name, a reason, total minutes, and standalone price; the available filters are All, Chicken, Meatless, Seafood, Pasta, and Quick (`src/routes/dinners/+page.svelte:7-28,81-113`). There is no allergy input, allergen filter, ingredient preview, base yield, or active-time field. “Quick” is `minutes <= 30`, and 78 of 96 catalog times are marked estimated in the current data. | **Inference:** 1/5. I cannot vet the hard constraint or large-batch effort before selection. Following external recipe links later is a manual, late recovery and still does not validate DoorDash products. |
| 5. Split mild / spicy | I expect to keep a shared base and assign a finishing component to 4 mild and 2 spicy portions. | **Observed:** recipe ingredients have only amount/unit/optional (`src/lib/recipes.ts:16-21`), while the plan input has no variant or portion-group field. Sichuan Eggplant's chili bean paste and Sichuan pepper are simply required ingredients. Search excludes `recipe.tag`, even though the recipe tag is “Spicy eggplant” (`src/routes/dinners/+page.svelte:18-28`; `src/lib/data/recipes.generated.json:5179-5236`). | **Prediction:** the app can only order/cook one undivided recipe. | **Inference:** 1/5. I would have to invent and remember the split, recalculate it, and re-check allergens outside the product. |
| 6. Build and understand yields | If I temporarily choose global 6, I expect six portions of each and directions scaled to match the cart. | **Observed:** the planner buys whole recipe batches using `ceil(requested / baseServings)` (`src/lib/planner.ts:271-289`). The two base-2 recipes make 6 each, but the base-4 recipe makes 8. The plan shows “8 servings” but does not render its stored batch count; its link opens the original source recipe (`src/routes/plan/+page.svelte:52-60`). **Prediction:** the cart doubles the base-4 ingredients while the linked directions remain the source's base recipe. The user must infer why 8 were made and how to scale instructions. | **Inference:** 1/5. There is enough food mathematically, but not a dependable yield explanation. Manual multiplication during an interrupted weekday cook is not acceptable recovery. |
| 7. Review missing ingredients and price | I expect only pantry gaps, family-scale packages, current prices, and a defensible delivered total below $160. | **Observed:** demand is aggregated across recipes and pantry is subtracted once (`src/lib/planner.ts:307-378`). The shopping list exposes package count/label, amount needed, price, and carryover (`src/routes/plan/+page.svelte:80-92`). This is useful. However, a source audit found all 613 package entries marked `estimate` and no populated store mapping among 208 ingredients. Delivery/service, bag, and tip are fixed planner formulas rather than a store quote (`src/lib/planner.ts:487-491`). | **Inference:** 2/5. I can inspect arithmetic, but cannot know whether family-size packages are actually available or whether the live total crosses $160. There is no price-change state to review. |
| 8. Unavailable item / substitution | I simulate an unavailable cooking-oil SKU and expect a quantity-equivalent, peanut-safe substitution that requires confirmation. | **Observed:** no cart or recipe type carries availability, allergen, or substitution metadata. The cart route calls `buildCart` without SKU mappings; `buildCart` defaults to an empty map, marks lines unresolved, and refuses live cart creation when any are unresolved (`src/routes/api/cart/+server.ts:6-16`; `src/lib/server/dd.ts:51-100`). The UI reports only the number of unresolved ingredients, not the affected names (`src/routes/plan/+page.svelte:121-131`). | **Inference:** 0/5. The required unavailable-item stress case cannot be performed safely. There is no substitute to accept or reject and no trace back to the allergy. |
| 9. Price/network failure and revision | I expect a changed price or cart failure to preserve the plan and show a specific recovery. | **Observed:** there is no live price refresh/acceptance model. Plan-build errors are shown on the dinners route, but `reviewCart()` has `try/finally` without a catch, so a thrown fetch failure has no route-level error state (`src/routes/plan/+page.svelte:25-35`). Editing inputs invalidates the plan and cart (`src/lib/stores/plan.ts:63-71`). Within the live tab, selected IDs survive a meal-count change and are not silently sliced (`src/lib/stores/plan.ts:119-134`). | **Inference:** 2/5. Same-tab correction is possible, but cart/network recovery is vague and the user must remember prior decisions. |
| 10. Interrupt and check on phone | I close the laptop and expect the same meals, per-dish edits, allergy, pantry verification state, and cart on my phone. | **Observed:** only pantry rows are serialized, and only to `localStorage`; meals, serving target, selected IDs, result, and cart are in-memory stores (`src/lib/stores/plan.ts:24-58,151-187`). A fresh `/plan` without that memory says “Nothing planned yet.” Mobile CSS collapses the recipe/result grids, but hides step navigation below 1050 px and makes the pantry table a 620 px horizontal scroller (`src/app.css:704-710,765-787`). | **Inference:** 0/5 for device continuity. This is another explicit abandonment condition. The only recovery is rebuilding the plan from memory. |

### Relevant state coverage

- **Empty pantry:** supported through Clear all; planning can buy every required ingredient. The unsafe first-run seed prevents a truly empty initial state unless noticed and cleared.
- **Empty selection:** the Plan button is disabled and the count remains visible (`src/routes/dinners/+page.svelte:120-124`).
- **Revision:** free route navigation and same-tab selected IDs help; result/cart invalidation is deterministic. Refresh or another device loses the work.
- **Price change:** not modeled; static estimated prices and fixed fees remain on screen.
- **Unavailable item:** not modeled as an item-level state; unresolved IDs either yield a simulated result or refuse a live cart.
- **Failure:** plan-fetch errors have an inline path; cart-fetch exceptions do not. No state-changing recovery can restore a lost cross-device plan.

## 3. Scorecard

| Dimension | Score | Rationale |
|---|---:|---|
| Task completion | **1/5** | The 6/8/6 plan, peanut-safe trace, mild/spicy split, verified pantry check, and orderable DoorDash cart cannot all be completed. |
| Time and interaction effort | **2/5** | The four-step path and recipe filters are compact, but a large pantry is row-by-row, uncertainty requires an external check, and serving/split math must be remembered manually. Active time is not represented. |
| Mental-model clarity | **3/5** | “Pantry → Meals → Dinners → Plan” and the running grocery total are legible in source. The global serving model, whole-batch overage, original unscaled recipe link, and standalone-card-price versus cart-total distinction require inference. |
| Meal/serving control | **1/5** | One global serving count cannot express per-recipe 6/8/6 or a 4-mild/2-spicy branch. Whole-batch rounding can silently change requested yield. |
| Price and fee trust | **2/5** | Package arithmetic and estimate labels are honest, but every package price is estimated, fees are formulaic, availability is absent, and there is no price-change confirmation or $160 boundary warning. |
| Pantry and waste trust | **2/5** | Aggregated demand, single pantry subtraction, carryovers, and unit-conversion warnings are strong. Unlabeled seed inventory and the lack of an uncertain state can directly cause shortage or duplicate buying. |
| Revision and recovery | **2/5** | Same-tab navigation and non-destructive meal-count edits help. Plan/cart invalidation, unreported cart-fetch failures, reload loss, and device loss make interruption recovery unreliable. |
| DoorDash handoff confidence | **1/5** | The default result is explicitly simulated, all current lines lack verified SKU mappings, live cart creation refuses unresolved lines, and no substitution or unavailable-item decision exists. |
| Accessibility for stated needs | **2/5** | Source includes semantic buttons, several aria labels, reduced-motion handling, and one-column mobile grids. The profile's central accessibility need—resume on a phone—is unmet; mobile step navigation disappears and pantry editing requires horizontal scrolling. |

## 4. What worked

- **Source-observed:** cart demand is aggregated across the selected set, pantry is deducted once, and packages cover the remaining quantity. That is the right foundation for “order only the gaps” and avoids double-spending one pantry item across recipes.
- The shopping list exposes needed quantity, purchased package count/label, price, and carryover rather than pretending fractional grocery packages can be bought.
- Unit-conversion failures are surfaced rather than silently treated as zero pantry stock.
- Selected dinners are not silently deleted when the user lowers the meal count during the same live session.
- The product is candid that prices are estimates and that the default DoorDash cart is simulated. It also refuses to pad the cart merely to reach free delivery.
- Recipe cards distinguish estimated time with `~`, and the source provides keyboard-oriented controls and accessible names for core add/remove actions. These are useful foundations, though rendered accessibility was not verified.

## 5. Prioritized findings

### P0 — Peanut safety is absent and source normalization can conceal peanut oil

**Evidence:** The recipe, ingredient, plan, cart, and substitution shapes contain no allergen field or household safety constraint (`src/lib/recipes.ts:16-64`; `src/lib/planner.ts:37-100`; `src/lib/server/dd.ts:23-45`). The upstream Sichuan Eggplant record names **Peanut Oil** (`src/lib/data/themealdb.cache.json:35005-35016`), the vocabulary map explicitly rewrites `peanut oil` to `cooking oil` (`src/lib/data/ingredient-map.json:478-481`), and the generated recipe consequently lists generic cooking oil (`src/lib/data/recipes.generated.json:5179-5206`). Shrimp With Snow Peas has the same provenance mismatch. Recipe cards show no ingredients or warning.

**Profile constraint violated:** one child's peanut allergy is a hard safety constraint; conflicts must be explicit and traceable through recipes and substitutions.

**Minimum acceptable outcome:** capture the peanut constraint before recommendations; preserve raw ingredient identity and allergen provenance through recipe import, display, package mapping, and substitution; block recipes/SKUs whose safety is conflicting or unknown; and require explicit confirmation for any substitute after showing its allergen and quantity impact. “Cooking oil” must not erase “peanut oil.”

**Falsification test:** set a hard peanut allergy, then find/select Sichuan Eggplant and Shrimp With Snow Peas. The test fails this finding only if both are blocked or explicitly identified from their raw peanut-oil provenance before selection; no unsafe/unknown SKU can enter the cart. Make the chosen cooking-oil SKU unavailable and propose a peanut-derived or unknown-allergen alternative: checkout must remain blocked until a verified peanut-safe choice is explicitly confirmed, with the decision visible in the final trace.

### P0 — Per-recipe servings and scaled cooking yields are unreachable

**Evidence:** there is one global `servingsPerMeal` in the UI and input model (`src/routes/meals/+page.svelte:22-42`; `src/lib/planner.ts:37-44`). Every recipe uses it through `ceil(target/baseServings)` (`src/lib/planner.ts:271-289`). Step 4 renders servings but not batch multiplier or scaled ingredient directions (`src/routes/plan/+page.svelte:52-60`). With global 6, the two base-2 test recipes make 6, while base-4 Sichuan Eggplant makes 8; global 8 makes all three at least 8. Neither represents 6/8/6.

**Profile constraint violated:** each recipe needs its own serving target and yield explanation; fixed household size for every recipe is an abandonment condition.

**Minimum acceptable outcome:** each selected dinner owns its requested portions; selection, ingredient demand, package quantities, plan summary, and cooking directions share the same scale. When only whole recipe batches are supported, show requested versus actual yield and require acceptance of overage. A serving edit must affect only that dinner.

**Falsification test:** select the three test recipes and assign 6, 8, and 6. The plan must preserve a 20-portion total and identify the 8-serving leftovers dinner. Verify scaled ingredient quantities and directions recipe by recipe. Change only the first dinner from 6 to 7; only its demand/yield may change, and any batch overage must be explained before cart review.

### P0 — The DoorDash handoff cannot produce a verified, substitution-safe cart

**Evidence:** a source audit found 0 of 208 ingredient store maps populated. `/api/cart` passes only the shopping list, while `buildCart` defaults to an empty SKU map, so every line has `itemId: null` (`src/routes/api/cart/+server.ts:6-16`; `src/lib/server/dd.ts:51-78`). Mock mode returns a simulated cart; live mode refuses any unresolved line (`src/lib/server/dd.ts:80-100`). Availability and substitution do not exist in the types, and the UI exposes only the unresolved count (`src/routes/plan/+page.svelte:121-131`). There is also no order action in the current page.

**Profile constraint violated:** missing ingredients must be sourced through DoorDash; family-scale packages and substitutions must be reliable, and an unavailable item with allergy implications must be safely recoverable.

**Minimum acceptable outcome:** map every needed line to a verified store SKU and package size, fetch current availability and price, identify unresolved lines by name, and block an incomplete cart. An unavailable line needs keep/remove/verified-substitute recovery with quantity, allergen, preparation, and price deltas shown before explicit confirmation.

**Falsification test:** build a six-person plan with at least one multi-package line and one unavailable line. A live DoorDash review must contain every pantry gap, no pantry-owned demand, enough purchasable quantity, and no unresolved IDs. The unavailable line must be named. Rejecting its substitute must keep checkout blocked; accepting a verified peanut-safe, quantity-equivalent substitute must update line provenance and the actual DoorDash total without changing another recipe.

### P1 — The plan does not survive interruption, refresh, or laptop-to-phone handoff

**Evidence:** only pantry rows are stored, using browser-local `localStorage` (`src/lib/stores/plan.ts:151-187`). Meals, serving target, selected IDs, computed result, cart, and any future variant/safety state are in-memory stores (`src/lib/stores/plan.ts:39-58`). The UI itself says pantry data is saved “in this browser only.”

**Profile constraint violated:** the plan must survive interruptions and device changes; disappearing selections/edits are an abandonment condition.

**Minimum acceptable outcome:** restore the complete, version-consistent plan after refresh and on the user's phone, including per-dinner portions, mild/spicy allocation, allergy constraint, pantry uncertainty/verification, selected recipes, cart decisions, and last safe checkpoint. Persistence must be transparent and user-controlled; an account is not inherently required.

**Falsification test:** create the full plan on a laptop, stop at each step in separate runs, reload, close/reopen, then open the supported phone handoff. At every checkpoint the same state must return without duplicate cart actions. Make one phone edit and verify the laptop either receives it or explicitly detects and resolves the version conflict—never silently overwrites it.

### P1 — Pantry uncertainty is forced into a false yes/no quantity, and sample stock can under-order

**Evidence:** the fresh store treats five seed rows as owned (`src/lib/stores/plan.ts:27-39`). A pantry item has no uncertainty or verification field (`src/lib/planner.ts:17-23`). The aggregate restored-state prompt does not verify individual amounts, and “I already have” records exactly the full missing quantity (`src/routes/plan/+page.svelte:15-22`). The planner then subtracts recorded stock from demand (`src/lib/planner.ts:341-350`).

**Profile constraint violated:** an imperfectly tracked shared pantry needs a quick verification path for high-impact ingredients; checkout quantities must be defensible.

**Minimum acceptable outcome:** never treat unlabeled demo data as owned. Allow uncertain quantity without crediting it as definite stock; prioritize a short pre-checkout verification list by shortage impact, perishability, and allergen relevance; then recalculate the cart from confirmed amounts.

**Falsification test:** start fresh and confirm no sample row reduces the cart. Mark brown rice “present, amount uncertain” in a three-dinner plan. Before DoorDash review, the plan must name it as a verification task and not deduct an assumed amount. Confirm 5 oz, then verify that exactly 5 oz is deducted once from aggregate demand and family-scale package coverage remains sufficient after reload/phone handoff.

### P1 — A mild/spicy split cannot be represented or traced

**Evidence:** recipe ingredients support only an `optional` boolean, and `PlanInput` has no component, variant, or portion-group state (`src/lib/recipes.ts:16-21`; `src/lib/planner.ts:37-44`). The current plan produces one undivided demand set per recipe. Spice-oriented tags are not part of card search, and instructions are not stored or scaled in the product.

**Profile constraint violated:** one dinner must split mild and spicy finishes without duplicating the entire recipe; preparation-changing substitutions require confirmation.

**Minimum acceptable outcome:** represent a shared base plus portion-specific finish, show the yield of each branch, scale only the branch ingredients, and carry allergen/preparation trace into the shopping list and final cooking plan.

**Falsification test:** configure one six-serving dinner as 4 mild + 2 spicy. The base must remain six servings, only the finishing ingredient must split 4/2, and the cart must not duplicate the base. Change to 3/3 and verify the directions and only affected ingredient demand update. Substitute the spicy finish with a preparation- or allergen-changing item and require confirmation before checkout.

### P1 — Family-package and delivered-price claims are estimates with no change review

**Evidence:** all 613 current package records are marked `estimate`; no ingredient has a committed store mapping. Package selection minimizes static cash values (`src/lib/planner.ts:152-225`), while delivery/service, bag fee, and tip use fixed formulas (`src/lib/planner.ts:487-491`). The UI correctly labels the result an estimate, but has no current-price comparison or $160 threshold.

**Profile constraint violated:** higher spending capacity is not price indifference; family-scale quantity and total must be reliable before commitment.

**Minimum acceptable outcome:** reconcile proposed packages with available DoorDash package sizes and current line prices/fees; expose required versus purchased quantity and meaningful leftover; and require review when any line or total changes, especially when crossing $160.

**Falsification test:** quote a plan at $155, then change one DoorDash package size/price so the live delivered total becomes $165. Cart review must identify the changed line, revalidate coverage, show the actual fee/total delta, and require acceptance. It must not silently reduce quantity, silently exceed the limit, or retain the stale estimate as the payable total.

### P2 — “Minutes” does not establish the under-40-minute active-time constraint

**Evidence:** recipes store one `minutes` value plus an estimated flag, not active/passive time (`src/lib/recipes.ts:46-63`). The Quick filter is simply total minutes at or below 30 (`src/routes/dinners/+page.svelte:22-28`). Seventy-eight of 96 catalog values are estimated, and scaling to multiple batches does not change the displayed time.

**Impact and workable recovery:** I can conservatively choose a recipe below 30 minutes and inspect the external source, but I must manually judge prep load at family scale. Accept when every selected recipe exposes credible active time at the chosen yield and flags estimates.

### P2 — Failure and mobile recovery are incomplete even apart from persistence

**Evidence:** cart fetch exceptions have no local error state (`src/routes/plan/+page.svelte:25-35`). Below 1050 px, step navigation is hidden; below 720 px, the pantry table stays at least 620 px wide and scrolls horizontally (`src/app.css:704-710,771-787`).

**Impact and workable recovery:** a user can retry by reloading or navigating manually, but that itself discards non-pantry state. Accept when cart failures preserve the safe checkpoint, name the failed action, offer retry without duplication, and the full correction path remains reachable on phone.

## 6. Three rejection arguments

1. **I cannot entrust a child's peanut safety to this plan.** The product has no allergy constraint and has already erased “peanut” from peanut oil in generated recipe data. A later package or substitute cannot be traced to what the recipe truly requires.
2. **It cannot describe the dinner plan I need.** One global serving number cannot produce one six-serving dinner, one eight-serving leftovers dinner, and one six-serving mild/spicy split; the batch math and external directions create more manual scaling risk.
3. **It will not be there when or where I need it, and the cart is not actually sourceable.** Refresh/phone loses the plan, while every current DoorDash line is unresolved and unavailable-item substitution has no safe decision path.

## 7. Preserve / change / reject

### Preserve

1. Preserve deterministic aggregate demand, subtracting confirmed pantry stock once, and the explicit required/package/carryover arithmetic.
2. Preserve candid system boundaries: estimate labels, clearly simulated carts, refusal to fake an order, surfaced conversion failures, and no wasteful cart padding for free delivery.

### Single highest-value change

Make the peanut allergy a **blocking, end-to-end invariant**: preserve raw recipe ingredient identity, capture the household constraint before recommendations, evaluate every recipe and SKU, and prevent any unknown/conflicting substitute from entering the DoorDash cart without a verified, explicitly confirmed safe decision. This removes the highest-consequence failure and creates the traceability spine that substitution and package validation also need.

### Deliberately reject

Reject a request for per-child accounts, taste profiles, or personalized recommendation histories in this round. The supplied profile needs one household plan, one hard allergy constraint, and a 4/2 flavor split; individualized identities add scope without fixing the safety, yield, persistence, or cart failures.

## 8. Acceptance tasks for the next round

| Priority | Acceptance task | Observable completion |
|---|---|---|
| 1 | Build allergen provenance and blocking from raw recipe through selected DoorDash SKU. | The Sichuan Eggplant and Shrimp With Snow Peas peanut-oil cases are caught before selection; unknowns block; the final plan shows recipe → ingredient → package/substitute safety trace. |
| 2 | Add per-selected-recipe serving targets and truthful yield/scaling. | A 6/8/6 plan remains 20 portions; each recipe shows requested/actual yield, scaled ingredients and directions, and isolated revision behavior. |
| 3 | Support a shared-base mild/spicy portion split. | A six-serving dinner can be 4 mild + 2 spicy without duplicating the base; branch quantities, directions, allergy state, and cart lines remain traceable. |
| 4 | Replace demo ownership and add uncertain-pantry verification. | Fresh sample data never reduces demand; uncertain high-impact items form a short blocking verification list; confirmed amounts recalculate aggregate gaps exactly once. |
| 5 | Complete verified DoorDash mapping, availability, packages, substitution, and price review. | A three-dinner family cart contains every gap and only gaps, has adequate available package quantities, names unavailable/unresolved lines, handles a peanut-sensitive substitute safely, and shows the current delivered total plus accepted deltas. |
| 6 | Persist the complete plan across interruption and phone handoff. | Reload, close/reopen, and laptop-to-phone checks preserve recipes, 6/8/6 yields, 4/2 split, allergy, pantry verification, and cart checkpoint without duplicate actions or silent version loss. |
| 7 | Make family-scale time and failure recovery credible. | Each selected yield has verified/estimated active time; cart/network failures retain state, name the problem, and support idempotent retry on laptop and phone. |

The next round should replay the chronological walkthrough above, including empty pantry, revision, a price crossing $160, an unavailable peanut-relevant item, a network failure, refresh, and laptop-to-phone continuation. Passing isolated unit tests is insufficient; acceptance evidence must show the composed end-to-end state and safety trace.

## 9. Synthetic-research limitation

This is a disciplined simulation from one supplied scenario, not observed user research and not a demographic claim about large families. Source inspection can expose unreachable states and unsafe data transformations, but it cannot establish whether real users notice labels, understand yields, complete pantry entry, recover from interruptions, or trust the DoorDash handoff. The browser was unavailable, so no rendered usability or accessibility behavior was observed. Simulated convergence cannot replace representative usability research, accessibility testing on real laptop/phone combinations, allergy-domain review, or end-to-end DoorDash validation with current store inventory and consenting participants.
