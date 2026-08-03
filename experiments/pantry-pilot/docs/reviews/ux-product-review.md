# Pantry Pilot UX / Product Review

> **Rendered-browser limitation:** the in-app Browser runtime had no available browser session during this review. Route responses were checked through the running local server, but no claim below is presented as a direct visual, responsive, focus, or pointer-interaction observation. Viewport-specific behavior still needs the browser validation listed in section 8.

> **Idea provenance:** the merged meal-selection/servings architecture was supplied by the stakeholder as a serious candidate after the initial audit. This report evaluates and develops that candidate; it must not be read as independent discovery or user-research validation.

## 1. Executive summary

Pantry Pilot’s highest-level job is: **the user tells Pantry Pilot what they have, chooses what they want to eat, and Pantry Pilot sources only what is needed through DoorDash.** The immediate result is an editable set of chosen dishes and an honest missing-ingredient cart. The higher-level outcome is less dinner decision fatigue, lower cost, and less food waste without a subscription or schedule. The current [product journey](../plan.md) is one hypothesis for delivering that outcome, not a boundary.

The strongest target is not the repaired four-step flow. It is a merged three-stage journey after landing: **pantry → choose dishes and set servings for each selection → review/order**. There is no up-front meal-count commitment. Each selected recipe is one planned meal, its servings are set where the dish is chosen, and the selected count is the number of meals planned. This matches the user’s concrete decisions, supports households whose serving needs vary by meal, and removes the global meal/two-nights abstraction that currently creates surplus and terminology work.

The current four-route implementation still has strengths worth carrying forward: a focused pantry step, one blended recommendation grid, explicit use-it-up reasons, marginal basket prices, a selected-state model, and a review page that aggregates packages and subtracts pantry stock. The route count, global meal counter, fixed two-nights-per-dish rule, and “no memory” wording should not be preserved merely because they exist.

The three most important actions are:

1. **Adopt the merged selection-and-servings architecture.** Remove the up-front `/meals` decision from the primary flow, represent selections as `{ recipeId, servings }`, and let selected dishes define meals planned.
2. **Separate demonstration pantry data from user data and define one honest local-draft policy.** Preserve the now-empty initial recipe selection, remove fictional pantry ownership, and persist the real draft transparently with review and clear controls.
3. **Make selection, pricing, and plan correction trustworthy.** Keep an always-visible selected tray with per-dish servings and live approximate price changes; preserve the last valid plan during recalculation; and source only aggregated shortfalls through DoorDash.

The merged architecture is a product-model change, not just a screen merge. It removes global `meals` and `people` as planning inputs, makes leftovers explicit per dish instead of assumed across the week, and lets price and sourcing update from the selections the user can actually see and edit.

## 2. Method and limitations

### Evidence reviewed

- Product intent and constraints: [plan.md](../plan.md) and [algorithm.md](../algorithm.md).
- All routes: [`/`](../../src/routes/+page.svelte), [`/pantry`](../../src/routes/pantry/+page.svelte), [`/meals`](../../src/routes/meals/+page.svelte), [`/dinners`](../../src/routes/dinners/+page.svelte), and [`/plan`](../../src/routes/plan/+page.svelte).
- Shared navigation and lifecycle: [layout](../../src/routes/+layout.svelte) and [planner store](../../src/lib/stores/plan.ts).
- Recommendation, batching, cart, and comparison behavior: [recommendation logic](../../src/lib/recommend.ts), [planner](../../src/lib/planner.ts), and relevant [recommendation tests](../../src/lib/recommend.test.ts).
- In the final snapshot, all five routes returned HTTP 200, including `/dinners` after its signed-delta template placement was corrected.
- Final verification status: `npm test` passes all 72 tests, `npm run check` reports zero errors and warnings, and `npm run build` succeeds. A transient `/dinners` compile failure observed during concurrent editing is not present in the final reviewed snapshot.

### Scenarios exercised or traced

| Scenario | Evidence level | Result |
|---|---|---|
| First session | Rendered HTML plus store/source | Starts with five fictional pantry rows, six meals, two people, and **zero** selected recipes. |
| Reference happy path | Local plan API | After explicitly supplying three recipe IDs with the seed pantry, the planner produced 12 servings, covered six of six meals, and estimated $92.63 delivered. These are test inputs, not default selections. |
| Empty selection | Local plan API | Correctly returned HTTP 400; the dinner action is also disabled when nothing is selected. |
| Empty/direct plan | Rendered HTML plus source | `/plan` supplies a clear empty-state link back to dinner selection. |
| Returning/restored pantry | Source trace | Pantry alone is read from `localStorage`; meals, people, selections, and result are not restored. An empty saved pantry is ignored. |
| Earlier-decision revision | Source trace | Reducing meal count slices selected IDs without confirmation; any input change invalidates the current plan. |
| At-cap filtered state | Source trace | Filters may exclude selected cards while unselected cards are disabled and no selected-summary control exists. |
| Partial success | Local plan API | An incompatible `2 count` cavatappi pantry row still produced a plan and surfaced the unresolved row at step 4. |
| Recipe-specific surplus | Local plan API, final planner | One six-serving-base recipe for two meals × two people requested four servings but made six, covering three of two meals. The dinner counter models four servings, while the meal-kit comparison uses six ($78.96 rather than $52.64 for the request). |
| Dinner route | Local HTTP response plus check/build results | Returns HTTP 200; signed total-change controls compile, and current tests cover contention, fixed dish size, and add/remove round-trip. |
| Loading and errors | Source trace | Plan building has button-level loading and an inline error; plan recomputation and cart-network errors have recovery gaps detailed below. |

