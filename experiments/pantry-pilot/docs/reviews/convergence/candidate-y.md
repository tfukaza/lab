# Candidate Y

## Product contract

Candidate Y turns one rough dinner statement into a complete editable dinner plan, identifies groceries not confirmed at home, obtains a current DoorDash quote for missing items, resolves availability, and creates a reviewable DoorDash cart. It does not place or imply an order before explicit confirmation in DoorDash.

The default task is:

- five dinners labeled Monday through Friday;
- one person eating each dinner;
- three cooks and two linked leftover dinners;
- about 30 active minutes per cook;
- $70 delivered target;
- $90 delivered maximum;
- earliest practical delivery window.

One `Build my week` activation for the default task produces a complete, editable, internally coherent plan no later than 60 seconds. A versioned curated baseline supplies the result when slower improvement is unavailable. A timeout, retry screen, partial schedule, loading state, or browse choice does not satisfy this promise.

Every custom request accepted as supported also has an eligible complete curated baseline before generation begins. If no baseline satisfies launch scope, verified yields, hard constraints, and estimate eligibility, Candidate Y keeps the task statement and shows a boundary or nonviable constraint instead of accepting the request or presenting a partial recommendation.

A meaningful pre-proposal decision is a committed choice that changes the requested plan. Navigation, reading, leaving displayed defaults unchanged, reviewing an accurately parsed summary, and opening detail are not decisions. The default plan requires no more than four meaningful pre-proposal decisions.

## Supported scope

| Area | Supported behavior | Boundary behavior |
| --- | --- | --- |
| Dinners and people | One to seven dinner occasions, one to four people, and up to four cooks. | Larger values stop before generation and remain in the task statement. |
| Meal types | Dinner planning. An extra produced portion may be explicitly saved `for later—unplanned`. | Lunch, breakfast, snacks, and mixed meal schedules are not modeled, recommended, or quoted. |
| Dinner labels | Monday–Friday default or neutral `Dinner 1…n`. | No calendar sync, reminders, or adherence tracking. |
| Feeds and leftovers | Per-cook people fed at dinner, linked leftover dinners, and explicit saved-later portions. | Unsupported recipe yields are never rounded or silently replaced. |
| Preparation | One verified preparation path per cook. Plain `not spicy` can be a hard heat constraint. | Mild/spicy branches, split finishes, and member-specific preparation are not modeled. |
| Allergies and clinical diets | Raw ingredient and avoidance wording remains visible. | Allergy-safe or clinical planning is unsupported. A confirmed safety requirement stops recommendation and ordering. |
| Pantry | Rough current-session claims, uncertainty, optional exact amounts, optional `Use soon` or absolute date, and explicit review of a dated remembered list. | No inferred ownership, automatic expiry surveillance, receipt/barcode import, or persistent kitchen ledger. |
| Storage | Known storage method and safe-use facts plus optional `Compact cold storage`. | No exact refrigerator/freezer capacity model and no promise that a remainder will be used later. |
| Persistence | Same-browser reload, tab handling, and return from DoorDash. | No live laptop-to-phone or other cross-device continuation. |
| Fulfillment | One supported merchant/service area per quote, resolved cart, DoorDash handoff, and returned provider status. | No multi-store comparison, in-product payment, or inferred order confirmation. |

An unsupported request is identified before a recipe, price, product, safety, or fulfillment claim is produced. Supported work remains available unless explicitly discarded.

## Core records and invariants

### Planning session

The session stores an ID, schema version, revision, created/updated time, lifecycle, active mode, raw task statement, parsed task summary, constraints, and support state. Every plan, quote, and fulfillment action references one exact revision.

### Task summary

The parsed summary stores:

- dinner count and labels;
- people fed at each dinner;
- cook count;
- linked leftover dinners and saved-later portions;
- active/total time preferences;
- delivered target and hard maximum;
- equipment and heat constraints;
- delivery priority;
- optional compact-storage constraint;
- confidence and confirmation state for each parsed value.

The raw statement is never discarded. A low-confidence hard constraint remains visible and cannot silently become a committed fact.

### Pantry claim

Each pantry phrase retains original text, canonical match or candidates, amount/range/unit when known, `confirmed`, `uncertain`, `absent`, `remembered-unconfirmed`, or `not used` status, origin, and confirmation time.

Freshness is one of:

- none;
- `Use soon`, explicitly marked as the user's priority rather than a factual date;
- a user-confirmed absolute use-by date.

Only confirmed amounts reduce an order requirement. Uncertain and remembered-unconfirmed amounts remain visible and stay in the order until resolved. An inferred or unconfirmed freshness value never becomes a factual recommendation reason.

### Cook and dinner

Each cook stores recipe/version, requested people fed, linked leftover dinners, saved-later portions, supported produced portions, active/total time, difficulty, critical equipment, verified heat outcome, ingredients, instructions, storage/reheat guidance, safe-use bound, and variety signature.

For every cook:

`produced portions = portions fed at its cook dinner + linked leftover-dinner portions + saved-later portions + visibly unresolved surplus`.

Every dinner has a stable ID, label/order, `cook`, `leftover`, or `prepared` type, people fed, and a cook reference when applicable. Every linked leftover has exactly one source cook and falls inside its displayed safe-use bound. A saved-later portion is labeled `unplanned`; it is not represented as lunch or another scheduled meal.

