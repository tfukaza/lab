# Pantry Pilot primary-persona independent architecture portfolio

## Provenance lock: blind concept set

**Lock date:** 2026-08-02  
**Primary persona:** Solo weekly speed planner  
**Status at lock:** Written before inspecting any application source, README, product plan, algorithm, roadmap, or prior review.  
**Inputs read before lock:** Only the now-removed legacy UX/product role prompt (formerly `.agents/roles/ux-product-manager.md`) and `.agents/personas/primary-solo-weekly-speed-planner.md`. Future reviews use `$review-product-ux`; this historical concept set did not.  
**Idea provenance:** Architectures A–H below are independent, pre-inspection concepts derived from the persona's durable job and explicit constraints. Their inclusion does not imply user validation or technical feasibility. Later source-derived observations will be labeled separately; this section will not be retroactively rewritten to claim source-derived ideas as independent.

### Blind outcome ladder

| Level | Outcome |
|---|---|
| Immediate job | Turn a rough statement of what is available and acceptable into five covered weeknight dinner occasions, then obtain the missing groceries quickly. |
| Expected result | A reviewable schedule with three cooked recipes plus two explicit, food-safe leftover nights; easy meal-level correction; owned-versus-missing ingredients; honest delivered total, availability handling, and earliest delivery window. |
| Higher-level goal | Remove weeknight food decisions and shopping work without turning meal planning into a hobby, while keeping enough control to trust what will be eaten, delivered, and charged. |

The durable product contract is **a credible, editable, order-ready week in minutes**. Pantry capture, recipe discovery, schedule construction, optimization, and ordering are candidate mechanics—not necessarily stages, routes, or even required user-facing concepts.

## Pre-inspection end-to-end architectures

### A. Recommended-week autopilot

- **Mental model:** “Give me the sensible default week; I will correct exceptions.”
- **Flow:** Start with a one-field brief that can contain pantry items, dislikes, cravings, or “not sure” → optionally confirm budget/time defaults → immediately receive one complete five-dinner schedule, missing-item basket, delivered estimate, and delivery window → swap a meal or adjust a leftover allocation inline → review bounded substitutions and place the order.
- **Strength:** Closely fits delegation, keeps meaningful decisions below four, and can produce value before detailed input. Whole-week visibility makes reuse and leftovers legible.
- **Failure mode:** A weak first proposal makes the automation feel arbitrary; users may spend more effort repairing it than planning themselves. Hidden inference about servings or pantry quantities can create cost and trust errors.
- **Falsification test:** In moderated mobile tests, give users only a rough pantry list. Reject this as the default if fewer than 70% can reach a week they would eat with at most one meal swap and no more than four meaningful decisions, or if users cannot accurately explain leftover nights, delivered total, and uncertain pantry assumptions.

### B. Curated browse-and-choose

- **Mental model:** “Show me good options and let me build my week.”
- **Flow:** Enter a compact browse surface of meal cards grouped by useful intents such as fast, low-waste, or pantry-friendly → pick one or more appealing recipes → see the five-night schedule and basket fill progressively → accept system-suggested leftovers or companion meals → resolve basket availability and review the order.
- **Strength:** High perceived agency and visual confidence in what will be eaten; weak recommendations are recoverable because users can directly choose.
- **Failure mode:** Catalog browsing becomes the task, forces meal-by-meal selection before coherent cost/reuse is visible, and breaks the 60-second/default-decision constraints.
- **Falsification test:** Compare with autopilot using first-time mobile users. Retain as the primary model only if median time to a coherent five-night proposal remains under 60 seconds and decision count, abandonment, and confidence are at least as good as autopilot.

### C. Conversational brief and negotiation