### Limitations

- No desktop, tablet, or mobile browser was available. CSS breakpoints were inspected only to identify test targets, not to infer rendered outcomes.
- No formal user research, analytics, production traffic, or accessibility-technology session was available. Statements about abandonment, interpretation, or trust are labeled hypotheses.
- No DoorDash cart request was made. That could create external cart state depending on runtime configuration, and the review did not have a safe way to confirm the active mode without broadening scope.
- Network-failure and latency outcomes were traced from code rather than induced in the interface.

## 3. Current journey map

| Stage | User’s question | Action and feedback | State carried forward | Friction and recovery |
|---|---|---|---|---|
| Landing | “What is this, what will I get, and what will it cost me in effort?” | Reads the low-waste/no-subscription promise and follows one “Build your plan” CTA. | None. | Clear entry, but “nothing stored” conflicts with later browser persistence. Prototype fulfillment and estimate status are only clarified later. |
| Pantry | “What do I already own, and how exact must I be?” | Toggles common chips or edits ingredient, amount, unit, and days remaining in each row. A returning note asks “Still have these?” | Pantry changes affect recommendation order and plan cost; pantry is saved locally. | First-run fictional items look like owned food. Exact quantities and expiry require work. “Clear all” exists, but the planned instant empty-kitchen exit does not. Returning confirmation has “Yes” but no parallel “No, start fresh.” |
| Meals | “How many dinners and portions do I need?” | Adjusts global meal and people counters and sees total requested servings. | The planner converts that into a dish target where every selected dish feeds the household for two nights. | The user must commit to an abstract weekly total before seeing food; one people count cannot express meals with different diners; the fixed leftovers rule is a product assumption rather than a stated choice. |
| Dinners | “Which recipes sound good, use my pantry, and fit my budget?” | Searches/filters, sees use-it-up reasons, time, a signed total-change control, dish target, and modeled servings before plan building. | Selected IDs plus global pantry, meals, and people are posted to the planner. | Selected cards can be outside the current result set, estimates look exact, and there is no selected tray. The displayed per-dish target can understate actual yield for recipes whose base batch is larger. |
| Plan | “What do I cook, what do I buy, and what will it cost?” | Reviews sequence, delivery estimate, shopping list, carryover, waste score, and simulated/live cart response. Can mark shopping items as already owned. | Current result and cart exist only in memory; pantry edits persist. | Refresh loses the result. “Already have” removes the current plan while rebuilding, has no undo, and can leave an empty plan on failure. Editing meals or dinners relies on global navigation rather than contextual actions. |
| Return or revise | “Can I trust what was kept, and can I change my mind?” | Pantry may be restored with a confirmation note; routes remain freely reachable. | Pantry survives a new session; other inputs revert to defaults. | A cleared pantry can return as the demo seed, selected recipes can silently change when the meal count shrinks, and a generated plan cannot survive refresh. |

## 4. What already works

- **The product promise is specific.** “Use what you have,” grocery economics, no subscription, and no schedule form a credible alternative to meal kits rather than a generic recipe browser.
- **One question per route reduces competition.** The current structure follows the documented journey and keeps the recipe catalog from overwhelming pantry and quantity decisions.
- **Navigation is non-coercive.** The step bar is intended as a map rather than a gate; users can backtrack without a wizard’s lock-step validation.
- **Pantry vocabulary is closed but searchable.** Alias-aware matching avoids normalization errors while still letting “scallion” find green onion. Common-item chips reduce repeated typing.
- **Recommendations explain pantry relevance locally.** “Use it up” and “Uses your …” connect ranking to the user’s kitchen without creating a second browsing rail.
- **The plan answers the right high-level questions first.** Cooking order and estimated cost lead, followed by shopping-list and carryover details.
- **Important limitations are surfaced rather than silently swallowed.** Unconvertible pantry rows appear in a partial-success panel; whole-package leftovers are named; free-delivery threshold effects are explained; simulated carts identify themselves after creation.
- **Several recovery basics exist.** Pantry rows can be removed, the pantry can be cleared, recipes can be unselected, the planner reports its immediate error, and an empty plan links back to dinner selection.
- **Signed price semantics are directionally better.** The dinner source explicitly labels whether a choice adds or saves money and avoids malformed double-negative display. Preserve that total-change meaning while marking the value as an estimate.
- **No dangerous order action is exposed here.** “Review DoorDash cart” is distinct from submitting an order, consistent with the explicit-order-confirmation constraint.

## 5. Prioritized findings

### Finding summary

