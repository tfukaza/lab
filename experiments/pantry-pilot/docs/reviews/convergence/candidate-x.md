# Candidate X

## Product contract

Candidate X creates an editable dinner plan, identifies the groceries not confirmed at home, obtains a current DoorDash quote for the missing items, resolves availability, and creates a reviewable DoorDash cart. It does not place or imply an order before explicit confirmation in DoorDash.

The default configuration is:

- five dinner occasions labeled Monday through Friday;
- one diner;
- three cook batches and two linked leftover occasions;
- about 30 minutes of active work per cook batch;
- $70 delivered target;
- $90 delivered ceiling;
- earliest practical delivery window.

A complete default proposal must appear within 60 seconds of the planning start and no more than four meaningful pre-proposal decisions. A meaningful decision is a committed choice that changes the proposal. Navigation, reading, opening details, and leaving a prefilled default unchanged are not decisions. Pantry clarification, plan edits, serviceability, unavailable-item resolution, and fulfillment confirmation occur after the complete proposal and are not included in this cap.

## Supported scope

| Area | Supported | Boundary behavior |
| --- | --- | --- |
| Diners and occasions | One to four diners, one to seven dinner occasions, and up to four cook batches. | Larger values stop before generation. The brief and settings remain saved, with `This planner currently supports up to 4 diners and 4 cook batches.` |
| Meal types | Dinner occasions only. | Breakfast, lunch, snack, and mixed meal-type schedules are not modeled. The brief can be downloaded for manual use. |
| Occasion labels | Monday–Friday defaults or neutral `Dinner 1…n` labels. | No calendar sync, reminders, or adherence tracking. |
| Batch portions | Independently editable produced and allocated portions for each supported recipe yield. | Unsupported scaling offers the nearest verified yield or a different recipe. It never silently rounds. |
| Preparation variants | One preparation path per cook batch. | Mild/spicy branch language is detected and stops generation until the user chooses one preparation that works for all portions or removes the requirement. |
| Allergies and clinical diets | Full raw ingredient disclosure only. Allergy-safe or clinical planning is not supported. | A possible safety phrase prompts `Is this an allergy/medical safety requirement or a preference?` A confirmed safety requirement stops recommendation and ordering. The user may edit the brief, download it, or start fresh. |
| Pantry | Rough current-session claims, optional exact quantities, and optional review of a dated prior list. | No automatic kitchen ledger, barcode/receipt import, expiry surveillance, or silent carryover into a new plan. |
| Storage | Known storage method, safe-use window, and material package remainder. | No refrigerator/freezer capacity model or guarantee of a future use. The user chooses another supported yield/recipe or keeps the manual plan. |
| Persistence | Same-browser reload, tab restoration, and return from DoorDash. | No laptop-to-phone or other cross-device continuation. Copy says `Saved in this browser only.` |
| Fulfillment | One supported store/merchant and service area per quote. | No multi-store comparison. Unsupported addresses preserve the plan and provide a manual shopping list. |
| Repeat planning | Start a new proposal or explicitly review a dated prior list. | No saved rotations, inferred preference history, or cross-week optimization. |
| Ordering | Current quote, resolved cart, DoorDash handoff, and returned provider status. | Payment, slot acceptance, and final order confirmation occur in DoorDash. |

An unsupported requirement is identified before a proposal or fulfillment claim is produced. Existing brief and plan data remain available unless the user explicitly discards them.

## Core records and invariants

### Planning session

The session stores a unique ID, schema version, revision number, created/updated time, lifecycle state, settings, current mode, and support-boundary status. Every proposal, quote, and fulfillment action references one exact session revision.

### Pantry claim

Each pantry phrase retains:

- original text;
- canonical match or candidate matches;
- amount/range/unit when known;
- `confirmed`, `uncertain`, `absent`, `remembered-unconfirmed`, or `not used` status;
- source and confirmation time.

Only `confirmed` quantities reduce the order requirement. `Uncertain` and `remembered-unconfirmed` quantities remain visible and stay in the order unless the user resolves them.

### Cook batch

Each cook batch stores recipe/version, requested portions, supported produced portions, batch count, active and total time, ingredient contributions, instructions for the produced yield, storage/reheat guidance, and safe-use bound.

For every batch:

`produced portions = portions allocated to occasions + visibly unallocated portions`.

No unallocated portion is called a dinner or leftover until assigned.

### Dinner occasion

Each dinner occasion has a stable ID, label/order, `cook`, `leftover`, or `prepared` type, allocated portions, and a cook-batch reference when applicable. Every leftover references exactly one source batch and falls inside that batch’s displayed safe-use bound.

### Basket requirement and line

Every missing ingredient retains its per-batch contributions, confirmed pantry deduction, remaining need, selected store product/SKU, package size/count, quantity coverage, availability, replacement state, and current price. Aggregated need remains traceable to the contributing batches.

### Quote and fulfillment attempt

A quote references one plan revision and stores store, timestamps, expiry, timezone, line versions, all charges, delivered total, earliest window, and state. A fulfillment attempt stores the quote revision, idempotency key, provider cart/order identifiers, timestamps, and provider status.

The following always block cart creation:

- a stale or incomplete quote;
- an unresolved or unavailable required line;
- insufficient quantity coverage;
- an unapproved out-of-bound replacement;
- an unknown material charge or delivery window;
- a delivered total above the active ceiling without a separate ceiling change;
- a plan or basket revision newer than the quote.

## Navigation and information structure

One persistent planning transaction has four directly reachable modes:

1. `Brief` at `/plan/brief`;
2. `Week` at `/plan/week`;
3. `Basket` at `/plan/basket`;
4. `DoorDash review` at `/plan/doordash`.