- **Mental model:** “Tell a capable planner what matters, then negotiate the week.”
- **Flow:** Start with text or voice (“I have rice, eggs, spinach; keep it easy”) → the system asks at most one high-information follow-up only when needed → it proposes a week in the conversation with structured schedule and basket cards → the user requests natural-language changes (“replace the fish, keep the same budget”) → the system shows the exact downstream changes → review and hand off the order.
- **Strength:** Accepts approximate, mixed-intent input without form-filling and makes revisions expressive; it can progressively clarify only material ambiguity.
- **Failure mode:** Chat can conceal state, make comparisons difficult, and produce non-deterministic or overconfident changes. Users may not know what was retained, priced, or actually orderable.
- **Falsification test:** Ask users to swap one meal, alter one recipe’s servings, and reject a specialty ingredient. Reject chat as the primary shell if more than 15% misidentify what changed or if completion is slower than a structured alternative; require all transactional state to remain inspectable outside prose.

### D. Reusable week portfolio optimizer

- **Mental model:** “Build a small rotation of weeks that gets smarter and faster to reuse.”
- **Flow:** First use generates two or three complete weekly portfolios optimized for different tradeoffs (cheapest, most variety, least waste) → choose one and make exceptions → after completion, save it as a reusable week → future visits open on the best-fit saved or adapted week based on pantry carryover, price, and availability → review deltas and reorder.
- **Strength:** Compounds value for repeat users, converts preference learning into faster planning, and can optimize package reuse across weeks rather than one isolated basket.
- **Failure mode:** Portfolio comparison adds first-use complexity; stale routines, fluctuating inventory, and inferred carryover can make saved weeks falsely reassuring. It may overfit a repeat-use benefit before first-session value is proven.
- **Falsification test:** After one successful week, test a return session with changed pantry and store availability. Defer the portfolio model if adaptation does not materially reduce repeat planning time without increasing missing/duplicate-item errors, or if users prefer a fresh recommendation.

### E. Basket-backwards dinner builder

- **Mental model:** “Give me the best delivered grocery bundle under my ceiling, and show the dinners it covers.”
- **Flow:** Start with target delivered spend and a rough exclusion/pantry note → construct an actually available, package-efficient basket against the earliest delivery window → derive three recipes and five dinner occasions from that basket → let the user replace a disliked dinner while preserving the cost ceiling or explicitly accepting a delta → confirm the already-grounded order.
- **Strength:** Makes delivered cost and availability first-class, reduces the gap between an attractive plan and an unfulfillable order, and naturally minimizes one-use ingredients. It deliberately removes pantry-first entry.
- **Failure mode:** Meals may feel like justifications for a basket rather than desirable dinners; store assortment can overly constrain variety. Pricing before taste could feel transactional and uninspiring.
- **Falsification test:** Blindly compare basket-first and meal-first proposals at the same delivered budget. Reject basket-first as the primary model if users rate meal appeal meaningfully lower, swap more meals, or cannot see why the basket is efficient despite measurably better fulfillment.

### F. Calendar-first occasion planner

- **Mental model:** “Fit dinner effort to my actual week, then fill the slots.”
- **Flow:** Open on five weeknight occasion slots with safe defaults (cook/cook/leftover/cook/leftover) → optionally change only nights whose time or plans differ → the system fills the schedule with a coordinated recipe set → swap in context while effects on the other nights and basket remain visible → review delivery and order.
- **Strength:** Separates recipes from eating occasions, makes leftovers unmissable, and bases cooking effort on real nightly constraints rather than treating five dinners as five recipes. Pantry entry can be deferred or optional.
- **Failure mode:** Asking about the calendar before demonstrating meal value can feel like setup; many users have similar weeknights and gain little from manipulating slots.
- **Falsification test:** Observe whether first-time users change the default occasion pattern and whether doing so prevents later revisions. Reject calendar-first entry if most accept defaults unchanged and the added interaction raises time-to-proposal without improving schedule comprehension or fit.

### G. One-meal seed, system-expanded week

