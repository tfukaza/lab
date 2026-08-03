# Convergence conflict map

## Decision frame

The immediate job is to turn a rough statement of what is available into five covered weeknight dinners and a trustworthy DoorDash review quickly. The expected result is a five-occasion plan with three cook batches, two explicit leftover dinners, editable exceptions, a current delivered total, and an earliest delivery window. The higher-level goal is to remove weeknight planning and shopping work without giving up control over what will be eaten, delivered, or charged.

The [solo weekly speed planner](../../../.agents/personas/primary-solo-weekly-speed-planner.md) is the launch default and preference tiebreaker. The other six profiles are structured stress tests, not equal votes or market evidence. Their findings remain binding when they expose universal integrity, accessibility, safety, or recovery failures. Segment-only capabilities may be bounded or deferred rather than added to the default path. This classification applies the protocol in the [convergence README](README.md) to the seven independent [Round 1 reports](round-1/).

## Shared outcome needs

These needs align across the profiles even when their preferred amount of detail differs.

| Shared need | Classification | Common contract | Why it is not a preference vote |
| --- | --- | --- | --- |
| A real fulfillment outcome | Universal product integrity | Every required purchase is mapped to a named, available product or remains visibly unresolved; a simulation, cart, handoff, and confirmed order are distinct states. | All seven tasks stop if the missing food cannot reach a reviewable DoorDash outcome. |
| Recoverable unavailability | Universal product integrity; safety-sensitive for constrained diets | Name the affected line, preserve all resolved work, offer bounded replacement/removal/replan, show the delta, and block confirmation while unresolved. | The desired automation level varies; silent substitution and terminal failure are unacceptable to every profile. |
| Serving and yield truth | Universal product integrity | Keep requested portions, recipe yield, produced portions, occasion allocations, and unallocated surplus separate. | Profiles disagree about desired quantities, not about whether surplus may be hidden. |
| Honest pantry provenance | Universal product integrity | Separate confirmed, uncertain, remembered, default, absent, and ignored facts; unconfirmed food cannot silently reduce the basket. | Minimal entry and detailed entry can coexist only if the product never turns convenience into false ownership. |
| Delivered-price truth | Universal product integrity | Distinguish estimate from current quote; expose all delivered charges, store, timestamp, changes, and budget status before confirmation. | Budgets differ, but every profile needs the payable quantity and price to reconcile. |
| Durable in-progress work | Universal product integrity for reload; segment capability for device transfer | Preserve the full same-browser planning transaction, restore it after reload, and refresh only time-sensitive quote fields. | Losing ordinary in-progress work is a core failure; cross-device continuation is a separate capability. |
| Reversible destructive actions | Universal product integrity | Bulk clear and material corrections require confirmation or immediate undo; failed recomputation retains the last good state. | A fast reset need not be irreversible. |
| Operable, perceivable core controls | Universal accessibility baseline | Keyboard operation, visible focus, semantic state, single-direction reflow, and understandable dynamic updates apply throughout the core task. | These are access requirements, not optional density preferences. |
| Complete cooking instructions and ingredient identity | Universal baseline with progressively disclosed depth | A selected or recommended meal must have usable instructions, yield, ingredients, time, and safety-relevant raw identity before commitment. | The amount shown initially can vary; the underlying information cannot be absent. |

## Compatible presentation preferences

The following preferences do not require separate products. One compact default plus progressive detail can satisfy them without changing the underlying truth.

| Tension | Compact layer | Progressive layer | Shared invariant |
| --- | --- | --- | --- |
| Fast summary versus meticulous audit | Show five occasions, three cook batches, key pantry uncertainty, delivered status/total, and the next action. | Expand a batch, ingredient, or price section into contribution, pantry deduction, package, remainder, provenance, and fee details. | Summary and detail read from the same versioned state and reconcile exactly. |
| One recommendation versus meaningful alternatives | Present one complete recommended week. | `Swap` opens candidates for the affected batch; `Other approaches` can expose cheaper, more varied, or lower-waste alternatives on demand. | Opening or dismissing alternatives never changes the plan. |
| Plain-language novice guidance versus expert density | Default to ordinary-language labels, one primary recovery, and short cookability facts. | Recipe details expose full ingredients, equipment, heat, instructions, source, scaling, and price lineage. | No critical requirement first appears after confirmation. |
| Quiet recalculation versus perceivable updates | Keep visual updates local and avoid announcing every keystroke. | After a committed edit, identify the affected occasions, basket lines, total, and undo action in a status region. | A user can determine what changed without relying on color, position, or memory. |
| Rough pantry entry versus exact pantry maintenance | Accept pasted approximate text, `not sure`, and skip. | Ask an exact quantity only for a material basket decision; offer a structured ledger for users who want to inspect it. | Uncertainty remains uncertainty until resolved. |
| Simple price headline versus full fee audit | Show current delivered total, budget status, quote freshness, and window. | Expand subtotal, promotions, delivery, service, small-order, bag, tax, tip, credits, and line deltas. | The headline equals the visible component sum. |
| Compact mobile flow versus dense laptop review | Use one-column cards/sections and a persistent compact summary on narrow or zoomed layouts. | Use wider comparison/ledger layouts only when space permits, while preserving reading and focus order. | No required information exists only in the wide layout. |

