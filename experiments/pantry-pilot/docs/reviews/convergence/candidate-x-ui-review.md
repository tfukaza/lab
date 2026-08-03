# Candidate X UI specification audit

## 1. Executive summary

**Verdict: Candidate X needs one UI-contract revision before blinded persona validation.** The candidate is unusually strong on state truth, revision safety, recovery, responsive intent, and the distinction between an estimate, quote, cart, handoff, and confirmed order. Those are worth preserving. However, the source specification does not yet constrain the interface enough to guarantee a coherent, uncluttered, accessible rendering across phone, desktop, keyboard-only use, screen readers, and 200% zoom.

This is a source-specification audit of [Candidate X](candidate-x.md), not a rendered-product review. No P0 is established from the specification alone. Nine P1 specification gaps remain. The three highest-impact corrections are:

1. Define the four-mode shell, prerequisite states, Week information hierarchy, and the surface type used for every long detail or edit flow.
2. Add a responsive shell and overlay contract that resolves navigation, summary, sticky-action, virtual-keyboard, clipping, stacking, and 200%-zoom behavior.
3. Add a small component and feedback system covering action priority, fields, chips versus status badges, menus, focus lifecycle, live announcements, progressive disclosure, and provider-return confirmation.

The candidate should advance to blinded validation after the P1 contracts and their walkthrough checks are incorporated. Sending the current text to personas would make them evaluate imagined implementations of materially different interfaces, particularly in Week, Basket, and DoorDash review.

## 2. Method and limitations

### Scope

The audit used only:

- [Candidate X](candidate-x.md), the proposed target specification;
- the [synthetic persona convergence protocol](README.md); and
- the assigned UI-designer review role.

No application source, current implementation, target rationale, decision log, persona report, other review, screenshot, or rendered interface was inspected. No browser, screen reader, keyboard walkthrough, contrast measurement, touch-device test, or zoom test was performed. Consequently:

- “specified” means the candidate explicitly supplies a contract;
- “underspecified” means materially different conforming renderings remain possible;
- no finding claims an observed browser or assistive-technology failure; and
- every acceptance test below is a required future verification, not a passed result.

The audit reasoned through the candidate’s required 320/375 CSS-pixel phone layouts, intermediate widths, 1280×800 and 1440×900 desktops at 200% browser zoom, keyboard-only operation, and screen-reader output. It also considered realistic dense states: seven occasions, four batches, long recipe and product names, multiple pantry uncertainties, a changed quote, unavailable lines, multiple fees, errors, and provider return.

### Provenance limitation

No provenance-locked pre-inspection architecture set can be truthfully supplied: this assignment starts from a stakeholder-supplied candidate and asks for an audit of that candidate. The architecture alternatives in section 8 were generated after reading Candidate X and are labeled **source-derived**, not independent invention or independent convergence evidence.

## 3. Visual language and interaction qualities to preserve

Candidate X does not specify a brand palette, typography, illustration style, spacing scale, radius, or elevation language, so no visual styling can be endorsed from the source. The following interface qualities should be preserved through the revision:

- **Truthful transaction language.** `Catalog estimate—not checked with DoorDash`, `Create DoorDash cart—no purchase yet`, and authoritative provider confirmation establish a clear trust ladder.
- **Last-safe-state recovery.** Generation, edit, quote, replacement, persistence, and cart failures retain the last valid work and offer a named next action.
- **Revision integrity.** Impact preview, atomic apply, stale-quote invalidation, Undo, idempotency, and multi-tab conflict handling form a coherent safety model.
- **Traceability without invented certainty.** Pantry ambiguity, batch contributions, supported yields, package coverage, fees, remainders, and replacements remain inspectable.
- **A fast default with optional depth.** One optional brief, collapsed settings, a complete proposal, and detail access can support both speed-first and meticulous users if the disclosure hierarchy is made explicit.
- **Strong accessibility intent.** The candidate already requires semantic structure, programmatic states, visible focus, concise status announcements, 44×44 CSS-pixel targets, contrast thresholds, reduced motion, no hover-only content, and no required horizontal scrolling.
- **One continuous transaction.** Direct access to Brief, Week, Basket, and DoorDash review reduces dependence on browser Back and protects recovery.

## 4. Component inventory and consistency audit

The source names the following component families, but it usually specifies data and behavior rather than one consistent visual and semantic primitive.