### Variety and storage checks

Every recipe has a verified variety signature containing primary base, dish format, dominant flavor family, and cooking method. For a recommendation with three or more cooks, each pair differs on at least two signature dimensions.

When `Compact cold storage` is active:

- at most one scheduled prepared-food remainder per person may exist at a time;
- no unassigned material chilled/frozen package remainder is allowed;
- unknown material volume is labeled unknown and cannot be called fitting.

A failed active variety or storage check prevents the plan from being called complete or Basket-ready.

### Basket requirement and line

Each missing ingredient retains its per-cook contributions, confirmed pantry deduction, remaining need, selected store product/SKU, package size/count, quantity coverage, availability, replacement state, current price, storage requirement, and material remainder. Aggregated need remains traceable to every contributing cook.

### Quote and fulfillment

A quote references one plan revision and stores merchant, service area, timestamps, expiry, timezone, line versions, all charges, delivered total, earliest window, and state. A fulfillment attempt stores the quote revision, idempotency key, provider cart/order identifiers, timestamps, status, and provider sequence/version.

The following always block cart creation:

- a stale, incomplete, or changed-but-unreviewed quote;
- an unresolved or unavailable required line;
- insufficient quantity coverage;
- an unapproved replacement;
- an unknown material charge or delivery window;
- a delivered total above the active maximum;
- a plan or Basket revision newer than the quote.

### Change set

Every edit stores its base revision, proposed changes, affected records, dinner/price/storage/variety effects, status, and inverse. Apply is atomic. Undo restores the exact previous revision and focus context.

## Navigation and information structure

One planning transaction has four directly reachable modes:

1. `Brief` at `/plan/brief`;
2. `Week` at `/plan/week`;
3. `Basket` at `/plan/basket`;
4. `DoorDash review` at `/plan/doordash`.

The modes are navigation links in one labeled `nav`, not tabs, stepper buttons, or a select. Exactly one has `aria-current="page"`. All four remain operable. Each mode has one `main`, one `h1`, and at most one primary button.

User navigation creates normal history and focuses the destination `h1`. Back/Forward restores mode, scroll, and last focused record/action against the current committed revision; it never rolls back decisions. Undo is the only revision rollback. A provider return opens or replaces the current DoorDash-review history entry, focuses its state heading, and cannot form a redirect or focus loop.

### Prerequisite states

Expected not-yet-started states use neutral information styling:

| Mode before prerequisite | Heading and retained context | Only emphasized next action |
| --- | --- | --- |
| Week before an accepted task | `No week built yet`; show task/default summary. | `Go to Brief` navigation link. |
| Basket before a complete eligible week | `Complete the week before reviewing groceries`; show plan status. | `Go to Week` when a recoverable proposal exists, otherwise `Go to Brief`, as a navigation link. |
| DoorDash review before Basket readiness | `DoorDash review is not ready`; name the earliest missing requirement. | Exactly one navigation link: `Go to Brief`, `Go to Week`, or `Review basket`. |

No prerequisite state exposes `Check DoorDash` or submits serviceability, quote, cart, or fulfillment work.

### Transaction summary

One transaction-summary instance contains dinner coverage, cook count, feeds/leftovers, pantry uncertainty, variety/storage state, estimate/quote state, delivered amount/range, maximum state, and a link to the next-action location. It never contains a duplicate mutating/submit control.

At wide widths it may occupy one contextual rail when the main column remains usable. At narrower widths and 200% zoom the same content becomes one collapsed disclosure below navigation. Reflow moves one semantic instance; it does not create wide and narrow copies.

### Component and action taxonomy

Links navigate. Buttons submit, mutate, apply, retry, confirm, cancel, or query status.

| Primitive | Contract |
| --- | --- |
| Navigation link | Changes URL/mode/history; never submits a form. |
| Action button | Submits or mutates. Each active surface has at most one primary button. |
| Danger button | Broad irreversible deletion only. Cancel is never danger-styled. |
| Field | Contextual label, optional/help text, control, unit/format, inline error, and summary anchor. |
| Choice | Native radio/select for short sets; combobox only when search materially helps. |
| Record | Heading, essential summary, static status badge, metadata disclosure, and consistent action area. |
| Chip | One compact selection/filter/removal purpose; never a multi-field pantry or order record. |
| Badge | Static noninteractive status with a non-color cue. |
| Notice | Inline status, focusable summary, polite status, assertive new blocker, or persistent Undo according to the feedback policy. |

Menus contain secondary commands only and never hide the sole recovery or primary action. Icon-only controls have contextual names and full hit areas. Every control defines focus-visible, selected/pressed, disabled/busy/invalid, loading, success, warning, and danger states with non-color cues.

### Detail and edit surface taxonomy

| Content/task | Surface |
| --- | --- |
| Short read-only facts, task parsing, variety/storage status, contribution and fee metadata, cost audit | Inline disclosure in the owning record. |
| Full recipe | Routable nonmodal subview with one heading/history/scroll owner and deterministic return. |
| Settings, swaps, dinner-only change, portions, ingredient rejection, pantry amount/freshness, package choice, replacement approval | One task sheet; full viewport at narrow width, constrained height, or 200% zoom. |
| Changed quote | Active in-page DoorDash stage with summary anchors and expanded changed lines. |
| Short single-selection set | Top-layer collision-aware popover. |
| Short destructive decision | Modal confirmation with explicit consequence. |
| Unsupported task | In-flow focusable Brief summary with raw constraint records, Edit, and manual export. |

