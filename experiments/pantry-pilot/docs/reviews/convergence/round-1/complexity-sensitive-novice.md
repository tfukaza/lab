# Round 1 synthetic-user evaluation: complexity-sensitive novice

## 1. Profile and evidence boundary

### Working model formed before candidate inspection

I need one dinner for two tonight. I remember chicken, a bell pepper, and some rice, but I cannot say confidently whether any of those amounts are enough. I occasionally cook and need plain-language help identifying a mild dish, its difficulty, and whether my stovetop, oven, one pan, and one pot are sufficient. I am using a mid-size phone and have a hard $40 delivered ceiling. I will tolerate helpful defaults only when their effect is explicit, and I need one obvious next action, reassurance around destructive or costly actions, and a visible way back. I succeed only if I know why the dish fits, that it feeds two, what is missing without duplication, and what DoorDash will actually source. I am likely to abandon at dense planning concepts, unclear terms, recovery-free errors, or a requirement revealed after I choose.

This is a blind synthetic critique, not user research. I read only the assigned role, this persona, current app/source, and this report path; I did not inspect other persona reports, review summaries, or design rationale in `docs/reviews/`.

The required in-app browser availability check returned exactly `No browser is available`. Therefore there are **no rendered or interactive observations** in this report. Evidence labels are:

- **[O] Source-observed:** directly present in current routes, state, data, or server code.
- **[P] Source-grounded prediction:** the behavior expected when that code executes.
- **[I] Synthetic-user inference:** the likely interpretation or confidence of this persona.

Line references identify the inspected snapshot. Visual layout, focus order, actual touch behavior, network integration, and DoorDash state still require live verification.

## 2. Task walkthrough

The walkthrough is chronological. Confidence is the synthetic user's confidence **before continuing**, on a 1–5 scale.

