# Roadmap — phases 2 to 5

> **Superseded 2026-08-02.** Phases 2–4 below describe the browse-and-pick wizard
> (`01 Pantry → 02 Meals → 03 Dinners → 04 Plan`). That journey has been replaced by the four-mode
> planning transaction specified in
> [reviews/convergence/target-design-v2.md](reviews/convergence/target-design-v2.md), after
> [round-2-assessment.md](reviews/convergence/round-2-assessment.md) withheld convergence on two
> primary P1s — a complete proposal not guaranteed by 60 seconds (R2-01), and an over-ceiling plan
> that could still be recommended (R2-02).
>
> What survived the rewrite intact: the planner core (`cartCost`, `chooseSKUs`, `scoreRecipe`,
> `resolvePantry`), the closed ingredient vocabulary, the no-calendar decision, and every invariant
> in `invariants.test.ts`. What did not: the four numbered steps, the selection grid as the primary
> act, and `meals × servingsPerMeal` as the quantity model.
>
> Phase 5 (dd-cli) is still ahead and still accurate. The money guard under "Cross-cutting" remains
> in force and was not touched.
>
> **Second pass, same day:** the four-mode transaction shell was itself rolled back as too complex
> for the primary user. The shipped journey is three steps — `/fridge → /pick → /order` — which is
> this roadmap's original shape minus the `/meals` step (the feeds control lives on Pick). The v2
> engine survives behind `Pick for me`; its UI did not.

Status: 2026-08-01. Phase 1 (closed ingredient vocabulary) is **done**. This is the path from
there to everything [plan.md](plan.md) and [algorithm.md](algorithm.md) specify.

**Order:** get the math right → build recommendations on it → rebuild the journey → wire real
prices. Pricing a plan whose arithmetic is wrong just makes it confidently wrong.

```
  ✅ 1  vocabulary      closed registry, exact lookup, real validation, zero runtime LLM
  ✅ 2  planner core    batches · wasteCredit · chooseSKUs · cartCost · no calendar
  ✅ 3  step 02 recs    blended grid, banner, card reasons, collision warnings
  ✅ 4  journey / UI    pantry-first, one step per screen, the + button
  ✅ 5  dd-cli          mock-first adapter, curated item_ids, guarded checkout
```

---

## Phase 2 — Planner core

The whole objective in [algorithm.md §2](algorithm.md) is unimplemented. `optimizePlan` is still
the shopping-list calculator it always was.

**Build:**

- **Whole batches.** `batches = ceil(servings / baseServings)`, `made = batches × baseServings`.
  `planner.ts:29` still scales continuously, so 3 servings of a 2-serving recipe orders **1.5 lemons**.
- **Waste credit.** Read the user's `expiresInDays` — collected in the UI since day one and *never
  read* — apply the urgency weights, and credit only at-risk stock. This is what makes the app
  choose kale over shelf-stable rice.
- **`chooseSKUs`.** Coin-change over `packages[]`, minimising `price + wastePenalty(excess, shelfLife)`.
  Today it just takes `packages[0]`. 26 oz of leftover rice costs ~nothing; 8 oz of leftover kale is
  trash in five days.
- **`cartCost(S, pantry)`** — pure function of the selected *set*. Nothing mutates the pantry.
- **`scoreRecipe(R, pantry, servings)`** — always against the **original** pantry, so card prices
  stay stable while browsing.
- **`perServing` vs `cash`.** Two numbers, two jobs: `perServing` ranks (amortized, minus waste
  credit, over `made`) and is **never rendered**; `cash` displays.
