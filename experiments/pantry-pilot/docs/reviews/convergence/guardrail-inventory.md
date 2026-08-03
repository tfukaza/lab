# Round 1 guardrail inventory

## Purpose and decision boundary

This is a neutral inventory of the P0/P1 findings in six completed Round 1 reports. It groups findings by underlying failure mechanism, not by proposed remedy, and does not select a design, roadmap, or launch scope.

The [persona matrix](persona-matrix.md) declares the **solo weekly speed planner** as the primary launch persona and decision tiebreaker. That primary persona's Round 1 report is not yet available among the supplied inputs. Its priority disposition—including default-flow, information-density, delivery-sequence, and deferral decisions—is therefore explicitly left to the design owner. The classifications below are guardrail characterizations, not priority decisions.

Profile key:

- **Q** — [Quick-order pragmatist](round-1/quick-order-pragmatist.md)
- **N** — [Complexity-sensitive novice](round-1/complexity-sensitive-novice.md)
- **M** — [Meticulous plan auditor](round-1/meticulous-plan-auditor.md)
- **S** — [Solo budget variety cook](round-1/solo-budget-variety-cook.md)
- **F** — [Large-family coordinator](round-1/large-family-coordinator.md)
- **K** — [Keyboard-and-magnification returning cook](round-1/keyboard-magnification-returning-cook.md)

Frequency means only “how many of these six synthetic profiles raised a prioritized finding in this cluster.” It is not prevalence or priority. Severity is retained separately: a one-profile P0 remains a blocker for that profile. When one report bundled multiple root causes under one finding, that profile appears once in each applicable cluster. Incidental walkthrough observations and P2/P3 items are not counted.

## Current score table

Scores below are transcribed from the six reports on their shared 1–5 scale; no composite score or cross-profile weighting has been added.

| Profile | Task | Effort | Mental model | Serving | Price | Pantry | Revision | DoorDash | Accessibility |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Q | 1 | 2 | 2 | 2 | 2 | 2 | 3 | 1 | 2 |
| N | 1 | 2 | 2 | 1 | 2 | 2 | 1 | 1 | 2 |
| M | 1 | 2 | 2 | 1 | 1 | 2 | 1 | 1 | 3 |
| S | 1 | 3 | 2 | 2 | 2 | 2 | 3 | 1 | 3 |
| F | 1 | 2 | 3 | 1 | 2 | 2 | 2 | 1 | 2 |
| K | 1 | 2 | 2 | 1 | 2 | 1 | 1 | 2 | 1 |

## Deduplicated guardrail clusters

### G1. Fulfillment mapping and actionable DoorDash handoff are absent

- **Frequency / severity:** **6/6** — Q P0, N P0, M P0, S P0, F P0, K P1.
- **Classification:** **Universal / product-integrity.** The planning promise cannot reach a resolved, current, reviewable fulfillment outcome.
- **Profile-specific consequences:** Q, N, and S cannot complete the durable “source the gaps” job; M cannot reconcile packages and prices to a store-grade cart; F cannot verify family-scale package coverage; K cannot inspect named line items, current state, or an accessible recovery. The reports consistently preserve the current honest simulation/no-spend boundary even while rejecting it as completion.
- **Conflicting needs:** A fast summary conflicts with M's and K's need for inspectable line detail; an actionable handoff must also retain the no-purchase-without-confirmation safety valued across profiles. There is no reported support for implying success when nothing was sent.

### G2. Availability, substitution, and per-line recovery have no product state

- **Frequency / severity:** **6/6** — Q P0, N P0, M P0, S P0, F P0, K P1.
- **Classification:** **Universal / product-integrity**, with a **segment-specific safety** consequence for F.
- **Profile-specific consequences:** Q cannot apply bounded automatic-substitution rules; N encounters a terminal error without a plain-language action; M cannot audit quantity, package, price, recipe effect, or undo; S cannot recover an unresolved one-off line while preserving the other dishes; F cannot prove allergen or preparation safety; K cannot locate and resolve the changed line with preserved focus and state.
- **Conflicting needs:** Q favors bounded automation and speed, while N needs one obvious recovery, M needs an explicit before/after trace, F requires verified safety and confirmation, and K needs keyboard-perceivable status. The degree of automation conflicts; the need to name the affected line and avoid silent substitution does not.

