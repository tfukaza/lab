# Round 1 — Quick-order pragmatist

**Verdict: reject for this profile until the DoorDash and substitution P0s are resolved.** The in-session planner has promising revision and cost behavior, but the durable job—turn remembered pantry food into two dinners and a credible, reviewable DoorDash order—cannot currently be completed.

## 1. Profile and evidence boundary

My working model is one speed-first phone user with about 10 minutes now and 30 minutes to cook later. They want two dinners, two servings each, have eggs, rice, spinach, and unspecified common condiments, and target about $35 delivered with a $45 stretch. They accept sensible editable defaults, but want meal options within roughly 60 seconds and no more than three required decisions before payoff. They abandon on exhaustive pantry work, a late or non-credible delivered total, surprise substitutions or commitments, and edits that erase the plan.

This is a blind synthetic evaluation, not user research. The required in-app-browser connection returned **“No browser is available.”** I therefore made no rendered or visual claims and did not substitute standalone Playwright. Evidence labels below mean: **source-observed** = directly present in routes/state/code; **executed** = output from the deterministic planner using current source; **predicted** = the interaction outcome implied by that source; **synthetic-user inference** = the likely reaction of this supplied profile. I read no other persona or review artifact.

## 2. Task walkthrough

### 1. Start the job

- **Trying to answer:** Can I quickly tell the product what I have and reach useful dinner choices?
- **Source-observed:** The landing action goes to `/pantry`; the copy promises pantry-aware dinners, one grocery order, delivery included, no account, and no subscription.
- **Expected/predicted outcome:** The promise matches the immediate job and makes the next action clear. Confidence starts at **4/5**.

### 2. Skip detailed pantry entry

- **Trying to answer:** Can I state “eggs, rice, spinach, common condiments” without cataloging the kitchen?
- **Source-observed:** A first visit starts with five demo rows—brown rice, balsamic vinegar, parsley flakes, kale, and grape tomatoes—rather than an empty or confirmed pantry (`src/lib/stores/plan.ts:27-40`). The route offers quick chips for egg and brown rice, but not spinach or “common condiments”; a non-chip item requires a row with ingredient, amount, unit, and expiry (`src/routes/pantry/+page.svelte:7-8,75-123`). `Next` is ungated, so detailed entry can technically be skipped.
- **Predicted outcome:** Going straight to `Next` treats the unconfirmed demo rows as owned food, changing recommendations and subtracting food this person does not have. Clearing them and accurately adding remembered food takes more than this profile's three-decision tolerance. If they clear everything and skip, eggs/rice/spinach can be repurchased.
- **Information burden:** The user must notice that the five rows are examples, remember approximate quantities and expiry, and know which condiments need individual entry. The source does not label the seed as example data.
- **Recovery:** `Clear all` exists; later, each shopping-list item has an “I already have” action that recomputes the plan without changing selected dinners. Recovery is possible but occurs after avoidable setup or duplicate-buy risk. Confidence falls to **1/5**.

### 3. Set the amount of food

- **Trying to answer:** Can I request two dinners with two servings each?
- **Source-observed:** The amount screen explicitly states `meals × servings per meal`; servings default to 2, but meals default to 6, requiring four decrement taps to reach 2 (`src/lib/stores/plan.ts:40-42`; `src/routes/meals/+page.svelte:22-46`).
- **Predicted outcome:** The arithmetic “2 × 2 = 4 servings · pick 2 dinners” is clear and matches the request. The six-meal default adds avoidable phone effort but does not block progress. Confidence rises to **3/5**.

### 4. See and choose meal options

