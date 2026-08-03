# Pantry Pilot convergence target design

## Executive decision

Pantry Pilot should become an **order-grounded recommended week with exception editing**. The product opens with a compact optional brief, applies visible defaults, and generates one five-occasion proposal containing three cook batches and two explicitly linked leftover dinners. The proposal—not pantry administration, an empty catalog, a calendar setup flow, or a chat transcript—is the center of the experience.

The architecture combines the recommended-week direction in [primary-independent-concepts.md](primary-independent-concepts.md) with fulfillment grounding, rough structured input, and progressive audit detail. The meal catalog remains valuable as the `Swap` surface; a structured plan, ingredient ledger, quote, and fulfillment record remain authoritative. This is the target behavior, not a claim about the current implementation or user validation.

### Outcome ladder

| Level | Outcome |
| --- | --- |
| Immediate job | Turn a rough statement of what is available and acceptable into five covered weeknight dinner occasions, then source the missing groceries quickly. |
| Proof of completion | A reviewable five-occasion schedule with three cook batches and two safe leftover links; easy exception edits; confirmed/uncertain/missing ingredients; a fresh fully delivered DoorDash quote, resolved availability, and earliest window; an explicit no-purchase/purchase boundary. |
| Higher-level goal | Remove weeknight food decisions and shopping work without turning planning into a hobby or giving up control of meals, deliveries, or charges. |

The product contract is:

> Give a solo planner a credible five-weeknight schedule within 60 seconds, let him correct exceptions without rebuilding it, and carry the same decisions into a current, fully resolved DoorDash review in a few minutes.

The 60-second and four-meaningful-decision gates end when the first complete proposal is visible. Pantry clarifications, exception edits, serviceability, unavailable-item decisions, and final fulfillment confirmation occur afterward and are measured separately. A meaningful decision is a committed judgment that changes the proposal; navigation, reading, opening detail, and accepting a prefilled default do not count.

## Evidence boundary and current capability

The seven Round 1 reports were source-grounded synthetic stress tests; the required browser was unavailable in each. Mobile layout, focus, touch behavior, perceived time, live inventory, quote latency, and DoorDash completion remain unobserved. The [conflict map](conflict-map.md) and [decision log](decision-log.md) therefore define hypotheses and acceptance contracts, not findings from real users.

Current implementation should not be mistaken for this target:

| Capability | Current implementation | Target behavior |
| --- | --- | --- |
| Entry | Pantry-first closed registry with numeric amount/unit/expiry and first-run seeded rows ([pantry route](../../../src/routes/pantry/+page.svelte), [plan store](../../../src/lib/stores/plan.ts)). | Optional rough brief, valid blank submission, explicit uncertainty, and no invented ownership. |
| Proposal | Empty selection; users add recipes one by one after a separate global meal/serving step ([meals route](../../../src/routes/meals/+page.svelte), [dinners route](../../../src/routes/dinners/+page.svelte)). | One complete recommended week before recipe-by-recipe construction. |
| Dinner model | One selected recipe is one meal; one global `servingsPerMeal`; whole-batch rounding; ordered recipes but no dinner-occurrence model ([planner](../../../src/lib/planner.ts)). | Separate cook batches, produced portions, dinner occasions, leftover allocations, and visible surplus. |
| State continuity | Pantry alone is serialized; selections, result, and cart are in memory ([plan store](../../../src/lib/stores/plan.ts)). | Versioned local transaction restore with stale quote revalidation and idempotent fulfillment return. |
| Price | Prototype package estimates plus formulaic fees are shown as an estimated delivery total ([plan route](../../../src/routes/plan/+page.svelte), [README](../../../README.md)). | Estimate range first; named-store live quote with every charge, timestamp, window, and change state before confirmation. |
| DoorDash | Cart defaults to simulation, current route supplies no SKU map, unresolved live lines are refused, and the UI does not invoke ordering ([DoorDash boundary](../../../src/lib/server/dd.ts), [cart route](../../../src/routes/api/cart/+server.ts), [order route](../../../src/routes/api/order/+server.ts)). | Fully mapped read/quote path, per-line recovery, cart creation with no spend, and authoritative DoorDash checkout/return status. |
| Accessibility | Source predicts fixed-width mobile pantry rows, incomplete picker semantics/focus return, and incomplete dynamic status behavior ([stylesheet](../../../src/app.css), [pantry route](../../../src/routes/pantry/+page.svelte)). | Keyboard-complete patterns, stable focus, concise status, one-direction reflow, and tested mobile/200%-zoom behavior. |

Existing foundations worth retaining are the pure selected-set cart calculation, aggregate pantry subtraction once, whole-package choice, explicit unresolved-unit handling, stable in-session recipe identities, estimate labeling, itemized fee concepts, `I already have this` recognition, and the guarded mock/no-spend DoorDash boundary.

## Credible architecture comparison

Ratings are design hypotheses, not measured scores.

