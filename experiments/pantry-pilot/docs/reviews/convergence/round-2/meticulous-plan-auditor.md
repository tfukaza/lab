# Round 2 — Meticulous plan auditor on Candidate X

## 1. Profile and evidence boundary

**Working model.** I am planning on a laptop for two adults: four recipes with selected servings `[2, 2, 4, 2]`, comprising two quick dinners for two, one dinner for four with leftovers, and one lunch for two. I have a quantity-aware pantry, target $80 delivered, and will not proceed unless I can audit recipe yield versus selected servings versus purchased packages, shared-ingredient lineage, remainder and cost-per-serving math, provenance, one acceptable substitution, and atomic totals after edits.

This is a blinded, source-only evaluation of a behavioral specification. “Observed” below means explicitly promised by Candidate X; interaction quality is a source-grounded prediction, not observation of a rendered product. No live recipe, SKU, quote, or arithmetic fixture was available.

## 2. Task walkthrough

1. **Configure the plan.** I change settings to four occasions and four cook batches, then request batch portions of 2, 2, 4, and 2. Candidate X supports four batches and independently editable requested, supported-produced, allocated, and unallocated portions. It will expose unsupported yields instead of rounding. However, its scope says “Dinner occasions only” and that lunch or mixed schedules “are not modeled.” My fourth recipe therefore stops at a boundary/manual download; the requested plan cannot be completed in the shared transaction.
2. **Audit servings.** For the three dinners—and counterfactually for a fourth dinner—the Week record and portions sheet separate requested portions, supported yield, allocations, and surplus. Recipe details remain reachable before shopping and identify the occasions supplied. This is the right lineage model.
3. **Inspect one shared ingredient.** One Basket requirement aggregates the ingredient while retaining per-batch contributions, confirmed pantry deduction, remaining need, SKU, package size/count, coverage, price, and remainder. Material facts stay in the collapsed row; contribution math is findable in its disclosure. This supports “why is it here?” and “what remains?” without duplicating the record.
4. **Apply overrides.** A pantry-quantity or ingredient-rejection edit previews package and delivered-estimate effects, commits atomically, and has exact-revision Undo. A replacement comparison includes original/new products, usable quantity, size/count, price and total deltas, affected batch, and an instruction note. But a package chooser is only explicitly offered as recovery from an unavailable/out-of-bound replacement; the contract does not guarantee a direct package override for an ordinary available line.
5. **Verify transaction math.** A fresh quote names store/service area, checked/expires times and timezone, SKU, need versus purchase, line prices, window, every fee/tax/tip/credit, and a delivered total equal to visible components. Price, fee, package, availability, or window changes clear acceptance and show old/new values. Candidate X never defines cost per serving, so I cannot perform a stated budget comparison even if the delivered total reconciles.
6. **Check progressive detail.** Inline disclosures own contribution and fee facts; full recipes are routable; edits use one task sheet with its impact preview; blocking/changed rows start expanded; and Expand all is available. The same semantic record moves between the main column and rail/reflow rather than being duplicated. On the specification, detail is findable without compromising the shared UI; actual discoverability remains untested.

## 3. Scorecard

| Dimension | Score | Basis |
| --- | ---: | --- |
| Task completion | 2/5 | Lunch is explicitly unsupported, and cost per serving is absent. |
| Time and interaction effort | 4/5 | Four modes, attention ordering, targeted disclosures, and grouped edits constrain effort. |
| Mental-model clarity | 4/5 | Session revision, batch, occasion, requirement, line, quote, and fulfillment records have clear ownership. |
| Meal/serving control | 2/5 | Per-batch portions are strong, but the required mixed dinner/lunch plan cannot exist. |
| Price and fee trust | 5/5 | Store, SKU, timestamp/expiry/timezone, all charges, unknown-charge blocking, and changed-quote review are explicit. |
| Pantry and waste trust | 4/5 | Only confirmed quantities deduct; lineage, coverage, remainder, storage, and unsupported claims are exposed. |
| Revision and recovery | 5/5 | Impact preview, atomic commit, stale-quote invalidation, scoped preservation, and revision-level Undo are specified. |
| DoorDash handoff confidence | 5/5 | Fresh-revision gating, idempotent cart creation, no-purchase copy, and authoritative return states are unusually precise. |
| Accessibility for this profile | 5/5 | Keyboard, focus, reflow/zoom, semantic ownership, error summary, live-state, and target-size contracts cover laptop auditing well. |

## 4. What worked