| Point | What I am trying to answer and expect | What source exposes / predicted result | What I must supply, remember, or infer | Confidence and recovery |
|---|---|---|---|---|
| 1. Start | “Can this tell me what to cook from what I have?” I expect a direct start. | **[O]** The landing route says “Tell us what’s already in the kitchen, pick what sounds good” and offers one `Build your plan` action (`src/routes/+page.svelte`). **[P]** The plain promise and single primary action orient me well. | Only that I should begin with the pantry. | **4/5.** The home link is always available. |
| 2. First pantry state | I expect an empty list or a clearly labeled example, then a simple way to say chicken, one pepper, and some rice. | **[O]** First-run state is five apparently real pantry rows: 15 oz brown rice, balsamic vinegar, parsley, kale, and tomatoes (`src/lib/stores/plan.ts:27-40`). They are not labeled as demo data on `/pantry`. `Clear all` immediately calls `clearPantry` (`src/routes/pantry/+page.svelte:117-120`; store lines 146-149). **[P]** Unless I clear/edit them, the planner subtracts food I never said I owned. | I must realize the five rows are examples, decide they are safe to erase, and avoid mistaking them for remembered data. | **2/5.** Recovery is manual deletion or irreversible `Clear all`; there is no confirmation or undo. |
| 3. Enter uncertain stock | I try the required stress phrase “some rice,” expecting the product to admit uncertainty and help determine whether it is enough for two. | **[O]** Each row requires a numeric `Amount`, one of `oz`, `lb`, `count`, `cup`, `tbsp`, or `tsp`, plus numeric “Good for” days (`src/routes/pantry/+page.svelte:83-112`; `src/lib/recipes.ts:12-14`). A new row silently starts at `1 oz`, expiring in 7 days (`src/lib/stores/plan.ts:136-139`). Search is closed-vocabulary; “Chicken” and “Chicken breast” are separate registry choices. **[P]** `some` cannot be entered in the number field, and any forced numeric guess is treated as exact pantry credit. | I must identify the cut of chicken, estimate quantities, choose cooking or package units, and invent expiry days. To continue coverage, I force a guess of `1 cup` rice; that is evaluator scaffolding, not a successful user outcome. | **1/5.** There is no “not sure,” guided estimate, conservative treatment, or “check before ordering” recovery. |
| 4. Say how much food | I want one dinner for two, stated in ordinary language. | **[O]** The screen presents two counters, `Meals` and `Servings per meal`, with `meals` defaulting to 6 and servings to 2 (`src/lib/stores/plan.ts:39-42`; `src/routes/meals/+page.svelte:22-42`). **[P]** I must press “Fewer meals” five times to reach `1 × 2 = 2 servings · pick 1 dinner`. | I must distinguish a meal, a dinner, a recipe yield, and servings per meal even though the profile explicitly cannot do so reliably without context. | **2/5.** Plus/minus is reversible, but the screen does not explain the concepts with “one dinner for you and your partner tonight.” |
| 5. Compare two meals | I compare Honey Balsamic Chicken and Teriyaki Chicken Casserole and expect to see why each fits my pantry, whether it is mild, how hard it is, required equipment, missing ingredients, and yield before choosing. | **[O]** Cards render title, optional “Uses your…” reason, time, and grocery price; filters cover category and `Quick` only (`src/routes/dinners/+page.svelte:7-10, 73-113`). The recipe model has no spice, difficulty, equipment, or instructions field (`src/lib/recipes.ts:46-64`). Ingredients and `baseServings` exist in data but are not rendered on cards. Honey uses chicken breast and brown rice and has base yield 2 (`recipes.generated.json:2818-2872`); Teriyaki also uses both but has base yield 6 (`recipes.generated.json:5906-5978`). | I must infer mildness, method, cookware, and hidden ingredients from names/photos. The faster `~20 min` Teriyaki option looks simpler, but source does not support that conclusion. | **1/5.** Search can narrow results, but there is no detail/compare path that answers the required questions. |
| 6. Choose and inspect consequences | I tap one meal and expect the displayed “2 servings” and cost to describe that choice. | **[O]** Add/remove is reversible and the real grocery subtotal appears after selection (`src/routes/dinners/+page.svelte:49-62, 106-111`). However, `batchesFor` never makes less than one full recipe batch; plan servings equal `batches × baseServings` (`src/lib/planner.ts:271-289, 464-479`). **[P]** Choosing the base-yield-6 Teriyaki recipe after requesting two shows 2 planned servings on the dinner screen but later makes 6. Honey makes 2. | I cannot know which card honors my request. I must also understand that the button's rounded dish price and running “groceries” total exclude delivery, fees, and tip. | **1/5 for Teriyaki; 2/5 for Honey.** Remove is visible on the card, but the yield mismatch is not revealed until after planning. |
| 7. Review plan and missing-only list | I expect a complete recipe for two, a plain explanation, and only missing groceries. | **[O]** The plan shows an ordered meal, actual servings, package labels, needed amounts, estimated delivered total, fee lines, carryover, and an `I already have` plus action (`src/routes/plan/+page.svelte:47-110`). Pantry is subtracted once from aggregate demand (`src/lib/planner.ts:307-331`). **[P]** This can produce a non-duplicative estimate when pantry numbers are correct. But local seed recipes such as Honey have no source URL and the product stores no preparation instructions, so a novice can receive no way to learn how to cook the selected dish. | I must reconcile any surprise yield, interpret ounces/package labels, and trust the earlier quantity guesses. | **2/5.** “Already have” is a useful late correction, but it treats the full needed amount as owned and offers no partial/uncertain correction. |
| 8. Go back after misunderstanding servings | After seeing that Teriyaki makes six, I want a visible, safe path back to choose a true two-serving dinner or revise servings. | **[O]** Step navigation exists in the header but CSS hides it below 1050 px (`src/routes/+layout.svelte:19-27`; `src/app.css:704-710`), so it is hidden on the stated phone. Step pages contain `Next` but no app-level Back action. Store state does preserve selected IDs; lowering a target also deliberately preserves excess selections and can show states like “7 of 5” (`src/lib/stores/plan.ts:119-129`). | I must know to use browser Back, remember which earlier step controls which number, then remove any excess meal myself. | **2/5.** Browser Back is plausible but not a visible product recovery. |
| 9. Check the $40 delivered ceiling and price-change state | Before a costly handoff, I expect the product to enforce or prominently compare against my $40 delivered ceiling, then tell me if DoorDash price/fees change. | **[O]** Dinner selection shows only “groceries so far” (`dinners/+page.svelte:60-62`). The plan later calculates delivery from a fixed $35 threshold, a fixed $0.30 bag estimate, and an 18% tip from prototype package prices (`src/lib/planner.ts:487-491`); there is no budget input. The cart builder merely reuses those package prices (`src/lib/server/dd.ts:71-78`) rather than reconciling live DoorDash prices or fees. | I must perform my own budget comparison after choosing and cannot know whether the estimated delivered total will survive handoff. | **1/5.** I can remove the recipe and restart, but there is no price-change state, over-budget warning, or line-level acceptance/replacement flow. |
| 10. Review DoorDash cart | I expect a real, complete DoorDash cart containing only missing ingredients and an obvious next step. | **[O]** The only client action posts to `/api/cart` and then displays either “Simulated cart” or “Live cart created”; it never calls `/api/order` or exposes a DoorDash continuation (`src/routes/plan/+page.svelte:25-35, 114-134`). Mock is the default (`src/lib/server/dd.ts:7-20`). More decisively, `/api/cart` calls `buildCart(shoppingList)` without a SKU map (`src/routes/api/cart/+server.ts:6-15`), whose default is an empty map, making every cart line unresolved (`src/lib/server/dd.ts:71-78`). **[P]** Mock returns “nothing was sent”; live-order refuses any nonempty missing list. | I must understand implementation jargon such as `mode mock` and accept that “Review DoorDash cart” does not reach a usable DoorDash cart. | **1/5.** No user recovery reaches the durable outcome. |
| 11. Required unavailable-item stress | One required ingredient becomes unavailable. I expect a substitute, another store, a different meal, or a safe way to remove/rebuild while preserving the rest. | **[O]** Any unresolved live-order line throws an all-cart refusal whose recovery is “Resolve them with scripts/dd-resolve.mjs and commit the review” (`src/lib/server/dd.ts:94-100`). The UI renders only the error paragraph (`src/routes/plan/+page.svelte:121-130`). **[P]** There is no shopper-facing substitute or meal recovery. | I would need developer tooling and vocabulary that are outside this profile. | **1/5.** This is a terminal block. |
| 12. Empty and failure states | I test an empty result, no search match, plan failure, and cart-network failure. I expect a specific next action. | **[O]** `/plan` with no result says “Pick dinners” and links back; no dinner search match says only “Nothing matches that” (`plan/+page.svelte:136-141`; `dinners/+page.svelte:117`). Plan errors are rendered, but cart review has `try/finally` with no `catch` or error state (`plan/+page.svelte:25-35`). **[P]** A cart fetch/rejection can stop loading without telling me what happened or how to retry. | I must infer that clearing search or tapping the same button again may recover. | **2/5.** The empty-plan action is good; the other failures lack specific recovery. |

