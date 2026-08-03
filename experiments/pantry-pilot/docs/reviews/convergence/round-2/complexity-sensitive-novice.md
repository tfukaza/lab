# Round 2 — Complexity-sensitive novice on Candidate X

## 1. Profile and evidence boundary

**Mode/status:** Focused synthetic evaluation; complete. **Evidence:** artifact-observed behavior in Candidate X, with source-grounded predictions and synthetic-user inference clearly labeled. **Working model:** I need one dinner for two tonight on a mid-size phone, remember chicken, a bell pepper, and some rice without knowing amounts, need a delivered ceiling of $40, and need a not-very-spicy meal I can cook with one pan, one pot, stovetop, and oven. I need plain language, visible difficulty/equipment, and a clear statement that dinner feeds two.

Candidate X is a behavioral specification, not a rendered product. No runtime, visual, touch, screen-reader, latency, DoorDash, or real-user behavior was observed. Scope covers only this first-use journey, comparison, revision/Back, unavailable-item recovery, phone contract, and representative hard errors.

## 2. Task walkthrough

1. **Set the job.** I can enter `chicken, a bell pepper, some rice; not sure how much; not very spicy`. The parser must preserve uncertainty and will not subtract those items from the order. This is safe, but the displayed defaults—`5 weeknights · 1 person · cook 3 times · ... aim for $70 ... stop at $90`—are far from my one-dinner, two-person, $40 task.
2. **Change settings.** One grouped settings application can set two diners, one dinner, and the ceiling. However, the editor exposes diner count, occasion count/labels, cook-batch count, active-time preference, delivered target/ceiling, and delivery priority. I must translate “occasion,” “cook batch,” and two budget numbers before the obvious `Build my week` action is safe.
3. **Assess/compare meals.** A batch record supplies time, critical equipment, a fit explanation, portions, and “difficulty or adjustable-heat cue”; swap alternatives supply yield, time, difficulty/heat, equipment, ingredients, and price effects. The evidence does not require both plain difficulty and explicit spice-fit wording together, so I may need Recipe details or infer whether “adjustable heat” is safe for both diners.
4. **Understand dinner quantity.** The model prevents silent surplus and exposes requested, produced, allocated, and unallocated portions. For this profile, those are four counters around the exact distinction they cannot make. Nothing requires the decisive sentence, “Makes 2 servings; both are for tonight; no leftovers.” Going Back is nevertheless safe: recipe detail is nonmodal, browser Back returns to the invoking record, and settings sheets guard unsaved changes.
5. **Review pantry/order.** Uncertain chicken, pepper, and rice stay under `Not sure—check before order` and remain ordered unless resolved. Material questions explain the cash/package effect; skipping safely keeps the item in the order. This favors a complete, non-duplicative order without inventing quantities.
6. **Enforce $40.** The catalog estimate is clearly not a DoorDash quote. A fresh quote shows all charges and delivered total; above the active $40 ceiling, cart creation is blocked until I change the plan or explicitly raise the ceiling. This is trustworthy, although target-versus-ceiling setup remains cognitively costly.
7. **Recover from unavailable rice.** An in-bound replacement is visibly compared and undoable; an out-of-bound one requires approval. I can choose another package, `No substitute`, swap/replan only the affected dinner, or keep a manual list. Unaffected decisions persist and cart creation stays blocked until coverage is complete.
8. **Phone, failures, and return.** At 320–1023 CSS px the contract uses one column, in-flow wrapping navigation, a collapsed summary, full-viewport single-scroll sheets, 44×44 targets, and no required horizontal scroll. Timeout, malformed response, unavailable line, offline quote, stale return, cart uncertainty, storage failure, and multi-tab conflict retain the last safe state and name a recovery. These are specified, not visually verified.

## 3. Scorecard

| Dimension | Score | Reason |
| --- | ---: | --- |
| Task completion | 4/5 | The scenario is supported end to end; setup/comparison language can still derail a literal novice. |
| Time and interaction effort | 3/5 | The mismatched five-night defaults force a dense settings edit before a safe proposal. |
| Mental-model clarity | 2/5 | “Occasion,” “cook batch,” “yield,” “produced,” and “allocated” require translation. |
| Meal/serving control | 3/5 | The arithmetic is rigorous, but the dinner-versus-serving meaning is not required in plain language. |
| Price and fee trust | 5/5 | Estimate, quote, every charge, change, and ceiling block are explicitly separated. |
| Pantry and waste trust | 5/5 | Uncertainty never becomes ownership; quantities, package coverage, remainders, and Undo remain visible. |
| Revision and recovery | 5/5 | Back, guarded edits, atomic recompute, persistent Undo, stale-state handling, and scoped recovery preserve work. |
| DoorDash handoff confidence | 5/5 | `Create DoorDash cart—no purchase yet` and authoritative return states prevent purchase/order ambiguity. |
| Accessibility for stated needs | 4/5 | The phone/reflow/focus contract is strong, but its hierarchy and touch behavior are unrendered and untested. |