| Priority | Finding | Confidence |
|---|---|---|
| P1 | Demonstration data, user data, and persistence share one ambiguous state model. | High |
| P1 | Pantry entry creates false precision and can retain stale units when ingredients change. | High |
| P1 | The up-front meal model adds commitment and still hides recipe-specific yield. | High |
| P1 | Dinner selections can become hidden or be silently deleted during revision. | High |
| P1 | Estimate-grade costs are presented as decision-grade prices. | High |
| P1 | Plan revisions are destructive before recomputation succeeds. | Medium |
| P2 | The use-it-up algorithm’s overall reason and value are computed but not communicated. | High |
| P2 | Skip, reject, restart, and edit routes exist technically but are not offered at the decision point. | High |
| P2 | Pantry controls are not fully operable or understandable as a repeated accessible data set. | High |
| P3 | Zero-result and prototype-mode messages explain the state but do not always offer the next recovery action. | High |

### P1 — Demonstration data, user data, and persistence share one ambiguous state model

**Observed evidence.** Before user input, the [shared store](../../src/lib/stores/plan.ts) owns five pantry items, including expiring kale and tomatoes. Recipe selection now correctly starts empty. The fictional pantry still contradicts the documented first-session pantry of only universally assumed basics and makes recommendations appear to use food the user never claimed. Pantry rows persist in `localStorage`, while the [landing page](../../src/routes/+page.svelte) says “nothing stored.” `sessionStorage` only suppresses the returning note within the same session; meals, people, selections, and the computed result are not persisted and reset to defaults or empty on refresh. Finally, hydration applies saved rows only when `valid.length` is non-zero; a deliberately cleared pantry (`[]`) is ignored and the fictional seed remains after a fresh load.

**Affected task.** Every first-time or returning plan.

**Why it matters.** Costs, waste ranking, and selected dinners can look personalized while being based on demo data. Refresh changes some inputs but not others, so the user cannot predict whether a plan reflects their choices.

**Root cause.** Demonstration state is implemented as production default state, and “no memory” has not been translated into an explicit client-storage contract.

**Interpretation/hypothesis.** Users are likely to assume prefilled pantry rows and selected cards are recommendations or their own restored state, not a demo. Validate by asking first-time participants what the existing rows mean before they touch the page.

### P1 — Pantry entry creates false precision and can retain stale units when ingredients change

**Observed evidence.** The [pantry route](../../src/routes/pantry/+page.svelte) asks for amount, unit, and days remaining for every item despite a target of under one minute. `addRow()` creates `1 oz, 7 days` regardless of the chosen ingredient. `choose()` changes only the canonical ingredient, retaining the old quantity, unit, and expiry. Therefore changing a count-based row to a weight-based food—or the reverse—can silently reinterpret the old number. In a verified partial-success request, `2 count` of cavatappi survived until the final plan before appearing as unresolved.

**Affected task.** Rapidly describing an imperfectly known kitchen, particularly on repeat visits.

**Why it matters.** Pantry accuracy drives ranking, pricing, duplicate prevention, and “use soon” ordering. Asking for precision users do not know increases effort; carrying stale precision creates confident but false output.

**Root cause.** The data model’s normalized units are exposed directly as the primary interaction model instead of being translated into conservative household language and ingredient-aware defaults.

**Interpretation/hypothesis.** Most users can identify “a bag of kale, use soon” more reliably than “16 oz, good for two days.” Test both entry models for time, confidence, and final correction rate.

### P1 — The up-front meal model adds commitment and still hides recipe-specific yield

**Observed evidence.** Step 2 asks for global meals and servings before the user has seen or selected food. The current [planner](../../src/lib/planner.ts) then fixes every dish at two nights (`NIGHTS_PER_DISH = 2`), and the [store](../../src/lib/stores/plan.ts) correctly wires `dishesNeeded` into the cap and counter. That repair makes the current model internally consistent, but it does not make the model necessary. It assumes every chosen dish feeds the same people and is eaten twice. It also displays modeled servings as `selected dishes × servingsPerDish`, while whole recipe batches can make more. In a final-snapshot local scenario, one six-serving-base recipe for two meals × two people displayed a four-serving target but made six, covering “3 of 2 meals.” The comparison used all six servings, producing a $78.96 meal-kit equivalent instead of the $52.64 benchmark for the four requested servings.

**Affected task.** Choosing how many distinct recipes to cook and judging whether the plan is cheaper than a meal kit.

**Why it matters.** Users choose concrete food, not an abstract weekly allocation. The up-front commitment delays that choice, cannot express different serving needs per dish, and can still create unseen surplus. Using surplus servings to enlarge the competitor benchmark may make savings look stronger without explaining that the basket buys extra meals.

**Root cause.** The journey starts from a planner-centric weekly total, then forces individual dishes into a global two-night rule. Recipe choice and serving quantity—the decisions users can answer together—are split across routes.

**Interpretation/hypothesis.** Users will more easily plan by selecting a dish and answering “how many should this feed?” than by predicting a weekly total first. Validate the repaired current flow against the merged per-dish-servings flow; measure time to first selection, changes to the initial quantity assumption, surplus comprehension, and confidence in the final cart.

### P1 — Dinner selections can become hidden or be silently deleted during revision

**Observed evidence.** On the [dinner route](../../src/routes/dinners/+page.svelte), search and filters determine the complete visible set, then only the first 12 are rendered. Selected cards are not exempted or summarized elsewhere. At the current `dishTarget` cap, every visible unselected add button is disabled. A selected recipe hidden by the current query/filter cannot be removed without reconstructing where it was. Separately, `setMeals()` in the [store](../../src/lib/stores/plan.ts) slices the selected array to the newly derived `dishTarget`, silently deleting the most recent choices when an earlier meal count is lowered.