- **Trying to answer:** Which two options are appealing, use the spinach, take no more than 30 minutes, and fit the budget?
- **Source-observed:** Cards show name, image, use-it-up reason when applicable, time, and a standalone grocery price. A `Quick` filter means `minutes <= 30`. Cards do not expose ingredients, method, equipment, recipe yield, or delivered price; a live **grocery** subtotal appears after selection (`src/routes/dinners/+page.svelte:7-33,49-62,81-113`).
- **Executed fixture:** To avoid inventing pantry quantities, I exercised the exact defaults the product supplies after `Clear all`: egg chip = 2, brown-rice chip = 8 oz, and a newly added spinach row = 1 oz/7 days. With 2 meals × 2 servings, the first two use-it-up recommendations were Creamy Tomato Spinach Pasta (25 min, $14.45 standalone) and Pesto Chicken Orzo (30 min, $26.94 standalone). Selecting both produced a $34.91 grocery subtotal and, only on the plan, a $45.48 estimated delivered total.
- **Synthetic-user inference:** These are timely and pantry-relevant, but $34.91 “of groceries so far” looks close to the $35 target while the later total exceeds the $45 stretch. With no ingredient/method preview, “appealing and feasible” is judged mostly from title, photo, and time. Confidence remains **3/5**.

### 5. Replace one meal after seeing cost

- **Trying to answer:** Can I swap the expensive choice without losing the other dinner?
- **Source-observed:** At the two-meal cap, unselected cards are disabled; the user must first remove one, then add another. `toggleRecipe` preserves every other ID and the live grocery subtotal recomputes (`src/lib/stores/plan.ts:106-117`).
- **Executed fixture:** Replacing Pesto Chicken Orzo with Lemon Caper Chicken preserved Creamy Tomato Spinach Pasta. The grocery subtotal changed from $34.91 to $36.89, while the estimated delivered total fell from $45.48 to $43.83 because the latter crossed the hard-coded free-delivery threshold. This is recoverable, but the delivered effect is visible only after planning again.
- **Recovery:** Remove/add is reversible in-session and card prices remain stable. The user can re-plan, or use browser Back from `/plan`, but there is no side-by-side delivered-cost preview. Confidence is **3/5**.

### 6. Check servings, missing ingredients, and delivered total

- **Trying to answer:** Did I get exactly two servings of each meal, avoid pantry duplicates, and stay within $45 delivered?
- **Source-observed:** The plan gives a sequence, servings per recipe, a package-level shopping list, pantry savings, carryover, and a breakdown labeled “Estimated delivery total” and “Prototype prices · estimates only” (`src/routes/plan/+page.svelte:47-110`). Fees are not DoorDash quotes: the planner applies $3.99 below a $35 grocery subtotal, $0.30 bags, and an 18% subtotal tip (`src/lib/planner.ts:487-491`).
- **Serving stress:** The planner always buys at least one whole recipe batch, then reports `baseServings`; 59 of 96 recipes have a base yield of 4. Thus asking for 2 servings can make 4 for a selected recipe (`src/lib/planner.ts:271-289,464-479`). In the executed fixture, swapping in Vegan Lasagna yielded 6 servings across the two dinners and a $58.03 estimate, even though the selection screen still represented 4 requested servings.
- **Pantry stress:** Demand is aggregated and pantry stock is subtracted once, which is sound. However, skipped items are bought, false seed items are subtracted, and the registry silently assumes garlic is owned alongside salt, pepper, and water. Confidence is **2/5**.

### 7. Handle an unavailable ingredient and review DoorDash

- **Trying to answer:** If one ingredient is unavailable, can the system apply a bounded substitute and let me inspect it with the final price?
- **Source-observed:** There is no substitution guardrail, availability state, substitute proposal, or substitute review in the app/API. Every ingredient registry `store` map is empty. `/api/cart` calls `buildCart(shoppingList)` without SKU mappings; the default mode is mock, each line therefore has no verified item ID, and the result says nothing was sent to DoorDash (`src/routes/api/cart/+server.ts:6-15`; `src/lib/server/dd.ts:18-20,51-90`). The UI can only report the count of unresolved ingredients (`src/routes/plan/+page.svelte:114-134`).
- **Predicted outcome:** The required unavailable-item case is unhandleable. The user cannot state price/category guardrails, approve a substitute, or remove/replace an unavailable line in a DoorDash review. In live-order mode, any unresolved line refuses the whole cart. Confidence is **1/5**, and the core task stops here.

### 8. Return after interruption

