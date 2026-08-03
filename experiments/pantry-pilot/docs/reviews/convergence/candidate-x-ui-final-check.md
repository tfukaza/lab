# Candidate X UI final C1 check

## Result

**Go for blinded persona validation. C1 is resolved.**

Review mode was focused and source-specification only. Status is complete. Evidence is source-inferred from the revised [Candidate X](candidate-x.md) and checked against the required correction in [the prior UI recheck](candidate-x-ui-recheck.md). No rendered interface, implementation, browser, keyboard, or assistive technology was inspected, so this confirms contract consistency rather than runtime behavior.

## Exact evidence

| C1 requirement | Revised Candidate X evidence | Status |
| --- | --- | --- |
| Prerequisite controls are navigation-only | [Prerequisite states](candidate-x.md#prerequisite-states) labels the sole emphasized control a navigation link. Week offers `Go to Brief`; Basket offers `Go to Week` or `Go to Brief`; DoorDash review before basket readiness offers exactly one of `Go to Brief`, `Go to Week`, or `Review basket`. `Check DoorDash` no longer appears in the table. | **Confirmed** |
| Ready Basket uses a navigation link | [Basket and pantry reconciliation](candidate-x.md#4-basket-and-pantry-reconciliation) places one emphasized `Go to DoorDash review` navigation link to `/plan/doordash` after all review content. It explicitly says Basket never submits address, serviceability, quote, or fulfillment work. | **Confirmed** |
| Only active serviceability owns `Check DoorDash` as a button | [Serviceability](candidate-x.md#serviceability) states that once Basket is ready, the active DoorDash serviceability stage owns one primary button, `Check DoorDash`. It submits the displayed serviceability context, is never a navigation link, and never appears before Basket readiness. | **Confirmed** |
| Link/button semantics agree system-wide | [Component and action taxonomy](candidate-x.md#component-and-action-taxonomy) states that links navigate and buttons mutate or submit. The prerequisite links, Basket link, and serviceability button now follow that rule without label or role overlap. | **Confirmed** |

The later provider-recovery control `Check DoorDash status` is a separately named status-query button, not the exact serviceability action `Check DoorDash`; it does not reintroduce C1.

## Final decision

**Go.** The single contradiction that caused the prior no-go has been removed. Candidate X now defines one unambiguous transition: prerequisite navigation link → ready-Basket `Go to DoorDash review` link → active-serviceability `Check DoorDash` submit button. No other design question was reopened in this final check.