Every task surface has one heading, one scroll owner, reachable end actions, initial focus, close/back, and deterministic return focus. Impact preview is the final section of the same sheet. Dirty Close/Escape/Back reveals an inline discard guard in that sheet. No nested modal, long-form popover, clipped control, or required tooltip-only information is permitted.

## 1. Brief behavior

### Blank default

The Brief contains:

- optional text field `What should this dinner plan do?`;
- helper text `Optional. Describe dinners, people, leftovers, maximum price, heat, equipment, or food you have. Leave blank for the five-dinner default.`;
- default summary `5 dinners · feeds 1 · cook 3 times · 2 leftover dinners · about 30 active minutes · aim for $70 delivered · $90 maximum`;
- `Saved in this browser only`;
- one primary button `Build my week`.

A blank field is valid and confirms no pantry ingredient at home.

### Natural task statement

Input may combine task and pantry language:

`one dinner for two tonight, no more than $40 delivered, not spicy; chicken, a bell pepper, some rice`

The parser shows an editable summary:

`1 dinner · feeds 2 · cook once · no leftovers · $40 maximum · not spicy · 3 pantry items uncertain`.

Another supported statement is:

`two dinners for one; make two servings each and save one after each dinner for later; about $35, never over $45`.

Its summary is:

`2 dinners · each feeds 1 · cook twice · each saves 1 for later—unplanned · aim for $35 · $45 maximum`.

An accurate summary requires no separate confirmation. `Adjust details` opens one sheet using `dinners`, `people eating`, `times cooking`, `feeds`, `leftovers`, `saved for later`, `time`, `target`, `maximum`, `equipment`, `heat`, and `storage`. Internal record terms do not appear as required setup labels.

Only a possible safety statement or materially ambiguous hard constraint can interrupt Build. Other uncertain interpretations remain collapsed behind a count and `Review interpreted items` disclosure.

### Rough pantry truth

Input such as `rice, eggs, some spinach; not sure how much` produces records preserving the exact words and uncertain amounts. No amount, unit, ownership, or freshness is invented. Unknown identities show candidate matches. Leaving the field blank never means an item is owned.

New plans do not activate remembered data automatically. `Review list last confirmed [absolute date]` imports rows as `remembered-unconfirmed`. Only explicitly confirmed rows affect the plan or Basket.

### Freshness

An optional pantry-claim sheet offers:

- `No freshness priority`;
- `Use soon`;
- `Use by [absolute date]`.

`Use soon` is displayed as `You asked to use this soon`; it is not converted to an expiry fact. An absolute date is labeled user-confirmed and can be edited or removed. If it influences recipe selection, the cook fit text says `Uses spinach you marked use soon` or `Uses spinach by Aug 6, 2026`. Correction, removal, Clear, Undo, and reload stop using an obsolete date.

### Aggregated unsupported boundary

Before generation, Candidate Y evaluates all supplied constraints together. Unsupported examples include:

- more than four people;
- lunch or mixed meal types;
- confirmed allergy/medical safety planning;
- mild/spicy or other split preparation;
- required live cross-device continuation.

One focusable summary names every blocker together and quotes each raw phrase. It shows all understood dinner, people, feeds, leftover, time, budget, equipment, heat, pantry, and storage facts. Actions are `Edit task` and `Download manual planning notes`.

The UTF-8 text export contains:

- original statement unchanged;
- parsed structured facts and uncertainty;
- every unsupported constraint;
- generated date and schema version;
- `Manual planning notes—not a Candidate Y recommendation`;
- `Recipes, allergy safety, products, prices, availability, and DoorDash service were not checked.`

It contains no generated recipe, recommendation, ingredient-safety conclusion, package/SKU, estimate, quote, cart, order, or provider state. It cannot be imported as a live plan and does not provide cross-device sync.

### Feasibility preflight

Candidate Y evaluates a bundled, versioned curated recipe/estimate library before accepting generation. An eligible complete set must satisfy:

- launch scope;
- every dinner assignment and feeds/leftover intent;
- verified yields and instructions;
- hard active-time, equipment, and heat constraints;
- food-safety bounds;
- variety check when three or more cooks are requested;
- compact-storage check when active;
- estimate eligibility.

For estimate range `[low, high]` and active maximum `M`:

- if `low > M`, the set is ineligible;
- if `low ≤ M < high`, the set may be shown only as `May exceed your maximum`, with range and maximum adjacent;
- if `high ≤ M`, it is `Estimated within maximum`.

If no complete set is eligible, Candidate Y does not accept generation. It shows `No dinner plan fits this maximum yet`, the lowest known complete estimate range, the binding constraint, and one recommended coherent adjustment. The user may edit the plan or explicitly change the maximum; no partial set is called complete.

## 2. Generation and Week behavior

### Deterministic baseline

After Build passes preflight:

- the submitted task remains visible read-only;
- one complete eligible curated baseline is reserved immediately;
- slower ranking or refinement may run in parallel;
- a replacement may commit only when it is another complete eligible set for the same revision;
- the Week region is busy only until the first complete result is visible;
- repeat activation cannot create another request.

The complete baseline is visible no later than 60 seconds. If improvement times out, fails, or returns malformed data, the baseline remains current and the status says `Your complete plan is ready; further refinement could not finish.` Actions may retry improvement or continue. A late response cannot overwrite a newer revision.

### Default complete week

The chronological dinner list is the sole primary Week structure:

| Dinner | Plain summary | Verified allocation |
| --- | --- | --- |
| Monday | Cook A · feeds 1 · saves 1 for Tuesday | Produce 2; assign 1 Monday, 1 Tuesday. |
| Tuesday | Leftovers from Monday · feeds 1 · no remainder | Use the linked saved portion inside its safe-use bound. |
| Wednesday | Cook B · feeds 1 · saves 1 for Thursday | Produce 2; assign 1 Wednesday, 1 Thursday. |
| Thursday | Leftovers from Wednesday · feeds 1 · no remainder | Use the linked saved portion inside its safe-use bound. |
| Friday | Cook C · feeds 1 · no leftovers | Produce and assign the verified displayed quantity with no silent surplus. |

Every dinner appears once. A cook dinner owns the one interactive record for its cook and the only cook-wide actions. A leftover contains its source reference, safe-use deadline, `Feeds N`, and `Change this dinner only`. It does not repeat cook-wide actions. Visual, DOM, keyboard, and screen-reader order are chronological.

### Essential cook facts

Every recommended cook and every alternative shows before detail opens:

- recipe name;
- `Feeds N at this dinner`;
- `Saves N for [linked dinner/later]` or `No leftovers`;
- `Easy`, `Moderate`, or `Advanced` difficulty;
- critical equipment;
- verified heat outcome: `Not spicy`, `Mild`, `Spicy`, or a specific adjustable outcome compatible with the selected preparation;
- active/total time;
- estimate range and maximum status;
- one short fit statement;
- single instances of `Recipe details`, `Swap cook`, and `Edit feeds and leftovers`.

A hard `not spicy` constraint permits only a displayed preparation path verified as not spicy. Difficulty, equipment, and heat never appear for the first time after selection.

`Recipe details` opens a routable nonmodal view with supported yield, formal requested/produced/assigned quantities, complete raw ingredients, instructions for that yield, equipment, heat guidance, origin, storage/reheat, and supplied dinners.

### Variety check

For three or more cooks, every pair differs on at least two of primary base, dish format, dominant flavor family, and cooking method. Week displays one status such as `Variety check: 3 cooks differ across format, flavor, and method`.

`Review variety` discloses each signature and any repeated dimension. `Swap cook` places one materially different eligible option first. If the available set cannot pass inside the maximum and other hard constraints, no week is complete; the nonviable state names variety as the binding constraint and offers an explicit relaxation.

### Compact cold storage

When active, Week and Basket show one `Compact storage` status with anchors to each prepared or package remainder. A violation blocks Basket readiness. Recovery is one recommended lower-remainder package, supported yield, or cook swap plus other eligible alternatives. Unknown material volume remains `Unknown—cannot confirm compact fit`.

## 3. Week edits

Every edit follows:

`current version → impact preview → apply or cancel → Previous version—updating → atomic new version with Undo`.

The affected region has `aria-busy="true"`. Only version-dependent mutations are disabled with a reason; navigation, reading, safe Cancel, and recovery remain available. Old and pending values never appear as one version. Failure restores the previous version, focuses one error summary, and offers retry or Cancel.

### Swap a cook

Alternatives show feeds/leftovers, supported yield, difficulty, equipment, heat, time, estimate delta, variety signature/effect, storage effect, new/removed one-use ingredients, package reuse, and buy/use/remain facts.

The first option is labeled `Recommended` only when it best satisfies the committed hard constraints, active time, maximum, variety, package reuse, and storage burden. Applying changes that cook and all linked leftover dinners. Unrelated cooks/dinners remain unchanged except for listed shared-package or fee effects.

### Change one dinner only

`Change this dinner only` affects one dinner. If unlinking a leftover creates a free portion, the same sheet names it and puts the lowest-effort safe valid disposition first: assign to another compatible dinner, mark `Saved for later—unplanned` with storage facts, choose a verified smaller yield, or choose another dinner. No disposition is applied silently.

### Edit feeds and leftovers

The primary sheet uses plain rows:

- people fed at this dinner;
- linked leftover dinners;
- portions saved for later—unplanned;
- verified recipe makes;
- unresolved extra portions.

An audit disclosure shows requested, produced, assigned, and unallocated quantities. Unsupported yield offers nearest verified yield or another recipe; it never rounds silently. A leftover moved beyond its safe-use date is blocked with `Move dinner`, `Cook later`, or `Choose another dinner`.

### Reject a one-use ingredient

The sheet offers:

1. keep it, with buy/use/remain, price, and storage facts;
2. recipe-approved same-function alternative, when verified;
3. swap the affected cook.

Each choice shows affected dinners, instructions, package reuse, storage, estimate delta, and known remainder. No future use or waste reduction is claimed without an identified use or cash effect.

### Undo