- **Trying to answer:** Will my two choices survive when attention is pulled away?
- **Source-observed:** Only pantry rows are stored in `localStorage`. Meals, servings, selected IDs, plan, and cart are module-memory stores and reset to 6, 2, empty, null, and null on reload (`src/lib/stores/plan.ts:24-58,151-186`).
- **Ambiguity tested:** A soft interruption that leaves the same page alive should retain in-memory state. A reload, tab discard, or closed/reopened tab restores pantry only and loses the meal count and selections.
- **Recovery:** Re-enter the amount and reselect meals from scratch. That meets an abandonment condition for this interruption-prone profile. Confidence is **1/5**.

## 3. Scorecard

| Dimension | Score | Reason |
|---|---:|---|
| Task completion | **1/5** | The plan can be computed, but the missing ingredients cannot reach a credible DoorDash cart and the required unavailable-item case has no path. |
| Time and interaction effort | **2/5** | False pantry cleanup, structured quantity/unit/expiry entry, and four taps from 6 to 2 make the accurate path unlikely within 60 seconds. |
| Mental-model clarity | **2/5** | Explicit steps help, but unmarked demo food, standalone card price vs live grocery subtotal vs later delivered estimate, and hidden whole-recipe yield conflict. |
| Meal/serving control | **2/5** | The request controls are explicit, yet most recipes can silently make more than the requested two servings and yield is absent before selection. |
| Price and fee trust | **2/5** | The estimate is itemized and honest about being a prototype, but it is not a DoorDash quote and the selection stage omits delivered cost. |
| Pantry and waste trust | **2/5** | Pantry subtraction, package sizing, “already have,” and carryover reporting are useful; false initial stock and hidden ownership assumptions can under-order or duplicate. |
| Revision and recovery | **3/5** | Remove/add and “already have” preserve remaining dinners in-session, but delivered-cost comparison requires replanning and reload loses the work. |
| DoorDash handoff confidence | **1/5** | The visible outcome is a simulated cart with unresolved lines, no actual handoff, and no substitution review. |
| Accessibility for the stated phone use | **2/5** | Controls have useful accessible names and recipes collapse to one column, but the phone pantry is deliberately a 620 px horizontally scrolling table (`src/app.css:721-777`); rendered keyboard/touch behavior could not be verified. |

## 4. What worked

- The product rejects subscription/week-calendar pressure and states meals and servings directly.
- Recipe selections start empty, remain stable in-session, and replacing one does not reset the other.
- The real aggregate grocery subtotal updates during selection; package sharing and pantry subtraction happen once across the full set.
- The final estimate itemizes groceries, delivery/service, bags, tip, pantry savings, and carryover rather than hiding its arithmetic.
- “I already have this” is a well-timed recovery that recomputes cost without changing dinners.
- The simulated cart is labeled honestly, and mock mode cannot accidentally spend money. That safety should remain even though it is not a usable handoff.

## 5. Prioritized findings

### P0 — No credible DoorDash cart or handoff

- **Severity:** P0; the durable task cannot be completed.
- **Exact evidence:** The UI posts only the planner shopping list; `/api/cart` supplies no SKU map (`src/routes/api/cart/+server.ts:7-14`). Every current registry store mapping is empty. `buildCart` defaults to an empty SKU map and mock mode, returns every missing product as unresolved, and explicitly sends nothing to DoorDash (`src/lib/server/dd.ts:71-90`). The UI offers no checkout/deep link beyond that result.
- **Profile constraint violated:** “Get the missing groceries into a credible DoorDash order before I lose interest,” with a quickly inspectable final commitment.
- **Minimum acceptable outcome:** A review state containing resolved DoorDash product, store, package, quantity, current item price, actual fees/tax/tip, and delivered total for every missing ingredient; it must make clear that review does not place the order.
- **Falsification test:** From a fresh session, enter the remembered pantry, select two meals, and reach a DoorDash-owned or live-backed review in under 10 minutes. Assert zero unresolved required lines, pantry items absent, displayed grand total reconciled to the DoorDash review, and no order placed without explicit confirmation.

### P0 — Unavailable-item substitution is absent