The four modes are navigation links in one labeled `nav` landmark, not tabs, stepper buttons, or a select. Exactly one link has `aria-current="page"`. All four links are always operable; none is disabled or removed when a prerequisite is absent. Visited/status text may say `Ready`, `Needs attention`, or `Not started`, but status is not encoded only by a checkmark or color.

Each mode has one `main`, one `h1`, and at most one primary action. Navigating through a mode link creates a normal browser-history entry and moves focus to the destination `h1`. Browser Back/Forward restores mode, prior scroll position, and last focused record/action against the current committed session revision; history navigation never rolls back decisions. Undo is the only revision rollback. If the focus target no longer exists, history uses the shared focus fallback. A provider return opens or replaces the current `/plan/doordash` history entry, focuses its provider-state `h1`, and does not create a redirect/focus loop.

### Prerequisite states

Expected not-yet-started states use neutral information styling, not error styling:

| Mode without prerequisite | Heading and retained context | Only emphasized next action (navigation link) |
| --- | --- | --- |
| Week before a proposal | `No week built yet`; show the current brief/settings summary. | `Go to Brief` |
| Basket before a complete week | `Build a complete week before reviewing groceries`; retain plan-setting status. | `Go to Week` when a partial/failed proposal exists, otherwise `Go to Brief` |
| DoorDash review before basket readiness | `DoorDash review is not ready`; name the next missing prerequisite. | Exactly one navigation link—`Go to Brief`, `Go to Week`, or `Review basket`—according to the earliest unresolved mode. |

### Transaction summary

There is one transaction-summary instance in the accessibility tree. It contains occasions covered, cook-batch count, pantry uncertainty count, estimate/quote state, delivered amount or range, and a text link to the current mode’s primary-action location when one exists. A terminal mode instead exposes its status/management link. It never contains a duplicate mutating/submit button.

- On a wide layout that preserves a usable main column, it may occupy one contextual rail.
- On narrower layouts and at 200% zoom, it becomes a collapsed disclosure immediately below mode navigation.
- Reflow moves the same semantic content; wide and narrow copies are never simultaneously exposed visually or to assistive technology.
- Opening state and expansion choice persist within the session. The narrow summary starts collapsed unless it contains a newly blocking status.

### Component and action taxonomy

Links navigate; buttons mutate or submit. Every interactive instance maps to one of these primitives:

| Primitive | Contract |
| --- | --- |
| Navigation link | Changes URL/mode/history. A button is never used for navigation. |
| Action button | Mutates, submits, retries, applies, confirms, or cancels. Each active surface has at most one primary button; other actions are secondary or tertiary. |
| Danger button | Reserved for broad, irreversible deletion. Cancel is never danger-styled. Reversible removal uses a normal secondary/tertiary action plus Undo. |
| Field | Contextual label, optional marker when helpful, help text, control, unit/format when applicable, inline error, and error-summary anchor. Pending/busy state does not replace the label. |
| Choice | Native radio/select when the set is short; combobox only when search materially helps; menu only for secondary commands; disclosure only shows/hides content. |
| Record | Heading, essential summary, noninteractive status badge, metadata, optional disclosure, and an action area in a consistent order. Occasion, pantry, basket, quote, and comparison records specialize this structure. |
| Chip | One compact selection/filter/removal interaction with an explicit accessible name. Pantry claims that contain amount, uncertainty, help, or multiple actions are records, not chips. |
| Badge | Static text/icon status only; never focusable or clickable. Success, warning, danger, and information states include non-color cues. |
| Notice | Persistent inline status, focusable error summary, polite live status, assertive blocking alert, or persistent Undo according to the shared feedback policy. |

All controls define default, hover where available, focus-visible, active, selected/pressed where applicable, disabled, busy, invalid, success, warning, and danger states with text/shape/icon cues in addition to color. Loading labels preserve button width when practical. A materially disabled action has a nearby programmatically associated reason. Icon-only controls require a contextual accessible name and the same hit area as text controls. Menus contain secondary actions only and never hide the only recovery action.

### Detail and edit surface taxonomy

| Content/task | Surface | Required behavior |
| --- | --- | --- |
| Short read-only facts, fee components, contribution metadata | Inline disclosure in the owning record | Native disclosure semantics; expansion state retained for the session. |
| Full recipe | Routable nonmodal subview such as `/plan/week/batch/[id]/recipe` | One `h1`, one scroll owner, browser Back support, and return to the invoking batch record/fallback. |
| Settings, Swap batch, Change this dinner only, Edit portions, reject ingredient, pantry quantity, replacement approval | One task sheet | Side sheet only when main content and sheet both fit; full-viewport sheet at narrow width, constrained height, or 200% zoom. Impact preview is the final section of the same sheet, not a second dialog. |
| Changed-quote comparison | Active in-page DoorDash review stage | Blocking/changed summary links to expanded changed lines; renewed acceptance follows the full comparison in DOM order. |
| Short single-selection list | Popover | Rendered in the top layer/overlay root, collision-aware on every edge; becomes an in-flow or full-width choice surface when it cannot fit. |
| Short destructive decision | Modal confirmation | Explicit title/consequence/actions; no long form or multi-step content. |

A detail/task surface has a visible heading and close/back control, one internal scroll owner, reachable end actions, an accessible name, and a defined initial-focus and return-focus target. No modal opens another modal; no popover contains a long form; no tooltip carries required recipe, status, price, error, or replacement information. If a task sheet has unsaved changes, Close, Escape, or browser Back first reveals an inline `Discard changes?` guard inside the same sheet with `Keep editing` and `Discard`; it does not launch another dialog. Opening a task sheet adds one reversible history state, and closing/Back returns to the invoking mode and record.

