# Round 1 — Primary solo weekly speed planner

## 1. Profile and evidence boundary

Working model: a man living alone plans on his phone after work. He will type a rough, uncertain pantry list, wants a sensible five-weeknight proposal in at most 60 seconds and four meaningful decisions, and is comfortable cooking three recipes for five explicitly scheduled dinner occasions. He will intervene for a disliked meal, one recipe's serving/leftover allocation, a one-use ingredient, substitutions, or a visible $70 target/$90 stretch. Success ends at a reviewable, truthful DoorDash order with the delivered total and earliest practical window; losing state or presenting simulation as fulfillment causes abandonment.

Evidence boundary: the required in-app Browser check returned **“No browser is available.”** This is therefore a blind, source-grounded synthetic evaluation—not a rendered usability test. “Observed” below means present in source/data; “predicted” means the behavior implied by that source; “inference” means the persona's likely reaction. I make no claims about appearance, tap behavior, or elapsed time. I read no other persona or review artifact.

## 2. Task walkthrough

1. **Start and rough pantry input — blocked.** Observed: `/pantry` explicitly uses a closed vocabulary and says “free text is never accepted” (`src/routes/pantry/+page.svelte:13-16`). Every row exposes Amount, Unit, and Good for/expiry inputs (`:83-111`); adding a row invents `1 oz` and seven days (`src/lib/stores/plan.ts:136-139`). Predicted attempt with “brown rice, half a bag; eggs maybe four; spinach—not sure” must be decomposed item by item, with false precision. There is no paste field or explicit “not sure.” Confidence: low; recovery is to omit uncertain stock and risk duplicates, or estimate each field.
2. **Request five dinner occasions — blocked.** Observed defaults are six meals and two servings (`src/lib/stores/plan.ts:39-42`), so I can decrement meals once. But the model explicitly has “no notion of a week” (`:13-14`), and one selected recipe equals one meal (`:88-94`; `src/lib/planner.ts:25-44,291-294`). Predicted: I cannot express three cook sessions plus two named leftover nights. Confidence: none; there is no recovery inside this model.
3. **Get a proposal within 60 seconds/four decisions — blocked.** Observed selection starts empty (`src/lib/stores/plan.ts:43-50`), and `/dinners` requires adding recipes individually before Plan is enabled (`src/routes/dinners/+page.svelte:81-123`). With no at-risk match, enticing recipes are pure random (`src/lib/recommend.ts:7-15`), not a recommended bundle. Predicted: five recipe choices alone exceed four meaningful decisions; elapsed time could not be measured without Browser, but the structural decision cap is already missed.
4. **Inspect five nights and planned leftovers — blocked.** Observed output is an ordered recipe sequence, never a calendar (`src/lib/planner.ts:78-85,452-485`), rendered as “Cook in this order” (`src/routes/plan/+page.svelte:49-61`). Predicted: there are recipe rows, not five dinner occasions, and no explicit leftover night or food-safety timing.
5. **Swap exactly one meal — partial.** Observed at capacity, unselected Add buttons are disabled (`src/routes/dinners/+page.svelte:106-108`), but a selected recipe can be removed and another added; any selection change invalidates plan/cart (`src/lib/stores/plan.ts:63-71,110-117`). Predicted: a two-step remove-then-add swap works in-session but is not available from the plan and temporarily destroys the complete proposal.
6. **Change only one recipe's servings/leftovers — blocked.** Observed there is one global “Servings per meal” setting (`src/routes/meals/+page.svelte:31-40`), and changing it invalidates the whole plan (`src/lib/stores/plan.ts:63-71,132-134`). Batches round up to recipe base servings (`src/lib/planner.ts:287-289`): 59 of 96 recipes have base serving 4, so a global target of 2 still predicts four servings for most catalog recipes. No per-recipe or leftover allocation exists.
7. **Reject a one-use ingredient — blocked, although package reuse is real.** Observed demand is aggregated across recipes, pantry stock is subtracted once, and whole packages/carryover are computed (`src/lib/planner.ts:307-378`); the plan exposes package need and carryover (`src/routes/plan/+page.svelte:80-110`). There is no ingredient rejection or shared-package alternative action; recovery is to replace the entire recipe manually without a stated cost/waste tradeoff.
8. **Hold $70/$90 and handle unavailability — blocked.** Observed dinner selection shows groceries only (`src/routes/dinners/+page.svelte:60-62`); delivered total and fee/tip breakdown appear only after planning (`src/routes/plan/+page.svelte:65-77`). There is no target/stretch control or over-$90 warning. Cart review only reports unresolved ingredient count (`:121-132`); no substitute, function bound, or price bound exists.
9. **Earliest delivery and trustworthy DoorDash order — blocked.** Observed `/api/cart` calls `buildCart` without SKU mappings (`src/routes/api/cart/+server.ts:6-13`); `buildCart` therefore defaults to an empty map (`src/lib/server/dd.ts:71-78`). All 208 ingredient `store` records are empty and all 613 package price records are estimates (source-data count). Default mode returns a clearly simulated cart (`src/lib/server/dd.ts:80-91`); live mode refuses unresolved items (`:94-101`). The UI never calls `/api/order`, and no delivery-window field or logic exists. Earliest delivery and a reviewable live cart are unreachable.
10. **Interrupt/reload during review — failed.** Observed only pantry rows persist (`src/lib/stores/plan.ts:151-187`); meals, servings, selections, result, and cart are in-memory stores initialized to defaults (`:39-58`). Predicted reload restores pantry but loses the proposal, swap, cost, and cart. This exactly meets the persona's abandonment condition.

