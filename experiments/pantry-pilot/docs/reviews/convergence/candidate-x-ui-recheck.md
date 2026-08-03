# Candidate X UI recheck

## Verdict

**No-go for blinded persona validation until one narrow contradiction is corrected.** The revised [Candidate X](candidate-x.md) substantively implements the [original UI review](candidate-x-ui-review.md): seven of nine P1s are resolved, two are partially resolved, five of six P2s are resolved, and one P2 is partially resolved. No finding remains wholly unresolved.

The partial dispositions all come from the same issue: the prerequisite table classifies its emphasized control as a navigation link but includes `Check DoorDash`, while the component taxonomy says mutating/submitting controls are buttons and the serviceability contract makes `Check DoorDash` initiate serviceability. This is a source-spec contradiction, not a rendered observation. Once corrected, no further source-level UI blocker identified in this recheck would prevent blinded validation.

## Method and limitation

This recheck compared only the revised [Candidate X](candidate-x.md), the [original UI review](candidate-x-ui-review.md), and the [UI resolution ledger](candidate-x-ui-resolution.md). No rationale, persona report, implementation, screenshot, browser, assistive technology, or rendered surface was inspected. “Resolved” therefore means the candidate now contains a coherent normative contract; it does not mean implementation acceptance tests have passed.

## P1 disposition recheck