Every applied task, meal, feeds/leftovers, pantry, freshness, package, and replacement change creates one keyboard-reachable Undo notice. It does not auto-expire and remains until the next committed change or explicit dismissal. On mode transition, the same instance relocates into the transaction summary. Undo restores the exact previous session revision, quote state, and focus context.

## 4. Basket, package choice, and cost audit

Basket uses this DOM/attention order:

1. one aggregated blocker/attention summary with record anchors;
2. missing count, catalog-estimate range, maximum, variety, and storage status;
3. one complete ingredient list grouped `Not sure—check before order`, `Need to buy`, `Confirmed at home`, `Not used in this plan`;
4. one emphasized `Go to DoorDash review` navigation link to `/plan/doordash` after all review content.

Basket never submits serviceability, quote, cart, or fulfillment work.

Every ingredient appears once. A collapsed record shows identity, pantry state, required/missing quantity, proposed purchased quantity/coverage, availability/replacement, estimate line price, material one-use/remainder, and cold-storage effect. Per-cook contributions and nonmaterial package detail may expand. Blocking, uncertain-material, replacement, changed, and compact-storage records start expanded. Disclosure controls never change acceptance.

### Material pantry question

An uncertain amount prompts exact review only when plausible answers change a package, recipe feasibility, maximum, or compact-storage result. The prompt states the consequence. Answers include `I have at least this much`, `I have less`, `I do not have it`, and `Keep it in the order`. Leaving it unresolved keeps the item in the order.

### Choose package

An available line shows `Choose package` only when at least two verified adequate store/SKU choices exist. The task sheet compares:

- product and SKU;
- package size/count and required/purchased quantity;
- coverage;
- line price;
- buy/use/remain;
- chilled/frozen remainder and compact-storage result;
- affected cooks;
- recipe/instruction effect;
- item, fee, and delivered-total delta;
- target and maximum state.

Inadequate or unverified options cannot apply. Apply changes only the selected line plus listed shared/package/fee effects, stales the quote, and provides Undo.

The same `Choose package` action is available from an eligible fresh or changed quote line. It begins from that displayed quote revision. Applying a package returns the line to resolution, stales the quote, clears acceptance, and keeps cart creation blocked until a new complete quote is reviewed.

### Cost audit

`Cost audit` is a read-only disclosure, not required for Basket readiness.

It displays:

- `Whole-plan delivered cash per intentional portion = displayed cash basis ÷ all dinner-assigned and saved-later portions`; for a catalog estimate it is a low/high per-portion range, and for a fresh quote it is one delivered value;
- `Per-cook attributed cash per produced portion = attributed cook cash ÷ that cook's produced portions`;
- the exact numerator, denominator, estimate/quote state, currency, and rounding.

For a purchase line with purchased quantity `B`, total required quantity `Q`, line cash basis `L`, and cook contribution `qᵢ`:

- consumed line cash is `L × min(Q ÷ B, 1)` when compatible verified quantities exist;
- cook item cash is `consumed line cash × qᵢ ÷ Q`;
- remaining `L − consumed line cash` is shown as unallocated package cash, not silently assigned to a cook.

Order-level delivery/service fees, tax, tip, promotions, and credits are allocated to cooks proportional to attributed item cash. If attributed item cash is zero, they are allocated proportional to intentional portions. The audit shows this convention and does not call attributed cash actual consumption or recoverable value.

For an estimate, the allocation is applied independently to low and high line/charge bounds and reconciles to both displayed estimate bounds. For a fresh quote, `sum of cook item cash + unallocated package cash + allocated charges = displayed delivered total` at display precision. A nonzero reconciliation delta is an error and blocks a current audit state.

## 5. DoorDash quote

### Serviceability

Once Basket is ready, `Go to DoorDash review` changes mode/history as a navigation link. The active DoorDash serviceability stage contains delivery-address/serviceability fields and one primary button `Check DoorDash`. That button submits the displayed serviceability context. It is never a navigation link and never appears before Basket readiness.

Candidate Y selects one supported merchant for complete coverage and earliest practical delivery. Unsupported address/store/no-window preserves plan and Basket and offers another supported address or manual shopping list.

### Quote lifecycle

Quote states are:

1. `resolving`;
2. `partial/unavailable` or `failed`;
3. `fresh`;
4. `stale` after plan/Basket edit or expiry;
5. `changed` after refreshed facts differ from reviewed facts;
6. `cart_created_no_order`;
7. provider checkout;
8. exactly one of `checkout_abandoned_no_order`, `order_confirmed`, `order_cancelled_after_confirmation`, or `status_unknown`.

DoorDash review is staged: serviceability, resolution, quote review, cart-created handoff, provider return. Only the active stage is expanded; completed stages become concise summaries.

The active quote review order is:

1. blocking/changed summary with anchors;
2. merchant, quote freshness/expiry/timezone, and earliest window;
3. delivered total, target, and maximum;
4. complete order-line list;
5. charge breakdown;
6. one cart action after review content.

A fresh quote shows every ingredient, selected product/SKU, package/count, needed/purchased quantity, coverage, availability, replacement, line price, item subtotal, promotions, credits, delivery fee, service fee, small-order fee, bag fee, tax, tip, other known charge, delivered total, and earliest window.