- **Mental model:** “Start from one thing I want, then make the rest of the week work around it.”
- **Flow:** Pick or describe one anchor dinner/craving → receive two full-week expansions that reuse its packages in different ways → select a week → optionally provide a rough pantry note to refine the basket → make one inline swap → review fulfilled items, delivered total, and order.
- **Strength:** Earns emotional buy-in with one easy choice while letting the system do the portfolio work; it offers a distinct, low-effort alternative to both blank-input automation and catalog construction.
- **Failure mode:** A single craving can distort the entire week, force specialty ingredients, or make recommendations repetitive. Choosing an anchor is still an unnecessary decision when the user wants pure delegation.
- **Falsification test:** Compare against no-seed autopilot. Reject as default if the anchor does not improve plan acceptance or meal appeal enough to offset added decision time, or if it increases cost/waste and downstream swaps.

### H. Tradeoff scenarios, then commit

- **Mental model:** “Choose the kind of week, not each meal.”
- **Flow:** With no required onboarding, generate three complete scenario cards such as “$68 / lowest waste,” “$76 / more variety,” and “$84 / easiest cooking,” each showing the five occasions and delivery promise → choose one meaningful tradeoff → inspect the selected schedule and basket → swap exceptions with transparent cost/waste effects → confirm the order.
- **Strength:** Compresses complex optimization into one high-leverage decision, exposes material tradeoffs before commitment, and gives users a basis for trusting recommendations without choosing every recipe.
- **Failure mode:** Three whole weeks can create comparison overload, and scenario labels may imply precision the system cannot support. Generating multiple genuinely good, fulfillable plans may be slow.
- **Falsification test:** Test comprehension and choice latency versus a single recommendation with an “alternatives” action. Reject scenarios as the default if users take longer, cannot articulate the chosen tradeoff, or would have accepted the single recommendation without opening alternatives.

## Blind comparison hypotheses

Scores are pre-inspection expert hypotheses on a 1–5 scale (5 is best). They are decision aids, not measured evidence.

| Architecture | Speed | Delegation fit | Meal control | Cost/fulfillment grounding | Repeat-use leverage | Primary-default hypothesis |
|---|---:|---:|---:|---:|---:|---|
| A. Recommended-week autopilot | 5 | 5 | 4 | 3 | 4 | Leading default |
| B. Curated browse-and-choose | 2 | 2 | 5 | 3 | 3 | Recovery/discovery mode |
| C. Conversational brief | 4 | 4 | 4 | 2 | 4 | Input/revision layer, not necessarily shell |
| D. Reusable week portfolio | 3 | 4 | 4 | 4 | 5 | Strong repeat-use extension |
| E. Basket-backwards builder | 4 | 5 | 3 | 5 | 4 | High-trust challenger |
| F. Calendar-first planner | 3 | 4 | 4 | 3 | 4 | Useful if schedule variance is material |
| G. One-meal seed | 4 | 4 | 4 | 3 | 3 | Optional inspiration entry |
| H. Tradeoff scenarios | 3 | 4 | 4 | 4 | 3 | Alternative to low-trust single proposal |

### Blind leading hypothesis

The strongest primary direction before inspection is **A, recommended-week autopilot**, strengthened by **E's fulfillment grounding** and **C's flexible rough-input/revision language**. The default should show one complete, order-grounded week rather than require a catalog, calendar setup, or portfolio comparison. Structured schedule and basket state—not a transcript—should remain canonical. B, G, and H are candidate escape hatches when the first recommendation fails; D is a later repeat-use layer; F should lead only if real schedule variance proves consequential.

This hypothesis is intentionally provisional. The post-lock inspection must test whether the current system has evidence or hard constraints that strengthen, modify, or overturn it.

## Post-inspection executive decision

**Select an order-grounded recommended week with exception editing.** Pantry Pilot should open the planning task with a compact, optional rough brief; apply visible primary defaults; and produce one structured five-occasion proposal containing three cook batches and two explicitly linked leftover dinners. The proposal—not a pantry database, sizing form, recipe catalog, or chat transcript—is the product's center of gravity.

