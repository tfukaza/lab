# Round 1 synthetic-user evaluation: keyboard-and-magnification returning cook

**Decision:** Reject for this profile. The requested two-dinner plan cannot represent one two-serving dinner and one four-serving dinner, and the source predicts focus loss and two-dimensional pantry-table use in the profile's keyboard-at-200%-zoom setup.

## 1. Profile and evidence boundary

### Working model

I am returning to Pantry Pilot on a 13-inch laptop at 200% browser zoom. I use the keyboard because precise pointer work is tiring. I want to review—not silently trust—last week's pantry, prioritize a few vegetables that need attention, pick two flexible-cuisine dinners, make one dinner for two and the other for four so there are leftovers, revise one serving count, and verify that only missing ingredients will go to DoorDash for no more than about $65 delivered. Dense information is acceptable if it reflows, is structured, keeps a visible focus indicator, and announces or visibly anchors dynamic changes. I abandon if focus is lost or obscured, a core action is hidden behind a multi-column layout, status is conveyed only by color or position, or remembered pantry facts silently drive the new plan.

### Evidence boundary

- Candidate: current workspace source at commit `660b151`, evaluated blind on 2026-08-02.
- The required in-app-browser availability check returned **“No browser is available.”** I did not use standalone Playwright or another browser substitute.
- Consequently, this report contains **no rendered observations**. “Source-observed” means directly present in routes, stores, planner, or CSS. “Source-predicted” means the likely browser behavior implied by that implementation and must be confirmed in the next rendered round. “Synthetic-user inference” is the profile-specific likely reaction.
- I inspected the current app source and did not inspect another persona or another review artifact.
- The strongest material limitation is that visible focus, actual focus movement, popup clipping, tab order, and reflow at 200% could not be observed. Findings about those behaviors are explicitly predictions with falsification tests.

## 2. Task walkthrough

### 1. Return and decide whether the pantry is current

**What I am trying to answer:** Which pantry facts came from last time, when were they recorded, and are they assumptions or active inputs?

**Source-observed:** On mount, `hydratePantry()` reads `pantry-pilot:pantry:v1` and immediately writes valid saved rows into the active pantry store. Only after activation does it set `restoredFromLastTime`; the page then asks “Still have these?” with one **Yes** button. The saved payload is the row array itself—quantity, unit, and `expiresInDays`—with no saved-at date. There is no “No,” “Review first,” age, or per-row remembered/current marker. The table and **Clear all** can correct the data. Evidence: `src/lib/stores/plan.ts:24-42, 151-186`; `src/routes/pantry/+page.svelte:67-73, 83-120`.

**Source-predicted outcome:** Last week's “2 days” for kale is still “2 days” this week and already affects ranking even if I never confirm **Yes**. **Yes** merely hides the note. A direct jump to dinners uses the restored rows as current facts.

**Information I must infer:** I must work out that every row is already active, that the expiry countdown did not age, and that editing the table—not the confirmation prompt—is the actual correction path.

**Confidence before continuing:** Low. The data is labeled as saved locally but not as old, pending, or dated.

**Recovery:** Edit or remove every questionable row, or use **Clear all** and re-enter the pantry. That is possible in source, but the ingredient picker introduces the keyboard failure in the next step.

### 2. Correct remembered food and mark vegetables as urgent

**What I am trying to answer:** Can I correct ingredient, amount, unit, and remaining freshness entirely by keyboard without losing my place?

**Source-observed:** Amount, unit, expiry, remove, add, and clear are native controls. The ingredient name opens a custom search input with an absolutely positioned list. Enter chooses the first match and Escape closes. There is no Arrow-key model, combobox role, `aria-expanded`, `aria-controls`, active descendant, or programmed focus restoration. Both `choose()` and Escape destroy the focused input by setting `openRow = null`; blur also destroys the popup after 140 ms. Evidence: `src/routes/pantry/+page.svelte:33-37, 83-113`. A repository search found no `aria-live`, status role, `focus-visible`, `focus-within`, `aria-pressed`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, or `aria-busy` implementation in `src/`.