## Genuine conflicts and default decisions

These needs cannot all determine the default behavior. The primary launch job resolves preference conflicts; safety and accessibility constraints retain scoped protection.

| Genuine conflict | Default decision | Guardrail or boundary | Cost imposed |
| --- | --- | --- | --- |
| Recommended bundle versus browse-first construction | Generate one recommended five-occasion week; browsing is a `Swap` or explicit recovery action. | A user may open all recipes without discarding the proposal, filters, or scroll position. | Exploratory cooks do not get catalog browsing as the first surface. |
| Explicit weeknights versus no calendar commitment | Default to editable Monday–Friday occasion labels with linked leftovers; no calendar integration, reminders, or adherence tracking. | A non-weekly configuration may use neutral `Dinner 1…n` labels, but every leftover still names its source batch and safety window. | Calendar-averse users see schedule structure when using the five-night default; they are not enrolled in a calendar system. |
| Bounded automatic substitution versus line-by-line approval | Automatically apply only a verified, same-function replacement inside the disclosed quantity and price bounds; flag it and allow undo. Anything outside the bounds requires approval. | If a hard dietary/allergy constraint is entered, launch ordering stops at an explicit unsupported boundary rather than attempting automated safety reasoning. | Detail-first users may need to open the substitution trace; safety-constrained users cannot complete ordering in launch scope. |
| Minimal transient pantry versus persistent kitchen database | Store the in-progress planning transaction locally; a completed plan does not silently become a current pantry. Remembered facts are dated and inactive until reviewed. | No automatic freshness or ownership inference on a new plan. | Meticulous and cross-device households do not receive a durable synchronized pantry ledger. |
| Solo defaults versus family-scale configuration | Default to one diner, five occasions, and three cook batches. Optional plan settings support one to four diners and one to seven dinner occasions without entering the default path. | More than four diners, household member profiles, and coordinated multi-cook schedules are explicitly unsupported at launch. | The six-person family task cannot complete in launch scope. |
| One undivided batch versus mild/spicy portion branches | A cook batch has one recipe and one preparation path. | Shared-base flavor branches are deferred; users must select a recipe whose single preparation works for everyone or use an external adaptation. | The family 4-mild/2-spicy case is not representable. |
| Broad ingredient normalization versus allergy provenance | Preserve raw ingredient identity alongside canonical matching and never erase safety-relevant terms. | Pantry Pilot does not claim allergy-safe planning at launch; an allergy statement blocks recommendation and ordering with a clear explanation. | Some catalog simplification is lost; allergy-constrained households receive a safe refusal rather than a plan. |
| Same-browser simplicity versus cross-device continuation | Guarantee local reload, tab restoration, and DoorDash-return recovery for the current transaction. | Cross-device transfer and conflict resolution are deferred pending evidence. | Laptop-to-phone continuation is unavailable. |
| Exact hard ceiling versus early estimated guidance | Use a $70 delivered target and a $90 do-not-exceed ceiling in the default brief. Estimates guide; only a fresh quote can authorize confirmation. | A quote above the ceiling blocks confirmation until the user changes the plan or explicitly raises the ceiling. | The first proposal may be provisional and repriced before checkout. |

## Classification and scope map

The [guardrail inventory](guardrail-inventory.md) is a six-profile snapshot created before the primary Round 1 report was available. The table below converts its 15 clusters into launch treatment; primary-only architecture findings follow it. With the primary report included, G1–G3 and G5 affect 7/7 profiles, G4 affects 6/7, and G6 affects 5/7. Those updated counts describe synthetic coverage, not prevalence or priority.