This keeps blind architecture A as the primary mental model, imports E's cost/availability discipline, and uses C only for rough input and revision commands. Browse (B) becomes the swap/recovery surface. Calendar structure from F belongs in the result, not as mandatory setup. This is a target architecture, not a recommendation to patch the current route sequence.

The three highest-priority actions are:

1. Introduce separate **cook-batch** and **dinner-occasion** concepts so five dinners can truthfully mean three recipes plus two planned leftover nights.
2. Replace mandatory exact pantry entry and recipe-by-recipe construction with one rough/optional brief followed by an editable recommended week in under 60 seconds.
3. Persist the complete planning session and require a fresh, honest DoorDash quote—including delivered total, unavailable-item handling, and earliest window—before per-order confirmation.

### Outcome ladder and product contract

The blind outcome ladder survives inspection unchanged. The corresponding product contract is:

> Give a solo planner a credible five-weeknight schedule within 60 seconds, let him correct exceptions without rebuilding it, and carry the same plan into an honestly quoted DoorDash review in a few minutes.

“No subscription” and “no server-side pantry ledger” can support this contract. “No memory,” “no named dinner occasions,” pantry-first entry, and human selection of every recipe do not; they are current hypotheses that conflict with the declared primary persona.

## Method and limitations

After locking architectures A–H, this review inspected the current Svelte routes, shared state, deterministic planner and recommendation modules, DoorDash boundary, and the non-review product materials: the [README](../../../README.md), [journey plan](../../plan.md), [algorithm](../../algorithm.md), and [roadmap](../../roadmap.md). No other file under `docs/reviews/` was read.

This was a source-and-document inspection, not a rendered walkthrough. It makes no claims about visual polish, actual viewport behavior, network latency, or observed user behavior. There are no analytics or formal user-research results. `npm test` passed 74 tests across six files and `npm run check` reported no Svelte errors or warnings on 2026-08-02; this supports implementation stability, not product-market or usability conclusions.

## Current journey and evidence

All observations in this section are source-observed unless explicitly labeled as interpretation.

| Stage | Implemented behavior | Effect on the primary job |
|---|---|---|
| Entry | The landing CTA goes to Pantry and describes a four-step path beginning with kitchen inventory ([landing route](../../../src/routes/+page.svelte)). | Value is deferred until after a chore; no complete week is offered first. |
| Pantry | The first-run store is seeded with five demonstrative ingredients. The route accepts only a closed registry choice plus quantity, unit, and days-to-expiry for each row; free text and “not sure” are unsupported ([pantry route](../../../src/routes/pantry/+page.svelte), [shared store](../../../src/lib/stores/plan.ts)). | The seed is not user truth, and the required precision conflicts with a rough after-work phone list. This is an expert interpretation from code, not a measured abandonment rate. |
| Sizing | A separate page defaults to six meals and two servings per meal ([meals route](../../../src/routes/meals/+page.svelte), [shared store](../../../src/lib/stores/plan.ts)). | Both defaults miss the launch scenario: five weeknights for one person, with intentional batch leftovers. |
| Dinner choice | The user searches/filters a 96-recipe catalog and adds recipes one by one up to the meal target. Recommendations reorder the grid, while the running cart total stays visible ([dinners route](../../../src/routes/dinners/+page.svelte), [recommendation module](../../../src/lib/recommend.ts)). | This supplies useful control but makes construction, not exception correction, the default. A five-dinner target implies choosing five recipes. |
| Plan | The output orders selected recipes by perishability and shows servings, shopping items, estimates, fees, pantry savings, and carryover. It has recipe sequence entries but no rendered dinner-occurrence or linked-leftover rows ([plan route](../../../src/routes/plan/+page.svelte), [planner](../../../src/lib/planner.ts)). | Cost transparency is strong, but the user cannot verify which two nights intentionally eat leftovers or adjust one allocation independently. |
| Cart/order | Review builds a simulated cart by default and says so clearly. A guarded order endpoint exists, but the current UI does not call it. No source path exposes an earliest delivery window or interactive unavailable-item resolution ([plan route](../../../src/routes/plan/+page.svelte), [cart boundary](../../../src/lib/server/dd.ts), [order endpoint](../../../src/routes/api/order/+server.ts)). | Honesty is preserved, but the launch outcome stops before a trustworthy, fulfillable order. This is a launch blocker, not a claim that the prototype misrepresents completion. |
| Interruption | Only pantry rows are stored in `localStorage`; meal count, servings, selected recipes, generated result, and cart are in-memory writables ([shared store](../../../src/lib/stores/plan.ts)). | Reloading during review loses the plan and directly fails a required stress case. |