## 3. Scorecard

| Dimension | Score | Source-grounded rationale |
|---|---:|---|
| Task completion | 1/5 | Neither the five-occasion leftover week nor a reviewable live DoorDash order can be produced. |
| Time and interaction effort | 1/5 | Exact row-by-row pantry work plus five individual recipe picks structurally exceeds four decisions; 60 seconds was not render-tested. |
| Mental-model clarity | 2/5 | The four-step path is explicit, but “meal,” recipe, base servings, cook session, and dinner occasion do not align for this task. |
| Meal/serving control | 1/5 | No occasion model, leftovers, or per-recipe serving control; batch rounding can silently exceed the displayed target. |
| Price and fee trust | 2/5 | Fee/tip/package breakdown is useful, but it arrives late, has no $70/$90 guardrail, and rests entirely on prototype estimates. |
| Pantry and waste trust | 2/5 | Shared-package and carryover arithmetic are strong, but rough/uncertain input and one-use-ingredient rejection are unsupported. |
| Revision and recovery | 2/5 | A remove/add swap and “already have” replan exist; per-recipe revision and reload recovery do not. |
| DoorDash handoff confidence | 1/5 | Current cart is simulated/unresolved, order action is not wired, substitutions are unbounded/absent, and no window is quoted. |
| Accessibility for stated needs | 2/5 | Source includes labels, semantic buttons/nav, focus outlines, and reduced motion, but phone pantry rows force a 620px horizontal table and key controls are 34px (`src/app.css:401-410,721-777,797-803`). Render/assistive-tech behavior was not tested. |

## 4. What worked

- The product is honest about fulfillment state: simulated mode explicitly says nothing reached DoorDash and cannot spend money (`src/routes/plan/+page.svelte:121-132`; `src/lib/server/dd.ts:80-91`). Preserve this refusal to fake completion.
- Pantry demand is consumed once across the whole recipe set, and package purchases/carryover are calculated rather than pretending fractional groceries can be bought (`src/lib/planner.ts:307-378`).
- The final estimate separates groceries, delivery/service, bags, tip, pantry savings, and useful carryover (`src/routes/plan/+page.svelte:65-77,103-110`).
- A missing pantry item can be recognized at review via “I already have this,” then prices recompute without changing chosen recipes (`src/routes/plan/+page.svelte:8-23`).
- The in-session recipe list is stable and selection changes invalidate stale plan/cart state (`src/lib/stores/plan.ts:60-71`), both good trust primitives.

## 5. Prioritized findings

### P0-1 — Core five-dinner plan is unrepresentable