| Architecture | Primary proposal speed | Five-occasion/leftover fit | Exception control | Fulfillment trust | Default cognitive load | Principal failure | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Repair current pantry → amount → browse → plan funnel | 2/5 | 2/5 | 4/5 | 3/5 | High before value | Still asks the user to construct the answer and treats recipes as occasions. | Incremental control only. |
| Craving-first browse/workbench from the [independent UX](../independent-ux-concepts.md) and [UI concepts](../independent-ui-concepts.md) | 3/5 | 3/5 | 5/5 | 4/5 | Medium | Strong for one dinner, but five meal choices can exceed the primary decision budget. | Use its progressive detail and reversible review patterns, not its default entry. |
| **Recommended order-grounded week** | **5/5** | **5/5** | **4/5** | **5/5** | **Low** | A poor first proposal turns automation into repair work. | **Selected.** |
| Basket-backwards builder | 4/5 | 4/5 | 3/5 | 5/5 | Low | Store assortment and package efficiency can produce unappealing meals. | Use its quote grounding inside the selected architecture. |
| Conversation-only planner | 4/5 | 4/5 | 3/5 | 2/5 | Low apparent, high hidden | State and changes become difficult to compare; interpretation can conceal transactional uncertainty. | Use natural language only as an input/edit aid. |
| Three complete tradeoff scenarios | 3/5 | 5/5 | 4/5 | 4/5 | Medium–high | Comparison adds time when one sensible week would have been accepted. | On-demand alternative if recommendation acceptance is weak. |

The recommended-week architecture wins the declared default because it delegates construction, makes leftovers first-class, and preserves control at the exact points that affect appetite, quantity, price, or fulfillment. It should be overturned if a neutral prototype fails the acceptance tests below; implementation proximity is not a reason to preserve it.

## Information architecture

The experience has one persistent **Plan** transaction and four directly reachable modes with stable URLs.

1. **Brief** at `/plan/brief` — optional rough pantry/avoidance input and a collapsed settings summary.
2. **Week** at `/plan/week` — the canonical five-occasion proposal, batch relationships, and exception edits.
3. **Basket** at `/plan/basket` — pantry reconciliation, requirement/package ledger, and estimate state.
4. **DoorDash review** at `/plan/doordash` — serviceability, current products, unavailable-item decisions, all delivered charges, earliest window, and cart handoff.

The modes render as links in one `nav` landmark with exactly one `aria-current="page"`, not tabs, stepper buttons, or a select. All are always operable. Before a prerequisite exists, Week, Basket, and DoorDash review show a neutral named prerequisite state with the retained session summary and exactly one link to the earliest required mode; they never become disabled controls or blank/error pages. Each mode has one `main`, one `h1`, and at most one primary action.

| Mode before its prerequisite | Required heading/context | Only emphasized next action (navigation link) |
| --- | --- | --- |
| Week before a proposal | `No week built yet`; retain the brief/settings summary. | `Go to Brief`. |
| Basket before a complete week | `Build a complete week before reviewing groceries`; retain plan-setting/proposal status. | `Go to Week` when a partial/failed proposal exists, otherwise `Go to Brief`. |
| DoorDash review before basket readiness | `DoorDash review is not ready`; name the earliest missing prerequisite and retain the transaction summary. | Exactly one navigation link—`Go to Brief`, `Go to Week`, or `Review basket`—according to the earliest unresolved mode. |

Mode navigation creates normal history entries and focuses the destination `h1`. Back/Forward restores mode, scroll position, and prior focused record/action against the current committed session revision; it never rolls back decisions. Undo is the only revision rollback. A missing focus target uses the shared focus fallback. A provider return opens/replaces the current DoorDash-review history entry, focuses the provider-state heading, and cannot form a redirect/focus loop.

There is one transaction-summary instance in the accessibility tree. It contains coverage, batch count, pantry uncertainty, estimate/quote state, delivered amount/range, and a link to the current primary-action location; it never duplicates a mutating/submit action. It may occupy one wide contextual rail when main content retains a usable width. At narrower widths/200% zoom the same content becomes a persisted collapsed disclosure below navigation. A newly blocking status opens it.

### Week rendering hierarchy

The chronological occasion list is the sole primary Week structure. Each occasion appears exactly once. A cook occasion contains the one interactive record for its cook batch and the only batch-wide actions. A leftover contains a compact, programmatically linked source reference, deadline, and `Change this dinner only`; it never repeats the batch card/actions. Visual, DOM, keyboard, and screen-reader order are chronological. A wide contextual batch rail may reposition the same semantic content but cannot create a second accessible or interactive copy.

### Secondary-surface taxonomy

| Content/task | Surface contract |
| --- | --- |
| Short read-only facts and metadata | Inline disclosure in the owning record. |
| Full recipe | Routable nonmodal subview with its own heading/history, one scroll owner, and return to the invoking batch. |
| Settings, swaps, occasion-only changes, portions, ingredient rejection, pantry quantity, replacement approval | One task sheet; side sheet only when both it and main content fit, otherwise full-viewport at narrow/constrained/200% zoom. Impact preview is its final section, never a second dialog. |
| Changed quote | Active in-page DoorDash review stage with summary anchors and expanded changed lines. |
| Short single-selection set | Collision-aware top-layer popover; never a long form. |
| Short destructive decision | Modal confirmation with explicit consequence; never nested over another modal. |

