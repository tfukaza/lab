# Round 2 — Solo budget variety cook — Candidate X

## 1. Profile and evidence boundary

Working model: I am cooking for one, want three genuinely different dishes with two servings each, have limited cold storage, and already have pasta, canned beans, onions, eggs, and condiments. I will spend no more than $45 delivered, prefer purchases reused across dishes, reject a costly one-use ingredient, want guidance rather than calendar commitments, and expect one dish to be replaceable without rebuilding the set.

This is a blinded review of the Candidate X behavioral specification, not a rendered product. “Specified” below is source-observed contract behavior; “predicted” is its likely result; dish quality, actual catalog inventory, prices, and visual behavior were not available.

## 2. Task walkthrough

1. In Brief, I enter the pantry list, then set one diner, six neutral `Dinner 1…6` occasions, three cook batches, 45 active minutes, and both delivered target and ceiling to $45. This avoids weekday labels and lets each two-portion batch supply two occasions; settings are one grouped decision.
2. I build the proposal and inspect Batch A, B, and C recipes before Basket. Produced, allocated, and unallocated portions are explicit, and each reserved serving has storage/reheat guidance and a safe-use bound. I can verify three different recipe names, but the contract has no set-level test that their eating experiences are genuinely different.
3. I compare reuse against variety using each batch’s ingredient contributions and the aggregated basket. Shared package use is traceable; swap alternatives expose reuse, buy/use/remain, estimate delta, and new one-use ingredients. The user still has to judge whether extra reuse has made the set repetitive.
4. I open a material specialty ingredient used only by Batch C and reject it. `Use approved alternative` or `Swap this batch` preserves the other batches; Candidate X does not call the remainder useful without a specified use or cash saving. This is a credible rejection path.
5. I inspect material package remainders. Known storage facts are visible, but there is no refrigerator/freezer-capacity model and no guaranteed future use. I can identify the remainder honestly, but cannot verify that the combined basket fits my limited storage or that the remainder supports another meal.
6. I swap Batch B. The preview names affected linked occasions, price delta, new/removed one-use items, reuse, and shared-package effects; applying it leaves A and C unchanged except for disclosed shared effects, recalculates atomically, and offers persistent Undo.
7. Neutral occasion labels, no calendar sync/reminders/adherence tracking, and independently allocated portions avoid a calendar commitment. A single leftover occasion can also be changed, but its now-unallocated source portion must be dispositioned before apply.
8. At Basket, uncertain pantry amounts stay ordered unless resolved; I confirm only quantities I actually have. A fresh DoorDash quote must expose all items, packages, charges, total, store, and window. If a price/fee change raises the total above $45, acceptance clears and cart creation blocks; I choose `Change plan`, not `Raise ceiling`.
9. After resolving unavailable lines and restoring a fresh total at or below $45, I use `Create DoorDash cart—no purchase yet`, continue to DoorDash, and rely on the returned authoritative state for confirmation. Timeout, abandonment, and unknown status do not imply an order or permit duplicate cart effects.

## 3. Scorecard

| Dimension | Score | Reason |
| --- | ---: | --- |
| Task completion | 3/5 | The transaction can complete, but genuine set variety and storage fit are not contractual outcomes. |
| Time and interaction effort | 3/5 | Six occasions, three batch yields, pantry reconciliation, remainders, and swaps require substantial inspection, though impact previews reduce rework. |
| Mental-model clarity | 4/5 | Batch-to-occasion links, revision state, estimates, quotes, and “no purchase yet” are explicit. |
| Meal/serving control | 5/5 | Supported yields, allocations, surplus disposition, neutral labels, batch swap, occasion-only change, and Undo are precise. |
| Price and fee trust | 5/5 | The $45 ceiling can be explicit; unknown charges, stale changes, and over-ceiling totals block cart creation. |
| Pantry and waste trust | 3/5 | Pantry deductions and remainders are honest, but aggregate storage fit and a concrete next use for package remainder are absent. |
| Revision and recovery | 5/5 | Scoped edits, atomic recomputation, preserved unaffected records, failures, and persistent Undo are strong. |
| DoorDash handoff confidence | 5/5 | Fresh-revision gating, idempotency, provider authority, and mutually exclusive return states make completion trustworthy. |
| Accessibility for stated needs | 4/5 | The phone/reflow, focus, semantics, and target-size contract is thorough, but this specification-only review did not render-test it. |

## 4. What worked