- **Exact evidence:** source explicitly rejects a week/schedule and defines one recipe as one meal (`src/lib/stores/plan.ts:13-14,88-94`; `src/lib/planner.ts:25-44,291-294`); output is only a cook-order sequence (`src/lib/planner.ts:452-485`).
- **Profile constraint violated:** five dinner occasions, three recipes, two explicit and food-safe leftover nights; one meal must remain swappable.
- **Minimum acceptable outcome:** one complete proposal names all five weeknight occasions, maps exactly three recipes to cook nights and two to explicit leftover nights, shows each recipe's servings, and lets one occasion be swapped without breaking the other four.
- **Falsification test:** from a clean session request five dinners/three cooks; accept the default, verify five distinct occasions with exactly two labeled leftovers and no unexplained extra servings, then swap Wednesday while the other four occasions and allocations remain unchanged.

### P0-2 — Trustworthy DoorDash sourcing and earliest delivery are unreachable

- **Exact evidence:** `/api/cart` supplies no SKU map (`src/routes/api/cart/+server.ts:6-13`), the default is empty (`src/lib/server/dd.ts:71-78`), registry store mappings are empty, live carts refuse unresolved lines (`:94-101`), the UI exposes no order call (`src/routes/plan/+page.svelte:114-135`), and source has no delivery-window implementation.
- **Profile constraint violated:** source only missing food through a reviewable DoorDash order with unavailable-item behavior, delivered total, and earliest practical delivery visible before confirmation.
- **Minimum acceptable outcome:** every missing line is matched to an actual store SKU or explicitly blocked; review shows current delivered total, item/package mapping, bounded substitution policy, earliest window, and a distinct confirmation step. No simulation may read as completion.
- **Falsification test:** use one unavailable item in live read/sandbox mode; verify a same-purpose substitute stays inside a disclosed price/function bound or requires approval, then verify a real reviewable cart shows the earliest window and final delivered total before confirmation.

### P1-1 — Rough/uncertain pantry entry demands false precision

- **Exact evidence:** free text is explicitly rejected (`src/routes/pantry/+page.svelte:13-16`); every row exposes amount, unit, and expiry (`:83-111`) with invented defaults (`src/lib/stores/plan.ts:136-139`).
- **Profile constraint violated:** approximate natural-language input and explicit “not sure”; exact quantities only when materially basket-changing.
- **Minimum acceptable outcome:** accept a pasted rough list, retain uncertainty visibly, and ask at most the materially consequential follow-up(s).
- **Falsification test:** submit “rice half bag, eggs maybe 4, spinach—amount not sure”; obtain a usable pantry without entering units/expiry, and receive a quantity question only if two plausible amounts change the basket.

### P1-2 — No recommended bundle; effort exceeds the launch cap

- **Exact evidence:** selection starts empty (`src/lib/stores/plan.ts:43-50`), each recipe is individually added (`src/routes/dinners/+page.svelte:81-123`), and non-rescue ordering is random (`src/lib/recommend.ts:7-15`).
- **Profile constraint violated:** coherent proposal in 60 seconds and no more than four meaningful decisions; recommendation preferred over catalog assembly.
- **Minimum acceptable outcome:** after pantry input, one action can produce a coherent five-occasion recommended bundle; preference questions remain optional unless essential.
- **Falsification test:** count meaningful decisions and wall time from clean start to complete proposal; median must be at most four decisions and at most 60 seconds without individually selecting recipes.

### P1-3 — Serving changes cannot target one recipe and can overproduce silently

- **Exact evidence:** one global serving control (`src/routes/meals/+page.svelte:31-40`); batch sizing rounds to each recipe's base servings (`src/lib/planner.ts:287-289`), while the plan reports the rounded output (`src/routes/plan/+page.svelte:52-60`).
- **Profile constraint violated:** change one recipe's servings or leftover allocation without changing the others; leftovers cannot be silent.
- **Minimum acceptable outcome:** each recipe exposes planned servings and occasion allocation; editing one recalculates only its demand and explicitly reports any package-driven excess.
- **Falsification test:** change recipe two from two to three servings; recipes one and three, their occasions, and their quantities remain byte-for-byte unchanged, while recipe two's extra serving is assigned or clearly unallocated.

