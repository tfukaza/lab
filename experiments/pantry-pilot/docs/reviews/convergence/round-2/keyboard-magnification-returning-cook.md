# Round 2 — Keyboard-and-magnification returning cook

## 1. Profile and evidence boundary

**Working model.** I am a returning, keyboard-only planner on a 13-inch laptop at 200% zoom. I need two dinners for two adults, with one recipe producing two portions and one producing four for leftovers. I want vegetables nearing expiry to influence the plan, a delivered total near $65, and remembered pantry data kept distinct from current facts. I will abandon if focus is lost or covered, required content needs two-dimensional scrolling, status is visual-only, or stale assumptions silently affect the plan.

This is a fresh, blinded review of Candidate X as a behavioral specification. I did not inspect a rendered product, implementation, rationale, or other reviews. “Does” below means “the contract requires”; visual and assistive-technology behavior remains unverified.

## 2. Task walkthrough

1. **Return and establish pantry truth.** I open `Review list last confirmed [date]`. Rows become `remembered-unconfirmed`, stay in the order, and do not reduce requirements until confirmed. I can resolve identity/quantity, remove a claim, or clear all current claims with confirmation and Undo. Confidence: high for ownership; low for freshness because a new current-session claim has no defined freshness/date editor.
2. **Build exactly two dinners.** In settings I choose two occasions and two cook batches, then build. For the two recipe records I use `Edit portions`: keep one at two portions and revise the other to four. The sheet separates requested, supported produced, allocated, and unallocated portions; unsupported yields cannot be rounded silently. The preview limits ingredient/package changes to the edited batch and names shared fee effects. Confidence: high, assuming each selected recipe has a verified 2- or 4-portion yield.
3. **Operate without a pointer at 200% zoom.** I traverse the four real navigation links, including prerequisite states, then open disclosures, a short choice surface, a secondary menu, recipe details, and a portions sheet near each viewport edge. The contract requires one-column reflow, no core horizontal scrolling, top-layer collision handling, full-viewport sheets at 200%, reachable end actions, and visible unobscured focus. Native disclosures and sheets are well defined; menu-specific key behavior is not.
4. **Apply, observe, and Undo.** Apply retains the previous committed version while the affected region is busy, announces one aggregate result without stealing focus, and returns focus to the initiating/resulting control. The persistent, keyboard-reachable Undo names the change and delivered effect, restores the exact revision, and has a deterministic focus fallback. Confidence: high at contract level.
5. **Reconcile basket and quote.** Uncertain pantry stays in the order. A partial confirmation previews package, total, and fee-threshold effects. The fresh quote then exposes named lines, quantities, availability, all charges, total, expiry/timezone, and window before the one cart action. A price, package, fee, total, or window change clears acceptance, shows old/new values, and blocks cart creation pending review.
6. **Reload and recover.** After the serving edit, pantry decision, and fresh quote, reload restores user decisions immediately but marks commercial facts stale/refreshing. Refresh failure preserves plan/list and blocks cart creation; success becomes fresh or changed. Browser history restores mode/scroll/focus without rolling back decisions.
7. **Clear and correct remembered data.** Canceling `Clear current pantry claims` changes nothing; confirming creates an Undo snapshot and stales an existing quote. `Forget this browser` is separately confirmed, irreversible, and explicitly deletes all local Candidate X data. Quantity/identity correction is supported; correction of a remembered use-by date is required in prose but has no defined editing surface.

## 3. Scorecard

| Dimension | Score | Evidence-based assessment |
| --- | ---: | --- |
| Task completion | 3/5 | Two recipes, 2/4 portions, basket, and quote are supported, but current-session freshness cannot be reliably captured and shown to drive selection. |
| Time and interaction effort | 4/5 | One grouped settings decision and scoped sheets are efficient; final effort depends on recipe-yield availability. |
| Mental-model clarity | 4/5 | Session revisions, pantry statuses, estimate/quote states, and provider states are explicitly separated. |
| Meal/serving control | 4/5 | Independent produced/allocated portions, surplus disposition, supported-yield alternatives, and scoped recomputation cover the scenario. |
| Price and fee trust | 5/5 | Complete charge accounting, freshness, ceilings, changed-quote comparison, and cart blocks are unusually explicit. |
| Pantry and waste trust | 3/5 | Remembered ownership is conservative, but current produce freshness lacks a structured capture/edit/rationale path. |
| Revision and recovery | 5/5 | Atomic commits, non-expiring Undo, safe prior version, focus restoration, stale invalidation, and failure recovery are specified. |
| DoorDash handoff confidence | 5/5 | Cart is clearly not an order; idempotency and mutually exclusive provider-return states prevent false confirmation. |
| Accessibility for this profile | 4/5 | Reflow, sheets, focus, status, landmarks, and non-color cues are detailed; menu key behavior and actual rendering still need proof. |