**Source-predicted outcome:** Enter or Escape removes the focused input and likely drops focus to the document rather than returning it to the ingredient button. Tabbing from the input toward an option starts the 140 ms blur timer, likely removing a focused option. The only dependable selection path appears to be typing enough text and accepting the first match, after which I must rediscover my position.

**Information I must remember:** Which row I was editing and which control should come next. Repeated labels such as “Amount” and “Unit” do not include the ingredient name.

**Confidence before continuing:** Very low; this meets the persona's explicit focus-loss abandonment condition if the prediction is confirmed.

**Recovery:** Re-tab from the top or use a pointer. The latter conflicts with the profile; the former adds substantial physical and visual effort.

### 3. Inspect the pantry at 200% zoom and open the edge popup

**What I am trying to answer:** Does the core pantry form reflow into one dimension, and can every popup stay visible near viewport edges?

**Source-observed:** At widths up to 720 CSS px, `.pantry-table` becomes an overflow container while every header and row keeps `min-width: 620px`. The step has 22 px horizontal padding on both sides. At all larger widths the table instead uses `overflow: hidden`. The popup is positioned below its field, up to 260 px high, with no viewport-edge collision or flip logic. Evidence: `src/app.css:347-359, 704-777, 844-893, 963-965, 1039`.

**Source-predicted outcome:** A 1280 px-wide laptop viewport at 200% yields roughly 640 CSS px; after step padding, the core region is about 596 px, smaller than the forced 620 px row, so horizontal scrolling is required. At other common 13-inch viewport sizes the exact overflow amount varies. Because the popup lives inside a clipping/scrolling ancestor and always opens downward, a last-row or lower-viewport popup may be clipped or require scrolling within the table. This is not a rendered observation.

**Confidence before continuing:** Low. Required fields and the remove control can sit off-screen, and moving horizontally while also moving vertically is an explicit abandonment condition.

**Recovery:** Horizontal-scroll the table and possibly its popup, or zoom out. Neither is an acceptable core-task recovery for this profile.

### 4. Ask for two dinners with different yields

**What I am trying to answer:** Can I request dinner A for two servings and dinner B for four servings?

**Source-observed:** The meals route exposes only **Meals** and one global **Servings per meal** stepper. `PlanInput` has one `servingsPerMeal`; `servingsPerDish()` applies it to every selected recipe. There is no recipe-to-serving mapping or later per-recipe control. Evidence: `src/routes/meals/+page.svelte:22-42`; `src/lib/planner.ts:25-44, 264-289`; `src/lib/stores/plan.ts:39-42, 73-75, 92-94`.

**Actual source-grounded outcome:** The requested state is unrepresentable. Setting 2 makes both dinners two-serving; setting 4 makes both four-serving. This is not merely a discoverability problem.

**Confidence before continuing:** None. I cannot create the specified household plan.

**Recovery:** Over-order one dinner, under-order the other, or calculate and buy the difference outside Pantry Pilot. All defeat the core promise that missing quantities are reconciled for me.

### 5. Navigate and select two meals without a pointer

**What I am trying to answer:** Which recipes use the urgent vegetables, what will each choice add, and did my keyboard action take effect?

**Source-observed:** Recipe selection uses native buttons with action-and-recipe accessible names that change from **Add** to **Remove**. Cards can show textual **Use it up** and “Uses your …” reasons. The running grocery subtotal and selection count update in ordinary paragraphs; filter and pantry chips have visual `.on` state but no `aria-pressed`. The search input explicitly removes its outline and the wrapper has no focus-within style. At the 1050 px breakpoint the four-step navigation is `display:none`. Evidence: `src/routes/dinners/+page.svelte:45-70, 81-124`; `src/app.css:704-710, 952-961, 983-1003`.

