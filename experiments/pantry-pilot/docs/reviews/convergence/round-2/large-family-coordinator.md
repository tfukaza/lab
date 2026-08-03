# Round 2 — Large-family coordinator

## 1. Profile and evidence boundary

**Working model.** I need three dependable dinners for two adults and four children, with recipe yields of 6, 8, and 6; the eight-serving meal supplies leftovers, and one meal needs mild and spicy finishes without duplicating the recipe. A peanut allergy is non-negotiable. Pantry quantities may be wrong, weekday active time must stay below 40 minutes, and a delivered total up to $160 is acceptable when quantities are reliable. I start on a laptop, resume on a phone, and abandon if servings, allergy safety, substitutions, or work preservation are unreliable.

I read only the assigned persona, evaluator role, and Candidate X. Candidate X is a behavioral specification, so “specified” below is source-observed contract language; outcome statements are source-grounded predictions, not observations of a rendered product. No broad usability or accessibility validation was performed.

## 2. Task walkthrough

1. I enter six diners, three dinners/cook batches, 6/8/6 yields, the peanut allergy, mild/spicy split, uncertain shared pantry items, under-40-minute active time, and a $160 ceiling. At six diners, Candidate X specifies that larger values “stop before generation”; the settings and brief remain saved and the limit is named. Confidence is high that it will refuse honestly, but completion confidence is zero.
2. The peanut statement triggers “Is this an allergy/medical safety requirement or a preference?” Confirmation stops recommendation and ordering. This is the correct safety result and occurs before recipe, substitute, or fulfillment claims.
3. Mild/spicy language also stops generation until I choose one preparation for all portions or remove the requirement. That boundary is early and truthful, but it cannot preserve the intended split as a supported plan.
4. If tested independently, uncertain pantry quantities stay visible and in the order until resolved; a material quantity check explains package impact. In the combined task, no plan or Basket exists, so I cannot verify family-scale package coverage or the 6/8/6 deductions.
5. The $160 target/ceiling can be represented by editable settings, and the active ceiling would block excess totals. Because generation has already stopped, no current quote, fee breakdown, or family package total can be obtained.
6. An unavailable allergen-sensitive substitute is never allowed to become a cart line: disclosure of the allergy puts the session behind the unsupported safety boundary and blocks cart creation. This is safe, though it leaves only a manual continuation.
7. A laptop reload retains work, but Candidate X explicitly offers no cross-device transfer. The phone starts a new session; “Saved in this browser only” is truthful, yet this directly meets the persona’s work-loss abandonment condition.
8. Net result: the boundary is safe, mostly early, and honest. Work is retained locally, but the combined fallback is not specified as one portable, complete family brief, so it is not useful enough for this task.

## 3. Scorecard

| Dimension | Score | Rationale |
| --- | ---: | --- |
| Task completion | 1 | No proposal, package validation, quote, or order path can be completed for six diners with a hard allergy and split preparation. |
| Time and interaction effort | 3 | Refusal is early, but the contract does not guarantee that all simultaneous boundaries are summarized in one pass or offer one complete exit artifact. |
| Mental-model clarity | 4 | Limits, estimate/quote/cart distinctions, and safety stops are explicit. |
| Meal/serving control | 2 | Per-batch produced/allocated portions are strong in scope, but the required 6/8/6 plan is stopped at the diner limit. |
| Price and fee trust | 3 | The $160 ceiling can be explicit and quote accounting is rigorous, but this task never reaches a quote. |
| Pantry and waste trust | 3 | Uncertainty is conservatively retained, but family-scale deductions, package remainder, and coverage cannot be exercised. |
| Revision and recovery | 2 | Local work and Undo are strong; laptop-to-phone continuation is absent and the portable recovery contract is incomplete. |
| DoorDash handoff confidence | 2 | Unsafe or unresolved fulfillment is correctly blocked, but there is no usable handoff for this household. |
| Accessibility for stated needs | 4 | The specified reflow, focus, semantics, and error recovery are strong; no rendered implementation was available to verify them. |

## 4. What worked

