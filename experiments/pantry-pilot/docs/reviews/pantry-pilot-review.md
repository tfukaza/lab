# Pantry Pilot outcome-led UX and UI roadmap

Status: consolidated specialist review · final snapshot 2026-08-01

> **Validation boundary:** both specialists inspected product documentation, route responses, source and state behavior, local API scenarios, and automated checks. The configured Browser runtime had no browser backend, so responsive, pointer, keyboard, zoom, and assistive-technology conclusions are source-grounded predictions—not direct rendered observations. They require the verification matrix below before release.

## 1. Recommended outcome and architecture

Pantry Pilot’s durable job is simple:

> **Tell us what you have, choose what you want to eat, and we source only what you still need through DoorDash.**

The current four-step flow is one implementation hypothesis, not the product. After the stakeholder proposed merging meal quantity with recipe choice, both assigned reviewers evaluated and selected that direction. Their agreement is correlated because they received the same candidate; it is an evaluation, not independent discovery. The evaluated target has three stages after landing:

1. **Pantry — tell us what you have.** Fast approximate input first, exact details only when useful.
2. **Choose meals — choose food and size it in the same context.** Every selected recipe is one meal planned; servings live on that selection; selected count is the number of meals.
3. **Review/order — verify what will be cooked and sourced.** Aggregate ingredients across the selections, subtract pantry stock once, buy whole packages, then send only the missing products to DoorDash.

There is no global “meals this week” commitment, global household-size assumption, hidden two-nights-per-dish rule, or selection cap. If a user wants three dishes, they select three. If one should feed two people and another four, those quantities live with the dishes themselves. Whole-recipe batching and extra servings remain visible consequences rather than invisible planner policy.

The current product has valuable parts to preserve: the pantry-first emphasis, closed ingredient registry, blended use-it-up/appetite grid, explicit recommendation reasons, signed basket-change prices, real food imagery, forest/lime/orange brand, separate review handoff, and refusal to impose a calendar or subscription.

## 2. Architecture decision

| Direction | What changes | Strengths | Main risk | Verdict |
|---|---|---|---|---|
| **Repaired four-step flow — incremental** | Keep Pantry → Meals → Dinners → Plan and repair responsiveness, state, copy, and accessibility | Lowest migration cost; current planner and routes are internally consistent | Still asks for an abstract weekly quantity before appetite, assumes global servings and leftovers, and preserves a thin Meals screen | Viable fallback, not the target |
| **Merged three-stage flow — structural** | Pantry → Choose meals with per-selection servings → Review/order | Matches the core job; removes premature commitment; keeps selection, quantity, cost, and revision together; works as a focused mobile flow | Requires a new selection schema and careful persistent-tray behavior | **Recommended** |
| **Single planning workspace — radical** | One dish-first surface with pantry drawer/rail, catalog, selected tray, and review states | Fastest path to appetite; continuous desktop feedback | Three competing regions create density, hard keyboard order, complex mobile sheets, and risk hiding the low-waste pantry value | Revisit only if research shows pantry-first abandonment or an expert desktop audience |

This is a structural recommendation, not permission for unbounded feature growth. The winning flow removes concepts and screens; it does not add calendars, accounts, nutrition tracking, reminders, or preference-learning machinery.

The independent evidence and alternatives are detailed in the [UX/product report](ux-product-review.md) and [UI report](ui-review.md).

## 3. Priority roadmap

There is no current P0: all five routes respond, all 72 tests pass, Svelte reports zero errors and warnings, and the production build succeeds.

### P1-A — Replace global planning inputs with selected meals

Introduce the target planning contract:

```ts
type MealSelection = {
  recipeId: string;
  servings: number;
};

type PlanInput = {
  pantry: PantryItem[];
  selections: MealSelection[];
};
```

- Derive meals planned from `selections.length`; remove global `meals`, `people`, `dishTarget`, `perDish`, and fixed two-night policy from the target model.
- Batch each recipe independently with `ceil(requestedServings / baseServings)` and report requested, made, and extra servings per selection.
- Remove `/meals` from the primary flow. Pantry continues directly to the chooser; keep a temporary redirect for old links during migration.
- Migrate or deliberately expire incompatible device-local draft data rather than interpreting old global counts as per-meal servings.

