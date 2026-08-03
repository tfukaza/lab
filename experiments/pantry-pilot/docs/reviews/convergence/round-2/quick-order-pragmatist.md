# Round 2 — Quick-order pragmatist evaluation of Candidate X

## 1. Profile and evidence boundary

Working model: one interruption-prone phone user wants two appealing dinners, two servings each, in about 30 minutes of cooking, using remembered eggs, rice, spinach, and condiments. They accept defaults and rough pantry claims, require useful options in about 60 seconds and at most three meaningful pre-option decisions, target about $35 delivered (stretch $45), and need price, substitutions, and order status to remain explicit.

This is a blinded evaluation of Candidate X as a behavioral specification. Statements below are source-observed contract facts or source-grounded predictions; no rendered interface, implementation, other review, or design rationale was inspected.

## 2. Task walkthrough

1. **Set the job.** The visible default summary is five nights, one person, three cooks, and $70/$90. I must open `Change plan settings` and set two occasions, two cook batches, one diner, $35 target, $45 ceiling, and earliest delivery. Applying the group is one meaningful decision.
2. **Use rough pantry memory.** I enter `rice, eggs, some spinach; not sure how much`. Candidate X keeps all three uncertain, shows only a concise count, and leaves detail collapsed. This is a second meaningful decision and does not block generation.
3. **See options.** `Build my week` submits the brief. Even counting that activation as a third decision, the profile's cap is met, and the complete proposal is promised within 60 seconds. The specification does not, however, say that this customized proposal produces two portions per recipe.
4. **Keep detail off the fast path.** Recipe instructions are routable details; interpreted pantry records, ingredient contribution math, and fee components use disclosures. Essential meal fit, time, equipment, portions, estimate range, and the next action remain in the owning records.
5. **Skip pantry precision.** Uncertain claims stay in the order unless I answer a material quantity prompt. Skipping safely means `Keep it in the order`; avoiding repurchase requires quick confirmation per material claim rather than an exhaustive pantry setup.
6. **Swap after price.** From a quote I can return to Week, open one `Swap batch` sheet, compare delivered-estimate delta and one-use ingredients, and apply atomically. Unaffected meals remain stable, Undo is persistent, and the quote becomes stale for refresh. The round trip is safe but not especially short.
7. **Handle unavailability.** An automatic substitute is bounded to a known same ingredient/approved function, full coverage, no preparation or avoidance change, at most 10% and $2 line increase, and the $45 ceiling. Anything outside those bounds requires approval and blocks cart creation.
8. **Check delivery and handoff.** The fresh DoorDash quote exposes every charge, delivered total, expiry, selected store, and earliest window before `Create DoorDash cart—no purchase yet`. Above $45 is blocked unless I separately raise the ceiling.
9. **Reload after interruption.** Same-browser reload restores selections, pantry decisions, edits, identifiers, and review position. Price, availability, and window return stale/refreshing; refresh failure preserves the plan/list and blocks cart creation.

## 3. Scorecard

| Dimension | Score | Reason |
| --- | ---: | --- |
| Task completion | 4/5 | End-to-end completion is specified, but two servings per customized dinner are not guaranteed at proposal time. |
| Time and interaction effort | 3/5 | Options can arrive in three decisions, but exact pantry confirmation plus post-quote swap/refresh spans several modes. |
| Mental-model clarity | 4/5 | Brief, Week, Basket, and DoorDash review have clear ownership and truthful states. |
| Meal/serving control | 3/5 | Portions are editable later, yet the initial settings omit a direct servings-per-dinner intent. |
| Price and fee trust | 5/5 | Estimate versus live quote, all charges, ceiling, expiry, and changes are explicit. |
| Pantry and waste trust | 4/5 | Uncertainty never silently deducts; per-batch need and package remainder remain traceable. |
| Revision and recovery | 5/5 | Atomic edits, persistent Undo, stale-quote rules, reload, and conflict handling preserve safe state. |
| DoorDash handoff confidence | 5/5 | Cart creation, checkout, purchase, abandonment, and provider-return states are sharply separated. |
| Accessibility for this profile | 4/5 | Keyboard, focus, reflow, targets, and nonduplicated semantics are specified, but not rendered or tested here. |