## 1. Brief behavior

### Fresh start

A fresh planning session has no active pantry ingredients. The screen contains:

- optional text field labeled `What should we work with or avoid?`;
- persistent helper text: `Optional. Leave this blank if you are not sure; nothing will be treated as already at home.`;
- collapsed settings summary: `5 weeknights · 1 person · cook 3 times · about 30 active minutes · aim for $70 delivered · stop at $90 · earliest delivery`;
- one primary action: `Build my week`.

Submitting a blank field is valid. Candidate X then assumes no ingredient is confirmed at home and includes every missing item in the later basket.

### Rough input

Input such as `rice, eggs, some spinach; not sure how much` produces labeled pantry-claim records:

- `rice — uncertain amount`;
- `eggs — uncertain amount`;
- `spinach — amount not known`.

No default amount, unit, freshness, or ownership is added. Low-confidence canonical matches show the original phrase plus candidate matches. The user may select a match, keep it uncertain for later, or remove it.

An exact quantity question appears before the proposal only when:

- the phrase may be an allergy/medical safety constraint; or
- no safe proposal can be generated without resolving a material identity ambiguity.

Other amount ambiguities remain nonblocking until Basket review. After parsing, Brief shows a concise count such as `3 interpreted items · 3 uncertain` and a `Review interpreted items` disclosure; the detailed records remain collapsed unless the user opens them or a safety ambiguity blocks generation. Leaving the optional field blank never means an item is owned.

### Prior pantry list

New plans do not automatically activate prior pantry data. If a prior list is available, the Brief mode may show `Review list last confirmed [date]`. Opening it marks every imported row `remembered-unconfirmed`. Relative freshness is stored and displayed as an absolute confirmed/use-by date; an expired date cannot be reactivated without correction. Only explicitly confirmed rows affect the proposal or basket.

### Settings

`Change plan settings` exposes diner count, occasion count/labels, cook-batch count, active-time preference, delivered target/ceiling, and delivery priority. Applying settings is one grouped decision. Unsupported values return to the same editor with the values preserved and a specific boundary message.

## 2. Proposal generation and Week behavior

### Generating

After `Build my week`:

- the submitted brief/settings remain visible in read-only form;
- the Week region exposes busy state and a single status announcement;
- repeat activation is disabled;
- leaving and returning does not create a second generation request.

At 60 seconds without a complete proposal, generation enters `taking too long`. The brief and settings remain editable. Actions are `Try again`, `Adjust settings`, and `Browse dinners`. A later response from the timed-out request cannot overwrite a newer revision.

### Complete default proposal

The chronological occasion list is the sole primary Week structure. The default relationship is:

| Occasion | Type | Portion relationship |
| --- | --- | --- |
| Monday | Cook batch A | Produce 2; eat 1; reserve 1. |
| Tuesday | Leftover batch A | Eat the portion reserved Monday within its displayed safe-use bound. |
| Wednesday | Cook batch B | Produce 2; eat 1; reserve 1. |
| Thursday | Leftover batch B | Eat the portion reserved Wednesday within its displayed safe-use bound. |
| Friday | Cook batch C | Produce and allocate the displayed supported quantity; no silent surplus. |

Each occasion appears exactly once. A `cook` occasion contains the one interactive cook-batch record for its batch. A linked `leftover` occasion contains a compact text/link reference such as `Leftover from Monday · Batch A`, its safe-use deadline, and its occasion-only action `Change this dinner only`. Batch-wide actions never repeat on leftover occasions.

The source batch record has a stable heading/ID. Every leftover’s accessible name or description programmatically identifies that heading as its source. Visual connectors are supplementary and do not replace the text relationship. Visual, DOM, screen-reader, and keyboard order all follow occasion chronology.

A wide layout may show the currently selected batch in one contextual detail rail, using the same semantic content rather than a second interactive/accessibility-tree copy. The rail disappears into source order when it does not fit and never duplicates batch actions.

The Week header shows:

- five occasions covered;
- three cook starts;
- approximate active time;
- pantry claim counts by status;
- catalog-estimate delivered range with `Not checked with DoorDash`;
- `Review basket` action.

Each cook-batch record shows recipe name and optional bounded image, requested/produced/allocated portions, active/total time, difficulty or adjustable-heat cue, critical equipment, short fit explanation, and the single instances of `Recipe details`, `Swap batch`, and `Edit portions`.

`Recipe details` opens the routable nonmodal recipe subview and exposes complete ingredients including raw identity, supported yield, instructions for that yield, equipment, heat guidance, source, storage/reheat guidance, and the occasions supplied by the batch. This information is available before Basket or DoorDash review.

### No viable proposal

Candidate X does not display a partial schedule as complete. It names the binding constraint and one recommended relaxation, such as:

- `Allow up to 40 active minutes`;
- `Raise the delivered target`;
- `Cook one more time`;
- `Browse and choose a recipe`.

The preview states which setting changes. Applying it creates a new revision and retains the original in Undo history.

## 3. Week edits

Every edit follows:

`current version → impact preview → apply or cancel → recalculating with last version visible → new version with Undo`.

Settings, swap, occasion-only change, portions, and ingredient-rejection flows use the task-sheet contract. The impact preview is the final section of that same sheet. During apply, the affected region has `aria-busy="true"` and the visible committed content is labeled `Previous version—updating`. Mutations that depend on the same plan/basket version are disabled with a reason; navigation, Cancel where the operation is safely cancellable, reading, and recovery remain available. Old and pending values are never mixed into one apparent version. The result commits atomically.

An apply failure retains and relabels the prior version as current, moves focus to a focusable error summary, and provides `Try again` and `Cancel`.

### Swap a cook batch