**Acceptance:** two-, four-, and five-serving selections can coexist; adding or resizing one meal never silently changes another; selected count always equals meals planned; a new user sees food before being asked for quantity.

### P1-B — Build the merged chooser and persistent selected tray

- Keep the recommendation grid, search, filters, use-it-up reasons, time, and approximate signed basket delta.
- Adding a recipe creates a selected entry with an editable serving default. No up-front target or hidden cap limits additions.
- Keep a selected tray visible outside filtered/paginated results. It owns recipe name, servings, actual whole-batch yield, extra servings, estimated basket impact, remove, and undo.
- On desktop, use a catalog plus restrained side tray. On mobile, keep the catalog dominant and expose a sticky summary that opens a full-height, focus-managed tray sheet.
- Keep selected entries editable throughout loading and failure; planning success hands the exact selection set to review without re-entry.

**Acceptance:** every selection remains findable while filtering; servings can be changed in context; price/yield updates do not move or replace recipes; keyboard and screen-reader users can open, edit, reorder if supported, remove, and return from the tray predictably.

### P1-C — Make pantry input honest, responsive, and accessible

- Remove the five fictional owned-food rows from real first sessions. Put any sample pantry behind an explicit demo action that cannot be mistaken for user data.
- Persist one transparent device-local draft containing pantry plus `{ recipeId, servings }` entries. Preserve an intentionally empty pantry and provide Review draft, Start fresh, and Delete local draft actions.
- Correct landing copy: no account and no server-side pantry profile; an optional draft stays only on this device.
- Replace ounce/day precision as the default with ingredient-aware household presets such as “a little / some / plenty” and “use soon,” while retaining exact amount and expiry under details.
- Reset or convert amount, unit, and expiry when ingredient identity changes; catch incompatible units in the pantry instead of on the final plan.
- Replace the 620px mobile table with labeled item cards. Replace the clipped visual picker with a portal/top-layer combobox supporting collision placement, complete keyboard navigation, and announced state.

**Acceptance:** a fresh plan contains no food the user did not claim; clearing remains empty after refresh; every pantry control works at 320/375px and 200% zoom without horizontal scrolling; the final-row option list remains inside the viewport and any option is keyboard-selectable.

### P1-D — Keep price, batching, and DoorDash sourcing trustworthy

- Aggregate demand across every selected recipe and its requested servings, subtract resolved pantry quantities exactly once, and choose whole packages only for the remaining shortfall.
- Mark recipe deltas as estimates (`~+$X`, `~−$X`, or a confidence tier). Explain that they are changes to the current basket, not standalone recipe prices.
- On review, show requested servings, whole-batch yield, and extra servings per meal. Base meal-kit comparisons on requested servings; show extras separately.
- Distinguish estimate, simulated cart, verified DoorDash cart, and actual order states before the user acts.
- Send only missing, verified products to DoorDash. Keep order submission behind its existing explicit per-order confirmation.

**Acceptance:** add/remove/serving changes reconcile with review totals; selected meals never resize one another; extra servings cannot silently inflate the competitor benchmark; no pantry-covered ingredient reaches the DoorDash request; every non-verified dollar amount is visibly approximate.

### P1-E — Make revision transactional and recoverable

- Retain the last valid review while servings, pantry corrections, or “already have this” changes recompute.
- Mark only affected rows and totals busy, prevent duplicate actions, ignore stale responses, and commit pantry plus result together on success.
- On failure, keep or restore the previous plan and draft, announce an actionable error, and offer retry. On success, announce the new total and offer undo.
- Add contextual Edit pantry, Edit meals, and Start fresh actions while retaining understandable browser-back behavior.
- Correct shopping rows to explicit category, item, price, and 44px-action columns.

**Acceptance:** recalculation never flashes or strands an empty plan; failure cannot persist an unconfirmed pantry change; selected recipes and servings survive errors; success and undo are announced accessibly.

### P1-F — Rebuild the UI foundation around the target flow

- Replace the four-step header with three always-reachable destinations and a compact selected-meal summary. Use a content-driven mobile layout without overflow or sticky overlap.
- Establish canonical Button, Chip, Field, Combobox, Meal Selection, Tray, Async Status, Panel, and Shopping Row primitives.
- Use 44px minimum core targets, consistent `:focus-visible`/`:focus-within` treatments, `aria-pressed` selection semantics, real boundary-disabled states, and live async feedback.
- Set 14px as the normal body/control floor and 12px as the operational metadata floor. Replace opacity-driven text with contrast-checked tokens.
- Preserve successful brand tokens and imagery, but do not mechanically port duplicate selectors or layout rules whose only purpose was the four-step/table implementation.