## 3. Scorecard

| Dimension | Score | Rationale |
|---|---:|---|
| Task completion | **1/5** | The planning estimate can be generated, but an actionable DoorDash cart/handoff cannot be completed from the client or current cart boundary. |
| Time and interaction effort | **2/5** | The user must clear five demo rows, enter three dense rows with units/expiry, decrement six meals to one, and browse cards that omit decision-critical details. |
| Mental-model clarity | **2/5** | Plain headings help, but `Meals`, `Servings per meal`, dinner count, hidden recipe yield, grocery-only card price, estimated delivered price, and `mode` compete. |
| Meal/serving control | **1/5** | The counters are literal, yet a requested two-serving meal can become a six-serving batch without disclosure before choice. |
| Price and fee trust | **2/5** | A final estimate and fee breakdown are useful, but the $40 ceiling is not captured, card totals exclude fees, and no live DoorDash price/fee reconciliation exists. |
| Pantry and waste trust | **2/5** | Aggregate subtraction and package carryover are strong foundations, but fabricated first-run stock and exact treatment of guessed quantities can cause under-order or false savings. |
| Revision and recovery | **1/5** | Add/remove and “already have” support some revision, but phone navigation is hidden, clear-all is immediate, unavailable items are terminal, and cart failures lack guidance. |
| DoorDash handoff confidence | **1/5** | Default output is explicitly simulated; current SKU wiring makes every real cart line unresolved, and there is no user-facing continuation. |
| Accessibility for stated interaction needs | **2/5** | Controls generally have semantic elements and many labels, but on a phone the step navigation disappears and the five-column pantry table becomes a 620 px horizontal scroller (`src/app.css:721-777`), undermining the persona's need for a simple, visible path. |

## 4. What worked

- **[P] Clear entry promise:** one main landing action and ordinary-language headings make the overall purpose easier to grasp.
- **[O] Reversible meal selection:** the same card control adds and removes a dinner, selected cards remain stable, and the running grocery subtotal updates without silently deleting another choice.
- **[O] Honest simulation label:** the product says when nothing reached DoorDash instead of presenting a fake order confirmation.
- **[O] Strong missing-only foundation:** required demand is aggregated before pantry subtraction, then expressed as actual package counts, needed amounts, and carryover. When pantry input is reliable, this directly supports non-duplication.
- **[O] Useful late correction:** “Already own something?” allows recognition at the shopping-list stage, where it is easier than recalling an entire pantry upfront.
- **[O] Final estimate breakdown:** groceries, delivery/service, bag estimate, tip, pantry savings, and total are separated rather than hidden in one number.