| Cluster | Launch classification | Treatment | Default-path consequence |
| --- | --- | --- | --- |
| G1 fulfillment mapping/handoff | Universal | Required | Fresh resolved review before any completion claim. |
| G2 availability/substitution/recovery | Universal; safety-sensitive | Required | Per-line resolution with bounded automation and blocking unresolved state. |
| G3 serving model | Universal truth; broader household control is segment capability | Required in bounded scope | Batch and occasion allocations replace one global serving value. |
| G4 pantry provenance | Universal | Required | Rough/uncertain input is valid; no invented or silently active pantry. |
| G5 delivered-cost contract | Universal | Required | Estimate/quote/cart/order states and full delivered components. |
| G6 planning durability | Universal for interruption; segment capability for cross-device | Same-browser required; cross-device deferred | Restore exact draft and revalidate quote. |
| G7 destructive bulk clear | Universal | Required | Confirm or undo. |
| G8 allergen provenance | Segment-specific safety | Raw identity required; allergy planning explicitly unsupported | Allergy input stops the launch flow safely. |
| G9 keyboard/focus | Accessibility | Required | Standard patterns and stable focus. |
| G10 reflow/navigation | Accessibility | Required | One-direction reflow and visible edit routes at mobile/zoom. |
| G11 dynamic status/focus | Accessibility | Required | Announce committed material changes without chatter. |
| G12 novice cookability | Segment capability built through progressive disclosure | Scoped support | Plain summary plus complete accessible recipe detail before confirmation. |
| G13 ingredient lineage/marginal effects | Segment capability with trust value | Scoped support | Concise default deltas; expandable ledger. |
| G14 waste/carryover | Integrity for valid measures; segment capability for storage optimization | Replace invalid aggregate; scope storage advice to known facts | Show buy/use/remain and known storage guidance, not a synthetic waste percentage. |
| G15 shared-base mild/spicy | Segment capability | Deferred | Explicitly unsupported; no hidden manual split. |

Primary Round 1 adds three default-architecture distinctions that should not be hidden inside the broader clusters:

| Primary-only distinction | Classification | Treatment | Default-path consequence |
| --- | --- | --- | --- |
| Cook batch versus named dinner occasion/leftover allocation | Primary core architecture; serving truth remains universal | Required for the default | Five dinner occasions are not represented as five recipes or accidental surplus. |
| Recommended bundle versus user construction | Primary default preference | Required unless falsified | One complete week precedes catalog browsing; browse becomes swap/recovery. |
| Earliest delivery window and quote freshness | Primary completion requirement; freshness is universal fulfillment integrity | Required | A quote cannot be confirmable without a current window and expiry state. |

## Non-negotiable minority guardrails

- The [large-family report](round-1/large-family-coordinator.md) found raw `peanut oil` normalized to generic `cooking oil`. Raw identity must be preserved even though allergy-safe planning is out of launch scope. The safe launch response to an allergy is refusal, not a preference-style filter.
- The [keyboard and magnification report](round-1/keyboard-magnification-returning-cook.md) predicts focus loss and failed reflow. Source prediction still defines the accessibility contract; rendered keyboard, screen-reader, zoom, and popup-edge tests must falsify or confirm it before launch.
- The [complexity-sensitive novice report](round-1/complexity-sensitive-novice.md) identifies irreversible clearing and terminal recovery as blockers. A minority finding is enough to require undoable/described actions when the correction is universal and low-cost.
- No profile authorizes an unresolved simulation to appear complete or an order to be placed without an explicit, order-specific confirmation.

## Deferred capabilities, not hidden failures

- More than four diners; member profiles; child-specific meals; family portion matrices; shared-base flavor branches.
- Breakfast/lunch/snack scheduling and mixed meal-type plans; launch occasions are dinners.
- Allergy-safe, clinical, or condition-specific meal planning. Raw ingredient disclosure and truthful refusal remain required.
- Cross-device continuation, synchronized pantry, account-backed history, saved rotations, and cross-week optimization.
- Calendar sync, reminders, adherence tracking, subscriptions, and social features.
- Multi-store comparison, voice-only or conversation-only control, receipt/barcode capture, and automatic freshness surveillance.
- Refrigerator/freezer capacity optimization; known storage and safe-use facts remain required.

Deferral means the interface names the boundary before a user invests in a plan. It does not mean accepting input, producing an apparently valid result, and revealing the limitation at checkout.