**Affected task.** Comparing alternatives, replacing a choice at the cap, and revising meal quantity after choosing recipes.

**Why it matters.** The app promises advice rather than commitment, so easy revision is central. Hidden state and silent deletion make experimentation feel risky.

**Root cause.** The catalog grid is being used as both discovery surface and selection summary, but filtering and pagination make those roles incompatible.

**Interpretation/hypothesis.** The highest-friction case is likely “at cap while filtered,” where all visible choices are disabled and the reason is only implicit in the counter. Validate with a replace-one-dinner task on desktop and mobile.

### P1 — Estimate-grade costs are presented as decision-grade prices

**Observed evidence.** The [algorithm contract](../algorithm.md) says card estimates should appear as approximately `~$12` and warns never to style an estimate like a confirmed price. The [dinner controls](../../src/routes/dinners/+page.svelte) display a signed whole-dollar total change and describe whether a choice “adds” or “saves,” which is clearer than treating every removal as a refund. They still omit an estimate marker and confidence/source, while the footer and plan page disclose prototype estimates only after costs have guided recipe choices. Final cart aggregation remains a separate source of truth.

**Affected task.** Comparing recipes and trusting the savings promise.

**Why it matters.** Grocery economics is not ancillary; it is the product’s primary differentiation. Even a correctly signed basket delta can be counterintuitive and exact-looking while still estimate-grade; users need both its meaning and confidence before using it to choose food.

**Root cause.** Price confidence, marginal calculation, and final cart truth are collapsed into a single dollar treatment.

**Interpretation/hypothesis.** An approximation marker will reduce false precision without making the numbers useless. Validate comprehension of `~+$9`, “estimated added basket cost,” and relative cost bands.

### P1 — Plan revisions are destructive before recomputation succeeds

**Observed evidence.** On the [plan route](../../src/routes/plan/+page.svelte), “I already have this” first writes to the pantry. Pantry subscription immediately invalidates the current result; only then does the route await a new plan. The returned error from `buildPlan()` is ignored. A failed request therefore leaves the user with an empty plan while the pantry edit has already persisted. The item disappears on success with no confirmation or undo, although the [product plan](../plan.md) specifies a one-tap minus undo. The cart request has a `finally` block but no `catch`, so a network exception stops loading without placing a recovery message in the interface.

**Affected task.** Correcting the shopping list and proceeding toward fulfillment.

**Why it matters.** Recognition-based pantry correction is positioned as the highest-yield input in the product. It should be the safest edit, not an action that can erase the primary output.

**Root cause.** Input state and last-valid computed output are coupled through eager invalidation rather than an explicit draft/commit transaction.

**Interpretation/hypothesis.** Failures may be uncommon in the local optimizer, but they become materially more likely once live pricing and cart services are involved. Validate with throttled and failed recomputation after several shopping-list corrections.

### P2 — The use-it-up algorithm’s overall reason and value are computed but not communicated

**Observed evidence.** The [recommendation model](../../src/lib/recommend.ts) computes a banner containing total at-risk value, earliest expiry, and labels. The dinner page imports the grid but never renders `grid.banner`. Users see local “Use it up” badges and at most two ingredient names, but not the overall stake or why those recipes lead the grid.

**Affected task.** Understanding why Pantry Pilot’s ordering is better than a random recipe catalog.

**Why it matters.** The most differentiated product intelligence is present but under-explained at the decision point.

**Interpretation/hypothesis.** A restrained banner shown only when risk is meaningful will make the ranking feel useful rather than moralizing. Validate whether users can explain why the first recipes appear without being prompted.

### P2 — Skip, reject, restart, and edit routes are not offered at the decision point

**Observed evidence.** Pantry provides “Clear all” and “Next” as separate actions, not the documented instant “kitchen is basically empty” exit. The restored note offers only “Yes,” not “No/start fresh.” The plan’s empty state links to dinners, but a completed plan has no contextual “change meals,” “change dinners,” or “start over” actions; users must infer that the global step navigation is editable. The documented decline path back to amount-of-food is not implemented near checkout.

**Affected task.** Skipping effort, rejecting a plan, and revising a plan without feeling trapped.

**Why it matters.** Free navigation technically exists, but recovery is strongest when offered where doubt occurs.

### P2 — Pantry controls are not fully understandable as a repeated accessible data set

**Observed evidence.** Pantry rows are visually constructed from generic `div` elements rather than associated table or grouped-field semantics. Repeated fields have labels such as “Amount,” “Unit,” and “Days until it expires” without the ingredient name. The custom picker exposes a button, input, and list but no combobox/listbox relationship, active option, result count, or arrow-key selection. Keyboard users can accept the first match with Enter but cannot navigate several matches using conventional combobox behavior.

**Affected task.** Entering pantry data using a screen reader or keyboard, particularly across many rows.

**Why it matters.** Pantry entry is mandatory enough to shape the whole plan; repeated unlabeled context and limited option navigation add disproportionate effort.

### P3 — Recovery messages do not always supply the next action

**Observed evidence.** “Nothing matches that” does not clear the active query/filter. A simulated cart explains that nothing was sent only after the user has clicked a live-sounding “Review DoorDash cart” action. An unresolved pantry row tells the user to change the unit and rebuild, but does not link back to that exact pantry row.