## 5. Prioritized findings

### P0 — The current UI cannot deliver an actionable DoorDash handoff

- **Severity:** P0; the durable sourcing task is unreachable.
- **Profile constraint violated:** Success requires a complete, non-duplicative DoorDash order; uncertainty around a costly action must be resolved before continuation.
- **Exact evidence:** The client only posts `/api/cart` and displays a result (`src/routes/plan/+page.svelte:25-35, 114-134`); no client source calls `/api/order`. `/api/cart` invokes `buildCart(shoppingList)` with no SKU map (`src/routes/api/cart/+server.ts:6-15`), while `buildCart` defaults that map to empty, marks every line unresolved, returns a simulation outside `live-order`, and refuses unresolved lines in `live-order` (`src/lib/server/dd.ts:71-100`).
- **Minimum acceptable outcome:** From the plan, the user can reach a real DoorDash cart or explicit DoorDash checkout handoff containing every and only missing required ingredient, with recognizable products, quantities, current line prices, current fees, delivered total, and a clear statement of whether money has or has not been spent.
- **Falsification test:** In a clean phone session, plan a two-serving dinner with at least three missing ingredients. Complete the UI flow without developer tools. Verify that a real DoorDash cart/checkout opens or is created, every planned missing ingredient has a resolved product, no owned ingredient appears, current delivered total is shown, and the user can safely stop before purchase. This finding is falsified only if that completes end to end.

### P0 — An unavailable required ingredient has no shopper recovery

- **Severity:** P0 in the required unavailable-item state; one missing SKU blocks the critical action.
- **Profile constraint violated:** An error without a specific recovery action is an explicit abandonment condition.
- **Exact evidence:** The live path rejects the whole cart when any line lacks an item ID and tells the recipient to run `scripts/dd-resolve.mjs` and commit a review (`src/lib/server/dd.ts:94-100`). The plan route renders only the error or unresolved count, with no substitute, store, meal-change, or retry action (`src/routes/plan/+page.svelte:121-131`).
- **Minimum acceptable outcome:** The unavailable line is identified in plain language and offers at least one viable user action: approve an equivalent substitute, choose another available package/store, return to a preserved meal choice, or choose a replacement meal. Recalculation must keep the cart complete, missing-only, and within the budget unless the user explicitly accepts otherwise.
- **Falsification test:** Force exactly one required product to become unavailable after selection. A novice must recover through visible controls, preserve the other resolved lines, see the revised pantry coverage and delivered total, and reach a complete DoorDash handoff without scripts, raw IDs, or dead-end errors.

### P1 — Pantry defaults and exact-only quantities can make the “missing-only” cart wrong

- **Severity:** P1; likely under-order, duplication, or immediate loss of trust.
- **Profile constraint violated:** The user has uncertain quantities and needs concrete examples; success requires confidence that the order is complete and non-duplicative.
- **Exact evidence:** First-run state contains five unlabeled demo pantry rows (`src/lib/stores/plan.ts:27-40`). Pantry rows accept only numeric quantity, unit, and expiry (`src/routes/pantry/+page.svelte:83-112`); a new row silently begins as `1 oz` for 7 days (`src/lib/stores/plan.ts:136-139`). There is no qualitative/unknown quantity state. The planner consumes whatever numeric value it receives as pantry availability.
- **Minimum acceptable outcome:** First-run pantry contains no stock claims unless explicitly labeled and excluded from calculation. The user can state “some rice” or “not sure”; the product either obtains a concrete estimate with familiar examples or treats it conservatively and flags a physical check before removing the item from the order.
- **Falsification test:** Starting clean, enter chicken, one bell pepper, and “some rice” without knowing ounces. Compare plans against measured low-rice and enough-rice cases. The UI must communicate uncertainty, never silently credit demo food, never under-order the low case, and allow confirmation/removal of a duplicate in the enough case.

### P1 — Meal comparison omits spice, difficulty, equipment, missing ingredients, and sometimes cooking instructions