### G3. The serving model conflates requested portions, per-recipe targets, base yield, and whole-batch output

- **Frequency / severity:** **6/6** — Q P1, N P1, M P0, S P1, F P0, K P0.
- **Classification:** **Universal / product-integrity** for undisclosed requested-versus-produced mismatch; **segment capability** for heterogeneous per-recipe targets.
- **Profile-specific consequences:** Q and N can request two servings but receive a larger meal unexpectedly; S can create more prepared food than limited storage permits; M cannot encode `[2, 2, 4, 2]` or audit intentional leftovers; F cannot encode `6/8/6` family dinners; K cannot encode or revise `2/4` using the required interaction mode. Ingredient quantities, package costs, cooking directions, and summaries inherit the ambiguity.
- **Conflicting needs:** Q and N benefit from a very simple default amount step, while M, F, and K require recipe-level control. Extra portions are unwanted burden for Q, N, and S but intentional leftovers for M, F, and K. Frequency is universal, but the acceptable overage differs by profile.

### G4. Pantry truth does not distinguish confirmed stock from defaults, uncertainty, hidden assumptions, or stale remembered facts

- **Frequency / severity:** **5/6** — Q P1, N P1, M P1, F P1, K P1.
- **Classification:** **Universal / product-integrity.** Pantry deductions can be based on claims the user did not make or cannot verify.
- **Profile-specific consequences:** Q's fast skip can activate unlabeled sample food and under-order; N must turn “some” into an exact number and can mistake seeded rows for owned food; M cannot audit silent `assumedOwned` exclusions such as garlic; F must guess quantities in a shared, stale pantry; K's restored relative expiry can remain active without confirmation or aging. Outcomes include wrong recommendations, false savings, shortages, duplicate purchases, and stale use-it-up ranking.
- **Conflicting needs:** Q values minimal entry and K values persistence, while N and F need an uncertainty state and M needs exact provenance. Remembered/default data reduces setup only if its status is trustworthy; the reports do not conflict on the need to expose what is being assumed.

### G5. There is no current, reconcilable delivered-cost contract before commitment

- **Frequency / severity:** **6/6** — Q P1, N P1, M P1, S P1, F P1, K P1.
- **Classification:** **Universal / product-integrity.** Grocery-only selection totals, prototype package prices, formulaic fees, and absent live deltas cannot support the reported delivered limits.
- **Profile-specific consequences:** Q can see a near-target grocery subtotal become an over-stretch delivered estimate; N cannot enforce a hard $40 ceiling or understand a later change; S cannot keep a three-dish set under $45 without rebuilding; M cannot trace source, store, timestamp, tax, separate fees, confidence, or cost per serving; F cannot verify family packages or a price change across $160; K cannot detect and review a change across $65 with accessible status.
- **Conflicting needs:** Early, low-effort guidance for Q and N conflicts with M's full provenance and fee audit. Lower-budget profiles are sensitive to small deltas, while F accepts a higher total when quantity and quality are defensible. A useful estimate and avoidance of false precision are both valued.

### G6. Planning state is volatile rather than durable and transactionally comparable

- **Frequency / severity:** **4/6** — Q P1, M P1, F P1, K P1.
- **Classification:** **Universal / product-integrity** for reload or ordinary-edit work loss; **segment capability** for cross-device continuation.
- **Profile-specific consequences:** Q loses meal count, selections, plan, and cart after a realistic interruption; M loses the result needed for a before/after ingredient or package audit when inputs change; F cannot continue a family plan from laptop to phone; K loses orientation when revision clears plan/cart without an anchored delta. Preserving selected IDs in some same-tab edits is a reported strength, but it does not cover these failure states.
- **Conflicting needs:** Local, no-account simplicity and user-controlled persistence may conflict with F's cross-device continuity. Immediate invalidation protects against displaying stale totals, while M and K need a retained, clearly versioned comparison rather than silent disappearance.