`Swap batch` opens a task sheet containing alternatives scoped to that batch. Each alternative shows:

- produced portions and supported yield;
- time, difficulty/heat, equipment, and ingredient details;
- linked occasions that will change;
- delivered-estimate delta;
- new or removed one-use ingredients;
- package reuse and known buy/use/remain facts.

Applying a swap changes the cook batch and every occasion linked to it. Other cook batches, occasions, and ingredient contributions remain unchanged unless a shared package or fee changes; any shared effect is listed in the preview.

### Change one occasion only

Every occasion has `Change this dinner only`, which opens a task sheet. For a leftover occasion, this unlinks only that occasion and offers another supported cook batch or prepared option. The preview names:

- the added cook/prepared action;
- time and delivered-estimate delta;
- any source-batch portion that becomes unallocated;
- the required disposition for that portion.

The change cannot apply until the unallocated portion is assigned to another valid occasion, explicitly accepted as prepared-food surplus with storage guidance, or removed through a supported batch-yield choice.

### Edit portions and leftovers

The portions task sheet separately shows:

- portions requested;
- portions the verified recipe method produces;
- portions assigned to each linked occasion;
- unallocated portions.

If an exact requested yield is unsupported, choices are `Use nearest supported yield`, `Choose another recipe`, or `Cancel`. Applying a change updates only that batch’s ingredient contributions plus any package/fee records listed in the preview.

Moving a leftover after its safe-use deadline is blocked. Choices are `Move this dinner`, `Cook the batch later`, or `Choose another dinner`. The deadline never changes solely to permit the move.

### Reject a one-use ingredient

Selecting a material ingredient opens a task sheet that provides:

1. `Keep it`, with package, use, remain, price, and known storage facts;
2. `Use approved alternative`, when a recipe-approved same-function ingredient and method are available;
3. `Swap this batch`.

Each option lists affected occasions, instructions, package reuse, line/total estimate change, and known remainder. Candidate X does not label a remainder `useful`, `saved`, or `waste reduced` without a specified additional use or actual basket cash delta.

### Undo

Every applied meal, portion, pantry, package, and replacement change creates one keyboard-reachable Undo notice naming the change and its delivered effect. The notice does not auto-expire. It remains until the next committed change or explicit dismissal. On a mode transition, that single instance relocates into the transaction summary; it is not duplicated. Undo restores the exact prior session revision, including plan, pantry decisions, quote state, and focus context. Undoing any plan-affecting edit makes the quote stale if a quote existed.

## 4. Basket and pantry reconciliation

Basket uses this DOM and attention order:

1. one aggregated blocking/attention summary with links to affected records;
2. missing-item count, catalog-estimate range, and budget status;
3. one complete ingredient list grouped in attention order: `Not sure—check before order`, `Need to buy`, `Confirmed at home`, then `Not used in this plan`;
4. one emphasized `Go to DoorDash review` navigation link to `/plan/doordash` after all review content.

Basket never submits address, serviceability, quote, or fulfillment work. Once Basket is ready, `Go to DoorDash review` changes mode/history as a link. The active DoorDash serviceability stage owns the later submission control.

Each ingredient appears in exactly one of the four groups:

- `Not sure—check before order`;
- `Need to buy`;
- `Confirmed at home`;
- `Not used in this plan`.

Every collapsed ingredient record shows ingredient identity, pantry status, required/missing quantity, proposed purchased quantity or coverage status, material availability/replacement status when known, estimated line price, and any material one-use or package-remainder fact. Per-batch contributions, confirmed deduction calculation, nonmaterial package metadata, and nonmaterial remainder may remain in its inline disclosure. Blocking, safety-relevant, uncertain-material, replacement, or changed records start expanded and are linked from the attention summary. `Expand all details` and `Collapse optional details` change disclosure only; they do not change pantry, quote, or acceptance state.

### Material quantity question

An uncertain amount prompts exact review only when plausible answers change a package, supported recipe quantity, or budget state. The prompt describes the effect, for example:

`If you have at least 1 cup of rice, one $4.20 package comes out of the basket.`

Answers are `I have at least this much`, `I have less`, `I do not have it`, and `Keep it in the order`. Skipping selects `Keep it in the order` and leaves the claim uncertain.

### Already-have and partial corrections

`I have this` does not assume the full missing quantity without showing it. The editor pre-fills the needed amount and allows a smaller confirmed amount. Before apply, it shows package and delivered-estimate changes, including any delivery-fee threshold effect. Recompute is atomic. Undo restores the previous pantry, package, and price state.

### Bulk reset

`Clear current pantry claims` names the number of affected claims and requires confirmation. Cancel changes nothing. Confirm creates an Undo snapshot. The action never deletes cook batches or occasions unless the user separately resets the entire plan.

## 5. Price and quote states

### Catalog estimate

Before DoorDash resolution, price is displayed as a range with:

- `Catalog estimate—not checked with DoorDash`;
- included estimate components;
- unknown/excluded live charges;
- $70 target and $90 ceiling markers.

It is not called a current delivered total, order-ready amount, cart, or quote.

### Serviceability

Once Basket is ready, the active DoorDash serviceability stage contains the delivery-address/serviceability fields and one primary button, `Check DoorDash`. That button submits the displayed serviceability context; it is never a navigation link and never appears before Basket readiness. Candidate X selects one supported store/merchant for complete line coverage and earliest practical delivery. The selected store is visible. If the address/store is unsupported or no delivery window exists, the plan and basket remain saved. Actions are `Try another supported address` and `Use shopping list`; cart creation is unavailable.

### Quote lifecycle

Quote states are:

1. `resolving`;
2. `partial/unavailable` or `failed`;
3. `fresh`;
4. `stale` after any plan/basket edit or expiry;
5. `changed` after refresh differs from the reviewed version;
6. `cart_created_no_order`;
7. `provider checkout`;
8. exactly one provider-return state: `checkout_abandoned_no_order`, `order_confirmed`, `order_cancelled_after_confirmation`, or `status_unknown`.

DoorDash review is one staged page: serviceability, resolution, quote review, cart-created handoff, and provider return. Only the active stage is expanded; completed stages become concise summaries with a history-aware `Review` link when they remain editable.

The active quote-review stage uses this DOM and attention order:

1. aggregated blocking/changed-item summary with anchors;
2. store, quote freshness/expiry, timezone, and earliest delivery window;
3. delivered total and budget/ceiling state;
4. complete order-line list;
5. charge breakdown;
6. the single cart action after the complete review content.

A fresh quote displays:

- store and service area;
- checked-at time, expires-at time, and timezone;
- earliest delivery window;
- every ingredient requirement and named DoorDash product/SKU;
- package size/count, quantity needed/purchased, availability, and current line price;
- replacement status and original/replacement comparison when applicable;
- item subtotal;
- promotions and credits;
- delivery fee;
- service fee;
- small-order fee;
- bag fee;
- tax;
- tip;
- any other known charge;
- delivered total.

The delivered total equals the visible known components. A required unknown component is labeled `unknown` and prevents `fresh`/confirmable status; it is never displayed as zero.

Each collapsed order-line record always shows ingredient identity, selected product, package count/size, purchased quantity or coverage status, availability/replacement status, and current line price. Per-batch contributions and nonmaterial contribution/package metadata may remain collapsed. Unavailable, unresolved, approval-required, automatically replaced, and changed lines start expanded and are linked from the blocking/change summary. `Expand all details` and `Collapse optional details` never alter acceptance state. The interactive cart action has one DOM/accessibility-tree instance after the review content; a visually sticky presentation may reposition that same instance but may not duplicate it.

### Budget behavior

- At or below $70: `Within target`.
- Above $70 through $90: show amount above target and allow review.
- Above $90: ordinary confirmation is blocked. Actions are `Change plan` or a separate `Raise ceiling to $X` control naming the fresh delivered total.

Raising the ceiling creates a new session revision and requires quote revalidation if the quote’s revision no longer matches. A later price increase above the new ceiling repeats the block.

### Changed quote

Any change to line product, package, quantity coverage, availability, replacement, price, fee, delivered total, or window after review clears the prior acceptance. The changed state shows old/new values and the affected cause. The user must review again before cart creation.

## 6. Availability and replacements

Each required line has one state:

- `available`;
- `unavailable`;
- `replacement applied`;
- `approval required`;
- `no substitute`;
- `unresolved`.

An automatic replacement may be applied only when all conditions hold:

- same canonical ingredient or curated recipe-approved same-function relationship;
- raw ingredient identity is known;
- no new declared avoidance and no preparation change;
- usable quantity fully covers the requirement;
- line price increase is no more than 10% and no more than $2;
- delivered total stays within the active ceiling.

An automatically applied replacement is visibly flagged and undoable before cart creation. It shows original/replacement product, size/count, quantity coverage, line price delta, delivered-total delta, affected batch, and any instruction note.

Any replacement outside those bounds remains `approval required` and is never applied silently. The user may:

- approve it after reviewing the full comparison;
- choose another supported package;
- select `No substitute`;
- swap the affected cook batch;
- remove/replan the affected dinner;
- keep the saved plan and manual shopping list.

Rejecting a replacement preserves every unaffected meal, pantry decision, and resolved cart line. Coverage and total are revalidated after every choice. An unresolved required line blocks cart creation.

Candidate X never presents allergen equivalence for a replacement. If an allergy/medical constraint is disclosed at any point, the session enters the unsupported safety boundary and cart creation remains blocked.

## 7. Cart creation, DoorDash handoff, and return

The final enabled Candidate X action is:

`Create DoorDash cart—no purchase yet`.

It is available only for the exact fresh quote revision currently displayed. The action names store, delivered total, and earliest window. Activating it sends one idempotency key tied to the session and quote revision.

### Cart success

Success displays:

- `DoorDash cart created—no order placed`;
- provider cart identifier;
- reviewed delivered total and window;
- action `Continue to DoorDash`.

DoorDash remains authoritative for slot acceptance, payment, and final order confirmation.

### Cart rejection, timeout, and unknown state

If cart creation is rejected, the exact affected state is shown and the quote/plan remain visible. If the request times out or returns an unknown state, Candidate X checks the existing idempotency key/provider status before enabling retry. Repeated activation cannot create a second cart or order effect.

### Provider state after cart creation or return from DoorDash

DoorDash review exposes exactly one mutually exclusive fulfillment state. On provider return, the same local session opens at this state:

| State | Required heading and facts | Available actions |
| --- | --- | --- |
| `cart_created_no_order` | `DoorDash cart created—no order placed`; cart ID, reviewed quote amount/window, last provider check. | `Continue to DoorDash` link, secondary `Check status` query button, or navigation link back to the plan. |
| `checkout_abandoned_no_order` | `Checkout not completed—no order confirmation received`; cart ID and last provider check. Never call this an order cancellation. | `Reopen DoorDash checkout` link, secondary `Check status` query button, or keep the shopping list. |
| `order_confirmed` | `Order confirmed`; provider order ID, provider-confirmed paid/order amount, accepted window or current provider status, and confirmation time. | `View or manage in DoorDash`. Candidate X cart-creation controls are removed. |
| `order_cancelled_after_confirmation` | `Order cancelled after confirmation`; provider order ID, cancellation status/time, and provider-confirmed amount/refund facts when available. Never say no order existed. | `View or manage in DoorDash` and provider support link when supplied. Cart creation is not offered for the cancelled order. |
| `status_unknown` | `Order status could not be confirmed`; cart/order identifier when known and last successful provider fact. No success styling and no reviewed quote is labeled paid. | Secondary `Check DoorDash status` query button, `View in DoorDash` link when available, or retain the manual list. |