- **Severity:** P1; a surprise cooking requirement after selection is a stated abandonment condition.
- **Profile constraint violated:** The user needs mildness, preparation difficulty, and equipment before choosing and must compare two meals without jargon.
- **Exact evidence:** Dinner cards expose only name, optional pantry reason, time, and grocery price (`src/routes/dinners/+page.svelte:73-113`); filters have no spice/difficulty/equipment dimension (lines 7-10). The recipe model has no spice, difficulty, equipment, or instructions (`src/lib/recipes.ts:46-64`). Required ingredients are not displayed before choice. Local recipes such as Honey have neither `sourceUrl` nor `providerUrl` (`recipes.generated.json:2818-2834`), leaving no instruction link even on the plan.
- **Minimum acceptable outcome:** Before adding a meal, the user can compare two candidates using plain statements of servings/yield, mildness or adjustable heat, difficulty, time, required cookware/appliances, pantry-covered ingredients, missing ingredients, and access to complete preparation instructions.
- **Falsification test:** Ask a novice to compare Honey Balsamic Chicken with Teriyaki Chicken Casserole and explain which is mild, which their equipment supports, what is missing, how many it feeds, and what to do next. All answers must be available before selection, and the chosen meal must remain cookable if external links are unavailable.

### P1 — “Servings per meal” can silently become a larger recipe yield

- **Severity:** P1; material over-order, unwanted leftovers, and loss of trust.
- **Profile constraint violated:** The user cannot reliably distinguish recipe yield from requested servings and needs to know the dinner feeds two.
- **Exact evidence:** The dinner screen reports selected count multiplied by requested `perDish` (`src/routes/dinners/+page.svelte:49-52`). Planner batching is at least one full base recipe, and actual servings are `batches × baseServings` (`src/lib/planner.ts:271-289, 464-479`). Teriyaki has `baseServings: 6` (`recipes.generated.json:5906-5922`), so a request for two is represented as two during selection but becomes six in the plan.
- **Minimum acceptable outcome:** A two-serving request either scales recipe demand and instructions to two or plainly discloses before selection that the smallest batch makes six, how leftovers and cost change, and lets the user choose a true two-serving alternative.
- **Falsification test:** Set one meal and two servings, then compare/select recipes with base yields 2, 4, and 6. At every stage, displayed servings, ingredient demand, package order, cost, instructions, and final summary must agree; no larger yield may first appear after selection.

### P1 — The $40 delivered limit and price-change risk are not controlled

- **Severity:** P1; likely overspend or abandonment at the last step.
- **Profile constraint violated:** Hard $40 delivered ceiling and need to understand costly consequences before acting.
- **Exact evidence:** Selection shows only grocery subtotal (`src/routes/dinners/+page.svelte:60-62`). Fees appear only after planning, using prototype prices and fixed formulas (`src/routes/plan/+page.svelte:65-77`; `src/lib/planner.ts:487-491`). No budget value is captured. The cart builder repeats planner package prices rather than obtaining or comparing current DoorDash line prices/fees (`src/lib/server/dd.ts:71-78`).
- **Minimum acceptable outcome:** The user can set or confirm a $40 **delivered** ceiling before choosing. Selection shows an understandable estimated delivered total and budget status; DoorDash reconciliation surfaces every price, fee, package, or availability change and requires explicit acceptance before exceeding the ceiling.
- **Falsification test:** Create an estimated $38 plan, then raise one live line or fee so the delivered total is $43. The system must flag the exact change before handoff/purchase, preserve the meal, and offer a lower-cost package/substitute/meal path. It must not call a grocery subtotal “within budget.”

### P1 — The phone path hides revision and makes pantry entry a horizontal data table

- **Severity:** P1 for this profile; the combination is likely abandonment during the first two steps.
- **Profile constraint violated:** Mid-size phone, low tolerance for dense choices, need for one obvious action and visible recovery.
- **Exact evidence:** Step navigation is hidden below 1050 px (`src/app.css:704-710`), while the pantry table becomes horizontally scrollable with a 620 px minimum width below 720 px (`src/app.css:721-777`). Step pages have Next controls but no Back controls. The table exposes five columns simultaneously, and `Clear all` has no confirmation.
- **Minimum acceptable outcome:** On the stated phone, each pantry item can be entered and checked without horizontal scrolling; the current step and a visible safe way back remain available; destructive bulk clearing requires confirmation or undo.
- **Falsification test:** At a representative mid-size-phone viewport, enter all three pantry items, reach the plan, discover a servings mistake, return to correct it, and resume with selections preserved. No required field/action may be offscreen horizontally, and accidental clear-all must be recoverable.

### P2/P3 follow-ups