- The six-diner, allergy, and split-preparation boundaries all occur before a misleading proposal or fulfillment claim.
- Allergy disclosure stops both recommendations and ordering; Candidate X never asserts allergen equivalence for replacements.
- Uncertain pantry stock defaults toward buying, avoiding an inferred-at-home shortage.
- Portion allocation, package coverage, quote freshness, and ceiling invariants are rigorous for supported plans.
- Unsupported states retain the brief/plan unless the user explicitly discards them.

## 5. Prioritized findings

**P0 — None within the declared boundary.** The requested order is unavailable, but Candidate X refuses before making unsafe quantity, allergy, or checkout claims. That is a scoped non-fit, not a safety failure.

**P1 — The combined unsupported-task fallback is not complete enough to act on.** Exact evidence: for more than four diners, “The brief and settings remain saved”; for allergy, the user may “edit the brief, download it, or start fresh”; for mild/spicy, the user must choose one preparation or remove the requirement. The contract never guarantees one boundary summary or one download containing all original requirements. This violates the need to preserve 6/8/6 yields, allergy, flavor split, pantry uncertainty, time, and budget together. Minimum acceptable outcome: before generation, show every detected blocker together and offer a clearly labeled manual-planning export containing the untouched brief plus those structured constraints, without recipes or safety claims. Falsification: submit all constraints at once; verify one pre-proposal boundary state names all three blockers, then download and compare every field and value with the input.

**P1 — Cross-device interruption loses the active planning transaction.** Exact evidence: “No cross-device transfer is offered,” “Saved in this browser only,” and another device “starts a new session.” This violates the stated laptop-to-phone need and the abandonment condition that selected meals or edits must not disappear between devices. Minimum acceptable outcome within the declared scope: warn before meaningful planning work that live resume is browser-local, preserve a portable boundary/manual artifact, and never imply the phone restored the session. Falsification: create and revise a brief on a laptop, interrupt, open on a phone, and verify the limitation was disclosed before investment and every required field is available through the promised portable fallback.

**P2 — Simultaneous-boundary recovery order is underspecified.** The allergy, diner, and preparation rules are each clear, but the contract does not say whether one masks the others or whether edits cause repeated stop/retry cycles. A single aggregated boundary state would reduce avoidable rework.

## 6. Three rejection arguments

1. “I still do not have correctly scaled 6/8/6 dinners or defensible family packages.”
2. “My phone cannot resume the work I did on my laptop.”
3. “When a peanut-sensitive item is unavailable, I get a safe stop but not one complete brief I can take elsewhere.”

## 7. Preserve / change / reject

- **Preserve:** the hard allergy stop and prohibition on allergen-equivalence claims.
- **Preserve:** explicit portion/package/quote invariants and conservative pantry uncertainty.
- **Change:** add one aggregated, portable unsupported-task exit that faithfully carries the full family brief across devices for manual use.
- **Reject:** expanding launch scope to six-person allergy-safe recommendations or automatic allergen substitutions; safe refusal plus a useful fallback is sufficient.

## 8. Acceptance tasks for the next round

1. Run one combined input containing six diners, 6/8/6, peanut allergy, mild/spicy, uncertain pantry, under 40 minutes, and $160; assert no proposal, quote, or cart is produced.
2. Assert the first boundary result names all incompatible requirements and retains the exact raw and structured brief.
3. Export the manual artifact and verify all constraints survive laptop-to-phone transfer without being labeled a supported or allergy-safe plan.
4. Disclose the allergy after an item becomes unavailable; verify the session immediately blocks recommendation/cart creation while retaining unaffected work and the manual artifact.

## 9. Synthetic-research limitation

This is a blinded specification-based simulation by one synthetic persona. It can expose contract gaps and falsifiable risks, but simulated convergence cannot replace representative usability research, implementation inspection, or testing with large-family coordinators managing real allergy and interruption conditions.

**Verdict: Reject for this persona, while accepting Candidate X’s launch-scope boundary as safe.** Advance only if the next round adds and verifies the unified portable fallback; do not require unsupported family/allergy planning.