### P1-4 — Budget, one-use rejection, and unavailable substitutions have no bounded recovery

- **Exact evidence:** selection shows grocery subtotal only (`src/routes/dinners/+page.svelte:60-62`); delivered estimate arrives after planning (`src/routes/plan/+page.svelte:65-77`); no budget, ingredient rejection, or substitution action exists, and unresolved cart lines only produce a count (`:121-132`).
- **Profile constraint violated:** $70 target/$90 visible stretch, shared-package preference, reject a one-use specialty item, and accept only same-purpose bounded substitutions.
- **Minimum acceptable outcome:** before confirmation, keep decisions against delivered price; make a one-use rejection produce a shared-package alternative with meal/cost/waste tradeoff; bound unavailable-item replacements by function and price.
- **Falsification test:** create a $75 proposal, reject one specialty ingredient, and make one staple unavailable; revised delivered total remains at most $90 or asks approval, substitute serves the same function inside the stated bound, and no other meal changes silently.

### P1-5 — Reload loses all decision state except pantry

- **Exact evidence:** only pantry is serialized (`src/lib/stores/plan.ts:151-187`); meal count, servings, selected IDs, plan result, and cart initialize in memory (`:39-58`).
- **Profile constraint violated:** survive an interruption/reload and resume at the same state without rebuilding.
- **Minimum acceptable outcome:** restore exact proposal, swap, per-recipe allocations, missing/owned decisions, current cart review, and quote freshness status after reload.
- **Falsification test:** reload during DoorDash review after one swap and one serving edit; return to identical five occasions, item decisions, delivered total/window (or an explicit refreshed quote), and confirmation boundary.

## 6. Three rejection arguments

1. “This asks me to build five recipes; it does not give me a five-night week, and I cannot see which nights are leftovers.”
2. “I gave it a rough pantry, but it demanded quantities and expiry dates I do not know, then could still overbuy because recipe servings round up invisibly.”
3. “The price is only an estimate and the DoorDash result is simulated, unresolved, and has no delivery time; I still have to do the actual shopping workflow elsewhere.”

## 7. Preserve / change / reject

- **Preserve:** truthful simulation/refusal language; aggregate-once pantry/package accounting with visible fee and carryover breakdown.
- **Highest-value change:** replace the empty recipe-assembly path with a persisted five-occasion proposal that defaults to three cook sessions plus two explicit leftovers and carries that state through a real DoorDash review.
- **Deliberately reject:** mandatory preference onboarding or a detailed pantry database. This persona needs fast defaults and occasional correction, not a planning hobby; neither is required to make the tested outcome safe or trustworthy.

## 8. Acceptance tasks for the next round

1. On a phone-sized rendered session, paste the rough/uncertain pantry string above and reach an appealing five-occasion, three-recipe/two-leftover proposal within 60 seconds and four meaningful decisions.
2. Swap exactly one meal, change only one recipe's serving/leftover allocation, and prove every unrelated occasion and quantity remains stable.
3. Reject one one-use ingredient and show a shared-package alternative with explicit delivered-price, meal, and waste consequences against $70 target/$90 stretch.
4. Force one unavailable item; enforce a disclosed same-purpose/price bound, show the earliest practical window and final delivered total, and block confirmation if any line remains unresolved.
5. Reload during review and resume the exact plan/cart state; if the quote/window expires, refresh it explicitly without losing user decisions.
6. Re-run with Browser available and validate rendered mobile layout, keyboard/screen-reader names, focus order, touch targets, latency, and live error recovery; none were established this round.

## 9. Synthetic-research limitation

This is one blind, source-grounded simulation of a declared launch persona. It can expose contradictions and define falsifiable acceptance tasks, but it cannot establish actual appeal, comprehension, 60-second performance, mobile accessibility, substitution trust, or willingness to pay. Simulated convergence must not replace representative usability research, accessibility testing, or a live/sandbox DoorDash integration test.