| Family | Candidate X currently supplies | Contract still required |
| --- | --- | --- |
| Transaction navigation | Four directly reachable modes and programmatic current state | Link/tab semantics, precondition behavior, mobile wrap, focus target, history, visited/completed indicators, and disabled-state policy |
| Transaction summary | Reachable in every mode; contains six kinds of status and a next action | Desktop versus narrow placement, default expanded state, duplicate-content policy, primary-action ownership, and update behavior |
| Buttons and links | Many named actions, including apply, retry, cancel, Undo, destructive reset, and provider handoff | Primary/secondary/tertiary/danger hierarchy, one-primary rule, link-versus-button rule, loading/disabled treatment, icon policy, and placement order |
| Text and numeric fields | Optional brief, address, quantities, settings, validation | Shared label/help/error anatomy, units, input mode, formatting, pending state, and error-summary linkage |
| Selects, pickers, and menus | A detailed searchable-picker keyboard contract | When to use native select, combobox, menu, radio group, or disclosure; menu focus contract; mobile fallback; no nested interactive surfaces |
| Pantry chips/rows | Parsed phrases may become “editable chips/rows” | Whether these are tokens, list records, or status badges; action placement; wrapping; long text; screen-reader names; narrow reflow |
| Status badges | Many lifecycle and availability labels | Badge versus interactive control distinction, icon/text pairing, semantic color tokens, and announcement policy |
| Occasion and batch records | Five occasion records plus cook-batch summaries and linked actions | One primary Week hierarchy, duplicate-data/action prevention, source-to-leftover connector, and reading order |
| Basket and order-line records | Grouped basket records and detailed quote lines | Compact row anatomy, attention state, expansion defaults, fee hierarchy, comparison layout, and bulk expand/collapse behavior |
| Details and disclosures | Recipe details, contribution details, settings, package facts | Inline disclosure versus route/subview versus sheet; heading and close/back behavior; retained expansion state |
| Dialogs and sheets | Generic focus and clipping requirements | Which task uses which surface, size limits, portal/top-layer behavior, internal scrolling, footer behavior, and prohibition on nested dialogs |
| Alerts, errors, progress, and Undo | Concise announcements and focusable recovery | Visual priority, `status` versus `alert`, deduplication, timeout, persistence, dismiss behavior, and focus fallback |
| Images | Recipe image appears in each batch | Aspect ratio, loading/failure state, informative versus decorative alternative text, and whether imagery may displace essential content |

The phrase “editable chips/rows” is especially risky. A compact removable token and a record with identity candidates, uncertainty, amount, helper text, and multiple actions should not be variants of the same chip. Candidate X should reserve chips for a single compact selection/filter/removal purpose, badges for noninteractive status, and labeled list records for pantry and order data.

## 5. Responsive and overflow audit

### Viewport-level risks and required behavior

| Available layout width | Source-spec risk | Required rendering contract |
| --- | --- | --- |
| 320–375 CSS px | Four mode labels, a compact summary, page title, status notices, and a mobile action region can consume the viewport before task content. Long `DoorDash review` and contextual button labels can wrap unpredictably. | Use an in-flow, wrapping navigation list with two columns when four links do not fit on one line; never use horizontal scrolling or an icon-only overflow menu for core modes. Collapse the transaction summary to a named disclosure. Allow contextual actions to stack full-width. |
| 376–767 CSS px | A bottom action region plus virtual keyboard can obscure fields and the last record even if safe-area padding is applied. Dense edit sheets can become two independent scroll regions. | Keep one scroll owner. When the virtual keyboard is present, place the active form action in flow or ensure it remains visible without covering content. Reserve bottom padding equal to any fixed action bar plus safe-area inset. |
| 768–1023 CSS px | This intermediate range can be too narrow for a persistent summary rail but too wide for an assumed phone sheet. The source gives no breakpoint behavior. | Use the same one-column reading order as narrow layouts until the main region and a minimum-width summary rail both fit. Let content, not device category, trigger the change. |
| 1024–1440 CSS px | Five occasions, three/four batch summaries, a detail surface, and a persistent transaction summary can create competing columns and long line lengths. | Use one dominant main column and at most one contextual rail. Cap prose and instruction line length; do not show a second interactive copy of records in the rail. |
| 1280×800 and 1440×900 at 200% zoom | The effective CSS width resembles a narrow/tablet layout, while the viewport height is constrained. Sticky headers, sticky footers, and dialog chrome can leave little usable content. | Trigger narrow reflow by available CSS width. Disable nonessential sticky regions when they would leave insufficient content height. Make long edit/detail surfaces full-viewport, single-scroll surfaces with visible headings and actions. |

### Popovers, sheets, dialogs, and clipping

Candidate X correctly requires popovers to flip or become full-width sheets and says focused content must not be clipped. That outcome needs a mechanism-level contract to be implementable consistently:

- transient popovers must render in the document top layer or an overlay root outside clipped/scrolling ancestors;
- collision handling must check all viewport edges and safe-area insets, not only space below;
- at narrow width or 200% zoom, any surface containing more than a short choice list must become a full-viewport sheet or nonmodal subview;
- a sheet/dialog must have one internal scroll container, a visible title, an explicit close/back action, and actions that remain reachable without covering the final field;
- focus rings and focused options must be scrolled fully into view beneath any retained sticky header/footer;
- nested dialogs, a popover inside a clipped card, and a dialog launched on top of another dialog must be prohibited; and
- tooltip-only disclosure cannot carry required recipe, status, price, error, or replacement information.

### Sticky-region collision

The source allows a persistent mode shell, a reachable compact summary, and a mobile summary/action region without assigning ownership or stacking order. A conforming implementation could therefore have a sticky header, sticky mode navigation, sticky summary, sticky error, and sticky action footer at once. The revision should allow no more than one top sticky shell and one bottom contextual action region, and should collapse the latter into document flow when the available content height becomes constrained. In-page anchors and focus targets need `scroll-margin` equal to the retained top obstruction.

## 6. Interaction and accessibility audit