**Source-predicted outcome:** The Add/Remove control itself should remain keyboard reachable and its changing name is useful. However, search focus has no authored visible indicator, filter state is visual, and count/price changes have no live/status semantics or focus target. Recipe reasons are forced to one line with ellipsis, so a narrow card can hide the named vegetables. At 200% the step navigation is absent, leaving no product-provided route back to pantry or servings.

**Information I must remember:** The prior selection count, prior subtotal, filter state, and which step I need to revisit.

**Confidence before continuing:** Mixed: I can likely activate recipe buttons, but I cannot verify the full focus/status experience or make the requested per-dinner serving assignment.

**Recovery:** Inspect the changing button label and scroll back to the page heading totals. Use browser history rather than product navigation to revise an earlier step.

### 6. Revise one serving count and locate the basket change

**What I am trying to answer:** Can I change only the leftovers dinner, keep both chosen recipes, and understand exactly what changed?

**Source-observed:** There is no serving control on a selected card or plan row. Changing the global servings value invalidates the entire result and cart. Selected recipes remain in the store, which is a good preservation behavior, but the user must return to dinners and rebuild. No status region announces the invalidation, recalculated grocery total, or rebuilt plan. The hidden zoomed navigation provides no direct edit path. Evidence: `src/lib/stores/plan.ts:63-75, 119-134`; `src/routes/plan/+page.svelte:47-61, 114-142`; `src/app.css:704-710`.

**Source-predicted outcome:** Browser Back can eventually reach the global stepper, but the revision changes both dinners, clears the plan/cart, and provides no anchored before/after explanation. Returning to `/plan` before rebuilding shows “Nothing planned yet.”

**Confidence before continuing:** None for the requested revision; low for recovery.

**Recovery:** Rebuild and manually compare totals. There is no safe in-product way to restore heterogeneous servings or identify only the affected basket lines.

### 7. Verify the plan, budget, and missing-ingredient order

**What I am trying to answer:** Are the dinner yields correct, are pantry-covered ingredients excluded, is the delivered total within $65, and what exactly will DoorDash receive?

**Source-observed:** The plan shows a textual cook order with servings, a shopping list with package, needed quantity, and price, and a delivered estimate broken into groceries, delivery/service, bag estimate, and tip. Pantry demand is aggregated and subtracted once before shopping items are created. An **I already have** button recomputes the plan without changing selected dinners. Evidence: `src/routes/plan/+page.svelte:47-92`; `src/lib/planner.ts:307-330, 445-531`.

**Source-observed DoorDash state:** `mock` is the default. In mock and `live-read`, cart creation uses prototype shopping-list prices and returns a simulated cart; it does not fetch current DoorDash availability or price. The UI shows unit count, subtotal, mode, and only the count of unresolved ingredients—not cart line details or their names. Live ordering refuses unresolved item IDs. A network exception in `reviewCart()` has no catch or user-facing failure state. Evidence: `src/lib/server/dd.ts:4-20, 51-115`; `src/routes/plan/+page.svelte:25-35, 114-134`.

**Source-grounded outcome:** I can read an estimated delivered total and compare it with $65, but not verify the requested two/four yields or a current, fully resolved DoorDash basket. The explicit “Simulated cart—nothing was sent” message correctly prevents false confidence.

**Recovery:** Manually inspect the shopping list, return through browser history to revise, and treat DoorDash as an uncompleted handoff.

### Required failure-state probes