Provider events carry provider sequence/version or authoritative timestamps. A delayed older callback cannot downgrade a newer known state; a later authoritative post-confirmation cancellation may advance `order_confirmed` to `order_cancelled_after_confirmation`. Each accepted transition is announced once. Leaving Candidate X or clicking the handoff never counts as order confirmation.

## 8. Reload, interruption, and local storage

Candidate X persists:

- raw brief and parsed pantry/avoidance claims;
- settings and scope status;
- cook batches, recipe versions, portions, occasions, and allocations;
- ingredient contributions and pantry decisions;
- applied edits and Undo version;
- estimate and last-good quote snapshot/status/timestamp;
- unavailable/replacement decisions;
- cart/handoff identifiers, idempotency state, and review position.

### Reload

Same-browser reload restores user decisions immediately. All price, availability, product, and window facts restore as `stale` or `refreshing`, never `fresh`. Quote refresh runs without discarding the plan. Refresh success enters `fresh` or `changed`; failure preserves the plan/list, labels the quote stale, blocks cart creation, and provides `Try again` and `Use shopping list`.

### Retention and privacy

An unfinished draft is stored for seven days after its last edit or until `Forget this browser`. After `order_confirmed`, `order_cancelled_after_confirmation`, or `checkout_abandoned_no_order`, the detailed transaction remains available for 24 hours, then is removed. The interface states the retention period and provides `Start fresh` and `Forget this browser`.

`Start fresh` confirms that a new blank session will replace the active planning view; the prior planning snapshot remains available through the normal Undo policy until the next committed change or explicit dismissal. `Clear current pantry claims` changes only the current session’s claims and is reversible through Undo. `Forget this browser` confirms immediate deletion of every locally persisted Candidate X session/list and then opens a blank Brief; it creates no hidden snapshot, cannot be undone, and does not cancel or alter anything in DoorDash.

### Storage unavailable or corrupt

When local storage is unavailable, a persistent notice says `This plan will not survive a reload on this browser.` Current in-memory work continues. A corrupt or incompatible payload is quarantined and never partially activated. Actions are `Start fresh` and, when readable, `Download saved plan`.

### Multiple tabs

Every saved edit increments the revision. If another tab writes a newer revision, the current tab blocks quote/cart actions and shows `This plan changed in another tab` with:

- `Load the other tab’s version`;
- `Keep this as a new copy`.

Candidate X never silently merges or overwrites the two revisions.

### Cross-device

No cross-device transfer is offered. `Saved in this browser only` appears with resume messaging. Opening Candidate X on another device starts a new session unless the user manually downloads/uses a shopping list outside the planning transaction.

## 9. Empty, failure, and partial-success behavior

Every failure names the affected object, retains the last safe state, states whether cart creation is blocked, and exposes at least one specific next action.

When several notices coexist, visible priority is: safety/data-integrity issue, transactional blocker, warning, then information. Related line problems aggregate into one focusable summary with anchors rather than separate repeated banners. Storage-unavailable, stale-quote, multi-tab, above-ceiling, and unavailable-line messages remain in their owning records or the one summary; they do not become competing sticky layers.

| State | Display and actions | Retained | Cart creation |
| --- | --- | --- | --- |
| Blank brief/empty pantry | Generate with all missing items treated as `Need to buy`. | Settings and blank truth state. | Available only after fresh complete quote. |
| Ambiguous pantry identity | Original phrase, candidate matches, `Keep uncertain`, `Remove`. | Other claims and current plan. | Blocked only when material/safety-critical. |
| Generation timeout/network/malformed response | Name failure; `Try again`, `Adjust settings`, `Browse dinners`. | Brief, settings, last valid proposal. | Prior quote remains stale. |
| No viable proposal/no replacement match | Name binding constraint; recommend one relaxation; `Browse all`. | Brief and prior proposal. | Not available for incomplete plan. |
| Impossible allocation | Name batch and unallocated amount; offer supported yield/recipe/allocation. | Last valid week. | Blocked. |
| Leftover outside safety window | Name source batch/deadline; offer move, later cook, alternate dinner. | Last valid week. | Blocked. |
| Unsupported address/store/no window | Name serviceability problem; `Try address`, `Use shopping list`. | Complete plan and basket. | Blocked. |
| Partial SKU resolution/unavailable line | Name every line and show replacement/replan controls. | Resolved lines, plan, pantry decisions. | Blocked. |
| Quote timeout/offline | Show last quote as stale; `Try again`, `Use shopping list`. | Plan, basket, last quote. | Blocked. |
| Price/package/fee/window change | Old/new comparison and `Review changes`. | All user decisions. | Blocked pending renewed review. |
| Above ceiling | Exact overage; `Change plan`, `Raise ceiling to $X`. | Fresh quote and plan. | Blocked until explicit resolution. |
| Cart rejected | Named reason, retry/edit when applicable. | Fresh quote and plan. | No success implication. |
| Cart timeout/unknown | `Checking existing request`; reconcile by idempotency key. | Identifiers, quote, plan. | Retry disabled until known safe. |
| DoorDash login/redirect abandonment | `checkout_abandoned_no_order`; reopen checkout, check provider status, or keep list. | Same session/cart. | No order-confirmed state. |
| Provider cancellation after confirmation | `order_cancelled_after_confirmation`; show provider cancellation facts and manage/support link. | Confirmed-order identifiers and provider facts. | No cart recreation for that order. |
| Provider return unknown | `status_unknown`; no success styling, paid claim, or inferred order. | Last authoritative provider/session state. | Blocked pending provider reconciliation. |
| Persistence unavailable/corrupt | Warning plus start/export actions. | In-memory or quarantined payload as available. | Restored stale data cannot confirm. |
| Clear current pantry claims | Name claim count, confirm, then provide persistent Undo. | Week and recoverable claim snapshot. | Existing quote becomes stale. |
| Start fresh | Confirm new blank session; preserve one recoverable prior snapshot under the Undo policy. | Prior plan until next commit/dismissal. | N/A. |
| Forget this browser | Warn that all local Candidate X data is deleted immediately and cannot be recovered. | No hidden snapshot or Undo. | N/A. |