### What is already specified well

Candidate X supplies strong baseline requirements for searchable pickers, dialog containment, Escape and focus return, route heading focus, edit-result focus, Undo focus, programmatic lifecycle states, contextual labels, concise announcements, associated errors, touch targets, contrast, text resizing, reduced motion, and matching visual/keyboard/screen-reader order.

### Contracts still missing

- **Navigation semantics:** “modes” could be rendered as tabs, links, stepper buttons, or a select. These have different keyboard and history behavior. Because each mode is directly reachable and represents a substantial surface, use navigation links with `aria-current="page"`, not an application tablist.
- **Async focus:** generation completion, quote refresh, expiry, replacement resolution, and provider reconciliation must announce without stealing focus. Focus should move only after the user initiates a mode transition, submits an invalid form, or opens/closes a modal surface.
- **Focus fallback:** after removing a pantry claim, swapping away the triggering record, clearing claims, Undoing a structural edit, or reconciling a return, the original focus target may no longer exist. The source needs a deterministic fallback order: resulting record, nearest preceding peer, group heading, then page heading.
- **Duplicate representations:** a desktop rail and narrow summary disclosure must not both remain exposed to accessibility APIs. One source of truth should move responsively or one duplicate must be hidden both visually and semantically.
- **Live-region cadence:** “one concise result” is good intent, but multiple generic live regions can still speak the same transition. The system needs one polite queue for progress/success and one assertive region only for blocking errors, with deduplication and replacement of obsolete messages.
- **Undo:** a keyboard-reachable Undo notice needs a duration and persistence contract. A short auto-expiring toast would fail keyboard and screen-reader users. It should persist until the next committed change, explicit dismissal, mode transition with an equivalent Undo available, or a documented safe timeout that pauses on focus/hover.
- **Touch scope:** “core” targets is ambiguous. Every interactive control, including disclosure chevrons, remove controls, fee details, menu triggers, and close buttons, needs a 44×44 CSS-pixel hit area or equivalent spacing without overlapping adjacent targets.
- **Images:** recipe images need either concise purpose-bearing alternative text when they communicate recipe identity or empty alternative text when adjacent text supplies the same identity. Image loading/failure must not shift or hide actions.

## 7. Prioritized findings

### P0 — blockers

No P0 is demonstrated by the source specification. Candidate X explicitly blocks misleading or unsafe transactional states and states broad accessibility outcomes. The concern is that several P1 gaps permit divergent, inaccessible renderings; they should not be promoted to observed P0s without implementation evidence.

### P1 — high-priority specification corrections

#### P1-1 — The four-mode shell has no prerequisite or history contract

- **Scope:** All widths and input methods; session states before proposal, before quote, after stale quote, and after provider return; transaction navigation.
- **Specification evidence:** The candidate says Brief, Week, Basket, and DoorDash review are “directly reachable,” but it does not define URLs/history, what a mode shows before prerequisites exist, whether unavailable modes are disabled, or whether returning restores page and focus position.
- **Impact:** Implementations can diverge into a linear stepper, disabled tabs, free navigation to blank screens, or route links with different recovery behavior. Disabled core navigation would conflict with direct reachability; blank advanced modes would undermine hierarchy and next-action clarity.
- **Cause:** Data lifecycle is specified more completely than surface lifecycle.
- **Confidence:** High.
- **Correction:** Define the modes as real navigation links in one `nav` landmark with `aria-current="page"`. Each mode is always operable. If its data prerequisite is absent, it renders a compact, non-error prerequisite state naming what is missing and one link to the required earlier mode. Each mode has one `h1`, one primary task action, a stable URL/history entry (or an explicitly equivalent browser-history contract), and a specified return position. Provider return replaces or appends a DoorDash-review history entry without creating a focus loop.
- **Acceptance test:** From a fresh session, activate every mode by pointer, keyboard, and screen reader at 320 px and 200% zoom. Each activation reaches a named `main` heading, exposes exactly one useful next action, never lands on an empty or disabled surface, sets `aria-current` once, and supports browser Back/Forward without losing decisions. Returning from DoorDash opens the correct review state and announces it once.

#### P1-2 — Week has two competing primary hierarchies

- **Scope:** Week; complete proposal and edited states; five-to-seven occasions and three-to-four batches; all widths.
- **Specification evidence:** The candidate requires five separate occasion records and also says each cook-batch summary carries recipe data and actions. It does not say whether a cook batch is nested in its source occasion, repeated beside linked leftovers, or rendered as a second list.
- **Impact:** The same recipe, portions, linked dinners, and actions can be duplicated. Speed-first users may not see the week at a glance; meticulous users and screen-reader users may have to reconcile two orders and repeated controls.
- **Cause:** Occasion and batch are both correct data entities, but no visual entity is declared primary.
- **Confidence:** High.
- **Correction:** Make a chronological occasion timeline/list the sole primary Week structure. A `cook` occasion contains the one interactive batch summary; each linked leftover occasion contains a compact source reference and its own `Change this dinner only` action. Batch-wide actions appear only on the source batch summary. A desktop contextual detail rail may show the selected batch, but it must not create a second accessible copy. At narrow width and 200% zoom, the same DOM order becomes a single column.
- **Acceptance test:** Render seven occasions, four batches, two long recipe names, and one unallocated-portion warning at 320, 375, 768, 1024, and 1440 CSS px and at 200% zoom. Every occasion appears exactly once in chronological order; every batch-wide action appears exactly once; each leftover programmatically names its source; reading, keyboard, and visual order match; and no horizontal scroll or truncated essential label occurs.