Unknown charges remain `unknown`, not zero, and prevent fresh/confirmable status. Collapsed lines retain ingredient, product, package/count, coverage, availability/replacement, and price. Affected lines begin expanded. Expand/Collapse never changes acceptance. The cart action has one interactive/accessibility-tree instance.

### Budget behavior

- Estimate or quote at/below target: `Within target`.
- Above target through maximum: show exact difference and allow review.
- Catalog-estimate range wholly above maximum: ineligible before recommendation.
- Estimate range overlapping maximum: `May exceed your maximum`; it is never called order-ready.
- Fresh quote above maximum: cart creation blocked; actions are `Change plan` or separate `Raise maximum to $X` naming the fresh total.

Any product, package, quantity coverage, availability, replacement, price, fee, delivered total, or window change clears acceptance and requires old/new review.

## 6. Availability and replacements

Each line is `available`, `unavailable`, `replacement applied`, `approval required`, `no substitute`, or `unresolved`.

Automatic replacement is allowed only when all hold:

- same canonical ingredient or curated recipe-approved same-function relation;
- raw ingredient identity known;
- no new avoidance and no preparation change;
- full quantity coverage;
- line increase no more than 10% and $2;
- delivered total remains within active maximum;
- active compact-storage constraint remains satisfied.

The applied replacement stays visibly flagged and undoable and shows original/replacement, size/count, coverage, line/total delta, affected cook, instruction, and storage effect. Anything else requires explicit approval. Rejection offers another verified package, `No substitute`, cook swap, dinner removal/replan, or manual list. Unaffected records remain stable.

An allergy/medical safety disclosure at any time moves the session to the unsupported boundary and blocks recommendation/cart creation. Candidate Y never asserts allergen equivalence.

## 7. Cart, handoff, and provider return

The final enabled Candidate Y action is `Create DoorDash cart—no purchase yet`. It is available only for the exact fresh quote revision and names merchant, delivered total, and earliest window. It uses one idempotency key tied to session/quote revision.

Success shows `DoorDash cart created—no order placed`, cart ID, reviewed amount/window, and `Continue to DoorDash`. DoorDash remains authoritative for slot, payment, and order confirmation.

If cart creation is rejected, timed out, or unknown, Candidate Y checks the existing idempotency key/provider status before retry. Repeat activation cannot create a duplicate cart or order effect.

DoorDash review exposes exactly one fulfillment state:

| State | Heading and facts | Actions |
| --- | --- | --- |
| `cart_created_no_order` | `DoorDash cart created—no order placed`; cart ID, reviewed amount/window, last check. | `Continue to DoorDash` link, secondary `Check status` query button, or plan navigation. |
| `checkout_abandoned_no_order` | `Checkout not completed—no order confirmation received`; cart ID, last check. | Reopen checkout link, secondary status query, or keep list. Never call it cancellation. |
| `order_confirmed` | `Order confirmed`; order ID, provider-confirmed paid/order amount, accepted window/current status, confirmation time. | `View or manage in DoorDash`; no Candidate Y cart-creation control. |
| `order_cancelled_after_confirmation` | `Order cancelled after confirmation`; order ID, cancellation/refund/status facts. | DoorDash management/support only; never claim no order existed. |
| `status_unknown` | `Order status could not be confirmed`; known identifier and last authoritative fact; no success or paid claim. | Secondary provider status query, provider link when available, or manual list. |

Provider sequence/version or authoritative timestamps prevent an older callback from downgrading newer state. A later authoritative cancellation may advance a confirmed order. Leaving or returning never counts as confirmation.

## 8. Reload, retention, and privacy

Candidate Y persists locally:

- raw statement and parsed summary;
- constraints and boundary status;
- pantry identity, uncertainty, amount, freshness, and confirmation;
- cooks, recipes, feeds, linked leftovers, saved-later portions, and variety/storage state;
- Basket contributions, package choices, and edits;
- estimate and last-good quote snapshot/status/timestamp;
- replacement decisions;
- cart/handoff identifiers, idempotency, provider state, and review position;
- single Undo version.

Reload restores user decisions immediately. Price, product, availability, and window return `stale` or `refreshing`, never `fresh`. Refresh failure preserves the plan/list, blocks cart creation, and offers retry or manual list.

`Saved in this browser only` appears before Build and with resume status. Another device starts a new session and never claims restore. Manual planning notes are a portable text artifact only; they are not sync or import.

Every edit increments revision. A newer other-tab revision blocks confirmation and offers `Load the other tab's version` or `Keep this as a new copy`; no silent merge/overwrite.

An unfinished draft remains seven days after last edit or until `Forget this browser`. Detailed confirmed/cancelled/abandoned transactions remain 24 hours, then are removed.

- `Clear current pantry claims` affects only current claims and has Undo.
- `Start fresh` replaces the active view and may retain one healthy-session snapshot under the same Undo lifetime.
- `Forget this browser` immediately deletes all local Candidate Y data, creates no hidden snapshot, has no Undo, and does not alter DoorDash.

Unavailable storage produces a persistent warning before relying on reload. Corrupt/incompatible data is quarantined, never partially activated, with Start and export when readable.

## 9. Empty, failure, and partial-success behavior

Every failure names the object/constraint, retains the last safe state, says whether Basket/cart is blocked, and exposes a specific next action. Notice priority is safety/data integrity, transactional blocker, warning, then information. Related problems aggregate into one focusable summary with record anchors rather than duplicate banners.