### Root findings

| Priority | Finding | Confidence | Root cause and acceptance outcome |
|---|---|---:|---|
| P0 | Reload destroys the core task state. | High | Persistence was treated as pantry typing convenience, not transactional continuity. Accept when reload and DoorDash return restore proposal, edits, and review position, while time-sensitive quote fields are visibly refreshed. |
| P0 for launch | There is no user-completable, availability-aware order path with an earliest window. | High | The safe integration boundary is present, but current SKU/fulfillment data and UI stop at a simulated/live-cart distinction. Accept when unresolved items cannot pass review, a window and delivered total are current, and explicit confirmation is required. |
| P1 | The product asks the user to construct the answer before showing it. | High | Pantry-first exact capture, sizing, and one-by-one selection reflect the current mechanic rather than the speed-first outcome. Accept when a credible full proposal appears within 60 seconds and no more than four meaningful default-path decisions. |
| P1 | “Recipe” and “dinner” are conflated. | High | `dishesNeeded` equals the meal count, while the result has cook steps but no canonical occurrence/allocation model. Accept when three cook batches can cover five explicit occasions and one allocation can change without disturbing the others. |
| P1 | Pantry certainty is falsely binary. | High | Closed canonical rows require quantities and expiry even when the persona is unsure. Accept when approximate text and “not sure” are valid, material ambiguity is surfaced, and exact quantity is requested only when it changes the basket. |
| P2 | Useful browse and optimization mechanics are assigned the wrong roles. | Medium | Grid ranking is the recommendation and browsing is the primary workflow. Accept when the optimizer proposes the week, while the catalog remains available for swaps and recovery. |

## What should be preserved

- The planner's pure aggregate-demand cart calculation, whole-package selection, explicit unresolved units, and non-mutating recipe scoring are strong foundations for generating and repricing a bundle ([planner](../../../src/lib/planner.ts)).
- Stable per-recipe price estimates plus a truthful running total can support swap previews without making unrelated cards jump ([dinners route](../../../src/routes/dinners/+page.svelte)).
- Delivered-total components, “already own this” correction, estimate labeling, pantry savings, and carryover disclosure support trust at review ([plan route](../../../src/routes/plan/+page.svelte)).
- The DoorDash boundary defaults to simulation, refuses unresolved live items, and structurally requires explicit order authorization. Preserve these safety properties when adding the user-facing confirmation flow ([DoorDash boundary](../../../src/lib/server/dd.ts)).
- The curated recipe catalog and recommendation reasons are useful supply for automatic bundles and human recovery; they need not remain the primary navigation model.

## How the blind architectures changed against evidence