#### P1-3 — Long details and edits have no assigned surface type

- **Scope:** Recipe details, Swap batch, Change this dinner only, Edit portions, reject ingredient, settings, quote changes, and replacement approval; keyboard, screen reader, phone, and 200% zoom.
- **Specification evidence:** The candidate says these actions “expose,” “open,” or “show” dense information and separately mentions dialogs, sheets, popovers, and details, without mapping tasks to surfaces.
- **Impact:** A conforming renderer could place full recipes or multi-step impact previews in clipped popovers, nest dialogs, lose context on close, or create an unusable short dialog at 200% zoom.
- **Cause:** Generic overlay outcomes exist, but the interface architecture of secondary surfaces is absent.
- **Confidence:** High.
- **Correction:** Add a surface policy: inline disclosure for short read-only facts; a routable/nonmodal detail subview for full recipes; a single task sheet on wide layouts and full-viewport sheet on narrow/zoom layouts for multi-field edits and alternatives; and a modal confirmation only for short destructive decisions. Impact preview is the final section/step inside the existing edit surface, never a second dialog. Popovers are limited to short, single-selection lists. No nested modal surfaces are permitted. Define initial focus, accessible name, single scroll owner, Escape/close behavior, unsaved-change handling, and deterministic focus return for each type.
- **Acceptance test:** Complete every named detail/edit flow at 320 px, 1440 px, and 200% zoom using keyboard only and a screen reader. No surface is clipped, no nested dialog appears, all headings and actions are reachable in one scroll context, Escape follows the documented cancel rule, browser Back behaves consistently for routable details, and focus returns to the invoking or specified fallback element.

#### P1-4 — The fresh-start screen has two ambiguous skip/build actions

- **Scope:** Brief fresh start and rough-input state; phone, keyboard, and screen reader; primary speed-first path.
- **Specification evidence:** Blank input is valid, yet the screen includes both `Skip—I’m not sure` and `Build my week`. The source does not say whether Skip clears text, commits uncertainty, changes mode, or starts generation.
- **Impact:** Two controls can appear to perform the same primary action, obscure the fastest path, and introduce different announcements or revision behavior.
- **Cause:** A copy-level reassurance is modeled as a separate action without a distinct state transition.
- **Confidence:** High.
- **Correction:** Use one primary action, `Build my week`. Add persistent helper text that the field is optional and leaving it blank means nothing is confirmed at home. If the product retains `Skip—I’m not sure`, define it as a text-equivalent shortcut to the exact same generation event, place it as the only primary action when the field is blank, and do not also show an equally weighted Build action. Parsed non-safety pantry records remain nonblocking and collapsed behind a count/`Review interpreted items` disclosure unless the user opens them.
- **Acceptance test:** Starting clean, a user can generate with no pantry knowledge through one unambiguous primary control and zero committed pantry decisions. With rough input, unresolved non-safety amounts do not insert a required stop. Keyboard and screen-reader output presents one primary next action, one concise busy announcement, and no duplicate generation request after repeated activation.

#### P1-5 — Basket and quote density lack an attention-first disclosure hierarchy

- **Scope:** Basket and DoorDash review; dense complete, partial, changed, and replacement states; phone and 200% zoom; fast and meticulous users.
- **Specification evidence:** Basket details are collapsed, but a fresh quote must display every requirement, SKU, package, coverage value, availability state, replacement comparison, charge, total, and window. The source does not define the default line anatomy, ordering of blocking exceptions, expanded defaults, or relationship between line details and final review.
- **Impact:** Showing everything at once creates a long, repetitive wall of records; collapsing arbitrarily can hide blockers or material changes. Either choice can erode price and replacement confidence.
- **Cause:** Completeness requirements are not paired with visual prioritization rules.
- **Confidence:** High.
- **Correction:** Define an attention-first review hierarchy. The page order is: blocking/changed items; store, freshness, and window; delivered total and budget state; line list; charge breakdown; final action. Each collapsed line always shows ingredient identity, selected product, purchased quantity/coverage status, availability/replacement status, and line price. Per-batch contributions and nonmaterial metadata may expand. Blocking, unavailable, approval-required, automatically replaced, and changed lines start expanded and are linked from the error/change summary. Provide `Expand all details`/`Collapse optional details` without changing acceptance state. The final cart action remains after the complete review content in DOM order even if a non-covering action bar mirrors it visually.
- **Acceptance test:** With at least 20 lines, three fees, two replacements, one unavailable line, one changed package, long product names, and a total above target, the blocking items and total can be located without expanding unaffected lines; every required field remains available by keyboard and screen reader; expanding all creates no horizontal scroll at 320 px or 200% zoom; and cart creation stays unavailable until all specified review acknowledgements are complete.

#### P1-6 — There is no shared control taxonomy or action-priority rule