### G7. Bulk pantry clearing lacks confirmation or undo

- **Frequency / severity:** **1/6** — N P1.
- **Classification:** **Universal / product-integrity**, observed as a minority recovery blocker.
- **Profile-specific consequences:** N must first infer that seeded rows are examples and then use an irreversible action whose consequence is not previewed; an accidental activation increases re-entry effort and reduces trust.
- **Conflicting needs:** A one-action reset supports Q-like speed and clean-start testing, while a complexity-sensitive user needs reassurance around destructive actions. The reports do not establish the preferred recovery mechanism.

### G8. Raw allergen identity and safety provenance can be lost across normalization

- **Frequency / severity:** **1/6** — F P0.
- **Classification:** **Segment-specific safety.** Low frequency does not reduce the consequence of the required peanut-allergy case.
- **Profile-specific consequences:** F reports that upstream “peanut oil” becomes generic “cooking oil,” while recipe, package, cart, and substitution shapes lack an allergen invariant. A recipe or replacement can therefore appear safe without evidence, exposing a child to a potentially severe hazard.
- **Conflicting needs:** Broad ingredient normalization and simple labels support matching and low-friction selection, while allergy safety requires preserving raw identity, unknown status, and end-to-end traceability. A preference-style treatment is incompatible with F's hard constraint.

### G9. The pantry picker lacks a complete keyboard and focus contract

- **Frequency / severity:** **1/6** — K P0.
- **Classification:** **Segment-specific accessibility.** This is source-predicted and remains a blocker until rendered falsification testing says otherwise.
- **Profile-specific consequences:** K may lose focus when the conditionally rendered search input closes, cannot traverse results with a standard composite-widget key model, and may have to restart tab navigation or use a tiring pointer.
- **Conflicting needs:** A compact type-to-select interaction may reduce pointer steps for some users, while K requires stable focus, standard keyboard traversal, and programmatic state. The reports do not show a conflict between those capabilities when correctly implemented, only an unverified implementation choice.

### G10. Fixed-width pantry layout and hidden step navigation obstruct narrow-phone and 200%-zoom recovery

- **Frequency / severity:** **2/6** — K P0, N P1.
- **Classification:** **Segment-specific accessibility.** It affects both magnification reflow and the novice phone path.
- **Profile-specific consequences:** K is predicted to require two-dimensional scrolling and risk clipped edge popups while core navigation disappears; N faces a horizontally scrolling, multi-column pantry form and no visible product path back after misunderstanding servings.
- **Conflicting needs:** M benefits from dense tabular inspection, while N needs a simple phone sequence and K needs single-direction reflow with persistent orientation. Screen-space pressure conflicts with always-visible navigation, but hidden recovery has disproportionate cost for N and K.

### G11. Dynamic recalculation, invalidation, and failures lack an accessible status and focus model

- **Frequency / severity:** **1/6** — K P1.
- **Classification:** **Segment-specific accessibility.** This is distinct from whether the underlying recalculation is mathematically correct.
- **Profile-specific consequences:** K cannot reliably determine that selection counts, totals, plan invalidation, errors, or cart outcomes changed without rescanning; revision has no logical focus destination or identified basket delta.
- **Conflicting needs:** Quiet automatic updates reduce interruption for speed-oriented users, while keyboard/magnification use requires changes to be perceivable and anchored. Excess announcement can itself add burden, so frequency and granularity remain unresolved.

### G12. Pre-selection recipe information is insufficient for novice cookability decisions

- **Frequency / severity:** **1/6** — N P1.
- **Classification:** **Segment capability.** It is a completion blocker for the novice scenario rather than a universally requested density level.
- **Profile-specific consequences:** N cannot compare mildness, difficulty, equipment, missing ingredients, yield, or complete instructions before choosing; some recipes may lack an in-product method entirely. A requirement discovered after selection is an explicit abandonment trigger for this profile.
- **Conflicting needs:** N needs plain-language decision support before commitment, Q wants payoff with very few decisions, and M explicitly rejects putting every audit datum permanently on each card. The reports support different disclosure depth and timing, not one universally preferred density.