| Blind architecture | Post-inspection disposition | Evidence-based change |
|---|---|---|
| A. Recommended-week autopilot | **Select** | Existing scoring, package choice, and pure cart math reduce feasibility risk. Add an occurrence/allocation model; do not merely preselect cards in the current funnel. |
| B. Curated browse-and-choose | **Demote to recovery** | It is largely implemented and offers control, but violates the persona's bundle preference and decision budget as the default. Use it behind “Swap” and “Browse all.” |
| C. Conversational brief | **Use as an input/edit layer** | Current canonical-only pantry handling cannot accept the trigger statement. Add bounded normalization with structured confirmation, while keeping schedule, basket, and quote as canonical state. Do not make chat the only way to inspect changes. |
| D. Reusable week portfolio | **Defer** | Current persistence covers pantry only. First prove single-session and return-from-interruption value before introducing saved rotations or cross-week optimization. |
| E. Basket-backwards builder | **Integrate its grounding, not its mental model** | Current store packages are estimates and the UI lacks live windows/availability. A fully basket-first promise would be premature, but no plan should be called order-ready without fulfillment-aware repricing. |
| F. Calendar-first planner | **Move schedule into the proposal** | The primary user needs explicit leftover occasions, but mandatory calendar setup would delay value. Default five weeknights automatically; let the user adjust only exceptions. |
| G. One-meal seed | **Optional later entry** | The existing catalog can supply it cheaply, but it adds a decision the primary default need not require. Test as an escape hatch for low proposal appeal. |
| H. Tradeoff scenarios | **Keep behind alternatives** | Existing deterministic costs could power scenarios, but three initial weeks add comparison load. First show one recommendation, then expose “Cheaper / more variety / less waste” when requested. |

### Post-inspection comparison of credible defaults

Scores remain expert hypotheses on a 1–5 scale; they are not measured evidence.

| Default direction | Proposal speed | Explicit leftover fit | Exception control | Fulfillment trust | Near-term feasibility | Verdict |
|---|---:|---:|---:|---:|---:|---|
| Current browse construction | 2 | 1 | 5 | 2 | 5 | Preserve only as recovery |
| Recommended, order-grounded week | 5 | 5 | 4 | 5 | 3 | **Target** |
| Basket-first builder | 4 | 4 | 3 | 5 | 2 | Grounding principle, not primary shell |
| Conversation-only planner | 4 | 4 | 3 | 2 | 2 | Input aid, not canonical experience |
| Three scenario weeks | 3 | 5 | 4 | 4 | 2 | On-demand alternative |

## Recommended target journey

### 1. Start with a brief, not inventory administration

The first task surface has one optional field: “What should we work with or avoid?” It accepts a paste such as “rice, eggs, some spinach; not sure how much” and a one-tap **Not sure / skip**. A compact editable defaults summary states: **5 weeknights · 1 person · cook 3 times · about 30 active minutes · aim for $70 delivered, never exceed $90 without asking · earliest delivery**.

Submitting the brief is the first meaningful decision. Exact quantities are not requested here unless a known package boundary could materially change the basket; uncertainty remains visible rather than silently becoming zero or “owned.”

### 2. Show one complete proposal

Within 60 seconds, show a structured schedule such as:

| Occasion | Assignment | Relationship |
|---|---|---|
| Monday | Cook recipe A, 2 servings | Eat one; reserve one safely |
| Tuesday | Leftover recipe A | Linked to Monday |
| Wednesday | Cook recipe B, 2 servings | Eat one; reserve one safely |
| Thursday | Leftover recipe B | Linked to Wednesday |
| Friday | Cook recipe C, 1 serving | Fresh dinner |

The same view shows recipe appeal/time, what the system believes is owned, uncertain pantry assumptions, missing groceries, estimated or live quote status, delivered total, and earliest window. Cached/estimated prices may support the sub-60-second proposal only when labeled; they must be refreshed before confirmation.

### 3. Edit exceptions in place

- **Swap a recipe:** open the curated browse surface in the context of that cook batch. Preview nights affected, delivered-price delta, one-use ingredients, and package reuse before applying; provide Undo.
- **Change servings or leftovers:** edit one cook batch's allocation. The planner updates only its linked occasions and the basket unless a genuine constraint requires a broader change, which must be previewed.
- **Reject a specialty ingredient:** offer a bounded same-purpose substitute, a coordinated alternate recipe, or “keep it” with explicit cost/waste deltas.
- **Change one dinner occasion:** if the user wants Thursday to differ from Wednesday's batch, show that this adds another cook or prepared option rather than silently breaking the leftover plan.

### 4. Reconcile pantry uncertainty against the basket