- **Scope:** All modes; buttons, links, fields, chips, badges, menus, pickers, disclosures, destructive actions, and states.
- **Specification evidence:** Candidate X names many controls and generic visual requirements but does not define when equivalent actions use the same primitive or how primary, secondary, destructive, disabled, loading, selected, and status treatments differ.
- **Impact:** Page-local interpretations can produce inconsistent sizes, competing primary buttons, interactive badges, nonsemantic link-buttons, tiny remove controls, and color-only distinctions.
- **Cause:** No minimal UI-system contract accompanies the interaction specification.
- **Confidence:** High.
- **Correction:** Adopt the primitive contract in section 8. In particular: one primary action per active surface; links navigate and buttons mutate/submit; danger is reserved for irreversible or broad-destructive actions; cancel is never styled as danger; icon-only controls require an accessible name and 44×44 hit area; chips perform one compact selection/removal function; badges are never interactive; multi-action pantry/order content uses records; native selects/radios are preferred unless search is material; menus contain secondary actions only and never hide the sole recovery action. Define default, hover, focus-visible, active, selected, disabled, busy, invalid, success, warning, and danger states with non-color cues.
- **Acceptance test:** Inventory every control in all evaluation walkthroughs. Each instance maps to one documented primitive and state; every surface has at most one primary action; no badge is focusable; no navigation is implemented as a mutating button; no required action is available only in a menu; all pointer targets meet the hit-area rule; and keyboard names, roles, values, expanded/selected/invalid/busy states are correct.

#### P1-7 — The shell does not resolve sticky, summary, keyboard, and safe-area collisions

- **Scope:** All modes at 320/375 px and 200% zoom; virtual keyboard open; blocking notice present; mobile summary/action region.
- **Specification evidence:** The candidate requires a persistent transaction, reachable summary, and mobile summary/action region that moves above the keyboard and never covers content. It does not define which regions are sticky, their priority, reserved space, or constrained-height fallback.
- **Impact:** Multiple fixed/sticky layers can obscure the last field, error, focused option, or cart action. Moving a fixed footer above the virtual keyboard can make the overlap worse.
- **Cause:** The desired outcome is stated without a shell layout or stacking contract.
- **Confidence:** High.
- **Correction:** Define one top shell in document flow, optionally sticky only when it leaves an agreed minimum content viewport; one narrow-layout summary disclosure beneath navigation; and at most one contextual bottom action bar. The bottom bar must reserve equal content padding, include safe-area inset, yield to modal surfaces, and become in-flow when a text field/virtual keyboard is active or when 200% zoom constrains height. Blocking messages remain in the main flow and are linked by an error summary rather than becoming another sticky layer. Define overlay, shell, and content stacking tokens and `scroll-margin` for focus targets.
- **Acceptance test:** At 320×568 and 375×667 CSS px, and at 1280×800 and 1440×900 at 200% zoom, repeat each form with the virtual keyboard, long validation text, an open disclosure, and a blocking notice. The active field, error, focused option, final record, and primary action can each be scrolled fully into view; no layer covers another; no horizontal scroll appears; and closing the keyboard causes no focus or scroll jump that loses context.

#### P1-8 — Focus and live-status rules do not cover async and disappearing targets

- **Scope:** Generation, apply/recalculate, remove/clear, Undo, quote resolve/expiry/refresh/change, cart creation, reload, multi-tab conflict, and provider return; keyboard and screen reader.
- **Specification evidence:** Candidate X defines several individual focus and announcement outcomes, but not precedence when events overlap, target removal, automatic async completion, announcement regions, deduplication, or Undo lifetime.
- **Impact:** Focus may jump on background completion or disappear after a mutation. Screen readers may hear duplicate progress, stale, change, and success messages, or miss a short-lived Undo action.
- **Cause:** Event-level requirements lack a shared feedback-state machine.
- **Confidence:** High.
- **Correction:** Add one focus policy and one feedback queue. User-initiated navigation moves focus to the new `h1`; opening/closing a modal follows its trigger contract; invalid submission moves focus to a focusable error summary; background completion never moves focus. When a target disappears, use the fallback order in section 6. Use one `aria-live="polite"` atomic status region for aggregate progress/success and one assertive alert only for newly blocking errors. Replace obsolete messages, deduplicate identical transitions, and do not announce countdowns, every row update, keystrokes, or intermediate recalculation. Keep Undo discoverable and operable under the persistence rule in section 6.
- **Acceptance test:** Run generation followed by an edit, Undo, quote refresh with changed lines, and provider reconciliation while focus is alternately in navigation, a field, a disclosure, and an action. Each committed result is announced once; intermediate row updates are silent; no async event steals focus; a removed target lands on the documented fallback; Undo remains reachable long enough to operate; and assertive output occurs only for a new blocking error.

#### P1-9 — Provider return conflates checkout abandonment and order cancellation