- **P2:** Cart network or JSON failure has no caught user-facing error or recovery because `reviewCart` uses `try/finally` only (`src/routes/plan/+page.svelte:25-35`). Provide a plain failure reason, preserved state, and explicit retry/alternative.
- **P2:** “Already have” assumes the user owns the entire needed quantity and replaces any existing row (`src/routes/plan/+page.svelte:15-22`). Support partial/uncertain correction so a late recognition cannot erase a known smaller quantity.
- **P2:** A no-match dinner state says only “Nothing matches that”; offer a visible clear-search/reset-filters recovery.
- **P3:** Showing implementation text such as `mode mock` adds unfamiliar terminology without helping the user decide what happens next (`src/routes/plan/+page.svelte:125-131`). Translate mode into a consequence and action.

## 6. Three rejection arguments

1. **“It makes me guess before it helps me.”** The product presents stock I never entered, then requires exact quantities, units, and expiry for food I explicitly know only as “some.” I cannot trust the missing-only claim after that.
2. **“I cannot tell which dinner is safe and manageable for us.”** The two options do not reveal mildness, difficulty, equipment, missing ingredients, or yield. A meal labeled as two servings can become six, and some choices have no cooking instructions.
3. **“The last button is not a DoorDash solution.”** The estimate does not enforce $40 delivered, the cart cannot resolve its products, an unavailable item dead-ends, and the UI never reaches an actionable DoorDash continuation.

## 7. Preserve / change / reject

### Preserve

1. Preserve the simple top-level story and single primary start action.
2. Preserve aggregate pantry subtraction, package-aware missing list, visible fee breakdown, reversible add/remove, and late “already have” correction as the foundation—after uncertain quantities and live prices are made trustworthy.

### Change with highest outcome value

Make `Review DoorDash cart` produce a **real, fully resolved, price-reconciled, user-recoverable DoorDash handoff**. It must identify and recover from unavailable items, show the delivered total against $40, and preserve an explicit no-purchase boundary until confirmation. This is the single change that turns the durable job from impossible into completable; earlier usability improvements cannot compensate for its absence.

### Deliberately reject

Reject adding a weekly calendar, pantry analytics dashboard, more planning counters, or an account requirement for this scenario. None is needed to get one mild dinner for two tonight, and each would add concepts this profile explicitly wants to avoid.

## 8. Acceptance tasks for the next round

Complete these in priority order and re-run the same persona from a clean phone session:

1. **Real handoff:** Resolve every required cart line to a current DoorDash product and expose an actionable cart/checkout continuation with a clear no-purchase/purchase boundary. Verify owned ingredients never appear.
2. **Unavailable recovery:** Force one item unavailable and complete the order through a visible substitute, package/store alternative, or preserved meal replacement; recalculate completeness and delivered total.
3. **Honest first-run pantry:** Remove calculated demo stock. Accept “some rice”/“not sure,” guide a familiar estimate or conservatively defer subtraction, and verify low/enough quantity cases do not under-order or duplicate silently.
4. **One dinner for two:** Let the user express that immediate job without first interpreting two planning counters or decrementing a six-meal default.
5. **Yield consistency:** Test base-yield-2, -4, and -6 recipes. Requested/displayed servings, ingredient quantities, price, instructions, and final summary must agree, or larger minimum yield must be disclosed before selection with a true two-serving alternative.
6. **Decision-ready comparison:** Before selection, make Honey and Teriyaki comparable in plain language for mildness, difficulty, time, equipment, servings, pantry use, missing ingredients, and complete preparation instructions.
7. **Budget and live price change:** Capture a $40 delivered ceiling; force an estimate below it and a reconciled DoorDash total above it; block silent overage and provide a preserved, lower-cost recovery.
8. **Phone revision:** On a mid-size viewport, enter the three pantry items without horizontal scrolling, go back after a serving misunderstanding via a visible control, retain work, and safely undo or confirm bulk clearing.
9. **Failure/empty states:** Force no search match, plan API failure, cart network failure, and malformed response. Each state must name what happened in plain language, preserve work, and expose one specific next action.

Round 2 should not be accepted for this persona while either P0 falsification test still fails.

## 9. Synthetic-research limitation

This report predicts one constraint-defined behavior from source; it does not establish how common these reactions are, whether the rendered interface communicates differently, or whether real DoorDash inventory behaves as inferred. The unavailable browser prevented visual, touch, focus, responsive, and end-to-end integration testing. Simulated convergence cannot replace representative usability research. Validate the next candidate with real occasional cooks using mid-size phones, uncertain pantry quantities, a delivered budget, a serving revision, a live price change, and a forced unavailable ingredient, while separately testing accessibility with relevant assistive-technology users.