Keep the current recognition-based “already own this” control, and add **Not sure** beside material items. Reprice immediately. Never let an uncertain item disappear from the order without an explicit resolution; low-cost, non-material uncertainty can be handled by a stated conservative default.

### 5. Quote and resolve the real order

Before confirmation, refresh actual SKU availability, packages, fees, tip, credits, and earliest delivery window. Each unavailable item must have a visible disposition: bounded same-function/price substitute, recipe-aware alternative, remove and replan, or unresolved/block checkout. The user sees the fully delivered total—not a grocery subtotal—before one explicit, order-specific confirmation.

If DoorDash cannot be resolved, end honestly with a saved plan and shopping list. Do not label a simulated cart, unresolved basket, or handoff attempt as task completion.

### 6. Survive exit, reload, and return

Persist the whole planning session locally for the launch prototype: brief, defaults, pantry claims and uncertainty, cook batches, dinner occasions, selections, edits, quote snapshot/status, and current review position. On reload, restore choices immediately, then revalidate stale price, availability, and window fields without discarding the plan. This is task continuity, not a permanent inferred pantry or adherence system.

### Required domain separation

The target model needs three explicit layers:

1. **Cook batch:** recipe, batch size, servings produced, active time, and food-safety window.
2. **Dinner occasion:** weeknight, serving allocation, source cook batch, and `cook` or `leftover` status.
3. **Order quote:** store/SKU selections, availability and substitution bounds, package quantities, all delivered charges, delivery window, timestamp, and stale/fresh state.

This separation resolves the core mismatch without discarding the current recipe, registry, package, or cart foundations.

## What to retire and what to defer

### Retire from the primary path

- Mandatory pantry-first exact rows, expiry dating, and the demonstrative first-run pantry seed.
- A standalone meal/serving setup page and defaults of six meals/two servings.
- Selecting and sizing every dinner before receiving a complete week.
- “One selected recipe is one meal” and a recipe-only sequence as the plan model.
- “No memory” when it means losing an unfinished transaction; retain only the rejection of silent long-term kitchen inference.
- “No named occasions” as a principle. The schedule should be advice and remain editable, but leftover safety requires explicit dinner assignments.

### Deliberately defer as non-primary

- Household member profiles, preference arbitration, child-specific meals, family-scale portion matrices, and coordinated multi-cook calendars.
- Nutrition/macronutrient tracking, clinical or allergy-specialist planning, and condition-specific diet optimization. Basic ingredient disclosure and universal food-safety/accessibility protections are not deferrable.
- Barcode/receipt scanning, a precise persistent pantry database, appliance inventory, and expiry surveillance.
- Subscriptions, reminders, streaks, adherence tracking, calendar synchronization, and social recipe features.
- Multi-store comparison, cross-week portfolio optimization, saved rotations, voice-first control, and a conversation-only shell until repeat-use evidence supports them.

These exclusions protect the declared launch tiebreaker. They do not justify ignoring universal trust failures, keyboard/screen-reader access, unavailable-item recovery, or honest transactional state.

## Red-team failure modes and falsification