## 10. Responsive and accessibility behavior

### Reflow

- The entire core task uses one reading direction at 320 CSS px and at 1280×800 and 1440×900 displays with 200% browser zoom.
- No core action, field, order line, dialog, or navigation requires horizontal scrolling.
- Mode navigation stays in document flow. It wraps into a two-column list when four text links do not fit on one line; it never becomes a horizontally scrolling strip or icon-only overflow menu.
- The canonical structure is a labeled record list. A wide table is an enhancement only when every field fits; reflow never changes accessible order or omits data.
- Essential recipe names, pantry reasons, ingredient identity, deltas, errors, and status are not truncated or available only on hover.
- A wide layout has one dominant main column and at most one contextual summary/detail rail. The rail appears only when the available content width can retain at least 640 CSS px for main content, 300 CSS px for the rail, and the layout gap; otherwise the same content returns to source order.
- At 320–1023 CSS px and any 200%-zoom layout that cannot satisfy those intrinsic widths, the interface uses the same one-column DOM/reading order. The transaction summary is the disclosure below navigation.

### Shell, sticky, overlay, and virtual-keyboard contract

- There is at most one top shell containing brand/context and mode navigation. It starts in document flow and may become sticky only when doing so leaves at least 320 CSS px of unobscured main-content height. Otherwise it stays in flow.
- There is at most one contextual bottom action region. Its one interactive action remains after the complete review content in DOM order. When visually sticky, the page reserves padding equal to its measured height plus the safe-area inset.
- The bottom region yields to any modal/task sheet and becomes in-flow whenever a text field or virtual keyboard is active, effective viewport height is below 600 CSS px, or retained top/bottom regions would leave less than 320 CSS px of main content. Closing the keyboard does not move focus or reset scroll.
- Blocking notices remain in main flow and are linked from the one error/attention summary. They never add a third sticky layer.
- Content, shell, and overlay use distinct stacking layers in that order. Popovers, sheets, and dialogs render in the document top layer or one overlay root outside clipped/scrolling ancestors and check every viewport edge plus safe-area inset.
- A long detail/edit surface at narrow width, constrained height, or 200% zoom becomes a full-viewport, single-scroll sheet. Sheet actions stay reachable in that scroll context and do not cover the last field.
- Focus targets and in-page anchors have scroll margin equal to the retained top obstruction plus 16 CSS px. Focused controls/options are scrolled fully into view above any retained bottom obstruction.
- Nested dialogs, a popover inside a clipped record, two independent sheet scroll regions, and tooltip-only essential content are prohibited.

### Keyboard and focus

- Every action is keyboard-operable.
- Searchable pickers expose name, expanded state, controlled option list, active option, selected value, and error state. Keys include open, Arrow Up/Down, Home/End, Enter, Escape, and Tab exit. Selection and Escape return focus to a stable trigger/editor.
- User-initiated mode navigation moves focus to the new `h1`. Opening and closing a modal/task sheet follows its trigger/return contract. Submitting an invalid form moves focus to the focusable error summary. Background generation, recalculation, quote expiry/refresh, replacement resolution, persistence, and provider reconciliation never steal focus.
- Dialogs and task sheets define initial focus, Tab containment when modal, Escape/close behavior, and deterministic focus return. Routable nonmodal details use normal browser-history focus behavior defined under navigation.
- Applying an edit normally retains focus on the initiating/resulting control. If that target disappears after remove, swap, clear, Undo, or provider reconciliation, focus uses this order: resulting replacement record/action; nearest preceding peer; owning group heading; page `h1`.
- Undo returns focus to the restored object when it exists, otherwise the same fallback order applies.
- Visible focus is high contrast, non-clipped, and never removed.

### Semantics and status

- The interface uses landmarks, headings, forms, lists, and structured order-line records.
- Labels include item context, such as `Amount of brown rice` and `Remove spinach claim`.
- Current, pressed, expanded, invalid, busy, stale, unavailable, replaced, and selected states are programmatic and not conveyed only by color, position, animation, or truncation.
- Candidate X has one atomic `aria-live="polite"` status queue for aggregate progress/success and one assertive alert channel used only when a newly blocking error appears. Messages use a transition/revision key, replace obsolete messages, and deduplicate identical events.
- Each committed edit, quote completion/change, retry result, Undo, restored session, and provider return is announced once. Keystrokes, countdowns, every row update, quote-expiry ticks, and intermediate calculations stay silent.
- A blocking error is visible at its field/object, linked from one focusable error summary, and announced once in the assertive channel. Existing blockers are not reannounced on every render.
- When overlapping events occur, the visible/announcement priority is safety or data integrity, transactional blocker, warning, then information. Background success never interrupts or overwrites a newly blocking alert.

### Visual and input requirements

