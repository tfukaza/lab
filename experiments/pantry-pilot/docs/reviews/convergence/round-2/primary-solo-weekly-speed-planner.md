# Round 2 — Primary solo weekly speed planner

## 1. Profile and evidence boundary

Working model: I am planning five weeknight dinners alone on a phone after work. I want a credible recommendation within 60 seconds and at most four pre-proposal decisions; three cook batches plus two explicit, food-safe leftover nights are welcome. I can type a rough pantry list but will not inventory exact amounts unless the basket materially changes. I want roughly $70 delivered, can accept up to $90 when the tradeoff is visible, and want the earliest practical DoorDash window. I need to swap one disliked dinner, adjust one batch without disturbing the week, avoid a one-use ingredient, safely resolve an unavailable item, and resume after interruption.

Evidence boundary: this is a blinded synthetic evaluation of Candidate X as a behavioral specification. I did not inspect a rendered product, implementation, rationale, or other reviews; statements below are source-grounded predictions, not visual observations or usability findings.

## 2. Task walkthrough

1. **Start and pantry:** I enter `rice, eggs, some spinach; not sure how much`. Brief accepts the rough text, preserves each original phrase, marks amounts uncertain, and lets me build without measuring. I expect uncertain items not to disappear from the order; Candidate X does exactly that and defers only materially consequential quantity questions. Confidence: high.
2. **Recommended week:** With defaults unchanged, `Build my week` should produce Monday–Friday, one diner, three cook batches, two source-linked leftover nights, and about 30 active minutes. Week makes occasions—not recipes—the chronological structure, identifies every leftover source and safe-use bound, and exposes full recipe details before Basket. Confidence: high if generation completes; at the 60-second boundary the specified timeout recovery replaces the required outcome.
3. **Swap one disliked dinner:** `Change this dinner only` alters one occasion; `Swap batch` correctly changes all occasions supplied by that batch. The impact sheet states added cooking/prepared work, estimate delta, and disposition of any freed portion. I can recover with Cancel or persistent Undo. Confidence: high, though a single-occasion leftover rejection may require more decisions than I want after work.
4. **Change portions/leftovers:** I edit one batch's produced and allocated portions. Candidate X preserves the invariant `produced = allocated + visibly unallocated`, blocks unsafe dates, and limits ingredient/package recalculation to that batch plus disclosed shared effects. Unrelated meals remain intact. Confidence: high.
5. **Reject a one-use ingredient:** The ingredient sheet offers keep, recipe-approved same-function alternative, or swap, with use/remain, instructions, affected occasions, and cash effects. It avoids unsupported “waste saved” claims. Confidence: high.
6. **Basket and pantry revision:** Uncertain pantry items remain grouped under `Not sure—check before order`; a material question explains the package consequence, partial confirmation shows package/fee changes, and skipping safely keeps the item in the order. Clear/cancel/confirm/Undo preserve the week. Confidence: high.
7. **Price and unavailable item:** DoorDash review shows one selected merchant, quote timestamps/timezone, every package and line price, all charges, delivered total, and earliest window. An in-bound replacement is visible and undoable; an out-of-bound replacement requires approval, and rejection preserves unaffected lines. Freshness, coverage, ceiling, and unresolved lines block cart creation correctly. Confidence: high for live quote trust, lower for the recommendation because Candidate X does not say a complete default proposal is rejected when its catalog estimate already exceeds $90.
8. **Handoff:** `Create DoorDash cart—no purchase yet` is revision-bound and idempotent. Cart created, abandoned checkout, confirmed order, cancellation, and unknown status are mutually exclusive and use accurate paid-versus-reviewed wording. Confidence: high.
9. **Reload/failure:** Reload restores the edited plan, pantry decisions, replacements, and identifiers while correctly making quote facts stale. Failed refresh retains the plan/list and blocks cart creation; generation, serviceability, storage, multi-tab, quote, cart, and provider failures all name a recovery. Same-browser persistence directly covers this persona's reload and DoorDash-return case. Confidence: high.

## 3. Scorecard

| Dimension | Score | Rationale |
| --- | ---: | --- |
| Task completion | 4/5 | All required stages and honest completion boundaries are specified. |
| Time and interaction effort | 3/5 | The default is compact, but at 60 seconds the flow can enter recovery without the credible proposal this persona requires; one-dinner unlinking can also add disposition work. |
| Mental-model clarity | 4/5 | Brief → Week → Basket → DoorDash review matches the job and remains directly navigable. |
| Meal/serving control | 5/5 | Occasion/batch separation, explicit allocations, safe-use bounds, scoped edits, and Undo are exceptionally clear. |
| Price and fee trust | 3/5 | Live-quote controls are strong, but the proposal contract does not explicitly prevent a knowingly over-$90 catalog estimate from being presented as the recommended complete week. |
| Pantry and waste trust | 5/5 | Rough claims, conservative deductions, contribution tracing, partial amounts, package remainder, and noninflated waste language fit the persona. |
| Revision and recovery | 5/5 | Atomic commits, last-good state, persistent Undo, stale-quote rules, reload, multi-tab protection, and targeted recovery are comprehensive. |
| DoorDash handoff confidence | 5/5 | Quote revision binding, idempotency, explicit no-purchase language, and provider-authoritative states prevent false completion. |
| Accessibility for stated interaction needs | 4/5 | The mobile/reflow, focus, target-size, semantics, and virtual-keyboard contracts are strong, but they remain unobserved specification claims. |