- **Severity:** P0 in the required stress case; one unavailable required line leaves no safe completion path.
- **Exact evidence:** The cart and line types contain item ID, quantity, package label, and price but no availability, substitute, guardrail, or approval state (`src/lib/server/dd.ts:23-45`). No route or action implements substitution. Live cart creation refuses any unresolved line (`src/lib/server/dd.ts:94-101`).
- **Profile constraint violated:** Automatic substitution is acceptable only within stated guardrails, followed by quick inspection.
- **Minimum acceptable outcome:** Before handoff, the user can set or accept bounded rules (at minimum category/function match and maximum price increase), see the proposed replacement and delta, approve it, choose “no substitute,” or remove the affected meal/item without resetting the plan.
- **Falsification test:** Force exactly one selected SKU out of stock. Verify an in-bound replacement is proposed and flagged, an out-of-bound replacement is never auto-applied, “no substitute” is honored, the total updates, and the other meal/pantry/cart lines remain unchanged.

### P1 — First-visit demo pantry can cause under-order and wrong recommendations

- **Severity:** P1; likely loss of trust or an incomplete meal.
- **Exact evidence:** The pantry store initializes with five owned-food rows the user never supplied and persists pantry state (`src/lib/stores/plan.ts:27-40,161-186`). The first-visit surface does not identify them as demo data. Cart calculation subtracts owned quantities before purchasing (`src/lib/planner.ts:341-350`).
- **Profile constraint violated:** Existing ingredients must not be repurchased, but missing ingredients must still be sourced; this user will not audit an exhaustive default inventory.
- **Minimum acceptable outcome:** Fresh sessions begin empty or require an explicit “use example pantry” choice. A fast, optional remembered-items path must not require quantities/expiry before recommendations and must show exactly what the system will assume.
- **Falsification test:** Clear site data and open `/pantry`. Assert zero ingredients are treated as owned until the user chooses them. Skip detail, select two recipes, and verify no unconfirmed item is subtracted; add eggs/rice/spinach, then verify only those explicit items are excluded from purchase.

### P1 — Reload loses meal count, selections, plan, and cart

- **Severity:** P1; this interruption-prone profile is likely to abandon rather than repeat work.
- **Exact evidence:** Only pantry has persistence. `meals = 6`, `selectedIds = []`, `result = null`, and `cart = null` are recreated on reload (`src/lib/stores/plan.ts:39-58`); hydration reads/writes only the pantry key (`src/lib/stores/plan.ts:151-186`).
- **Profile constraint violated:** Return after an interruption without losing selections; editing must not reset the rest of the plan.
- **Minimum acceptable outcome:** The in-progress amount, selected meal IDs, last valid plan, and cart-review state survive reload/tab discard locally, with a clear way to discard them.
- **Falsification test:** Select two dinners, build the plan, reload at each route, and reopen the app in a new tab. Assert the same two IDs, 2 × 2 target, totals, and review state return; then change one meal and assert the other remains.

### P1 — Requested servings can silently become extra meals

- **Severity:** P1; material over-order, extra leftovers, and loss of serving trust.
- **Exact evidence:** `batchesFor` floors at one whole base recipe, while the plan reports `batches × baseServings` (`src/lib/planner.ts:271-289,464-479`). The catalog has 59 four-serving recipes, five six-serving recipes, and one eight-serving recipe; dinner cards do not show yield. Executing a two-serving request with Creamy Tomato Spinach Pasta plus Vegan Lasagna produced 6 servings and a summary of “covering 3 of 2 meals.”
- **Profile constraint violated:** Two dinners, exactly two servings each, with tomorrow's lunch covered—not an unspecified surplus.
- **Minimum acceptable outcome:** Before selection, show the purchasable/cookable yield and either scale every recipe to two servings or ask for explicit acceptance of unavoidable extra servings and price the chosen yield consistently.
- **Falsification test:** For every catalog recipe at servings-per-meal = 2, assert the card, quantities, plan sequence, total servings, and summary agree. No plan may exceed four total servings across two dinners without an explicit pre-selection acceptance.

### P1 — Budget guidance uses grocery subtotal before a non-credible delivered estimate