## 4. What worked

- The pantry policy converts “some rice” into an honest, reversible state and defaults toward not under-ordering.
- Budget and fulfillment language distinguishes estimate, quote, cart, checkout, and confirmed order unusually well.
- Unavailability, Back, Undo, reload, and hard errors preserve the last safe plan and expose specific actions.

## 5. Prioritized findings

**P0:** None in the specified behavior. Runtime conformance remains untested.

### N-R2-01 — P1: Setup asks the novice to learn the planning model

- **Evidence/confidence:** Artifact-observed, high. Fresh defaults are five dinners, one diner, three cook batches, $70 target, and $90 ceiling. Settings exposes diner count, occasion count/labels, cook-batch count, active-time preference, delivered target/ceiling, and delivery priority.
- **Constraint/outcome:** Multiple counters and ambiguous planning concepts are explicit abandonment conditions; an incorrect edit risks the wrong meal count or budget.
- **Minimum acceptable outcome:** From the fresh screen, the user can state “one dinner, two people, tonight, no more than $40 delivered” and understand the resulting proposal without translating occasion/batch or reconciling two budget concepts.
- **Falsification:** In a moderated phone test, at least 5 of 6 representative occasional cooks configure that exact task correctly on the first attempt and accurately explain the dinner count, diner count, and hard spend limit without help.

### N-R2-02 — P1: Serving correctness is machine-clear but novice-unclear

- **Evidence/confidence:** Artifact-observed, high. Week and edit surfaces use requested, supported produced, allocated, and unallocated portions plus recipe yield; no plain-language mapping to “people eating tonight” and “leftovers” is required.
- **Constraint/outcome:** The profile cannot reliably distinguish yield, meals, and servings. Misreading can cause underfeeding or unwanted surplus.
- **Minimum acceptable outcome:** Every candidate meal states, before selection, who it feeds tonight and whether anything remains, with formal yield/allocation detail secondary.
- **Falsification:** At least 5 of 6 target users compare two meals and correctly state servings tonight and leftovers for each without opening help or doing arithmetic.

### N-R2-03 — P1: Cookability and spice fit are not jointly guaranteed at choice time

- **Evidence/confidence:** Artifact-observed, high. The Week record requires difficulty **or** adjustable heat, while alternatives use `difficulty/heat`; equipment and a short fit explanation are present, but explicit plain-language confirmation that the selected path is not very spicy for both diners is not mandated.
- **Constraint/outcome:** Difficulty, equipment, and spice suitability are selection prerequisites; discovering one later is a surprise requirement and likely abandonment.
- **Minimum acceptable outcome:** Each compared meal shows plain preparation difficulty, required equipment, and one explicit heat outcome for the single preparation path before selection.
- **Falsification:** At least 5 of 6 target users choose a cookable mild option from two candidates and correctly explain its difficulty, equipment, and heat without opening Recipe details.

## 6. Three rejection arguments

1. “I asked for tonight, but the first thing I see is a five-night system with several counters.”
2. “I still cannot tell whether ‘produced 2, allocated 2’ means both of us eat tonight.”
3. “The meal can show difficulty or heat, but I need both before I choose.”

## 7. Preserve / change / reject

- **Preserve:** Uncertain pantry items remain visible and ordered until explicitly confirmed; keep the exact quote/ceiling/cart/order truth model and scoped recovery.
- **Change (highest value):** Add a plain-language, task-shaped setup and meal summary: one dinner, two diners, $40 maximum; “feeds both tonight, no leftovers,” difficulty, equipment, and heat fit.
- **Reject:** Do not require exact pantry quantities before proposal. Candidate X’s later, impact-triggered questions are safer and lower effort for this profile.

## 8. Acceptance tasks for the next round

1. On a 375 px phone, configure one dinner for two with a $40 delivered ceiling from a fresh start; explain every chosen setting.
2. Compare two meals and state, without help, who eats tonight, leftovers, difficulty, equipment, and spice outcome.
3. Keep `some rice` uncertain, reject an unavailable replacement, replan only the affected dinner, and verify unaffected choices plus the $40 ceiling persist.
4. Open Recipe details, go Back, edit servings, Undo, then recover from generation timeout and stale/offline quote without losing the safe plan.

## 9. Synthetic-research limitation and verdict

This is correlated expert simulation over a behavioral specification, not representative usability research or runtime validation. **Verdict: revise before acceptance for this profile.** Candidate X should advance only after N-R2-01 through N-R2-03 pass phone-based comprehension testing; its transaction safety and recovery model should be preserved.