## 4. What worked

- Remembered pantry rows cannot silently contaminate the new plan, and reload never restores live commerce facts as fresh.
- Chronological records, one semantic transaction summary, nonduplicated actions, and responsive source order reduce zoom and keyboard ambiguity.
- The 2/4 serving revision has a traceable path from recipe yield through ingredient contributions, packages, quote invalidation, status, focus, and Undo.
- Edge behavior is outcome-driven: overlays escape clipping, sheets become single-scroll full viewport, anchors reserve obstruction space, and bottom actions yield to constrained height.

## 5. Prioritized findings

**P0 — None found in the written contract.** The contract states a keyboard-operable path to every core action and blocks unsafe/incomplete cart creation. This is not proof that an implementation has no P0.

**P1 — KMR2-1: Current-session freshness cannot be made actionable and auditable.**

- **Exact evidence:** Rough-input records expose ingredient identity and amount uncertainty, explicitly add no default freshness, and the pantry-claim core record has no freshness/use-by field. Absolute use-by handling is described only for a dated prior list; no current-claim date editor or recommendation rationale tied to that value is defined.
- **Profile constraint violated:** “Use the vegetables that need attention,” with freshness transparently influencing recommendations and the ability to correct remembered pantry information.
- **Minimum acceptable outcome:** Keyboard users can enter or correct an absolute freshness/use-by fact for a current or remembered vegetable, see whether it is confirmed versus assumed, and see a textual use-first reason on affected recommendations. Unconfirmed freshness must not be presented as fact.
- **Falsification test:** At 200% zoom and keyboard-only, add spinach expiring Aug 4, correct it to Aug 6, and compare against a later-dated vegetable. The proposal must name the confirmed date/source in its fit reason, prioritize it when other constraints permit, preserve the correction on reload, and stop using the old date after clear/Undo sequences.

**P2 — KMR2-2: Secondary-menu keyboard behavior is asserted but not testably specified.** The contract says every action is keyboard-operable and keeps menus secondary, but unlike searchable pickers it does not define menu open keys, item traversal, Escape, Tab behavior, edge fallback, or return focus. Minimum: publish those outcomes and demonstrate them for a menu at each viewport edge without clipped focus or a trap.

**P2 — KMR2-3: The 2/4 outcome depends on catalog yields.** The contract correctly offers nearest verified yield or another recipe, but it does not guarantee the first two recommendations support exactly two and four portions. Minimum: for this run, surface at least one valid recipe for each requested yield or explain the binding constraint before presenting the week as complete.

## 6. Three rejection arguments

1. The core “vegetables that need attention” goal is not trustworthy when current freshness cannot be entered, corrected, or traced into recommendation reasons.
2. All strong reflow and focus claims are contractual; one clipped menu, covered end action, or lost return target at 200% is an explicit abandonment event.
3. The serving flow is safe but could fail the actual job if the available recipe set offers no exact 2- and 4-portion methods.

## 7. Preserve / change / reject

- **Preserve:** conservative remembered-pantry activation; atomic serving-to-basket-to-quote versioning with persistent Undo.
- **Change:** add one structured, keyboard-operable freshness confirmation/correction path and trace it into use-first recommendation text.
- **Reject:** automatic expiry surveillance or a cross-device pantry ledger. This profile needs explicit, understandable truth management, not inferred inventory infrastructure.

## 8. Acceptance tasks for the next round

1. Complete all four modes keyboard-only at 200% on both specified laptop viewports; open every disclosure, menu, popover, and sheet at all four edges; verify visible focus, Escape/Back guards, return focus, one scroll owner, and zero core horizontal scroll.
2. Build two recipes, set one to 2 portions, revise the other from 2 to 4, and verify allocation, basket contributions, estimate/status announcement, unrelated records, Undo, and restored focus.
3. Add two vegetables with distinct absolute freshness dates, correct one, reload, and verify confirmed freshness—not remembered or parsed inference—drives a textual recommendation reason.
4. Review a dated prior list; correct identity, quantity, and freshness; prove remembered-unconfirmed rows never deduct; then clear-cancel, clear-confirm, and Undo.
5. Change line price, package, fee, total, and window after review; verify one changed summary, old/new anchors, no focus theft, stale cart block, renewed acceptance, and correct reload behavior.

## 9. Synthetic-research limitation

This review predicts behavior from a specification; it did not exercise pixels, browser zoom, keyboard events, screen-reader output, catalog inventory, persistence, or DoorDash. Simulated convergence cannot replace representative usability research, accessibility testing, or end-to-end transactional validation.

**Verdict: reject for this profile until P1 KMR2-1 is resolved; otherwise Candidate X is a strong conditional-acceptance specification.**