| State | Display/recovery | Preserved | Gate |
| --- | --- | --- | --- |
| Blank Brief | Build verified default; no pantry ownership. | Defaults and blank truth. | Eligible baseline required. |
| Unsupported combined task | One summary of all raw/parsed blockers; Edit or manual notes. | Full task statement. | No plan/quote/cart. |
| No set within maximum | Lowest known complete range, binding constraint, one coherent adjustment. | Raw/parsed task. | No recommendation/Basket. |
| Improvement timeout/failure | Keep complete baseline; retry improvement or continue. | Complete current plan. | Baseline remains valid. |
| Missing verified yield/fit | Recipe ineligible; choose verified candidate. | Other candidates/task. | No partial completion. |
| Impossible feed/leftover/safety allocation | Name cook/dinner and safe alternatives. | Last valid week. | Basket blocked. |
| Variety failure | Name overlapping dimensions and distinct eligible swap. | Unaffected cooks. | Basket blocked. |
| Compact-storage failure | Name every material cold remainder and lower-remainder choice. | Week and Basket facts. | Basket blocked. |
| Freshness edit failure | Keep prior current fact and focus error. | Previous claim/reason. | Continue or retry. |
| Package choice failure | Keep previous package; retry/another/Cancel. | Plan, line, old quote. | Quote remains stale. |
| Unsupported address/no window | Name issue; another address or list. | Complete plan/Basket. | Cart blocked. |
| Partial/unavailable quote line | Name each line and recovery. | Resolved lines and plan. | Cart blocked. |
| Quote timeout/offline | Last quote stale; retry or list. | Plan, Basket, last quote. | Cart blocked. |
| Price/package/fee/window change | Old/new review with anchors. | All decisions. | Renew acceptance. |
| Above fresh maximum | Exact overage; Change plan or Raise maximum. | Fresh quote and plan. | Cart blocked. |
| Cart timeout/unknown | Check idempotency status before retry. | IDs, quote, plan. | Never imply success. |
| Checkout abandoned | Accurate no-confirmation state and reopen/status/list. | Session/cart. | No order claim. |
| Provider cancellation | Post-confirmation cancellation facts and provider management. | Authoritative order facts. | No cart recreation for order. |
| Provider unknown | No success/paid claim; status/provider recovery. | Last authoritative state. | Reconciliation required. |
| Persistence unavailable/corrupt | Warning, quarantine, start/export. | In-memory/readable data. | Stale restore cannot confirm. |

## 10. Responsive and accessibility behavior

### Reflow and shell

- Core tasks use one reading direction at 320/375 CSS px and at 1280×800/1440×900 with 200% zoom.
- No required field, record, audit, menu, sheet, dialog, or navigation requires horizontal scroll.
- Navigation stays in flow and wraps to two columns when needed; no horizontal strip or icon-only overflow.
- Canonical content is a labeled record list. A table is an enhancement only when every field fits.
- A contextual rail appears only when main retains 640 CSS px, rail 300 CSS px, and gap; otherwise content returns to source order.
- There is at most one top shell and one contextual bottom region. Top stickiness requires 320 CSS px unobscured height.
- A sticky bottom region reserves measured padding/safe-area inset and becomes in-flow with a field/virtual keyboard, below 600 CSS px effective height, or below 320 CSS px remaining content.
- Blocking notices remain in main flow. Content, shell, and overlay have distinct stacking layers.
- Long sheets at narrow/constrained/200% zoom are full-viewport with one scroll owner and reachable final actions.
- Focus/anchors use retained-top-obstruction plus 16 CSS px scroll margin. Closing the keyboard does not lose focus or reset context.

### Keyboard and focus

- Every action works by keyboard.
- User navigation focuses the new `h1`; invalid submission focuses one error summary; background work never moves focus.
- Missing-target fallback is resulting record/action, nearest preceding peer, group heading, then page `h1`.
- Dialogs/sheets define initial focus, containment when modal, Escape/dirty-close, and deterministic return.
- Searchable pickers support open, Arrow Up/Down, Home/End, non-first selection, Enter, Escape, Tab exit, no-results, and stable return.

Menus support:

- Enter, Space, or Arrow Down opens and focuses first enabled item;
- Arrow Up opens and focuses last enabled item;
- Arrow Up/Down moves to the previous/next enabled item and wraps at the first/last item;
- Home/End moves first/last;
- supported character search moves to the next matching label and cycles through matches;
- Enter/Space invokes and closes; focus moves to the resulting record/action when one exists, otherwise to the trigger or shared fallback;
- Escape closes and returns to trigger;
- Tab/Shift+Tab close and continue in document order;
- disabled items are skipped;
- pointer dismissal causes no unexpected focus move.

Menus render in the top layer outside clipping, fit every edge/safe area at 200% zoom, and contain only secondary commands.

### Status and semantics