| Finding | Status | Exact Candidate X evidence | Recheck |
| --- | --- | --- | --- |
| P1-1 — Four-mode shell, prerequisites, and history | **Partially resolved** | [Navigation and information structure](candidate-x.md#navigation-and-information-structure) defines stable `/plan/*` links, one `nav`, one `aria-current`, operable modes, `main`/`h1`, history, focus, and provider return. [Prerequisite states](candidate-x.md#prerequisite-states) supplies neutral states and retained context. | The core contract is present. However, the prerequisite-table heading says its emphasized next action is a “navigation link” while its DoorDash row permits `Check DoorDash`, which is not navigation under the candidate’s own taxonomy. |
| P1-2 — Competing Week hierarchies | **Resolved** | [Complete default proposal](candidate-x.md#complete-default-proposal) makes the chronological occasion list the “sole primary Week structure,” renders every occasion once, gives the cook occasion the one interactive batch record, limits leftovers to a linked source reference and occasion action, and prohibits rail duplication. | The visual, DOM, keyboard, and screen-reader hierarchy is deterministic at source level. |
| P1-3 — Unassigned detail/edit surfaces | **Resolved** | [Detail and edit surface taxonomy](candidate-x.md#detail-and-edit-surface-taxonomy) maps facts, recipes, edits, quote comparisons, selections, and destructive decisions to disclosures, routable subviews, task sheets, in-page stages, popovers, and modals. It defines scroll, heading, close/back, focus, dirty-state, history, and no-nesting rules. | The named long flows in [Week edits](candidate-x.md#3-week-edits) use that taxonomy, and the overlay contract supplies narrow/zoom behavior. |
| P1-4 — Ambiguous Skip versus Build | **Resolved** | [Fresh start](candidate-x.md#fresh-start) removes Skip, gives the optional field explicit blank-state helper text, and exposes one primary `Build my week`. [Rough input](candidate-x.md#rough-input) keeps non-safety interpreted records collapsed and nonblocking. | Fast and meticulous paths now share one unambiguous entry action. |
| P1-5 — Basket/quote disclosure hierarchy | **Resolved** | [Basket and pantry reconciliation](candidate-x.md#4-basket-and-pantry-reconciliation) specifies attention-first DOM/group order, collapsed-record essentials, affected-record expansion, disclosure-only bulk controls, and one final action. [Quote lifecycle](candidate-x.md#quote-lifecycle) specifies staged review and the order blockers → store/window → total → lines → charges → cart action. | The candidate preserves complete traceability without requiring every unaffected record to start expanded. |
| P1-6 — Shared controls and action priority | **Partially resolved** | [Component and action taxonomy](candidate-x.md#component-and-action-taxonomy) defines links, buttons, danger, fields, choices, records, chips, badges, notices, one-primary rules, states, accessible names, and menu boundaries. | The taxonomy itself is strong, but [Prerequisite states](candidate-x.md#prerequisite-states) contradicts it by classifying possible `Check DoorDash` submission as a navigation link. |
| P1-7 — Sticky, overlay, safe-area, and keyboard collision | **Resolved** | [Reflow](candidate-x.md#reflow) defines wrapping navigation, canonical record reflow, a 640 px main/300 px rail fit rule, and one-column zoom behavior. [Shell, sticky, overlay, and virtual-keyboard contract](candidate-x.md#shell-sticky-overlay-and-virtual-keyboard-contract) limits sticky layers, defines height fallbacks, reserved padding, safe areas, stacking, top-layer overlays, single-scroll sheets, and focus obstruction margins. | The source now covers phone, intermediate width, desktop, constrained height, and 200% zoom coherently. |
| P1-8 — Async focus, live status, and Undo | **Resolved** | [Undo](candidate-x.md#undo) defines one non-expiring, relocating, nonduplicated instance. [Keyboard and focus](candidate-x.md#keyboard-and-focus) defines async noninterference and missing-target fallback. [Semantics and status](candidate-x.md#semantics-and-status) defines one polite queue, one newly-blocking assertive channel, transition/revision deduplication, and silence for intermediate chatter. | Focus entry, return, disappearance, async completion, status cadence, and Undo lifetime are all normatively covered. |
| P1-9 — Provider return state conflation | **Resolved** | [Quote lifecycle](candidate-x.md#quote-lifecycle) names five distinct post-cart/return states. [Provider state after cart creation or return from DoorDash](candidate-x.md#provider-state-after-cart-creation-or-return-from-doordash) defines mutually exclusive headings, facts, terminology, actions, callback ordering, and single announcements. | Checkout abandonment, confirmation, later cancellation, and unknown status can no longer share success/cancellation language. |

## P2 disposition recheck

| Finding | Status | Exact Candidate X evidence | Recheck |
| --- | --- | --- | --- |
| P2-1 — Previous version during recalculation | **Resolved** | [Week edits](candidate-x.md#3-week-edits) marks the affected region busy, labels `Previous version—updating`, disables only version-dependent mutations with a reason, prevents mixed versions, commits atomically, and restores/focuses the prior valid state on failure. | The committed and pending versions are distinguishable and recoverable. |
| P2-2 — Expected empty/prerequisite states | **Partially resolved** | [Prerequisite states](candidate-x.md#prerequisite-states) supplies neutral headings, retained context, and one emphasized next control for Week, Basket, and DoorDash review. | Week and Basket are resolved. The DoorDash row is semantically inconsistent because it is scoped to “before basket readiness,” labels the control a navigation link, yet includes the serviceability action `Check DoorDash`. |
| P2-3 — Simultaneous-notice priority | **Resolved** | [Empty, failure, and partial-success behavior](candidate-x.md#9-empty-failure-and-partial-success-behavior) orders safety/data integrity, blocker, warning, then information; aggregates related issues; and prohibits competing sticky messages. [Semantics and status](candidate-x.md#semantics-and-status) applies the same announcement priority. | Visible and announced notice ownership is consistent. |
| P2-4 — Destructive/privacy scope | **Resolved** | [Retention and privacy](candidate-x.md#retention-and-privacy) distinguishes recoverable Start fresh and pantry clear from immediate, browser-wide, non-undoable Forget. The [failure-state table](candidate-x.md#9-empty-failure-and-partial-success-behavior) gives each a separate consequence. | The source no longer implies a hidden recovery snapshot after privacy deletion. |
| P2-5 — Locale, dates, units, and long values | **Resolved** | [Formatting and images](candidate-x.md#formatting-and-images) defines quote-currency/locale money, absolute timezone-bearing times, stable units/precision, wrapping, and limited tabular numerals. | The contract covers reconciliation and zoom without essential ellipsis. |
| P2-6 — Recipe images | **Resolved** | [Formatting and images](candidate-x.md#formatting-and-images) defines a reserved 4:3 box, bounded size, lazy/nonshifting failure state, narrow/zoom omission priority, and decorative-versus-informative alternative text. | Images are explicitly subordinate to essential decision content. |

## New contradiction or regression

### C1 — `Check DoorDash` has incompatible role and prerequisite placement

The contradiction spans four candidate sections:

1. [Prerequisite states](candidate-x.md#prerequisite-states) titles the final column `Only emphasized next action (navigation link)`.
2. The DoorDash row is scoped to `DoorDash review before basket readiness` but lists `Check DoorDash` as a possible value.
3. [Component and action taxonomy](candidate-x.md#component-and-action-taxonomy) says links change URL/history while buttons mutate, submit, retry, apply, confirm, or cancel.
4. [Serviceability](candidate-x.md#serviceability) says `Check DoorDash` asks for address/serviceability context, and [Basket and pantry reconciliation](candidate-x.md#4-basket-and-pantry-reconciliation) calls it the Basket’s sole primary action.

Thus the same label can be interpreted as a navigation link or serviceability submission, and it appears in a row whose stated precondition means the basket is not yet ready for that submission. The [resolution ledger](candidate-x-ui-resolution.md#high-priority-resolutions) marks P1-1 and P1-6 accepted, but the revised normative candidate does not fully realize those dispositions.

No other new source-level UI contradiction or regression was identified in the P1/P2 recheck.

### Required correction

Make these semantics mutually exclusive:

- In the prerequisite table, allow only links to the earliest unresolved mode while the basket is incomplete; remove `Check DoorDash` from the `before basket readiness` row.
- State that once the basket is ready and serviceability has not started, the active DoorDash serviceability stage exposes one primary **button** named `Check DoorDash` (or rename a navigation-only control so it cannot be confused with that button).
- Keep the same rule in Basket: if its control submits serviceability context it is a button; if it only opens `/plan/doordash`, it is a navigation link with navigation wording.

Acceptance is source-checkable when every occurrence of `Check DoorDash` has one declared role and the prerequisite table no longer offers a fulfillment submission before its stated prerequisite is complete. Later rendered verification must still confirm the declared role, accessible name, focus destination, and single-primary-action behavior.

## Validation readiness

**Current decision: no-go.** The candidate should not enter blinded persona validation with an internally contradictory primary transition, because evaluators could reasonably imagine different Basket-to-DoorDash interactions and control semantics.

**After C1 is corrected: go.** All other original P1/P2 UI findings are normatively resolved in Candidate X, and this recheck found no additional source-spec blocker. Rendered keyboard, screen-reader, responsive, clipping, focus, and announcement acceptance remains future implementation verification rather than evidence supplied by this document.