- **Empty pantry:** **Clear all** creates a genuine empty pantry, and recommendations then fall back without use-it-up inputs. This is a workable state. The first-ever state is not empty, however: source seeds five pantry rows, including kale at two days and tomatoes at three days, without a sample-data label (`src/lib/stores/plan.ts:27-39`).
- **Empty selection:** The Plan button is disabled with zero recipes, and `/plan` offers **Pick dinners**. The disabled-state reason is not separately explained (`src/routes/dinners/+page.svelte:120-124`; `src/routes/plan/+page.svelte:136-141`).
- **Revision:** A pantry change or global serving change invalidates both plan and cart immediately; chosen recipes survive. There is no announcement, revision summary, or zoom-visible path back (`src/lib/stores/plan.ts:63-75`).
- **Price change:** No runtime price-refresh or old/new comparison exists. The DoorDash review reuses prototype prices, so a price increase cannot be detected or accepted/rejected in this experience.
- **Unavailable item:** The cart surface reports only the number of unresolved ingredients and offers no named substitution/removal path. In live-order mode, unresolved mappings refuse cart creation.
- **Plan failure:** `buildPlan()` renders returned/network errors as ordinary text beside the button, without a status role or focus move (`src/lib/stores/plan.ts:191-203`; `src/routes/dinners/+page.svelte:120-124`).
- **Cart failure:** `reviewCart()` has `try/finally` but no `catch`; a rejected fetch therefore has no source-defined visible error or retry guidance (`src/routes/plan/+page.svelte:25-35`).
- **Menus, disclosures, and dialogs:** The ingredient picker is the only custom popup found. No dialogs or disclosure widgets are present. Its edge behavior remains unverified because the browser was unavailable.

## 3. Scorecard

| Dimension | Score | Rationale |
|---|---:|---|
| Task completion | **1/5** | The required two-serving plus four-serving dinner plan cannot be represented, so the end-to-end task cannot be completed as specified. |
| Time and interaction effort | **2/5** | Native controls help, but predicted picker focus loss, repeated tab recovery, hidden step navigation, and manual before/after comparison create high effort. |
| Mental-model clarity | **2/5** | The four-step sequence and cost labels are plain, but remembered data is active before confirmation, old “days left” appears current, and one global serving value cannot express the household intent. |
| Meal/serving control | **1/5** | Every recipe shares one `servingsPerMeal`; there is no per-recipe edit or heterogeneous-yield plan. |
| Price and fee trust | **2/5** | The final estimate itemizes fees and tip, but the selection screen shows groceries only, there is no $65 budget guard, and DoorDash review cannot expose a live price change. |
| Pantry and waste trust | **1/5** | Pantry is subtracted once and urgency affects ranking, but stale relative expiry values silently remain active across weeks and first-run sample food is treated as owned. |
| Revision and recovery | **1/5** | Selected recipes survive a global change, but the plan/cart are silently invalidated, the zoomed navigation is hidden, and the requested one-dinner serving revision is impossible. |
| DoorDash handoff confidence | **2/5** | Simulation is honestly labeled and real ordering has safety guards, but the product cannot verify current prices/availability or show a line-level resolved cart and recovery. |
| Accessibility for the stated interaction needs | **1/5** | Source predicts focus loss in the picker, explicitly removes search focus outline, lacks update status semantics, hides navigation at zoom, and forces a horizontally scrolling pantry row at a common 200%-zoom viewport. |

## 4. What worked

- The product uses native links, buttons, number inputs, and selects for most actions. Recipe add/remove and pantry remove controls have action-specific accessible names.
- When visible, the four-step navigation has an accessible label and `aria-current`; routes are not artificially gated.
- Recipe ordering genuinely uses the user's `expiresInDays`, and cards/plan notes use text such as **Use it up**, “Uses your kale,” and “before they turn,” rather than relying on color alone.
- Shopping demand aggregates selected recipes and subtracts pantry supply once, which supports the durable “source only missing ingredients” goal at the planning layer.
- Lowering the meal count preserves selected recipes instead of silently deleting work.
- The plan itemizes estimated groceries, delivery/service, bag fee, tip, package quantities, carryover, and pantry savings. “We won't pad your cart” is a useful waste-aligned policy.
- The DoorDash boundary explicitly distinguishes simulated from live behavior and refuses unsafe live ordering. This candor should remain.

## 5. Prioritized findings

### P0 — The requested per-recipe serving plan is impossible