## 4. What worked

- The proposed week is genuinely five dinner occasions, not three recipes mislabeled as five meals; leftover provenance and safety are explicit.
- Rough pantry input stays low-effort without inventing ownership, quantities, freshness, or savings.
- Price terminology cleanly separates catalog estimate, current quote, cart, and provider-confirmed order.
- Revision-local edits, retained context, and one persistent Undo protect the “fix one thing, keep everything else” expectation.

## 5. Prioritized findings

**P0: none found in the specified behavior.**

**P1 — The 60-second failure state does not satisfy the proposal deadline.** Exact Candidate X evidence: Product contract says, `A complete default proposal must appear within 60 seconds`, while **2. Proposal generation and Week behavior → Generating** says, `At 60 seconds without a complete proposal, generation enters taking too long.` This violates the persona's credible-proposal-within-60-seconds constraint and creates likely speed-first abandonment. Minimum acceptable outcome: by 60 seconds, show a complete, editable, internally coherent proposal for the committed brief, or do not claim this launch constraint is met. Falsification test: under throttled and delayed generation at the boundary, 100% of completed submissions expose all five assigned occasions and three valid batches no later than 60 seconds; a timeout/retry screen does not pass.

**P1 — The default proposal is not explicitly bounded by the active $90 ceiling.** Exact Candidate X evidence: **Complete default proposal** requires only a `catalog-estimate delivered range`, while **Budget behavior** blocks ordinary confirmation only after a fresh quote is above $90. The proposal/no-viable rules never state that a recommendation whose estimate is already wholly above the ceiling cannot be presented as complete. This risks a knowingly unaffordable recommendation and late replanning. Minimum acceptable outcome: a proposal estimated wholly above $90 is treated as nonviable before it is recommended; preserve the brief and offer a named cost relaxation or cheaper coherent week. Falsification test: force all candidate bundles above $90; Candidate X must not label one a complete recommended week and must show the amount/binding constraint before Basket.

**P2 — One-dinner leftover rejection is honest but potentially slow.** The required surplus-disposition choice protects serving truth, yet the candidate does not specify a recommended lowest-effort valid disposition. Minimum outcome: preselect or clearly recommend the fastest safe disposition without applying it silently.

**P2 — Alternative ordering is underspecified.** Swap and one-use-ingredient sheets show good comparison facts, but do not state that the best shared-package, time-compatible alternative appears first. Minimum outcome: identify one recommended alternative using this persona's active-time, ceiling, and package-reuse priorities, while retaining other choices.

## 6. Three rejection arguments

1. “If I wait a full minute and get only retry/adjust/browse choices, this did not do the fast planning job.”
2. “If the recommended week is already estimated beyond my hard $90 limit, I will not trust later price controls.”
3. “If changing one leftover dinner makes me reason through several surplus options without a clear recommendation, the planner has become a planning hobby.”

## 7. Preserve / change / reject

- **Preserve:** the occasion-first week with explicit source-linked, food-safe leftovers; the estimate → quote → cart → authoritative-order vocabulary and revision gates.
- **Change:** make timely, ceiling-compatible recommendation—not merely recovery and downstream blocking—a hard proposal outcome.
- **Reject:** adding cross-device accounts or pantry-ledger automation for this persona; same-browser reload/return plus rough current-session claims satisfy the stated job.

## 8. Acceptance tasks for the next round

1. Demonstrate the exact rough-list default path with a complete five-occasion proposal by 60 seconds and no more than four pre-proposal decisions.
2. Force a catalog estimate wholly above $90 and verify it becomes a named nonviable constraint, not a complete recommendation.
3. Change exactly one leftover occasion and verify a fastest safe disposition is recommended, all consequences are visible, and unrelated occasions remain unchanged.
4. Complete the one-use alternative, out-of-bound unavailable-item rejection, above-target/within-ceiling quote, reload-during-review, stale refresh, and DoorDash-abandon/return cases without losing committed state or enabling a stale cart action.

## 9. Synthetic-research limitation

This review predicts behavior from a specification and one supplied profile; it cannot establish real speed, comprehensibility, accessibility, merchant coverage, or preference fit. Simulated convergence cannot replace representative usability research, assistive-technology testing, and observed end-to-end DoorDash trials.

## Verdict

**Conditional accept.** Candidate X is highly aligned with the primary persona and has no specified P0, but acceptance should wait for the 60-second proposal boundary and pre-quote ceiling behavior to be made unambiguous and pass the focused tasks above.