- **Scope:** DoorDash review after cart creation/handoff; confirmed, checkout-not-completed, order-cancelled, and unknown states; all inputs and widths.
- **Specification evidence:** The quote lifecycle uses `confirmed`, `cancelled`, or `unknown` on return. `cancelled` is described as “no order completed,” while the failure table separately describes login/redirect cancellation as `Checkout not completed`. A provider-level order cancellation after confirmation is not distinguished from abandoning checkout.
- **Impact:** The confirmation surface could incorrectly imply that no order ever existed, or show cart-recovery actions for an order that was placed and later cancelled. This is a high-trust UI state ambiguity.
- **Cause:** Provider status and user navigation outcome share one label.
- **Confidence:** High.
- **Correction:** Define distinct terminal/pending UI states: `cart_created_no_order`, `checkout_abandoned_no_order`, `order_confirmed`, `order_cancelled_after_confirmation`, and `status_unknown`. For confirmed orders, show an `Order confirmed` heading, provider order identifier, provider-confirmed paid/order amount, accepted delivery window or current provider status, confirmation time, and a `View/manage in DoorDash` link; remove Candidate X cart-creation controls. For checkout abandonment, say `Checkout not completed—no order confirmation received` and offer reopen/status-check recovery. For post-confirmation cancellation, show the provider cancellation status and management/support link without saying no order existed. Unknown must never use success styling or reuse a reviewed quote total as a paid total.
- **Acceptance test:** Inject each provider result plus a delayed/out-of-order callback. The page exposes exactly one mutually exclusive heading and status, correct identifier/amount terminology and action set, one announcement, and no success icon/color for unknown or abandoned states. A confirmed or subsequently cancelled order never exposes `Create DoorDash cart`; an abandoned checkout never says `Order cancelled`; and a reviewed quote total is not labeled paid unless the provider confirms it.

### P2 — medium-priority specification corrections

| ID | Gap and impact | Spec-level correction |
| --- | --- | --- |
| P2-1 | During `recalculating with last version visible`, it is unclear which controls remain operable and whether old and pending values can mix. | Mark the affected region busy, label the visible content `Previous version—updating`, disable only mutation controls that could conflict, keep navigation/recovery available, and commit all resulting values atomically. |
| P2-2 | Empty/prerequisite states for Week, Basket, and DoorDash review are absent despite direct reachability. | Supply concise empty-state copy, retained summary content, and one action to satisfy the prerequisite; do not use error styling for an expected not-yet-started state. |
| P2-3 | Multiple simultaneous notices—storage unavailable, stale quote, multi-tab conflict, above ceiling, and unavailable line—have no visual priority or aggregation rule. | Order notices as safety/data integrity, transactional blocker, warning, then informational; aggregate related line issues into one summary with anchors and avoid stacked duplicate banners. |
| P2-4 | `Start fresh`, `Clear current pantry claims`, and `Forget this browser` have different reversibility/privacy meaning but share a broad destructive-reset statement. | Define separate confirmation copy and recovery. `Forget this browser` must disclose immediate local deletion and must not retain a hidden Undo snapshot; reversible plan/pantry resets may expose Undo. |
| P2-5 | Date, timezone, expiry, price, unit, long-name, and large-number formatting are not normalized. | Specify locale-aware formatting, unambiguous absolute date/time plus timezone, stable unit labels, wrapping rather than essential truncation, and `tabular-nums` only where comparison benefits. |
| P2-6 | Recipe image behavior is unspecified and could compete with critical information or have redundant alternative text. | Give images a bounded aspect ratio and reserved space; make them optional at narrow/zoom layouts; use empty alt when adjacent recipe text is equivalent and meaningful alt only for distinct information. |

### P3 — polish corrections

| ID | Gap and impact | Spec-level correction |
| --- | --- | --- |
| P3-1 | No line-length or vertical-rhythm guidance exists for long recipe instructions and dense record metadata. | Set readable prose measure, consistent heading/label spacing, and a compact record spacing variant that does not reduce hit areas. |
| P3-2 | Icons, thumbnails, badges, and fee rows could produce uneven alignment when labels wrap. | Define icon size/alignment, reserve status-marker space only where needed, align numeric comparisons by baseline, and let labels wrap naturally. |

## 8. Recommended interface architecture and UI system

### Novelty ledger

| Concept | Provenance | Status |
| --- | --- | --- |
| Four directly reachable modes in one persistent planning transaction | Candidate-supplied | Preserve and clarify |
| Compact cross-mode transaction summary | Candidate-supplied | Preserve with responsive disclosure rules |
| Chronological Week with batches and linked leftovers | Candidate-supplied data model; source-derived visual hierarchy | Select |
| Attention-first Basket and DoorDash review | Source-derived correction from Candidate X density and blocking-state rules | Select |
| Explicit detail/edit surface taxonomy | Source-derived correction from Candidate X named interactions | Select |
| Single-page continuous workspace replacing all modes | Source-derived radical alternative, not independent invention | Reject for this candidate |

### Architecture alternatives