Every detail/task surface has one heading, explicit close/back, one internal scroll owner, reachable end actions, initial focus, and deterministic return focus. Dirty task-sheet Close/Escape/Back exposes an inline discard guard inside that sheet rather than a nested confirmation. No tooltip carries required transactional information.

### Minimal semantic UI system

- One primary action per active surface. Links navigate; buttons mutate/submit. Danger styling is reserved for broad irreversible deletion; Cancel is not danger. Menus contain secondary commands only and never the sole recovery.
- Fields share label, optional/help, control/unit, inline-error, and error-summary-anchor anatomy. Prefer native radios/selects; use combobox only for materially searchable sets.
- Occasion, pantry, basket, quote, and comparison content use labeled records with heading, essential summary, static status badge, metadata disclosure, and consistent action order.
- Chips perform one compact selection/filter/removal function. Multi-field pantry/order content is never reduced to a chip. Badges are static and never interactive.
- Every control defines focus-visible, selected/pressed where relevant, disabled/busy/invalid, warning/danger/success, and loading states with non-color cues; icon-only controls have contextual names and full target size.

## Primary journey and behavior

### 1. Start with a brief

The first planning surface contains:

- One optional field: `What should we work with or avoid?`
- Persistent helper text: `Optional. Leave this blank if you are not sure; nothing will be treated as already at home.`
- A collapsed editable summary: `5 weeknights · 1 person · cook 3 times · about 30 active minutes · aim for $70 delivered · stop at $90 · earliest delivery`.
- One primary action: `Build my week`.

The field accepts pasted or typed text such as `rice, eggs, some spinach; not sure how much`. Parsing produces labeled records with the original words retained. Unknown quantities remain `uncertain`; no quantity, expiry, or ownership is invented. Non-safety interpretations remain collapsed behind a count/`Review interpreted items` disclosure and do not insert a required stop. Only a possible allergy/safety statement interrupts generation: the product asks whether the avoidance is a safety constraint or preference. A hard allergy receives the explicit unsupported response described under scope; it never proceeds as an ordinary dislike.

Optional settings support one to four diners and one to seven dinner occasions. The default remains collapsed and counts as no decision when unchanged. Users choosing fewer or non-weekly dinners can select neutral `Dinner 1…n` labels; the five-night default uses Monday–Friday.

### 2. Generate one complete proposal

After `Build my week`, keep the brief visible in a non-editable pending state and announce generation once. Within 60 seconds, show one complete proposal or a preserved, actionable error.

The default proposal contains:

| Occasion | Assignment | Required relationship |
| --- | --- | --- |
| Monday | Cook batch A; eat 1 of 2 portions | Reserve 1 with storage/reheat guidance and safe-use window. |
| Tuesday | Leftover from batch A | Names Monday as source and its safe-use deadline. |
| Wednesday | Cook batch B; eat 1 of 2 portions | Reserve 1 with the same explicit facts. |
| Thursday | Leftover from batch B | Names Wednesday as source and its safe-use deadline. |
| Friday | Cook batch C; eat its allocated portion | No silent extra portion. |

The proposal renders the table above as the chronological occasion list defined in the Week hierarchy. The proposal header shows the five occasions, three cook starts, approximate active time, estimate range and confidence, pantry claim counts (`confirmed`, `uncertain`, `not used`), and the next action. Each cook occasion owns the one batch record showing recipe name/optional image, produced and allocated portions, active/total time, adjustable heat/difficulty cue, critical equipment, why it fits, and single instances of `Details`, `Swap batch`, and `Edit portions`. Complete ingredients and instructions are available in the routable recipe subview before acceptance.

If generation cannot find a plan inside the time/budget/recipe-scaling constraints, no empty or partial week is called complete. Preserve the brief and offer one recommended relaxation first—time, ceiling, cook count, or browse—showing its consequence before applying.

### 3. Correct exceptions without rebuilding

All edits use the task-sheet contract and are transactional: preview from the current version, apply atomically, retain the last good version during recomputation, and provide Undo. While applying, the affected region is busy and visibly labeled `Previous version—updating`; conflicting mutations are disabled with a reason while navigation/recovery remain available. Old and pending fields never form one apparent version. Failure restores the previous version as current and focuses its error summary.

#### Replace a cook batch

`Swap batch` opens its task sheet with scoped alternatives. Candidates show appeal/cookability facts and their effects on every linked occasion, delivered estimate, one-use ingredients, package reuse, and known remainder/storage facts. Applying a replacement changes that batch and all its linked leftover occasions; unrelated batches and occasions remain byte-for-byte stable.

#### Change only one dinner occasion

`Change this dinner only` opens its own task sheet and is distinct from swapping its source batch. Replacing a leftover occasion unlinks that occasion and adds either another supported cook batch or a prepared alternative. The preview names the added cook/time/cost and the now-unallocated source portion. The user must allocate, remove, or accept a plainly labeled surplus before applying.

#### Edit portions or leftover allocation

The portions task sheet separates:

- portions requested for the batch;
- portions the verified recipe method produces;
- portions assigned to each linked occasion;
- any unallocated prepared-food surplus.