- **Exact evidence:** The only UI value is global **Servings per meal** (`src/routes/meals/+page.svelte:31-42`); `PlanInput` contains one `servingsPerMeal` (`src/lib/planner.ts:37-44`), and every recipe calls `servingsPerDish(input)` (`src/lib/planner.ts:271-288`).
- **Profile constraint violated:** Two dinners, one for two servings and one for four with leftovers; revise one serving count.
- **Minimum acceptable outcome:** Each selected recipe has an independently readable and keyboard-editable serving target. The plan, package quantities, delivered estimate, and DoorDash basket reconcile those exact values, and revising one recipe preserves the other recipe and its serving count.
- **Falsification test:** At 200% using only keyboard, select two recipes, assign 2 servings to A and 4 to B, build the plan, and confirm rows show A=2/B=4. Change only B from 4 to 3 or back to 4; A must remain 2, focus must remain visible, and only affected quantity/price changes must be identified.

### P0 — The pantry picker is not a safe complete-keyboard interaction

- **Exact evidence:** The focused search input is conditionally rendered; Enter, Escape, selection, and a 140 ms blur timeout set `openRow` to null, but no code restores focus. There are no combobox/listbox relationships or Arrow-key handling (`src/routes/pantry/+page.svelte:33-37, 87-107`).
- **Profile constraint violated:** Every menu must be keyboard reachable with visible focus; focus loss is an explicit abandonment condition.
- **Minimum acceptable outcome:** From the ingredient trigger, the user can open, search, traverse, select, cancel, and exit using documented standard keys. Focus remains visibly on a stable control or returns to the trigger, and the selected value/change is evident without restarting tab navigation.
- **Falsification test:** For first, middle, and last pantry rows at 200%, use Tab/Enter, type a query, traverse all results, choose a non-first result, then repeat and cancel with Escape. After each action, programmatically inspect `document.activeElement` and visually confirm focus is neither `body` nor removed/obscured; repeat with deliberate pauses longer than 140 ms.

### P0 — The source predicts failed 200% reflow and edge-popup clipping

- **Exact evidence:** At `max-width:720px`, the pantry becomes `overflow:auto` while rows remain at least 620 px wide; the containing step has 44 px total horizontal padding. At wider sizes the table uses `overflow:hidden`. The 260 px popup always opens below the field with no collision handling (`src/app.css:347-359, 704-777, 844-893, 963-965`).
- **Profile constraint violated:** Core work cannot require two-dimensional scrolling, hide required actions, or clip a dropdown at 200%.
- **Minimum acceptable outcome:** Every pantry field and remove action reflows into a single reading direction at 200%; no core horizontal scrolling is required, and every popup remains entirely operable near all viewport edges.
- **Falsification test:** Test 1280×800 and 1440×900 display baselines at 200% zoom. With enough pantry rows to place a picker at the bottom edge, tab through every cell and open every first/last/middle popup. Fail on any horizontal scroll needed for a required action, clipped option, two-dimensional scroll dependency, or focus indicator outside the visible region.

### P1 — Remembered pantry data silently contaminates the new week

- **Exact evidence:** Saved rows are activated at hydration before **Yes**; **Yes** only clears the note. Persistence stores `expiresInDays` without a timestamp, so its relative value does not age (`src/lib/stores/plan.ts:151-186`; `src/routes/pantry/+page.svelte:67-73`).
- **Profile constraint violated:** Persistent state must distinguish remembered facts from current-session assumptions; pantry freshness must be trustworthy.
- **Minimum acceptable outcome:** Returning rows are visibly identified with their last-confirmed date/state and are not treated as current until reviewed or intentionally accepted. Freshness is stored/recomputed in a time-safe form. Clear/correct is available by keyboard before recommendations consume the data.
- **Falsification test:** Save kale with two days remaining, advance the clock seven days, start a new browser session, and navigate to dinners without confirming. The app must not treat it as current two-day kale. Confirm one row, reject another, correct a third, and verify recommendation reasons use only the current values.

### P1 — Revision loses orientation and has no understandable update status