- The batch → occasion → ingredient contribution → package → quote chain is explicit and survives edits.
- Purchased quantity, use/coverage, material remainder, and shared-package effects are visible or directly disclosable without unsupported “savings” claims.
- Pantry, quote, replacement, and provider facts carry meaningful provenance; unknown or stale facts block cart creation.
- Atomic recalculation prevents old plan values and new basket totals from appearing as one version.

## 5. Prioritized findings

### P0 — The required lunch cannot be part of the plan

- **Exact candidate evidence:** Supported scope says “Meal types — Dinner occasions only” and “Breakfast, lunch, snack, and mixed meal-type schedules are not modeled. The brief can be downloaded for manual use.”
- **Profile constraint violated:** Four recipes must include one lunch for two in the same auditable, transactional plan.
- **Minimum acceptable outcome:** Represent a lunch occasion with its own stable ID, recipe batch, 2-serving allocation, ingredient contributions, shared-package effects, and quote lineage in the same session. Manual export is not completion.
- **Falsification test:** Build dinner 2, dinner 2, dinner 4-with-leftovers, and lunch 2; change the lunch to 3 and verify only its direct batch contribution plus declared shared-package/fee effects update through the fresh quote.

### P1 — Cost per serving is not defined or displayed

- **Exact candidate evidence:** Week specifies an estimate range; Quote specifies line prices, every charge, and delivered total. Neither record defines a serving denominator, package/remainder allocation, fee allocation, or a cost-per-serving output.
- **Profile constraint violated:** I explicitly evaluate cost per serving and must be able to explain the calculation.
- **Minimum acceptable outcome:** Show auditable per-batch and whole-plan cost per selected serving, name whether the numerator is purchased cash cost or allocated consumption cost, show treatment of shared packages/remainders and fees, and reconcile the chosen basis to visible inputs.
- **Falsification test:** For `[2,2,4,2]`, record displayed cost per serving; change the 4-serving batch, shared package, tip, and one fee separately, and verify each displayed numerator, denominator, allocation, and total relationship.

### P1 — Direct package override is not guaranteed

- **Exact candidate evidence:** Basket lines retain a “selected store product/SKU” and package facts, but the edit-surface taxonomy names ingredient rejection, pantry quantity, and replacement approval—not package selection. “Choose another supported package” appears only in unavailable/out-of-bound replacement recovery.
- **Profile constraint violated:** I need ingredient-level package overrides before purchase without disturbing unrelated decisions.
- **Minimum acceptable outcome:** From any purchasable ingredient line, choose another adequate package/SKU and preview package count, coverage, buy/use/remain, line price, shared-batch effects, fee/total delta, and any recipe effect before atomic apply.
- **Falsification test:** On an available ingredient shared by two recipes, switch packages without forcing unavailability; verify both contributions persist, coverage/remainder and quote totals update, unrelated lines remain byte-for-byte unchanged, and Undo restores the prior revision.

## 6. Three rejection arguments

1. A manual lunch brief fragments the four-recipe plan and defeats end-to-end auditability.
2. A reconciled delivered total still does not answer the required “what does each serving cost?” question.
3. A preselected valid package may be impossible to override unless an availability failure first occurs.

## 7. Preserve / change / reject

- **Preserve:** Revision-bound lineage and atomic quote invalidation; the one-record progressive-detail model with material exceptions expanded.
- **Change:** Add modeled lunch occasions, explicit cost-per-serving accounting, and direct package selection for every eligible line.
- **Reject:** Do not make every recipe, contribution, and fee permanently expanded or force a wide comparison table. This profile requires findability and efficient comparison, not all detail on the first screen; the request would damage reflow without fixing the blockers.

## 8. Acceptance tasks for the next round

1. Add the four-recipe mixed-meal fixture `[2,2,4,2]` and make lunch participate in all invariants, edits, lineage, and quote invalidation.
2. Specify and expose purchased-cost and/or consumed-cost per-serving formulas, including shared packages, remainder, credits, fees, tax, and tip.
3. Make an available line’s package chooser directly reachable and specify its impact preview, atomic scope, and Undo.
4. Run the fixture through pantry partial confirmation, shared package override, approved substitute, price/fee change, and quote refresh; assert every visible subtotal and serving metric after each revision.

## 9. Synthetic-research limitation and verdict

This evaluation predicts behavior from the contract only. Without a rendered experience or concrete recipes, products, and quotes, I could not verify numeric arithmetic, visual scanning, disclosure discoverability, focus behavior, or real DoorDash responses. Simulated convergence cannot replace representative usability research.

**Verdict: Reject for this persona in Round 2.** The P0 makes the requested plan impossible, and both P1 gaps block the auditor’s required economic and package-control checks. Preserve the underlying transactional/audit architecture while correcting those three outcomes.