| Direction | Model and implications | Strength | Principal failure mode and falsification |
| --- | --- | --- | --- |
| A. Incremental four-mode shell | Keep the candidate’s four modes and let each implementation choose cards, dialogs, and summaries, adding only component styles. | Lowest conceptual change. | Fails if Week still duplicates batches/occasions, dense quote records dominate, or mobile overlays differ by feature. A component inventory showing multiple surface/focus patterns would falsify adequacy. |
| B. Structured transaction shell **(recommended)** | Keep four navigation links; use one chronological Week, one attention-first Basket/review hierarchy, one responsive summary, and the explicit surface taxonomy below. | Best continuity, responsive resilience, and accessibility while preserving the candidate’s product model. | Fails if the summary or detail rail duplicates accessible content, if fast users cannot find the next action, or if meticulous users cannot reach full traceability without losing place. Full walkthroughs and representative-user tests should falsify or confirm it. |
| C. Single scrolling workspace | Replace modes with one long page that progressively reveals Brief, Week, Basket, and fulfillment. | Makes transaction order and prior context visible. | Dense plans and quotes create extreme scroll length, direct return/deep-link semantics weaken, and provider reconciliation can land ambiguously. Reject unless testing shows four-mode navigation itself is the dominant failure. |

Direction B is the strongest specification-level correction. It changes rendering hierarchy, not the core product, lifecycle, or data model.

### Recommended surface map

| Mode/surface | Primary structure | Responsive behavior | Primary action |
| --- | --- | --- | --- |
| Brief | Single form column with optional brief, helper text, collapsed settings summary, and optional interpreted-item review | Same reading order at all widths; cap prose/form measure | `Build my week` |
| Week | Chronological occasion timeline; batch summary nested only in its source cook occasion; leftover source references | Optional nonduplicating detail rail only when it fits; one column otherwise | `Review basket` when complete |
| Basket | Grouped records with uncertainty/blockers first and contribution/package details disclosed in place | Records stack; no table scroll; bulk disclosure controls remain in flow | `Check DoorDash` when ready |
| DoorDash review | One staged page: serviceability, resolution, final quote review, cart-created handoff, provider result. Only the active stage is expanded; completed stages are concise summaries. | Same DOM sequence; dense lines use attention-first disclosure | State-specific: resolve, create cart, continue, or manage/check status |
| Recipe details | Routable or history-aware nonmodal subview | Full-width on narrow/zoom; optional contextual rail on wide screens without duplicate DOM | Back/close to invoking batch |
| Edit/alternative task | One task sheet with impact preview as final section | Side sheet only when width and height fit; otherwise full-viewport sheet | Apply named change |
| Destructive confirmation | Short modal confirmation | Centered only when it fits; full-width bounded sheet otherwise | Explicitly named destructive action |

### Minimal UI-system contract

The candidate does not need a large design-system project. It needs a small semantic vocabulary:

- **Tokens:** text/background/border/focus plus success/warning/danger/info foreground/background/border triples; a spacing scale; readable and compact type/line-height pairs; small/medium radii; target size; shell/action heights; safe-area inset; and content/shell/overlay stacking layers.
- **Button:** primary, secondary, tertiary, and danger variants; regular and compact visual density with the same minimum hit area; loading label that preserves width; disabled reason available near the control when material.
- **Field:** label, optional marker where useful, help, control, unit, inline error, and error-summary anchor. Text, number, address, and search share this anatomy.
- **Choice:** native radio/select first; combobox only for searchable sets; menu only for secondary commands; disclosure for show/hide content. Each has one keyboard contract.
- **Record:** consistent heading, essential summary, status badge, metadata, disclosure, and action area. Occasion, pantry, basket, quote, and comparison records specialize this primitive without changing action order.
- **Badge/chip:** badge is static status with text and optional icon; chip is one compact selection/removal interaction; neither substitutes for a button row or record.
- **Alert/status:** inline alert for persistent visible state; focusable error summary for submission/blocking groups; one polite live status queue; one assertive blocking-error channel; non-expiring or safely persistent Undo notice.
- **Overlay:** short modal confirmation, short popover list, and long task sheet are distinct primitives with defined scroll, focus, close, and stacking behavior.
- **Navigation/summary:** one navigation landmark with links and current state; one transaction-summary instance that repositions or discloses responsively rather than duplicating.

### Global state and responsive rules

1. One page heading and one primary action exist per active surface.
2. Blocking states are surfaced before dependent content and linked to the affected object.
3. Background state changes update visible labels and the single live-status queue but never steal focus.
4. Available CSS width, not device identity, controls reflow. At widths where four navigation links do not fit, they form a two-column wrapping list.
5. A wide layout may add one contextual rail only when the main column retains a usable record width. At 200% zoom, it collapses into source order.
6. Tables are an enhancement only where every required column fits. The canonical accessible structure is a labeled record list, so reflow does not reorder or omit fields.
7. No essential action depends on hover, swipe, drag, color, icon, truncation, or a menu.
8. No long-form content or multi-step edit uses a popover, and no modal launches another modal.

### Strong failure modes that should falsify the recommendation

Direction B should be rejected or revised if validation finds any of the following:

- speed-first participants cannot identify the one next action on Brief, Week, or DoorDash review without opening the summary;
- meticulous participants cannot trace a line to its contributing batches and package coverage, then return to the same review position;
- Week requires reconciling duplicate batch and occasion representations;
- 320/375 px or 200%-zoom use produces horizontal scrolling, more than one competing scroll owner, covered focused content, or an unreachable action;
- screen-reader output repeats responsive summary/detail content or emits more than one announcement for a committed transition;
- keyboard users lose focus after remove, swap, Undo, quote refresh, or provider return; or
- users mistake a cart, abandoned checkout, or unknown status for a confirmed or cancelled order.