- **Exact evidence:** At `max-width:1050px` the step navigation is hidden (`src/app.css:704-710`). Changing pantry, meals, servings, or selected IDs clears both plan and cart (`src/lib/stores/plan.ts:63-75`). Counts, totals, errors, and cart results have no live/status/busy semantics, and the plan has no servings edit link/control.
- **Profile constraint violated:** Dynamic updates need understandable focus and status behavior; the trigger explicitly asks to revise and locate the basket update without losing focus or content.
- **Minimum acceptable outcome:** At 200%, a visible keyboard path from plan to the exact editable input and back is always present. Revision preserves unrelated work, identifies what changed, announces or visibly anchors recalculation, and lands focus at a logical confirmation point.
- **Falsification test:** From the final plan at 200%, use only product controls to revise one dinner's servings. Record focus before/after every action and verify the unchanged dinner stays selected, the affected shopping lines and total are discoverable without scanning from the page top, and plan/cart invalidation is explicitly communicated.

### P1 — DoorDash review cannot verify price, availability, or recover from failure

- **Exact evidence:** `mock` is default; mock and `live-read` derive the cart subtotal from prototype list prices rather than current DoorDash data (`src/lib/server/dd.ts:18-20, 71-91`). The UI shows unresolved count but not names/line details (`src/routes/plan/+page.svelte:121-131`). `reviewCart()` has no catch (`src/routes/plan/+page.svelte:25-35`).
- **Profile constraint violated:** Verify the order under a $65 delivered target and safely source only missing ingredients; exercise price-change, unavailable-item, and failure recovery.
- **Minimum acceptable outcome:** Before commitment, every missing ingredient is mapped to a named available DoorDash product with quantity and current price, estimate-to-cart changes and full delivered total are explicit, unresolved items offer a non-destructive recovery, and request failures preserve focus/work with a retry path.
- **Falsification test:** Inject (1) a price increase that crosses $65, (2) one unavailable ingredient, (3) a partial/unresolved mapping, and (4) a network failure. With keyboard at 200%, the user must locate each changed/failed line, revise or accept safely, retry without duplicate effects, and never receive a success implication when nothing reached DoorDash.

### P2 — Budget feedback arrives too late for low-effort choice

The dinners page shows a live **grocery** subtotal, which is useful, but the $65 target cannot be entered and delivery, tip, and bag estimates appear only after planning. Recovery is possible by returning and removing a meal, but step navigation is hidden at this profile's zoom.

### P2 — Freshness affects ranking more precisely than the UI explains

The algorithm uses days-left thresholds and urgency, but dinner cards say only “Uses your …”; the computed at-risk summary is not rendered. The reason is also single-line ellipsized (`src/lib/recommend.ts:104-186, 215-219`; `src/app.css:1001`). Show enough text structure to verify which current pantry fact caused the recommendation and why it is urgent.

### P2 — Selection state is incompletely exposed

Staple and filter buttons use visual `.on` styling without `aria-pressed`; search suppresses its outline without a replacement. Recipe buttons fare better because their accessible names change between Add and Remove. Adopt a consistent, visibly high-contrast focus indicator and programmatic pressed/current state for toggle controls.

### P2 — “Already have” is useful but silently mutates freshness

On the plan, **I already have** preserves dinner choices and recomputes costs, but it creates pantry stock with a default shelf-life-derived expiry, clears the existing result during recomputation, and provides no busy/status/focus behavior (`src/routes/plan/+page.svelte:15-23`). The correction should state the assumed quantity/freshness and the resulting basket delta.

## 6. Three rejection arguments

1. **“It cannot describe the meals I actually need.”** One dinner must feed two and the other four; the app forces both to the same yield, so its grocery quantities cannot be trusted for leftovers.
2. **“I lose the interface when I use it the way I need to.”** The ingredient input is destroyed without focus restoration, the search lacks an authored focus indicator, navigation disappears at zoom, and the pantry source predicts horizontal/popup clipping.
3. **“Last week's pantry can quietly become this week's truth.”** A saved relative expiry is applied before confirmation and never ages, so the very recommendations meant to rescue vegetables may be based on stale facts.