| Target risk | Strongest failure mode | Evidence that overturns or changes the recommendation |
|---|---|---|
| Low-appeal automation | The first week feels generic, so users replace several meals and automation becomes repair work. | In neutral prototype comparison, fewer than 70% of primary-fit users accept with at most one recipe swap, or browse-first reaches an acceptable week faster with equal confidence. Then test H or G as the default rather than adding more onboarding. |
| Rough pantry interpretation | Normalization confidently maps the wrong food or treats an uncertain quantity as owned, creating duplicates or omissions. | More than 5% of material pantry assumptions are missed in task review, or users cannot identify uncertain items. Then require structured confirmation of only material matches and use conservative basket defaults. |
| Linked-leftover surprise | Swapping or resizing a cook batch silently changes two nights. | Any participant fails to predict which occasions change. Then add an explicit impact preview and distinguish “replace this batch” from “change only this night.” |
| Leftover desirability or safety | Three cooks/two leftovers is efficient but not appealing, or storage/reheat guidance is inadequate. | Users reject the default cadence or cannot state when a leftover was cooked and should be eaten. Then offer cadence scenarios while preserving explicit allocation and food-safety bounds. |
| Quote latency/staleness | Live availability takes too long, or price/window changes after the proposal undermine trust. | Fewer than 90% of pilot sessions obtain a complete fresh quote before review, or more than 10% change beyond the stated tolerance before confirmation. Then narrow the service area/store/catalog or stop short of an order-ready promise. |
| Budget optimization distorts appetite | Package reuse and the $70 goal produce repetitive or unattractive meals. | Meal-appeal ratings or acceptance fall materially against a less optimized control despite lower cost/waste. Then relax reuse weights and show the price of the higher-variety alternative. |
| Local-only continuity fails | Browser storage is cleared, unavailable, or cannot bridge the external handoff. | Reload/return recovery falls below 95% in pilot instrumentation. Then add an anonymous resumable token or minimal server-side session, without creating a permanent pantry profile. |

Thresholds above are proposed kill/change criteria, not baselines or claims about current behavior.

## Staged validation and measurement

### Stage 0 — Test the architecture before rebuilding

Use neutral, clickable mobile prototypes for: (1) recommended order-grounded week, (2) browse construction, and (3) basket-first week. Give primary-fit participants the required stress cases without revealing the preferred concept. Measure time to coherent proposal, meaningful decisions, proposal acceptance, swaps, comprehension of leftover links, and confidence in delivered cost. The selected direction advances only if it meets the 60-second/four-decision contract and outperforms browse on completion effort without lowering confidence.

### Stage 1 — Add the occasion model behind curated proposals

Represent cook batches, dinner occasions, and allocations using a small set of hand-curated three-recipe weeks. Validate swapping one recipe, changing one serving/allocation, rejecting a specialty ingredient, and reloading mid-review. This isolates interaction and state integrity before automatic bundle quality is blamed.

### Stage 2 — Generate the bundle with existing deterministic foundations

Extend current recipe scoring and `cartCost` to optimize a set for budget, active time, variety, package reuse, and explicit allocation. Log proposal generation time, acceptance, swap count, cost delta per edit, undo/recovery, and whether pantry ambiguity required clarification. Do not introduce preference onboarding until observed repairs show which information has predictive value.

### Stage 3 — Shadow real fulfillment

Run read-only DoorDash resolution for a constrained store/service area. Compare estimated versus current package, price, availability, fee, and window; establish tolerances from observed data. Block the “order-ready” label when any material line is unresolved. Keep the current safe simulation and order guards.

### Stage 4 — Limited live-cart pilot

Enable live cart creation and a user-facing per-order confirmation for a small invited cohort. Exercise one unavailable item, a bounded substitution, a quote change, DoorDash return, and reload. Track quote success, unresolved rate, substitution acceptance, delivered-total change, cart-review completion, explicit confirmation, and restored-state success. A cart or handoff is not an order success event.

### Stage 5 — Decide repeat-use extensions from behavior

Only after several completed cycles test saved weeks or portfolio optimization. The evidence question is whether reuse reduces repeat completion time and repairs without increasing stale-pantry or stale-availability errors. Otherwise generate a fresh week from the same compact brief.

### Core events and success signals

Instrument `planning_started`, `brief_submitted`, `proposal_shown`, `proposal_accepted`, `recipe_swapped`, `allocation_changed`, `specialty_rejected`, `pantry_uncertainty_resolved`, `quote_started`, `quote_completed`, `unavailable_resolved`, `order_reviewed`, `order_confirmed`, `handoff_returned`, and `session_restored`. Capture proposal latency, meaningful-decision count, repair count, delivered-total delta, unresolved lines, and state-recovery success. Establish baselines in real-user testing; do not infer demand or comprehension from the passing code suite.