## 4. What worked

- The quick route tolerates vague pantry memory and keeps parsing, recipes, and contribution math behind deliberate disclosure.
- Price truth is unusually disciplined: estimates are not called quotes, unknown charges block confirmation, and changed facts require renewed review.
- Swap, substitution, reload, and DoorDash return preserve unaffected decisions and never imply an order.

## 5. Prioritized findings

### P0

None found in the specified task.

### P1 — Two-servings intent is not defined before proposal

- **Exact evidence:** `Change plan settings` exposes diner count, occasion count, cook-batch count, time, budget, and delivery priority, but not portions per cook batch. Independently editable produced/allocated portions are available after proposal. Only the five-occasion default explicitly says batches A and B produce two.
- **Profile constraint violated:** two dinners, two servings each so tomorrow's lunch is covered; hidden under-ordering is an abandonment risk.
- **Minimum acceptable outcome:** before generation, the committed brief must explicitly encode two produced portions for each of the two selected cook batches, or show an equivalent dinner-plus-lunch allocation, without requiring two later portion edits.
- **Falsification test:** from a fresh session, choose two occasions, two cook batches, one diner, and two servings per dinner; the first complete proposal must show two distinct recipes producing and allocating exactly two portions each, with no surplus and no post-proposal correction.

### P2 — The first fee-complete price arrives late

Before DoorDash resolution, Candidate X shows a catalog range with live charges unknown/excluded; serviceability follows a complete Basket. This is trustworthy but risks the profile's “no credible total including fees until the end” abandonment condition. Keep uncertainty explicit, but reduce the work required before the first fee-inclusive quote.

### P2 — Rough pantry trust costs repeated line decisions

The safe default is to buy every uncertain item. That prevents shortage, but the remembered rice, eggs, and spinach are repurchased unless material claims are resolved one by one. A compact bounded review is needed; exhaustive cataloging is not.

## 6. Three rejection arguments

1. “I asked for two servings of each dinner, but the first proposal may not prove tomorrow's lunches exist.”
2. “I cannot see a fee-complete total until I have worked through Basket and serviceability.”
3. “A post-price meal swap is recoverable, but crossing Week, stale quote, refresh, and renewed review may outlast my attention.”

## 7. Preserve / change / reject

- **Preserve:** the truthful estimate/quote/cart/order boundaries and bounded, visible substitutions.
- **Preserve:** collapsed optional detail plus atomic edits, persistent Undo, and same-browser recovery.
- **Change:** make produced servings per selected dinner a first-class pre-proposal setting/summary; this has the highest outcome value.
- **Reject:** do not require a complete pantry inventory or persistent kitchen ledger; neither is necessary for this profile.

## 8. Acceptance tasks for the next round

1. Specify and test a fresh two-dinner, two-servings-each proposal with lunch allocation visible in the initial result.
2. Show the exact pre-option decision trace for rough pantry input and customized budget, capped at three meaningful decisions.
3. Demonstrate the shortest path from first options to a fee-complete $35/$45 quote, then one swap and renewed quote without resetting the other dinner.
4. Exercise one in-bound automatic replacement and one out-of-bound approval, proving unaffected lines remain stable.
5. Reload after the swap and replacement; prove decisions restore while all transactional facts are stale until refreshed.

## 9. Synthetic-research limitation and verdict

This is a specification-based synthetic stress test, not observation of real behavior. It cannot validate visual density, tap effort, performance, comprehension, merchant coverage, or representative usability.

**Verdict: conditionally accept for the next round.** Candidate X meets the speed cap on paper and is strong on detail containment, substitution safety, price truth, and interruption recovery. Acceptance remains conditional on making two servings per chosen dinner explicit in the initial proposal and shortening the path to a fee-complete total.