**Affected task.** Recovering from local zero-result, prototype, or partial-success states.

## 6. Solution explorations

### Whole-journey architecture portfolio

The product goal is stable; the current mechanics are not. These directions all aim to let the user identify what is at home, choose desirable food, and source only the shortfall through DoorDash.

| Architecture | Outcome quality | Friction | Trust | Risk | Staged feasibility | Verdict |
|---|---|---|---|---|---|---|
| **1. Repaired four-step flow (incremental):** pantry → global meals/people → dishes → plan/order | Medium. Can produce a coherent weekly plan and makes fixed leftovers explicit | Highest. Requires an abstract total before appetite; revising it can delete later choices | Medium. Live dish target helps, but global people/two-night assumptions and recipe batch surplus remain | Lowest delivery risk; highest risk of optimizing an unnecessary step | Easiest: retain routes/store and add actual-yield disclosure, selected tray, and transactional edits | Useful stabilization path, not the target |
| **2. Merged choice-and-servings flow (structural):** pantry → browse/select dishes with servings per selection → review/order | **High. Directly models what the user wants to eat and what each meal must feed; selected count is meals planned** | **Low. Removes up-front commitment and keeps quantity beside the food it changes** | **High. Actual batch yield, marginal price, leftovers, and missing ingredients can update in one visible workspace** | Medium rearchitecture risk: selected state, planner input, and route/navigation migration | Strong. Introduce selected entries/tray first, then move quantity into it, migrate API, and retire `/meals` | **Recommended** |
| **3. Dish-first planning workspace (radical):** open on recommendations; add dishes to a persistent plan canvas; disclose pantry as a drawer or recognize owned items from shortfalls | High potential. Delivers appetite/value immediately and makes the plan continuously editable | Lowest initial effort; pantry work is deferred until it changes a decision or price | Medium. Progressive pantry inference can feel magical or under-specified; cost changes need excellent explanation | Highest interaction-density, accessibility, and recommendation-quality risk | Prototype as a separate concept before changing the core; selected tray from option 2 is a reusable foundation | Promising follow-on experiment, not first choice |

**Selected architecture: option 2.** It best matches the outcome without asking users to predict a week before seeing food. It handles a two-person dinner, a family meal, and a leftovers batch as different selections rather than forcing them through one global people count and a fixed two-night rule. It also creates one natural home for the selected tray, serving controls, actual batch yield, approximate price changes, and removal.

The radical workspace is worth testing if pantry recall remains the main abandonment point after progressive pantry input. It is not selected now because deferring pantry context weakens Pantry Pilot’s use-it-up differentiation and makes early prices less trustworthy. The repaired four-step flow remains a safe release fallback, but its route structure and global meal model should not dictate the end state.

**Staged path to the target:**

1. Add a persistent selected tray and change draft selections from recipe IDs to `{ recipeId, servings }`, while temporarily deriving values needed by the current planner.
2. Put serving controls and actual batch yield in that tray; make the grid’s signed estimate use the selected entry’s serving quantity.
3. Change the plan input to aggregate each selected recipe at its own servings, subtract pantry once, and expose per-dish leftovers plus the combined DoorDash shortfall.
4. Route the pantry CTA directly to the merged selection workspace, migrate or discard incompatible local drafts transparently, and retire `/meals` from primary navigation.
5. Validate the dish-first workspace separately rather than layering its extra behaviors into the merged flow without evidence.

The following decisions support the selected architecture. Improvements that only repair the current four-step mechanics are fallback work, not the product recommendation.

### A. State ownership and persistence (findings 1 and part of 6)

| Direction | User value and fit | Effort / risks | Verdict |
|---|---|---|---|
| **A1. Strictly ephemeral session** — start with an empty pantry, preserve the already-empty recipe selection, and persist nothing | Literal fit with “no memory”; no stale pantry can masquerade as truth | Refresh and accidental tab closure destroy work; undermines meaningful routes and repeat convenience | Better than today’s ambiguity, but too fragile |
| **A2. Explicit device-local draft** — start with no claimed food or recipes; save pantry and `{ recipeId, servings }` selections with timestamp; offer “Review this draft” and “Start fresh”; rebuild result from inputs | Preserves no account/server profile while making ownership and continuity predictable; supports refresh and repeat use | Requires schema migration/clear behavior, expiration policy, and honest landing copy | **Recommended** |
| **A3. Tab-scoped draft** — use `sessionStorage` or URL state only | Refresh-safe in the same tab and closer to “no memory” | Closing the tab loses work; long URLs or session-only behavior can still surprise users | Viable privacy-first fallback |

**Chosen direction.** A2. Replace the literal “no memory” wording with the more useful promise: no account, no server-side pantry history, and no hidden tracking. Store a transparent local draft, never treat it as current kitchen truth without review, preserve an explicit empty array, and provide one clear “delete local draft” action. Keep a sample pantry only behind an explicit “Try an example” control that is visibly a demo and cannot flow into a real cart without confirmation.

### B. Pantry input model (finding 2)