Scaling is allowed only where ingredient amounts and instructions are verified for that yield. Otherwise the interface offers the nearest supported yield and requires an explicit allocation or alternative recipe. An edit affects only the batch and its ingredient contributions unless a shared package or fee genuinely changes; those broader effects appear in the preview before apply.

Moving a leftover beyond its stated safe-use window is blocked. Recovery choices are `Move the occasion`, `Cook this batch later`, or `Choose another dinner`; the system never silently extends the window.

#### Reject a one-use ingredient

Selecting a material ingredient opens a task sheet that offers:

1. keep it, with buy/use/remain facts;
2. use a recipe-approved same-function ingredient, with method and price effects;
3. swap the associated cook batch for a coordinated option.

The user sees affected occasions, package reuse, known storage facts, and delivered-estimate delta. No future use or waste reduction is asserted without evidence.

### 4. Reconcile pantry uncertainty against concrete demand

Basket uses one attention-first DOM order: aggregated blocker/attention summary with record anchors; missing count/estimate/budget status; one complete ingredient list; then one emphasized `Go to DoorDash review` navigation link to `/plan/doordash`. Basket never submits address, serviceability, quote, or fulfillment work. The list groups every ingredient exactly once in this order:

- `Not sure—check before order` — never silently deducted;
- `Need to buy` — conservative default when the optional field is blank or a claim remains unresolved;
- `Confirmed at home` — amount and source are active;
- `Not used in this plan` — retained only in the brief, with no basket effect.

Every collapsed record shows identity, pantry state, required/missing and purchased/coverage quantity, material availability/replacement status, estimate line price, and any material one-use/remainder fact. Contribution/deduction and nonmaterial package details may expand. Blocking, uncertain-material, replacement, and changed records begin expanded. `Expand all` changes disclosure only, never acceptance.

Exact quantity is requested only when plausible answers change a package, recipe feasibility, or budget status. The interface explains the consequence, such as `If you have at least 1 cup, remove one rice package ($4.20)`. If the user declines, the item remains in the order. `I have this` and partial-quantity corrections preview the cash/package effect, recompute atomically, and support undo.

Fresh sessions have no demo ownership and no silent staples. Even salt, pepper, oil, garlic, or water that affect recipe completeness are visible ingredient assumptions or purchase lines; a user may confirm a grouped low-cost staple set at review.

### 5. Resolve a current DoorDash quote

The first proposal uses a labeled catalog-estimate range. Once Basket is ready, navigation to `/plan/doordash` uses the `Go to DoorDash review` link. The active DoorDash serviceability stage then owns one primary button, `Check DoorDash`, which submits the displayed address/serviceability context. It never appears as a navigation link or before Basket readiness. The system selects one supported store/merchant for complete coverage and the earliest practical window; multi-store comparison is out of scope.

Quote/fulfillment state proceeds through:

`estimate → resolving → partial/unavailable or fresh → stale/changed → cart_created_no_order → provider checkout → checkout_abandoned_no_order, order_confirmed, order_cancelled_after_confirmation, or status_unknown`.

DoorDash review is staged; only the active stage is expanded. The fresh/changed review DOM order is: blocking/changed summary and anchors; store/freshness/timezone/window; total/budget state; line list; charge breakdown; single cart action after all review content. Each collapsed line keeps ingredient, selected product, package/count, purchased/coverage quantity, availability/replacement, and current price visible. Unavailable, unresolved, approval-required, auto-replaced, and changed lines start expanded. Full detail expansion never changes acceptance, and the cart action has one semantic/interactive instance even if visually sticky.

A fresh review names:

- store and service area;
- quote timestamp, expiry, and timezone;
- earliest available window;
- every ingredient requirement and selected DoorDash product/SKU;
- package size/count, required versus purchased quantity, availability, and current line price;
- original and replacement product for any substitution;
- item subtotal, promotions, credits, delivery, service, small-order, bag, tax, tip, other known charges, and delivered total;
- $70 target status and $90 ceiling status.

Unknown charges remain `unknown` and prevent the quote from being called fully delivered or confirmable; they are never represented as zero.

#### Unavailable and substitution behavior

Every purchase line has one of these states: `available`, `unavailable`, `replacement applied`, `approval required`, `no substitute`, or `unresolved`.

An automatic replacement is allowed only when all of the following are true:

- the replacement is the same canonical ingredient or a curated recipe-approved same-function alternative;
- raw ingredient identity and declared avoidance status are known and unchanged;
- usable quantity meets the requirement and preparation does not materially change;
- the line price increase is no more than both 10% and $2;
- the full delivered total remains at or below the current ceiling.

It remains visibly flagged in review and is undoable. Anything outside those bounds requires explicit approval. The comparison shows original/replacement name, size/count, quantity coverage, line and total delta, affected batch, and method consequence. Rejecting it offers another supported package, a recipe swap, removal/replan, or a saved manual shopping list. All other meals and resolved lines remain intact.

No unresolved, unavailable, stale, or unapproved line can proceed. A quote above $70 shows the tradeoff and may continue through $90. A fresh quote above $90 blocks the ordinary confirmation; the user must either change the plan or perform a separate `Raise ceiling to $X` action that names the new total. Any line, package, availability, fee, total, or window change after review clears prior acceptance and returns to a before/after review.