- **Replace the waste score.** Clamped to 52–98 and structurally incapable of reporting a bad week.
- **Delete `maxMinutes`** — it only appends a sentence to the summary string. *(decided)*
- **Drop days of the week entirely** *(decided)*. `cookDays` and `eatDays` become two counts —
  dinners needed, and cook sessions:
  ```
  servings needed = dinners × people
  batches         = ceil(servings needed / cookSessions / baseServings)
  ```
  The schedule output becomes a **sequence**, not a calendar: *"cook these three, in this order."*
  Naming Monday implies a commitment the product explicitly refuses to ask for.

  Deleting `dayOrder` / `cookDays` / `eatDays` also retires two live bugs at no cost: leftovers
  could **time-travel** (`planner.ts:81` — an eat day before the first cook day falls back to
  `assignments[0]`, so Monday eats Wednesday's leftovers), and one cook night could feed unlimited
  later days because servings were never decremented. Counts make both unrepresentable.

**Touches:** `src/lib/planner.ts` (substantial), `src/lib/recipes.ts` (helpers), `planner.test.ts`,
plus the step 03 controls in `+page.svelte`.

**Proves it:** 3 servings of a 2-serving recipe → 2 batches, 4 servings, zero fractional counts ·
a recipe using expiring kale outranks an equal-cost one that doesn't · `perServing` appears in no
component · leftover rice and leftover kale pick different package sizes · `PlanResult` contains no
day-of-week string anywhere.

---

## Phase 3 — Step 02 recommendation

Nothing ranks recipes today; `selectedIds` arrives already chosen. Both halves of the grid are unbuilt.

**Build:**

- **Prune** to recipes touching ≥1 at-risk ingredient; fall back to the whole catalog when nothing
  is expiring — that fallback *is* the empty-pantry experience, with no mode flag.
- **Rank** the use-it-up half by `perServing`; take the top N.
- **Enticement half: random.** Seeded RNG, **seeded per session, not per render** — a grid that
  reshuffles when you select a card is disorienting. Seedable so tests stay deterministic.
- **Blend into one grid**: `useItUp ++ entice`, bounded by `MIN_CREDIT` and `GRID_SIZE`.
- **Card labels** — *"Uses your kale + tomatoes · adds $4"* vs *"~$11 · 25 min"*. Estimates never
  styled like confirmed prices.
- **`collisionWarning`** — two kale recipes each show *"uses your kale"*, so picking both costs more
  than the cards implied. Name it at selection time, not at checkout.
- **Banner** when a lot is at risk: *"$9 of food goes bad in 3 days."*
- **Fallbacks** — nothing composes → surface the recipe needing the **fewest added purchases**;
  everything already home → say it loudly: *"Thursday costs you $0."*

**Depends on:** phase 2 (every card price is a `scoreRecipe` call).

**Proves it:** empty pantry → grid is 100% random with no branch in the code · expiring pantry →
use-it-up dominates and the banner appears · picking two kale recipes warns before checkout.

---

## Phase 4 — Journey and UI

The app is still `01 Recipes → 02 Pantry` in two columns — the shape [plan.md](plan.md) explicitly
rejects.

**Build:**

- **Reorder** to `01 Pantry → 02 Recipes`. Step 02's grid is a function of the pantry, so it cannot
  come first.
- **One step per full-width section.** Delete `.planner-grid` / `.planner-band` (`+page.svelte:155`).
  Columns inside a step are fine; columns across steps are not. No wizard chrome — the
  no-commitment principle means people jump around.
- **Step 01 speed** — staple chips, instant *"my kitchen's basically empty"* exit, target under a minute.
- **`localStorage` pre-fill** *(decided)* — a convenience, never a source of truth. *"Last time you
  had rice, olive oil and kale. Still right?"* Always re-confirmed, no account, nothing
  server-side. The app still doesn't know your kitchen; it just saves typing. Never says
  *"welcome back."*
- **Step 03 → three counts, no day pickers** — dinners needed, cook sessions, people per dinner.
  Two 7-button day rows collapse into three number steppers; `maxMinutes` died in phase 2.
- **Step 04 — the + button.** Every line gets one; tap moves it to the pantry and recomputes.
  Prices, packages and the total re-run; **recipe picks and batch counts must not change.**
- **Free-delivery honesty** — claiming an item can push the total *up* past the $35 threshold.
  Say *"you're $2 from free delivery"*; never hide the **+**, never pad the cart.
- Revisit the four-panel result grid — legal, but probably more than anyone reads.

**Depends on:** 2 and 3 (the cards need scores; the **+** needs pure `cartCost`).

**Proves it:** no two numbered steps side by side at any width · the **+** changes prices but never
choices · a second visit pre-fills and asks for confirmation.

---

## Phase 5 — dd-cli

Zero of 208 ingredients have a `store` entry; all 622 packages are `estimate`. The seams exist
(`packages[]` is an array, `store: {}` is reserved) but nothing is wired.

**Build:**

- **Store selection** via `find-nearby-stores`, persisted alongside the pantry.
- **Verified `item_id` per (ingredient, store)** — ⚠️ **the biggest risk in the project.**
  `find-items -q "brown rice"` returns rice *vinegar* as the top two hits at our Safeway. Resolution
  is a **curation step**: batch-propose with `find-items`, review, commit. Never resolve by search
  at runtime, and never take `results[0]`.
- **Price cache** keyed `(store, zip, day)`, written back so estimates become observed local prices.
- **Estimates rank, `dd` decides** — cards keep `~$12`; step 04 shows the exact cart.
- **`cart add-items`** to build the real cart.
- **`order submit` behind a hard guard** *(decided: full checkout)* — dry-run is the **default**,
  real submission requires explicit confirmation *for that specific order*, and the confirmation
  cannot be a stored preference. This is the only code path in the project that spends money.

**Depends on:** phase 2 — real prices on correct math.

**Proves it:** no `item_id` ships unreviewed · `--dry-run` is default and prints the cart without
sending · `order submit` refuses without per-order confirmation · a re-run reuses cached prices
without network.

---

## Cross-cutting

- **Money guard.** Until phase 5, nothing may call `cart add-items` or `order submit`. In phase 5,
  both stay behind an explicit per-order confirmation. Everything else in `dd-cli` is read-only.
- **Human decisions are committed, not re-derived.** `scripts/lib/vocabulary-overrides.mjs` is the
  pattern: the model proposes, a human rules, the ruling is code. Phase 5's `item_id`s get the same
  treatment.
- **Every phase ends green** — `recipes:validate`, `npm test`, `npm run check`, `npm run build`.

## Still unwritten

- **Tech stack** section in plan.md — what persists, and the `dd` adapter boundary.
- **Milestones** — what proves the product works, as opposed to what proves the code works.