| Direction | User value and fit | Effort / risks | Verdict |
|---|---|---|---|
| **B1. Keep exact grid; reset intelligently** — ingredient change resets compatible unit, suggested amount, and shelf life | Lowest implementation cost; prevents stale unit bugs | Still asks users for ounce/day precision and may miss the under-one-minute target | Necessary baseline, not sufficient |
| **B2. Household presets** — ingredient plus quantity choices such as “a little / some / plenty” and urgency such as “use soon / fresh”; show exact fields only under Details | Faster recall, more honest about uncertainty, touch-friendly, and can map conservatively to planner quantities | Requires careful per-ingredient preset mapping and explanation of estimates | **Recommended** |
| **B3. Identity only** — assume the user has enough for one use and infer expiry from registry | Fastest possible entry | Can over-credit pantry, under-buy, and make cost claims less trustworthy | Reject for a price-sensitive product |

**Chosen direction.** B2, with B1 as a non-negotiable safety layer. Default to the ingredient’s valid unit, reset stale values whenever identity changes, let users express an approximate household amount and “use soon,” and keep exact amount/expiry available but optional. Surface incompatible data in the pantry row immediately rather than waiting until the plan.

### C. Meal, recipe, and serving model (finding 3)

| Direction | User value and fit | Effort / risks | Verdict |
|---|---|---|---|
| **C1. Keep global meals/people and fixed two-night dishes** | Lowest change and now internally consistent | Still asks for an abstract commitment, assumes identical diners, and can understate recipe-specific yield | Incremental fallback |
| **C2. Per-selected-recipe servings; selected count defines meals planned** | Quantity is decided with the food it affects; supports different diners and deliberate leftovers; no target/cap mismatch | Requires selected-entry and planner-input migration | **Recommended** |
| **C3. Infer servings from a remembered household and meal patterns** | Minimal repeated input | Requires profile/memory, risks wrong quantities, and expands privacy/product scope without evidence | Reject for now |

**Chosen direction.** C2. Adding a recipe creates one meal entry with a sensible serving default that is immediately editable. Whole batches remain a sourcing fact: show “requested 4; recipe makes 6; 2 leftover servings” on that entry rather than converting surplus into invisible extra nights. Users who want to cook once and eat twice can raise that dish’s servings or choose a clear leftovers preset. Meal-kit comparison uses requested servings; additional food is reported separately.

### D. Selection and earlier-step revision (finding 4)

| Direction | User value and fit | Effort / risks | Verdict |
|---|---|---|---|
| **D1. Persistent selected tray** — always show chosen recipes, remove actions, coverage, and current estimated basket delta outside filtered results | Makes the user’s committed set visible, supports replacement at cap, and centralizes coverage feedback | Adds a compact secondary surface that must stay usable on mobile | **Recommended** |
| **D2. Pin selected cards at the top of the grid** | Reuses existing cards and keeps removal visible | Disturbs recommendation order, duplicates cards under filters, and can dominate the first screen | Useful only for a very small cap |
| **D3. Make the counter open a selected-only view** | Lower clutter and lower implementation effort | Discoverability is weaker; the at-cap failure remains until the user finds the control | Acceptable interim fix |

**Chosen direction.** D1. The tray should remain visible regardless of query/filter and own removal, per-dish servings, actual batch yield, approximate marginal cost, and optional order—not become another recommendation rail. There is no global cap in the target architecture: adding a dish increases the meals-planned count, and removing it decreases the count with undo.

### E. Price confidence and comparison (finding 5)

| Direction | User value and fit | Effort / risks | Verdict |
|---|---|---|---|
| **E1. Mark estimate confidence in context** — use a signed `~+$X` or `~−$X`, explain that it is the estimated change to the current basket at the selected serving quantity, and keep final cart validation distinct | Preserves useful comparison, signed semantics, and honest confidence; aligns with the algorithm contract | Requires copy and price-source/confidence propagation through selected entries | **Recommended** |
| **E2. Show relative tiers until checkout** — $, $$, $$$ or “lower/higher added cost” | Honest when estimates are weak and easy to scan | Less actionable for an audience explicitly motivated by price | Good cold-start fallback |
| **E3. Require store/location and verified live prices before browsing** | Highest decision accuracy | Adds setup before value, introduces network/availability failure, and conflicts with the lightweight prototype | Defer until fulfillment is mature |

**Chosen direction.** E1, with E2 whenever confidence falls below a defined threshold. Preserve the explicit sign and accessible “adds/saves” wording, but clarify that the number is the estimated change to the current basket at the current serving quantity—not the recipe’s standalone price. Adding/removing a dish and changing its servings must reconcile with the selected-tray estimate and final aggregated shortfall.

### F. Transactional plan edits (finding 6)

| Direction | User value and fit | Effort / risks | Verdict |
|---|---|---|---|
| **F1. Keep eager edits; add a global retry** | Smallest code change | The plan still disappears and the pantry may remain changed after failure | Insufficient |
| **F2. Transactional recompute** — retain the last valid plan, show the affected row/total as updating, commit pantry and result together on success, rollback on failure, and offer undo | Safe, immediate, and consistent with “prices change, recipes never do” | Needs draft state and race handling for repeated taps | **Recommended** |
| **F3. Stage all shopping-list corrections and apply them together** | Makes the before/after cart diff explicit and reduces network calls | Adds commitment and an extra step to a deliberately one-tap correction | Better for high-latency live pricing, not the default |