- **Severity:** P1; likely overspend or abandonment at the final screen.
- **Exact evidence:** `/dinners` shows only `$cartTotal … of groceries so far` (`src/routes/dinners/+page.svelte:53-62`). Delivery/service, bags, and tip are hard-coded only in the planner (`src/lib/planner.ts:487-491`). In the executed default-input fixture, $34.91 groceries became $45.48 delivered; replacing a meal raised groceries to $36.89 but lowered delivery to $43.83 by crossing the free-delivery threshold.
- **Profile constraint violated:** A credible total near $35/$45 must be inspectable quickly, not appear only after choices are committed.
- **Minimum acceptable outcome:** Show a clearly labeled delivered estimate during selection, including threshold effects, and reconcile it to the live DoorDash review without an unexplained increase.
- **Falsification test:** For selections immediately below, at, and above the free-delivery threshold, compare card action, running total, plan, and DoorDash review. The running delivered estimate must update after every add/remove and remain within a stated tolerance of the reviewed total.

### P2 — Feasibility is under-specified before committing

Cards omit ingredients, method, equipment, and base yield; local recipes with no source URL also have no instructions on the plan. The 30-minute filter helps, but this profile cannot confirm basic-cookware feasibility until after choosing, and sometimes cannot access a method at all. Minimum recovery: a compact pre-selection ingredient/method/equipment disclosure and an always-reachable recipe method.

### P2 — Pantry entry is poorly shaped for a phone

At phone width the source makes the pantry table horizontally scroll with a 620 px minimum row width (`src/app.css:771-777`). That preserves every field but makes the highest-friction step harder for a one-handed, interruption-prone user. Minimum recovery: a phone layout that exposes ingredient first and makes quantity/expiry optional progressive detail without horizontal scrolling.

## 6. Three rejection arguments

1. “I did the planning, but the DoorDash button gave me a simulated cart with unresolved groceries and no way to finish.”
2. “The app started by claiming I owned kale and tomatoes I never entered, so I cannot trust it to buy only what is missing.”
3. “My cheap-looking $34.91 grocery plan became $45.48 delivered, and a reload erased the choices I would need to revise.”

## 7. Preserve / change / reject

- **Preserve:** Explicit meals × servings controls, stable in-session selections, and the remove/add behavior that keeps the other dinner intact.
- **Preserve:** Honest no-spend safeguards plus the itemized cost/pantry/carryover accounting; a review action must remain visibly different from placing an order.
- **Highest-value single change:** Deliver one persistent, live-backed pre-checkout contract that resolves every missing ingredient to DoorDash, handles one unavailable item within user-visible guardrails, and shows the actual delivered total before confirmation.
- **Deliberately reject:** Mandatory account creation, a weekly calendar, or nutrition-preference onboarding. None is needed for this profile's two-dinner job, and each would delay the first useful recommendation.

## 8. Acceptance tasks for the next round

1. **DoorDash completion:** Resolve every shopping line to a current DoorDash SKU and produce a non-ordering review with store, quantity, item price, fees/tax/tip, grand total, and zero silent omissions.
2. **Unavailable SKU:** Add an injectable one-item out-of-stock state and prove bounded substitute, no-substitute, price-delta, and plan-preservation behavior end to end.
3. **Truthful fast pantry:** Remove unconfirmed seed ownership; support eggs/rice/spinach entry or a safe skip in at most three decisions, with optional quantity/expiry and no false pantry subtraction.
4. **Budget before plan:** Put a delivered estimate and threshold effect on the dinner-selection state; verify the $35 target/$45 stretch fixture during swaps.
5. **Serving integrity:** Expose yield before selection and ensure two dinners × two servings produces four servings unless the user explicitly accepts more.
6. **Interruption recovery:** Persist meals, servings, selected IDs, plan, and cart-review state through reload/tab discard; provide an explicit reset.
7. **Phone check:** At a representative phone viewport, complete pantry entry, select/swap meals, inspect total/substitution, and return after reload without horizontal pantry scrolling or lost state.
8. **Cookability:** Make ingredients and method reachable for every recipe before or immediately after selection, including local recipes with no external source URL.

## 9. Synthetic-research limitation

This evaluation covers one scripted profile and source-defined states. Browser unavailability means touch targets, responsive layout, focus behavior, perceived speed, image legibility, and actual DoorDash interaction were not observed. The price fixtures are deterministic executions of prototype data, not real merchant quotes. Simulated convergence can identify contradictions and testable risks, but it cannot replace representative phone usability sessions, interruption tests, accessibility testing, or live DoorDash availability/price validation with real users.