### 6. Create the cart and complete the handoff safely

The final Pantry Pilot action is `Create DoorDash cart—no purchase yet`. It is enabled only for a fresh fully resolved quote and uses an idempotency key tied to the plan/quote version. Success shows the cart identifier, the unchanged reviewed total/window, and `Continue to DoorDash` for authoritative slot/payment/order confirmation.

Pantry Pilot never calls cart creation `ordered`. DoorDash confirmation is authoritative. DoorDash review exposes exactly one fulfillment state with a mutually exclusive heading/action set:

- `cart_created_no_order` — cart ID, reviewed quote/window, `Continue to DoorDash`/status check;
- `checkout_abandoned_no_order` — `Checkout not completed—no order confirmation received`, reopen/status recovery, never `Order cancelled`;
- `order_confirmed` — provider order ID, provider-confirmed paid/order amount, accepted window/current status, confirmation time, and only `View/manage in DoorDash`;
- `order_cancelled_after_confirmation` — provider order ID and cancellation/refund/status facts, without claiming no order existed or offering cart creation;
- `status_unknown` — last authoritative facts and provider/status links, with no success styling or paid-total claim.

Provider sequence/version or authoritative timestamps prevent an older delayed callback from downgrading newer state; a later authoritative cancellation may advance a confirmed order. Retry after timeout first queries the existing idempotency key/status and cannot create duplicate carts or orders. If live fulfillment fails, the saved plan and shopping list remain available and are labeled incomplete.

### 7. Survive interruption, reload, and return

Persist the entire versioned transaction locally:

- raw brief and parsed claims;
- plan settings and supported-scope result;
- cook batches, recipe versions, produced portions, occasions, and allocations;
- ingredient contributions, pantry decisions, and user edits;
- estimate and last-good quote snapshot/status/timestamp;
- substitution decisions, cart/handoff identifiers, idempotency state, and review position.

Reload restores user decisions immediately. Price, availability, and delivery windows restore as `stale` or `refreshing`, never current. Refresh failure leaves the plan/list intact, blocks cart creation, and offers retry or manual list. A corrupt/incompatible local draft is quarantined rather than silently partially loaded; show `Start fresh` and, when readable, `Download saved plan`.

Each draft has a revision number. If another tab changes it, the current tab stops confirmation and offers `Load other tab’s version` or `Keep this as a new copy`; it never silently merges or overwrites. Cross-device continuation is not implied.

The three broad data actions have distinct scopes. `Clear current pantry claims` affects only this session's claims and creates the single normal Undo snapshot. `Start fresh` replaces the active planning view with a blank session and may retain exactly one prior healthy-session snapshot under the same Undo lifetime. `Forget this browser` immediately deletes every locally persisted session/list, creates no hidden snapshot, has no Undo, and does not cancel or alter anything in DoorDash. Each action names its scope and consequence before confirmation.

## Information, state, and domain model

| Entity | Required fields | Core invariant |
| --- | --- | --- |
| `PlanningSession` | ID, schema version, revision, created/updated time, lifecycle, settings, support boundary, active mode | All derived records point to one session revision; confirmation cannot use an older revision. |
| `BriefClaim` | Raw text span, canonical candidate(s), kind (`have`, `uncertain`, `avoid`, `preference`), quantity/range/unit if known, provenance, confirmation state | Raw identity is never discarded; uncertain is never promoted to confirmed implicitly. |
| `CookBatch` | Recipe/version, requested portions, supported produced portions, batch count, active/total time, storage/reheat guidance, safe-use bound | Produced = allocated + visibly unallocated; recipe instructions and demand use the same supported yield. |
| `DinnerOccasion` | Stable ID, label/order, type (`cook`, `leftover`, `prepared`), batch reference, allocated portions | Every leftover has exactly one source batch and falls within its safe-use bound. |
| `IngredientContribution` | Batch, raw/canonical ingredient, required quantity/unit, optionality, preparation role | Aggregated need remains traceable to every batch contribution. |
| `PantryClaim` | Raw/canonical identity, amount/range/unit, status, provenance, confirmed-at time | Only confirmed quantities deduct from demand; remembered facts are inactive until reviewed. |
| `PurchaseRequirement` | Canonical/raw identity, aggregate need, confirmed deduction, missing quantity, contributing batches | Contributions − confirmed pantry = missing demand in compatible units. |
| `PurchaseLine` | Requirement, store/SKU, package/count, coverage, availability, substitution policy/state, line price | No line is confirmable unless coverage is sufficient and product identity/availability are current. |
| `Quote` | Plan revision, store, timestamps/expiry, line versions, all charges, total, window, state | Headline total equals known components; `fresh` requires no unknown or unresolved material field. |
| `ChangeSet` | Base revision, proposed mutations, affected objects, price/occasion deltas, status, inverse | Apply is atomic; undo restores the exact prior version. |
| `FulfillmentAttempt` | Quote revision, idempotency key, cart/order provider IDs, timestamps, state, last reconciliation | One idempotency key cannot create two effects; provider status outranks navigation inference. |

## Progressive disclosure contract