- Landmarks, headings, forms, lists, and structured records communicate order.
- Labels include item context.
- Current, pressed, expanded, invalid, busy, stale, unavailable, replaced, and selected states are programmatic and not color-only.
- One atomic polite live queue announces aggregate progress/success; one assertive channel announces newly blocking errors only.
- Messages deduplicate by transition/revision and replace obsolete output. Keystrokes, countdowns, row updates, and intermediate calculations stay silent.
- Each committed edit, quote completion/change, retry result, Undo, restore, and provider return is announced once.
- Every interactive target provides at least a 44×44 CSS-pixel hit area or equivalent nonoverlapping spacing.
- Normal text meets 4.5:1 contrast; focus and meaningful nontext indicators meet applicable 3:1 contrast.

### Formatting and media

- Currency uses quote currency and user locale, normally with two minor digits.
- Time-sensitive facts use unambiguous absolute date/time plus timezone; relative wording is supplementary.
- Quantities use compatible units and enough precision to reconcile without raw floating-point output.
- Long names, constraint text, and large prices wrap rather than hide essential text.
- Tabular numerals appear only where comparison benefits.
- Optional recipe images reserve a bounded 4:3 box with nonshifting loading/failure behavior and may be omitted before essential content at narrow/zoom sizes.
- Images have empty alternative text when adjacent headings give the same identity and meaningful text only for distinct decision information.

## 11. Evaluation walkthroughs

### Default deadline and maximum

1. Start blank and Build with displayed defaults.
2. Delay or fail every improvement service.
3. Verify a complete five-dinner, three-cook, two-leftover eligible baseline by 60 seconds.
4. Force every baseline range wholly above $90; verify no recommendation and a named cheapest coherent adjustment.

### Natural task and plain cookability

1. Enter `one dinner for two tonight, no more than $40 delivered, not spicy; chicken, bell pepper, some rice`.
2. Verify the summary uses dinner/feeds/leftovers/maximum language without advanced settings.
3. Verify the first cook feeds two, has no leftovers, and shows difficulty, equipment, heat, time, and estimate before details.
4. Keep pantry amounts uncertain and complete a within-maximum quote without invented ownership.

### Feeds and leftovers

1. Enter `two dinners for one; make two servings each and save one after each for later; $45 maximum`.
2. Verify two cooks each `Feeds 1 · Saves 1 for later—unplanned`, no lunch schedule, and no unexplained surplus.
3. Edit one cook, use the recommended safe disposition, Cancel, Apply, and Undo without changing the other cook.

### Variety, storage, freshness, and package

1. Use three title-different but signature-similar recipes; verify set rejection and a distinct eligible swap.
2. Activate Compact storage with overlapping prepared/package remainders; resolve through one scoped package/yield/cook change.
3. Add spinach `Use soon`, change to an absolute date, correct it, reload, Clear, and Undo; verify the current fact alone appears in fit text.
4. Choose another verified package on an available shared line; verify coverage, remainder, storage, fees/total, stable unrelated lines, stale quote, and Undo.

### Cost audit

1. Open whole-plan and per-cook audit values.
2. Change a cook, shared package, saved portion, fee, tax, tip, promotion, and credit independently.
3. Verify numerator, denominator, unallocated package cash, allocated charges, and zero reconciliation delta after each revision.

### Unsupported boundary and manual export

1. Enter six people, 6/8/6, lunch, peanut allergy, mild/spicy split, uncertain pantry, under 40 minutes, $160, and live phone resume.
2. Verify one boundary names every constraint before generation and produces no plan/quote/cart.
3. Download notes and compare every raw/structured fact.
4. Verify the file contains both disclaimers and no recipe, recommendation, safety claim, product, price, quote, or order fact.

### Quote, replacement, reload, and provider return

1. Obtain a fresh complete quote and exercise below-target, above-target/within-maximum, and above-maximum totals.
2. Apply one bounded replacement, reject one approval-required replacement, and preserve unaffected lines.
3. Reload after edits; verify decisions restore and commercial facts are stale.
4. Exercise every cart/provider state, delayed older callback, later cancellation, and repeated activation without duplicate effect.

### Keyboard, zoom, mobile, and errors

Complete all tasks keyboard-only at 200% zoom and at 320/375 CSS px. Open every menu, popover, disclosure, recipe, sheet, boundary summary, cost audit, and provider state near every viewport edge. Exercise virtual keyboard, long localized labels, overlapping notices, malformed data, offline quote, storage failure, and multi-tab conflict. No horizontal core scroll, clipped focus/control, pointer-only action, competing scroll owner, duplicate action, covered field, focus loss, or repeated live chatter is permitted.

## Completion states

Candidate Y may call a task accepted as supported only when a complete eligible curated baseline exists for the committed constraints.

Candidate Y may call the plan complete only when every requested dinner is assigned; every cook has verified yield/instructions/fit; all feeds, linked leftovers, saved-later portions, and surplus reconcile; the estimate is not wholly above the maximum; and every active variety/storage check passes.

Candidate Y may call Basket ready only when every purchase requirement is confirmed at home or mapped to sufficient available package quantity, with no unresolved material pantry, storage, replacement, or coverage blocker.

Candidate Y may call a quote current only when every material line, charge, total, and window is known for the displayed merchant and unexpired revision.

Candidate Y may call a DoorDash cart created only after provider confirmation for the reviewed quote revision.

Candidate Y may call an order confirmed only after authoritative DoorDash confirmation. A proposal, estimate, partial quote, simulation, cart attempt, handoff click, redirect, timeout, or unknown status is never an order.