## 9. Verification matrix

All rows are future acceptance checks; none was executed during this source audit.

| Route/surface and state | Width/input | Components/states under test | Expected outcome |
| --- | --- | --- | --- |
| Brief, fresh blank | 320/375, keyboard, screen reader | Navigation, optional field, settings disclosure, primary action | One primary build action; blank meaning is explicit; no required pantry decision; focus and busy announcement occur once |
| Brief, rough input and safety ambiguity | 375 and 1440 at 200% | Parsed records, badges, candidate picker, blocking error | Non-safety records do not block; safety ambiguity is associated, summarized, and focusable; controls wrap without clipping |
| Week, seven occasions/four batches | 320, 768, 1024, 1440, 200% | Timeline, batch record, leftovers, detail rail/disclosure | Each occasion and batch action appears once; source relationships are named; one reading order; no horizontal scroll |
| Week, long recipe detail | 320 and 200%, keyboard/screen reader | Detail subview, headings, instructions, back/focus | One scroll owner; complete content; stable Back and focus return; no dialog nesting |
| Week edit, preview/apply/failure/Undo | All target widths, keyboard | Task sheet, previous version, error summary, status, Undo | Atomic update; async does not steal focus; failure retains old version; Undo remains reachable and restores context |
| Basket, four groups and partial pantry | 320, 375, 1440 at 200% | Group headings, records, amount editor, package/fee delta | Attention order is clear; detail is available; record actions and errors have item context; no clipped numeric content |
| DoorDash, 20-line fresh quote | 320, 1024, 1440, 200%, screen reader | Store/window, total, lines, disclosures, fees, final action | Essential summaries stay visible; all details reachable; final action follows review in DOM; one current-quote state |
| DoorDash, unavailable/replaced/changed/above ceiling | 375 and 200%, keyboard | Blocking summary, comparisons, approval, ceiling action | Exceptions start expanded and link to records; statuses are non-color; cart is blocked with a named reason and recovery |
| Overlay edge and constrained height | 320×568 and 200% | Picker, popover, task sheet, confirmation, virtual keyboard | Collision/portal rules hold; one scroll owner; focused item and footer reachable; no overlap or nested modal |
| Reload, stale refresh, multi-tab conflict | 375 and desktop, screen reader | Persistent notices, summary, stale quote, conflict actions | Notice priority is coherent; decisions remain; cart stays blocked; restored/refresh result is announced once |
| Cart request timeout/idempotent retry | All inputs | Busy/unknown state, retry, identifiers | Repeated activation cannot duplicate effect; retry remains disabled until safe; no success styling or wording |
| Provider return matrix | 320, desktop, keyboard/screen reader | Abandoned, confirmed, post-confirm cancellation, unknown | Mutually exclusive heading/action set; provider facts use correct terminology; focus enters heading and status is announced once |
| Text/contrast/motion stress | Every mode at 200%, reduced motion, high-contrast mode | Focus, badges, errors, disabled/busy, long labels | Essential labels/actions remain; state is not color-only; focus is visible/unclipped; motion is unnecessary for comprehension |

## 10. Prioritized action list

### P0

- None established in the source specification.

### P1 — required before blinded persona validation

1. Add the navigation, prerequisite, history, and mode-entry contract.
2. Select the chronological Week hierarchy and eliminate duplicate batch/action representations.
3. Map every detail/edit flow to inline disclosure, nonmodal subview, task sheet, short popover, or confirmation dialog.
4. Resolve the Brief skip/build ambiguity and keep non-safety interpretation review optional.
5. Add attention-first Basket and quote disclosure rules for fast and meticulous review.
6. Add the minimal control taxonomy and one-primary-action rule.
7. Define responsive shell, sticky, safe-area, virtual-keyboard, overlay, and 200%-zoom behavior.
8. Add shared focus fallback, async focus, live-region, and Undo-lifetime rules.
9. Separate checkout abandonment, confirmed order, post-confirmation cancellation, and unknown provider status.

### P2 — complete before implementation acceptance

- Define busy/previous-version interaction rules, expected empty states, simultaneous-notice priority, destructive/privacy recovery, locale formatting, and image behavior.

### P3 — finish in visual-system specification

- Define readable line length, record rhythm, icon alignment, image alignment, and wrapped numeric/label treatment.

### Cross-discipline dependencies

- Product/fulfillment must confirm the exact provider status vocabulary and whether DoorDash can return a true post-confirmation cancellation separately from checkout abandonment.
- Product and engineering must agree whether mode/detail state has stable URLs or an equivalent browser-history contract.
- Engineering must verify overlay top-layer/portal behavior, virtual-keyboard detection/fallback, revision-safe async announcements, and single-source responsive content.
- Accessibility verification must include keyboard-only and screen-reader walkthroughs, not static semantic inspection alone.
- Representative-user testing should compare time to first proposal, Week comprehension, basket/quote scanning, edit recovery, and cart-versus-order understanding as required by the convergence protocol.

**Readiness statement:** revise Candidate X first, then begin blinded persona validation. The P1 changes clarify its intended interface without changing its durable product contract.