| Layer | Always visible | On demand | Never hidden until after commitment |
| --- | --- | --- | --- |
| Week | Five occasions, cook/leftover relationship, recipe identity, portions, time, estimate/quote status, primary action | Full instructions, ingredients, equipment, source, scaling, storage/reheat detail | Unallocated surplus, unsupported yield, safety-window conflict. |
| Basket | Confirmed/uncertain/buy counts, material one-use/remainder facts, delivered status/total | Per-recipe contribution, pantry deduction, package ledger, every remainder | Unresolved quantity, unapproved substitution, material pantry assumption. |
| Price | Estimate versus fresh state, store/time, total, budget status, window | Full fee components and line-level old/new trace | Unknown charge, stale quote, ceiling crossing. |
| Recovery | Affected object, one recommended action, preserved-state message | Retry, alternate package, swap, manual list, technical detail | Loss of work, blocked confirmation, or potentially duplicated transaction. |

The interface does not put every audit field on every card. It also never relies on a summary that cannot be reconciled to detail.

## Accessibility contract

- Use semantic landmarks, headings, forms, lists, and structured order-line records. Labels include the ingredient/recipe context, not repeated generic `Amount` or `Remove` names.
- All actions work by keyboard. Any searchable picker implements a tested combobox/listbox contract: open, arrow/Home/End traversal, non-first selection, Enter, Escape, Tab exit, no-results, and stable focus return.
- Provide a visible non-clipped focus indicator with sufficient contrast. Task sheets/dialogs define initial focus, containment when modal, Escape/dirty-close behavior, and focus return.
- User navigation focuses the new `h1`; invalid submission focuses one error summary. Background generation/recalculation/expiry/refresh/reconciliation never moves focus. If a remove/swap/clear/Undo/return destroys the target, focus moves to the resulting record, nearest preceding peer, group heading, then page `h1`.
- Use one atomic polite live-status queue for aggregate progress/success and one assertive channel only for newly blocking errors. Key/deduplicate messages by transition/revision, replace obsolete output, and keep keystrokes/countdowns/row updates/intermediate calculations silent.
- Undo has one instance, never auto-expires, and persists until the next committed change or explicit dismissal. A mode transition relocates it into the single transaction summary; Undo restores the exact prior revision/focus or the fallback above. `Forget this browser` is the named exception and has no Undo.
- Programmatically expose current, pressed, expanded, invalid, busy, stale, unavailable, and selected states. Never use color, position, animation, or truncation alone.
- Every interactive target, including disclosure/remove/fee/menu/close/icon controls, provides at least a 44×44 CSS-pixel hit area or nonoverlapping equivalent spacing.
- Errors remain associated with their object, preserve the last good state, and link from one focusable summary. Visible/announcement priority is safety/data integrity, transactional blocker, warning, then information; related line issues aggregate rather than stack banners.
- Normal text meets 4.5:1 contrast; focus and meaningful non-text indicators meet applicable 3:1 contrast. Text resizing, reduced motion, screen-reader reading order, and repeated activation are acceptance tests.

### Responsive shell and overlay contract

- Reflow uses available CSS width. Navigation stays in flow and wraps to a two-column text-link list when needed; it never becomes horizontal scroll or icon-only overflow.
- The canonical accessible structure is one labeled-record list. A wide table is optional only when every field fits. A contextual rail appears only when main retains at least 640 CSS px, rail 300 CSS px, and its gap; otherwise content returns to source order.
- There is at most one top shell and one contextual bottom action. The top may stick only when at least 320 CSS px of main height remains. The bottom reserves equal padding plus safe-area inset, yields to overlays, and becomes in-flow when a field/virtual keyboard is active, effective height is below 600 CSS px, or obstructions would leave less than 320 CSS px.
- Blocking notices stay in main flow. Content, shell, and overlay have distinct stacking layers. Anchors/focus use top-obstruction scroll margin plus 16 CSS px.
- Popovers render in a top layer/overlay root outside clipping ancestors and check all edges/safe areas. Long surfaces become full-viewport, single-scroll task sheets on narrow/constrained/200%-zoom layouts. Nested modal surfaces, two sheet scroll owners, clipped focused options, and required tooltip-only content are prohibited.
- At 320/375 CSS px and 1280×800/1440×900 at 200% zoom, no required horizontal scroll, covered last item, hidden focus/action, or virtual-keyboard jump is allowed.

### Formatting and media contract

- Currency follows the quote currency/user locale, normally with two minor-unit digits. Timing uses an unambiguous absolute date/time plus timezone; relative wording never replaces it when price/freshness/window depends on time.
- Quantities use stable compatible units and enough precision to reconcile coverage without raw floating-point output. Long recipe/product names and large prices wrap rather than lose essential text; tabular numerals are limited to useful comparisons.
- Recipe imagery occupies a reserved bounded 4:3 box with nonshifting failure/loading behavior. It may be omitted before essential content at narrow/zoom layouts. Use empty alt when the adjacent title duplicates identity; meaningful alt only for distinct decision information.

## Explicit launch boundaries