**Chosen direction.** F2. Preserve the last valid plan until replacement succeeds. Disable only the affected action, announce recalculation accessibly, show what changed, provide undo, and ignore or cancel stale responses. A failed recompute must leave both the visible plan and persisted pantry at the last confirmed state.

## 7. Recommended target journey

1. **Landing:** retain the clear promise and single CTA. Say accurately that no account is required, a draft may stay only on this device, and displayed prices are estimates until DoorDash review.
2. **Pantry:** begin with no claimed food; universal assumed basics may remain invisible and disclosed. If a local draft exists, offer “Review saved pantry” and “Start fresh” with its age. Use ingredient-aware household quantity/urgency presets with exact details expandable. Provide one “My kitchen is basically empty—show me food” exit.
3. **Choose dishes and servings in one workspace:** route the pantry CTA directly to the blended use-it-up/appetite catalog. Selecting a recipe creates a tray entry `{ recipeId, servings }`; default servings to 2 for the first entry and the most recently chosen serving quantity for subsequent entries, always immediately editable. The selected count is labeled “X meals planned.” There is no weekly meal target, people-wide setting, two-night rule, or selection cap.
4. **Make consequences visible in the selected tray:** keep the tray available through every search, filter, and pagination state. Each entry owns its dish name, serving stepper, requested servings, actual whole-batch yield, extra servings, signed approximate basket change, and remove/undo. Changing servings recomputes prices without moving or replacing chosen recipes. “Cook extra” is expressed by raising that dish’s servings, not by an inferred weekly leftovers rule.
5. **Review the plan and missing ingredients:** lead with chosen dishes and per-dish quantity truth, then total cost. Aggregate ingredient demand across selected entries, subtract the pantry once, choose purchasable packages, and list carryover. Compare meal-kit cost using requested servings only; show additional produced servings separately as leftovers rather than competitor value.
6. **Correct the shopping list transactionally:** “Already have this” keeps the last valid plan visible while recalculating, reports the exact change, and offers undo. It changes pantry, shortfall, price, and package choice but never silently changes selected dishes or serving requests.
7. **Source through DoorDash:** show whether review is simulated or live before the click. Present unresolved products, verified cart subtotal, and any difference from the estimate. DoorDash receives only the aggregated missing packages; cart creation and real order submission remain separate, explicit actions.
8. **Refresh/return:** persist pantry and selected `{ recipeId, servings }` entries as a transparent device-local draft, then recompute the plan. Prompt for pantry re-confirmation after a meaningful interval. Empty means empty; “delete draft” returns to a neutral pantry and zero selected meals.

**Target terminology:** use **dish** for a recipe choice, **meal planned** for each selected entry, **servings** for how many people/portions that entry should feed, **extra servings** for whole-batch surplus, **missing ingredients** for pantry shortfall, and **estimated basket change** for card/tray prices. Retire global “meal target,” “nights,” and “cook sessions” from the primary interaction.

## 8. Measurement and validation

### Product signals to instrument

Do not set target percentages until a baseline exists. Capture enough context to compare first and repeat sessions without storing pantry contents.

| Signal | Suggested events or measure | Decision it informs |
|---|---|---|
| Architecture outcome | Randomized task completion, time, confidence, and error rate for repaired four-step versus merged selection prototypes | Whether removing the up-front meal decision improves the outcome rather than merely shortening the funnel |
| Time to first meaningful result | `plan_started` → `first_dish_selected` and `review_opened`; pantry duration and row count only | Whether pantry entry meets the under-one-minute goal and appetite/value arrives soon enough |
| Funnel completion | Landing, pantry, merged selection, review, and DoorDash-review entry/exit | Where the target journey causes abandonment without treating route count as fixed |
| Serving-model comprehension | User prediction of requested servings, actual batch yield, extra servings, and meals planned | Whether per-dish quantity and leftovers are legible |
| Selection control | Tray visibility under filters, serving edits, removals/undo, and selection count | Whether users can change the plan without hidden state or a global cap |
| Estimate trust | Grid estimate, serving-change delta, review estimate, verified cart delta, and confidence question | Whether signed price signals remain trustworthy as quantity and shared packages change |
| Sourcing correctness | Missing-package count, unresolved product count, duplicate-purchase corrections, and estimate-to-cart variance | Whether DoorDash receives only what the pantry and selected dishes actually require |
| Revision resilience | Already-have attempts, success, retry, undo, and stale-response discard | Whether shopping correction remains safe under latency/failure |
| Repeat-use cost | Time to pantry confirmation and plan rebuild on sessions 2–3 | Whether local draft convenience offsets stale-state concern |

Analytics should avoid canonical ingredient names, quantities, or recipe-level household profiles unless the privacy promise is deliberately revised.

### Moderated usability tasks

Recruit people who have used and left a meal kit because of price. Compare the repaired four-step and merged-flow prototypes using the same outcome task, then run the selected concept on desktop and a 375px mobile viewport with keyboard-only and screen-reader coverage included:

1. Start with an almost-empty kitchen. Ask what, if anything, the product has stored and what the prefilled state means.
2. Choose three dishes: one for two servings, one for four, and one intended to create leftovers. Do not give an up-front meal target. Before review, ask participants to predict meals planned, requested/extra servings, and the meaning of the signed price.
3. Apply a filter that hides a chosen recipe, then change that recipe’s servings and replace another choice using the selected tray.
4. Change one dish from two to five servings after review. Verify that quantity, packages, leftovers, and price update while every recipe choice remains stable.
5. On the plan, claim a shopping item, observe the cost change, undo it, then repeat under simulated latency and failure.
6. Refresh `/plan`, close and reopen the session, and start fresh. Ask which choices should remain at each point.
7. Use the pantry picker with only a keyboard; select the fourth matching option and identify which amount/unit belongs to each row with a screen reader.

### Unresolved questions

- Does an explicit local draft feel like a helpful convenience or a violation of “no memory” by the third visit?
- Does the merged flow outperform the repaired four-step flow on completion, confidence, and quantity accuracy?
- Is two the right initial serving default, or should the first selection require an explicit value and subsequent selections reuse it?
- Do users express leftovers naturally by raising per-dish servings, or does the tray need a separate “make extra” shortcut?
- How much whole-batch surplus is welcome carryover, and at what threshold does it become unwanted spend?
- Do users understand marginal basket cost, or is a relative cost tier more useful before live store pricing?
- Does a value-at-risk banner motivate use-it-up choices or make the product feel judgmental?
- If pantry recall remains the dominant friction, does the dish-first workspace preserve enough use-it-up value and price trust to beat the merged flow?
- What level of item and price resolution must be achieved before “Review DoorDash cart” feels like a trustworthy handoff?

## 9. Prioritized action list

No current P0 blocker remains: all routes respond, all 72 tests pass, type checking is clean, and production build succeeds.

### P1 — build and validate the selected architecture

1. **Prototype-test the three journey architectures, with the merged flow as the implementation target.** Compare the same pantry-to-DoorDash task before deep migration work. **Acceptance:** the study measures outcome completion, time, serving/leftover comprehension, price trust, and revision success; the team changes direction only if evidence overturns the merged-flow recommendation.
2. **Replace global planning inputs with per-selection servings.** Change the planner contract to `PlanInput { pantry, selections: Array<{ recipeId, servings }> }`; derive meals planned from `selections.length`; batch each recipe against its own request; aggregate demand before subtracting pantry. **Acceptance:** a two-, four-, and five-serving set can coexist; recipe choices never resize one another; requested and made servings are reported per dish; the meal-kit benchmark uses requested servings.
3. **Merge meal selection and quantity into one persistent workspace.** Add a selected tray that survives search/filter/pagination and owns per-dish serving edits, actual yield, extra servings, approximate delta, remove, and undo. Remove the global cap; selected count is meals planned. **Acceptance:** every selected dish remains visible and editable in every catalog state, and changing servings updates quantity/cost without changing selections.
4. **Retire `/meals` from the primary flow.** Route pantry directly to the merged workspace, update navigation/terminology, and preserve a temporary redirect for old URLs. **Acceptance:** a new user never has to predict a weekly meal total or household-wide servings before seeing food.
5. **Remove implicit demo pantry ownership and implement one explicit local-draft model.** Preserve the empty initial selection; start with no claimed pantry food; persist pantry plus `{ recipeId, servings }` entries; preserve `[]`; add review/start-fresh/delete actions and correct landing copy. **Acceptance:** a fresh session cannot calculate savings from food the user did not claim, clearing never resurrects seed data, and refresh restores only a transparent draft.
6. **Make cost confidence honest and DoorDash sourcing traceable.** Mark signed deltas as estimates, recompute them for serving changes, aggregate selected demand, subtract pantry once, and distinguish estimate from verified DoorDash cart. **Acceptance:** add/remove/serving deltas reconcile with review; only missing packages reach DoorDash; requested-servings comparison is like-for-like; every estimated value is labeled.
7. **Make plan correction transactional.** Retain the last valid plan until recomputation succeeds, handle errors and stale responses, rollback failed pantry writes, and add undo. **Acceptance:** failed correction never blanks the plan, changes selected recipes/servings, or persists an unconfirmed pantry edit.
8. **Replace false pantry precision with ingredient-aware progressive input.** Reset units/expiry when identity changes, offer conservative household presets, validate inline, and preserve optional exact details. **Acceptance:** changing an ingredient cannot retain an incompatible unit silently; unresolved units are caught on `/pantry`, not first revealed on review.

### P2 — strengthen comprehension and recovery

1. Render the meaningful at-risk summary on `/dinners` and verify that users can explain why leading cards are recommended.
2. Add contextual empty-kitchen, start-fresh, change-dishes, and reject-plan actions; treat the current `/meals` route only as a temporary migration surface.
3. Implement standard combobox semantics and keyboard option navigation; associate repeated pantry fields with their ingredient row. Verify at 200% zoom and with screen reader output.
4. Show simulation/live-read/live-order state before cart review and provide recovery for network errors and unresolved item IDs.
5. Link partial-plan issues back to the exact pantry row and preserve the current plan while they are corrected.

### P3 — local clarity and polish

1. Give zero-result states a one-tap “Clear search and filters” action.
2. Apply the target terminology—dish, meal planned, servings, extra servings, missing ingredients, estimated basket change—across the workspace, review, and navigation.
3. Confirm with rendered browser testing that navigation, selected tray, pantry rows, dropdowns, sticky actions, and plan panels remain usable at 375px, 768px, 1024px, and 1440px.