## 7. Preserve / change / reject

### Preserve

1. Preserve the plain-language cost breakdown and the explicit distinction between estimated, simulated, and live DoorDash states.
2. Preserve textual use-it-up reasons, pantry subtraction exactly once, stable recipe selections during count changes, and safety refusal rather than fake order success.

### Highest-value single change

Make the selected-recipe plan itself the keyboard-safe source of truth: each dinner needs its own serving value, a visible 200%-reflowed edit path, stable focus, and an identified/announced basket delta. This unlocks the persona's otherwise impossible two/four-serving plan and gives revision a coherent place to happen.

### Deliberately rejected request

I reject adding cuisine-personalization or remembered cuisine preferences. The profile explicitly says cuisine is flexible; persistence and interaction effort should be spent on trustworthy pantry state, servings, focus, and cart reconciliation instead.

## 8. Acceptance tasks for the next round

1. **Heterogeneous servings:** Using only keyboard at 200%, create exactly two selected dinners with visible targets of 2 and 4 servings; verify recipe rows, ingredient demand, packages, pantry deductions, cook order, and delivered estimate use those values.
2. **Safe serving revision:** Change only the four-serving dinner, preserve the two-serving dinner and both recipe choices, keep visible focus, and expose the exact shopping-line and total deltas in a status/anchored update.
3. **Returning-state aging:** Reopen a pantry saved at least seven simulated days earlier. Show when each fact was confirmed, prevent unreviewed data from driving recommendations, and prove “days left” aged or was re-entered.
4. **Keyboard picker contract:** Test trigger, search, non-first-option traversal, selection, Escape, Tab exit, no-results, deletion, add row, and clear-all. Assert focus before and after each state and include programmatic relationships/pressed states.
5. **200% reflow matrix:** At minimum test 1280×800 and 1440×900 display baselines at 200%, with first/middle/last-row popups and native selects near every viewport edge. Require no two-dimensional core scrolling, clipping, overlap, or hidden remove/continue action.
6. **Visible focus sweep:** Tab through landing, pantry, meals, dinner search/filters/cards, plan links/corrections, and DoorDash review. Every active element must have a visible, unclipped focus indicator; specifically verify search and stepper edge buttons.
7. **Dynamic-status sweep:** Verify meal/serving values, selected count, grocery subtotal, plan invalidation/rebuild, “already have,” errors, and cart outcomes remain understandable with focus held and without relying only on color or position.
8. **Zoom-visible revision route:** From every step, especially plan, reach pantry, serving controls, and dinner selection using visible product navigation at 200%; do not rely on browser history.
9. **Freshness transparency:** Correct multiple expiring vegetables and verify recommendations name the relevant current pantry items and urgency without ellipsis hiding the explanation; verify the final cook order uses the same facts.
10. **Budget and DoorDash reconciliation:** Set a $65 delivered target, introduce a live-cart price increase across it, and expose estimate-versus-current differences before commitment.
11. **Unavailable and failure recovery:** Test named unavailable/unresolved items, substitution or removal, server refusal, timeout, offline/retry, and repeated activation. Preserve work/focus and prevent duplicate cart effects or false success.
12. **Empty/correction states:** Verify first visit does not treat unlabeled demo food as owned, **Clear all** persists intentionally, and an empty pantry/selection has a clear keyboard recovery.

## 9. Synthetic-research limitation

This is a source-grounded synthetic evaluation, not evidence from a real keyboard-and-magnification user and not a claim about disability, age, or preference. The unavailable browser materially prevented observation of rendered focus visibility, actual focus restoration, tab order, 200% reflow, popup clipping, and status announcements. The P0/P1 falsification tests must therefore be run in a real browser, followed by representative usability testing with people who routinely use keyboard navigation and browser magnification. Simulated convergence cannot replace that research.