| Capability | Launch boundary | Detection and safe behavior |
| --- | --- | --- |
| Household size | One to four diners; one to seven dinner occasions; up to four cook batches. | Values outside the range stop proposal generation, preserve the brief, and explain that larger-household planning is unsupported. |
| Meal types | Dinner occasions only. | Breakfast, lunch, snack, and mixed meal-type schedules are not modeled; the brief remains saved for manual use. |
| Family variants | No shared-base mild/spicy branches, member profiles, or coordinated multi-cook schedules. | Variant language is not silently flattened; show the boundary and allow a universally suitable recipe or saved brief. |
| Allergies/clinical diets | No allergy-safe or clinical meal planning. Raw ingredient identity and full ingredient disclosure remain required. | Possible safety language triggers clarification; a confirmed hard constraint stops recommendation/order and provides an exportable brief/manual alternative. |
| Pantry system | No exact long-term kitchen ledger, automatic freshness, receipt/barcode capture, or expiry surveillance. | Current transaction persists; new plans do not activate prior pantry facts without dated review. |
| Cross-device | Same-browser reload/tab/redirect return only. | State copy says `saved in this browser`; no phone/laptop continuity promise. |
| Fulfillment | One supported store/merchant/service area per quote; no multi-store comparison. | Unsupported address/store stops before SKU resolution and preserves plan/manual list. |
| Schedule | Editable occasion labels and food-safety relationships; no calendar sync, reminder, or adherence system. | Moving an occasion updates only plan structure and safety constraints. |
| Waste optimization | Package reuse and factual remainders; no claim that food will be used or waste reduced. | Unknown storage/shelf life is labeled unknown; no invented next meal. |
| Storage capacity | Known storage method, safe-use window, and material package remainder only. | No refrigerator/freezer capacity model; a user who cannot confirm storage chooses another yield/recipe or keeps a manual plan. |
| Repeat planning | No saved rotations, cross-week portfolio optimization, or inferred preference history. | Start a fresh proposal; optional dated local draft/history is inactive until chosen. |
| Ordering | Cart creation and DoorDash handoff; payment/slot/final order confirmation remain authoritative in DoorDash. | Pantry Pilot names the no-purchase boundary and reconciles provider return instead of inferring success. |

## Failure and recovery contract

Visible and announced notice priority is safety/data integrity, transactional blocker, warning, then information. Related issues aggregate into one focusable summary with anchors to their owning records; they do not create duplicate or competing sticky banners.

| State | User-visible result | Preserved state | Confirmation |
| --- | --- | --- | --- |
| Blank brief/pantry | Generate from visible defaults; buying all missing items is the conservative assumption. | Settings and empty truth state. | Allowed after full quote. |
| Low-confidence parsing | Mark the phrase uncertain; ask one question only if safety or a material package decision depends on it. | Raw brief and all other claims. | Block only for safety/material unresolved effect. |
| No viable proposal | Name the binding constraint and one recommended relaxation; allow browse. | Brief/settings. | Not available. |
| Generation timeout/network/malformed response | Keep brief/settings, state what failed, offer retry/edit. | Last proposal if one exists. | Prior quote remains stale/nonconfirmable. |
| Impossible allocation/safety window | Name batch/occasion conflict and offer move, later cook, alternate dinner. | Last valid week. | Blocked. |
| Unsupported address/no window | Name serviceability failure and offer saved list. | Complete plan/basket. | Blocked. |
| Partial quote/unavailable line | Name each affected line and show recovery. | All resolved lines and plan. | Blocked. |
| Quote timeout/offline | Show last quote as stale; retry or use manual list. | Plan, item decisions, last quote. | Blocked. |
| Price/package/fee/window change | Before/after review; require renewed acceptance. | Plan and prior comparison. | Blocked until reviewed. |
| Cart creation rejected/timeout/unknown | Query idempotency status first; retry only when safe. | Quote, plan, provider identifiers. | Never imply success. |
| Cart created, no order | Show `cart_created_no_order`, cart ID, reviewed quote/window, and continue/status actions. | Session, quote, cart identifier. | Never imply order confirmation. |
| DoorDash checkout abandoned | Show `checkout_abandoned_no_order` and `Checkout not completed—no order confirmation received`; allow reopen/status/manual-list recovery. | Session and cart identifier. | Never call this a cancellation or paid order. |
| DoorDash order confirmed | Show `order_confirmed`, provider order ID, provider-confirmed amount, window/status, confirmation time, and only the provider management action. | All authoritative provider facts and decisions. | Confirmed only by DoorDash. |
| DoorDash order cancelled after confirmation | Show `order_cancelled_after_confirmation`, provider order/cancellation/refund facts, and provider management/support; do not offer cart recreation for that order. | Confirmed-order identifiers and provider facts. | Never claim no order existed. |
| DoorDash status unknown | Show `status_unknown`, last authoritative facts and provider/status links; no success styling or paid-total claim. | All decisions and last authoritative provider state. | Blocked pending reconciliation. |
| Persistence unavailable/corrupt | Warn before relying on recovery; quarantine corrupt payload; start fresh/export when possible. | Current in-memory state when available. | No stale restored quote may confirm. |
| Clear current pantry claims | Name the claim count, confirm scope, then expose the single persistent Undo. | Week and recoverable claim snapshot. | Existing quote becomes stale. |
| Start fresh | Confirm the blank replacement and retain one prior healthy-session snapshot under the shared Undo policy. | Prior session until next commit/dismissal. | N/A. |
| Forget this browser | Warn that all local Pantry Pilot sessions/lists are deleted immediately and cannot be recovered; state that DoorDash is unaffected. | No hidden snapshot or Undo. | N/A. |