### G13. Aggregation discards per-recipe lineage and selected-set marginal effects

- **Frequency / severity:** **2/6** — M P1, S P1.
- **Classification:** **Segment capability**, with explainability implications for product trust.
- **Profile-specific consequences:** M cannot trace a shared ingredient from each recipe through pantry deduction, package choice, or an isolated edit; S cannot see which dish creates a costly one-off, which purchases are reused, whether the set is genuinely varied, or the effect of replacing exactly one dish.
- **Conflicting needs:** M wants a detailed contribution ledger, while S wants a fast set-level signal and Q/N favor low density. Ingredient reuse lowers waste and cost, but S will reject reuse that makes dishes feel repetitive.

### G14. Waste, carryover, and pantry-savings outputs are not reproducible or storage-aware

- **Frequency / severity:** **2/6** — M P1, S P1.
- **Classification:** **Segment capability**, with a **product-integrity** aspect where a displayed percentage combines incompatible units.
- **Profile-specific consequences:** M cannot reproduce mixed-unit usage, truncated carryover, or savings valuations; S cannot tell whether a remainder fits limited cold storage, survives long enough, or supports another meal. The same package remainder is therefore unauditable for M and potentially burdensome waste for S.
- **Conflicting needs:** M values a complete ledger; S needs practical shelf-life, storage, and next-meal meaning; Q and N may be harmed by presenting all details at once. Cash minimization, package utilization, storage burden, and variety can point to different choices.

### G15. Shared-base mild/spicy portions cannot be represented

- **Frequency / severity:** **1/6** — F P1.
- **Classification:** **Segment capability.** It is required for the family scenario but not established as part of the shared launch core.
- **Profile-specific consequences:** F must manually split a six-serving dinner into four mild and two spicy portions, remember which finishing ingredients differ, and recalculate quantities and safety outside the product. The cart cannot distinguish shared-base demand from branch-only demand.
- **Conflicting needs:** A single undivided recipe is simpler for Q and N; F needs one shared base with traceable portion-specific finishes. The matrix explicitly allows segment-only capabilities to be deferred, but the absent primary report means this inventory does not make that disposition.

## Cross-profile reading

- **High-frequency integrity guardrails:** G1–G5 appear in at least five reports. They concern completion, truthful quantities, pantry deductions, and payable-cost confidence rather than stylistic preference.
- **Durability and auditability guardrails:** G6, G13, and G14 have lower frequency but affect whether users can recover, explain, and safely revise the plan.
- **Minority blockers preserved:** F's allergen-provenance failure (G8) and K's keyboard/focus and reflow failures (G9–G10) are P0 despite appearing in only one profile each at P0. N's destructive-action and cookability findings, K's status finding, and F's split-flavor capability remain visible at P1.
- **Primary-persona gap:** None of these frequency groupings can apply the matrix's primary-persona tiebreaker. Priority and scope remain design-owner decisions pending the primary report.

## Evidence and provenance limitations

This inventory read only the six linked Round 1 reports, the persona matrix, and the repository [README](../../../README.md). It did not inspect application source, run the product, rerun report fixtures, or consult other reviews or recommendations. Source-level claims here are therefore second-order summaries of the reports, not independently verified observations.

All six reports evaluated the same prototype family and stated that the required in-app browser was unavailable. Their rendered layout, focus, touch, performance, live-price, availability, substitution, and end-to-end DoorDash claims remain unobserved or source-predicted. The README independently frames the grocery catalog and delivery fees as prototype data and the DoorDash adapter as future work; that provenance explains the current boundary but does not resolve its reported task impact.

The six scenarios are deliberately chosen stress cases, not a population sample. Report frequency cannot estimate prevalence, and shared source evidence makes findings non-independent. P0/P1 labels express profile-specific task consequence, while the universal/segment classifications above are neutral synthesis judgments under the matrix's stated rule. Representative usability research, rendered accessibility testing, allergy-domain review, and live fulfillment validation remain necessary before any guardrail is treated as verified or any design disposition is finalized.