- Every interactive target—including disclosure, remove, fee-detail, menu, close, and icon controls—provides at least a 44×44 CSS-pixel hit area or equivalent nonoverlapping target spacing.
- Normal text contrast is at least 4.5:1; meaningful focus and non-text indicators meet applicable 3:1 contrast.
- Text resizing does not remove controls or essential labels.
- Reduced-motion mode removes nonessential spatial movement; all state changes remain understandable without animation.
- Screen-reader reading order matches visual/keyboard order.

### Formatting and images

- Currency uses the quote currency and user locale, normally with two minor-unit digits. Comparison columns may use tabular numerals; prose and labels do not require them.
- Quote, provider, and pantry dates use an unambiguous absolute form such as `Aug 2, 2026, 6:15 PM PDT`, always including timezone when timing affects price, freshness, or delivery. Relative wording may accompany but never replace the absolute value.
- Quantities use stable, compatible unit labels and enough precision to reconcile coverage without raw floating-point output. Long recipe/product names and large prices wrap; essential text is not ellipsized.
- Recipe images use a reserved 4:3 box with bounded size, lazy loading, and a nonshifting failure placeholder. At narrow width or 200% zoom they may be omitted before any essential text/action is removed. Use empty alternative text when the adjacent recipe heading communicates the same identity; use meaningful alternative text only when the image conveys distinct decision information.

## 11. Evaluation walkthroughs

### Default task

1. Start clean with no active pantry.
2. Enter `rice, eggs, some spinach; not sure how much` or leave the optional field blank.
3. Leave the displayed defaults unchanged and build the week.
4. Verify five occasions, three cook batches, two linked leftovers, supported portions, storage/reheat guidance, and an estimate range within the specified time/decision cap.
5. Open recipe details and verify complete ingredients/instructions before Basket review.

### Edit task

1. Swap exactly one cook batch and inspect all linked occasions affected.
2. Undo.
3. Change one dinner occasion only and inspect the added cook/prepared consequence and surplus disposition.
4. Edit one batch’s portions/leftover allocation and verify unrelated batches/occasions remain unchanged.
5. Reject a one-use ingredient and choose keep, approved alternative, or batch swap after reviewing package and delivered-estimate effects.

### Pantry task

1. Leave one amount uncertain and verify it stays in the order.
2. Confirm a partial amount and inspect the package/fee delta.
3. Undo.
4. Clear current claims, cancel, then confirm and Undo.

### Quote and price task

1. Enter supported serviceability context and request a quote.
2. Inspect store, timestamp/expiry/timezone, every named line/package/price, all delivered charges, and earliest window.
3. Exercise totals below $70, between $70 and $90, and above $90.
4. Raise the ceiling separately or change the plan.
5. Change a package price, fee, and window after review; verify old/new display and renewed review requirement.

### Replacement task

1. Make one line unavailable.
2. Exercise an automatic in-bound replacement and Undo.
3. Exercise an out-of-bound replacement; verify it remains unapproved.
4. Reject it and choose package, recipe, removal/replan, or manual-list recovery.
5. Verify unaffected meals and lines remain unchanged and cart creation stays blocked until coverage is complete.

### Reload and handoff task

1. Reload after one swap, one allocation edit, one pantry decision, and a fresh quote.
2. Verify user decisions restore while price/availability/window are stale or refreshing.
3. Fail refresh; verify the plan/list remain and cart creation is blocked.
4. Refresh successfully; review any changes.
5. Create the cart, leave for DoorDash, abandon checkout or complete it, and return.
6. Exercise `cart_created_no_order`, `checkout_abandoned_no_order`, `order_confirmed`, `order_cancelled_after_confirmation`, and `status_unknown`, including a delayed older callback and a later authoritative cancellation.
7. Verify the same session, one mutually exclusive heading/action set, correct paid-versus-reviewed terminology, and no duplicate effect after repeated activation.

### Error and unsupported task

1. Inject ambiguous input, no viable proposal, generation timeout, malformed response, impossible allocation, expired leftover, unsupported address, no window, partial quote, offline quote, cart timeout, unknown provider state, unavailable storage, corrupt draft, and multi-tab conflict.
2. Verify each state names the affected object, retains the last safe version, gives a specific action, and blocks cart creation when required.
3. Enter a hard allergy, more than four diners, and a mild/spicy branch. Verify each boundary appears before a misleading proposal/order state and leaves the brief available.

### Mobile, zoom, keyboard, and screen-reader task

Complete the default, edit, pantry, quote, replacement, reload, and error tasks at 320/375 CSS px and at 1280×800 and 1440×900 with 200% zoom. Repeat the full core with keyboard only and with a screen reader. Open all four mode links before prerequisites exist; exercise browser Back/Forward, the narrow transaction summary, long recipe/product names, 20 quote lines, every secondary-surface type, the virtual keyboard, and overlapping notices. No required horizontal scroll, clipped popup/control/focus, pointer-only action, color-only status, duplicate accessible content/action, hidden edit path, competing scroll owner, covered field, or lost focus is permitted.

## Completion states

Candidate X may call the planning portion complete only when every requested dinner occasion is assigned and every produced portion is allocated or explicitly identified.

Candidate X may call the basket review complete only when every purchase requirement is confirmed at home or mapped to sufficient available package quantity, with no unresolved or unapproved line.

Candidate X may call the quote current only when every material line, charge, total, and delivery window is known for the displayed store and unexpired revision.

Candidate X may call a DoorDash cart created only after the provider confirms cart creation for the reviewed quote revision.

Candidate X may call an order confirmed only after DoorDash returns authoritative confirmation. A proposal, estimate, partial quote, simulation, cart creation attempt, handoff click, redirect, timeout, or unknown provider state is never presented as an order.