## Staged feasibility without diluting the target

1. **Architecture test:** compare a neutral recommended-week prototype, repaired browse construction, and basket-first proposal with primary-fit participants. Include every primary stress case; do not rebuild routes until proposal acceptance and comprehension clear the gates.
2. **Canonical occasion model:** implement session, cook-batch, dinner-occasion, allocation, change-set, and local restoration behind hand-curated weeks. Prove isolated edits, food-safety conflicts, undo, reload, multi-tab conflict, and accessibility first.
3. **Bundle generation:** extend the existing deterministic selected-set/package foundations to generate and reprice complete bundles. Log proposal latency, acceptance, swaps, specialty rejection, pantry clarification, and invariant failures.
4. **Read-only fulfillment pilot:** in one bounded market/store, map products and exercise availability, packages, charges, windows, quote expiry, substitutions, partial resolution, and estimate-to-quote deltas. Keep the existing safe simulation outside the pilot.
5. **Cart/handoff pilot:** create DoorDash carts for an invited cohort with explicit no-spend copy, idempotent retry, provider return reconciliation, and support fallback. Do not add in-product order submission until operational evidence independently justifies it.
6. **Scope decisions from behavior:** consider cross-device drafts, saved weeks, larger households, or tradeoff scenarios only after core completion data shows the need.

## Measurable acceptance and falsification

### Primary launch gates

- Median time from planning start to the complete five-occasion proposal is at most 60 seconds, with at most four meaningful pre-proposal decisions.
- At least 70% of representative primary-fit participants accept the first proposal with no more than one batch swap. If this fails, compare one-meal seed or tradeoff scenarios before adding onboarding.
- Participants correctly identify all five occasions, the three cook starts, both leftover sources, and the effect of a tested batch-versus-occasion edit; any inability to predict an applied change fails the design.
- Every primary stress case—rough pantry, one swap, one batch allocation change, specialty rejection, one unavailable item, and reload—completes without rebuilding unrelated state.
- The primary task scores at least 4/5 in task completion, effort, meal/serving control, price trust, revision, and DoorDash confidence in the fixed Round 2 scorecard, with no unresolved primary P0/P1.

### Integrity and fulfillment gates

- Automated invariants show zero silent ownership, unallocated prepared portions, unresolved confirmable lines, stale confirmations, total reconciliation errors, or duplicate fulfillment effects.
- At least 90% of bounded-pilot sessions receive a complete fresh quote before review. If not, narrow catalog/service area or withdraw the order-ready contract.
- Any quote-to-cart line/package/window change and any delivered-total increase is shown before provider handoff; pre-change consent never survives a changed revision.
- Same-browser reload/return restores the complete user-decision state in at least 95% of instrumented pilot attempts; failures preserve an exportable plan and never present stale quote facts as current.
- Allergy language always reaches the unsupported boundary and the raw peanut-oil fixtures never appear only as generic oil.

### Accessibility and recovery gates

- Keyboard-only, screen-reader, touch, 320/375 px, 1280×800 at 200%, and 1440×900 at 200% runs complete the core and every injected recovery without focus loss, horizontal core scrolling, clipped controls, or pointer-only action.
- Before prerequisites exist, all four mode links remain operable; neutral empty states expose one earliest-prerequisite action. Back/Forward restores mode/scroll/focus against the current committed revision without rolling back an applied edit.
- The Week exposes one chronological occasion list, one interactive record per cook batch, one source reference per leftover, and no duplicate accessible action/content at wide or narrow widths.
- Every detail/edit task uses its assigned inline, routable, sheet, popover, modal, or active-page surface with one heading, scroll owner, close/back path, and deterministic initial/return focus.
- Basket and DoorDash review preserve their specified attention-first DOM order, one complete line list, and one semantic primary action through reflow, stickiness, and disclosure changes.
- With a virtual keyboard and every overlay type open, the top/bottom shell thresholds, safe-area padding, stacking order, focus scroll margin, and full-viewport single-scroll sheet rules leave the active field and final action reachable.
- Injected generation, quote, persistence, cart, offline, malformed-response, unavailable, price-change, window-change, and provider-return states retain the last safe plan and expose a specific recovery.
- The five fulfillment states produce mutually exclusive headings/facts/actions; delayed older callbacks cannot downgrade a newer authoritative state, and a later authoritative cancellation can advance a confirmed order.
- Status announcements are complete enough to identify committed changes and failures, while a screen-reader review finds no repeated or per-keystroke chatter. A disappearing target follows the shared focus fallback, and one non-expiring Undo instance relocates without duplication.
- Locale/date/timezone/unit/large-number fixtures reconcile without raw floating-point output or clipped essential text. Image load/failure/omission causes no layout shift or loss of decision information.

These thresholds are proposed decision gates, not baselines or production claims. Representative usability testing, rendered accessibility evaluation, allergy-domain review of the refusal boundary, and a bounded live DoorDash pilot remain required.