- Two-serving batch accounting never silently converts surplus into a meal, while neutral labels avoid unwanted weekday commitment.
- Ingredient contributions, package coverage, one-use facts, current fees, and the hard delivered ceiling remain traceable through edits and quoting.
- Batch swap and one-dinner change preserve unrelated choices and disclose shared-package or surplus consequences before apply.
- DoorDash cart creation is clearly separated from purchase and authoritative order confirmation.

## 5. Prioritized findings

No P0 was identified: the specified flow can reach a reviewed DoorDash cart without unsafe or unreachable critical actions when inventory and serviceability cooperate.

### P1 — “Three different recipes” does not guarantee three genuinely different dishes

- **Exact evidence:** Week records require recipe name, fit explanation, ingredients, time, equipment, and heat; swap alternatives require reuse and cost facts. No invariant compares dish experience across the three batches.
- **Constraint violated:** Variety is judged by dish experience, and repetitive recommendations are an abandonment condition.
- **Minimum acceptable outcome:** Before completion, the set identifies meaningful experiential overlap (for example, base, format, dominant flavor, or preparation) and offers at least one materially different in-budget swap without discarding shared purchases.
- **Falsification test:** Feed a proposal whose three titles differ but whose base, preparation, and dominant flavor are substantially alike. This finding is false if Candidate X flags the overlap before Basket and preserves a feasible $45 path to a genuinely distinct replacement.

### P1 — Limited storage cannot be validated as a set-level constraint

- **Exact evidence:** Supported scope says, `No refrigerator/freezer capacity model or guarantee of a future use.` The contract exposes storage method, safe-use window, and material package remainder, then leaves the user to choose another yield/recipe or keep a manual plan.
- **Constraint violated:** Limited refrigerator/freezer space matters; exceeding storage without a lower-storage alternative is an abandonment condition.
- **Minimum acceptable outcome:** Capture a small qualitative capacity limit or provide a set-level cold/frozen remainder check, and keep Basket unready until a disclosed overflow has a lower-storage yield, package, or recipe alternative.
- **Falsification test:** Use three two-serving dishes plus multiple refrigerated package remainders that exceed the stated capacity. This finding is false if the overflow is identified before DoorDash and an in-budget lower-storage option is offered without rebuilding unaffected dishes.

### P2 — Package carryover is transparent but not demonstrated as another meal

The basket can show shared use, buy/use/remain, price, and storage facts, and it correctly avoids unsupported “useful” claims. For a remainder not reused by A/B/C, however, there is no concrete additional use within its safe window. Recovery is workable through ingredient rejection or batch swap, so this is friction rather than a blocker.

## 6. Three rejection arguments

1. I may receive three nominally distinct recipes that feel repetitive, with no system-level warning.
2. I cannot establish whether all reserved portions and package remainders fit my limited refrigerator/freezer space.
3. Verifying six allocations, pantry quantities, one-use lines, package remainder, and live fees may be too much work for a three-dish plan despite strong drill-downs.

## 7. Preserve / change / reject

- **Preserve:** Hard $45 ceiling enforcement through the fresh DoorDash quote, including fee and price-change re-review.
- **Preserve:** Scoped swap/occasion edits with impact preview, surplus disposition, unaffected-set preservation, and Undo.
- **Change:** Add a set-level checkpoint that jointly evaluates experiential variety and declared storage capacity before Basket readiness.
- **Reject:** Do not silently carry pantry or package leftovers into a future plan; explicit review is safer and this profile did not ask for an inferred kitchen ledger.

## 8. Acceptance tasks for the next round

1. Generate three two-serving batches under a $45 delivered ceiling from the stated pantry; demonstrate distinct eating experiences, not title variance.
2. Show shared-package use versus a more varied alternative, then reject a costly one-use line and retain an at-or-below-$45 set.
3. Enter a limited cold-storage constraint, expose all reserved portions and material remainders, and resolve any overflow before Basket readiness.
4. Swap exactly one batch and verify the other two, their allocations, and unaffected basket lines remain unchanged.
5. Use neutral labels throughout, complete a fresh DoorDash quote, force an above-$45 change and recover without raising the ceiling, then verify cart, abandonment/unknown, and authoritative confirmation states.

## 9. Synthetic-research limitation

This is a specification-based synthetic stress test with no rendered interface, recipe catalog, live quote, or representative participant. It predicts contract coverage and failure risk; simulated convergence cannot replace representative usability research.

## Verdict

**Change before acceptance.** Candidate X is strong on budget truth, editable portions, one-use rejection, scoped swaps, and DoorDash completion, but this persona’s two defining abandonment risks—repetitive dishes and storage overflow—remain user-policed rather than guaranteed.