**Acceptance:** all primary content and controls remain readable and reachable at 320, 375, 768, 1024, 1440, 200% zoom, and keyboard-only use; normal text meets 4.5:1 and focus/non-text cues meet 3:1; each shared primitive has one canonical base definition.

### P2 — Explain and recover

- Surface the computed at-risk summary only when meaningful and test whether it motivates rather than shames.
- Add one-tap recovery for zero results, unresolved pantry items, failed cart review, rejected plans, and destructive clearing.
- Link partial-plan errors to the exact pantry item while keeping the current review visible.
- Add ingredient-specific accessible field names, a skip link, forced-colors coverage, and complete async status semantics.

### P3 — Refine with evidence

- Test hero focal crop, image loading, result density, and reduced-motion behavior at every target width.
- Standardize dish, meal planned, servings, extra servings, missing ingredients, and estimated basket change terminology after comprehension testing.
- Tune pantry presets, tray density, and checkout placement from funnel and usability evidence rather than adding speculative features.

## 4. Implementation sequence

| Slice | Work | Why now |
|---|---|---|
| **1. Validate the architecture** | Prototype the repaired, merged, and radical flows at low fidelity; use the merged flow as the implementation target unless evidence overturns it | Confirms the structural choice before deep data migration |
| **2. Establish the model** | Add `MealSelection`, planner/cart support, draft migration, and requested-vs-made serving tests | Gives every later surface one stable source of truth |
| **3. Build the chooser** | Route migration, selection tray, per-meal servings, live estimate/yield, loading/error behavior | Delivers the core “choose what you want” job end to end |
| **4. Rebuild pantry and review** | Neutral first state, draft transparency, presets/combobox/mobile cards, transactional corrections, DoorDash handoff | Makes both input and fulfillment trustworthy around the new model |
| **5. Consolidate UI and polish** | Three-step header, primitives, accessibility tokens, legacy CSS removal, rendered regression suite | Removes old assumptions after target behavior is covered |

## 5. Verification and measurement

### Automated gates

- Keep `npm test`, `npm run check`, `npm run build`, and recipe validation green throughout migration.
- Add tests for mixed per-meal servings, whole batches and visible extras, selection-independent quantities, aggregate pantry subtraction, signed serving-aware deltas, requested-serving comparisons, neutral/empty hydration, draft migration, and transactional rollback.
- Add component tests for combobox keyboard behavior, tray focus return, per-selection serving edits, filtered selection visibility, async stability, toggle state, and shopping-row structure.

### Required rendered matrix

Run the full matrix in the [UI report](ui-review.md#9-verification-matrix). At minimum cover every target route at 320, 375, 768, 1024, and 1440px; 200% and 400% zoom; keyboard-only use; reduced motion; forced colors; touch; long content; and empty, selected, loading, success, partial-success, and failure states.

The first rendered pass must confirm or refute the source-predicted header overflow, pantry-picker clipping, mobile pantry horizontal scroll, shopping-row implicit line, and tablet result density. Any confirmed unreachable core action becomes P0.

### Usability study

Recruit former meal-kit users who left primarily because of price. Give each participant the same pantry-to-DoorDash task in the repaired and merged prototypes; use the radical workspace as a challenger where appropriate. Measure completion, time to first selected meal, serving/yield comprehension, estimated-price comprehension, filtered-selection recovery, revision success, and confidence in what DoorDash will source.

Ask participants to explain what is saved, how many meals they planned, how many servings each produces, what extra servings mean, and what the recipe price changes. Do not collect pantry contents or household recipe profiles merely to measure the funnel.

## 6. Final snapshot

- `npm test`: 72 of 72 tests pass.
- `npm run check`: zero errors and zero warnings.
- `npm run build`: succeeds.
- All local Markdown link targets exist and documentation has no trailing whitespace.
- The review agents changed only their assigned role and report files; the application source changed concurrently elsewhere and the final reports were reconciled against the stabilized snapshot.
- Browser-rendered validation remains outstanding because no browser backend was available.
