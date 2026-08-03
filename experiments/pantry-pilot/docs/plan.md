# Pantry Pilot — Plan

Status: draft · 2026-08-01 · **user journey only** (tech stack + algorithm are separate sections, not yet written)

---

## What it is

Meal-kit dinners at grocery-store prices. Tell us what's in your kitchen, pick what sounds
good, and we'll put a week of dinners in a DoorDash cart. Come back whenever you want.

**Promise:** *"Blue Apron dinners, ~40% less, and nothing rots in your fridge."*

**Who:** households who tried a meal kit, liked the not-deciding part, and quit over the price.

---

> **Amended 2026-08-02, second pass.** The journey is now **three steps** — `01 Fridge → 02 Pick →
> 03 Order` — the shape below minus the "how much food" step, whose one surviving control (`Feeds`)
> sits quietly on the Pick screen. A four-mode recommendation-first shell (brief → week → basket →
> DoorDash review) was built against the Round 2 convergence spec, worked, and was rolled back the
> same day for violating the spirit of this document: too much product between a hungry person and
> their groceries. Its engine survives as `Pick for me` — one tap fills the selection with a
> complete, variety-checked, budget-screened set from bundled data — and meals are meal-neutral
> rather than "dinners". Leftovers are information (`makes 4 · covers 2 meals`), never a schedule.

## The one principle

**No modes. No commitment. No memory.**

- **No modes** — the user never thinks about whether they're new or returning. There's no
  onboarding path and no power-user path. An empty kitchen is just the degenerate case of a
  full one. Nothing in the UI ever says *"welcome back"* or *"first time?"*
- **No commitment** — we don't hold you to a meal plan. No calendar integration, no
  reminders, no streaks, no "you're behind on Tuesday." The output is advice, not a contract.
- **No memory** — the app doesn't track your kitchen between visits. **You tell us what you
  have, every time.** If you come back in a week you'll have bought things, over-poured,
  eaten out, and dropped a tomato — so re-typing is more accurate than anything we'd infer.

  **Amended 2026-08-02, during the Round 2 overhaul.** "No memory" means *no account and nothing
  server-side*. It does not mean losing a plan on reload. The transaction is now long enough to
  span a page refresh, a tab, and a trip to DoorDash and back, and dropping someone's work at any
  of those points would be a data-loss defect rather than a principle. So the whole decision
  revision persists **in that browser only** — task, pantry claims, week, edits, review position —
  and the interface says `Saved in this browser only` before Build and again on resume.

  The part that does not bend: **commercial facts never restore as current.** A reload brings back
  what the user decided; prices, availability and delivery windows come back marked stale, because
  the shop has had time to change them. And the kitchen is still never inferred — a remembered
  pantry list is offered for explicit review, dated, and affects nothing until confirmed.

The loop still exists, but the *user* drives it, not us:

```
01 pantry → 02 how much food → 03 pick dinners → 04 order → cook the week
    ↑                                                     │
    └──────── user comes back whenever they feel like ────┘
```

---

## The four steps

| Step | What the user does | What we do |
|---|---|---|
| **01 Pantry** | Picks what's in the kitchen from a searchable list. | Typeahead over the registry. Never block. |
| **02 How much food** | Two counters: meals, servings per meal. | Nothing yet — this just sizes the week. |
| **03 Pick dinners** | Picks up to that many recipes. | **Two algorithms, interwoven**; each card shows `+$X`. |
| **04 Order** | Accepts or doesn't. | Show the cart and the total. Hand off to DoorDash. |

> **Why the size question comes before the food:** the cap ("choose up to 6") only means something
> if you have already said how many meals you want. It also removes the cook-count control —
> the recipes you pick *are* the times you cook.

---

## UI shape: one step per page

Each step is its own **route** — `/pantry`, `/meals`, `/dinners`, `/plan` — with a landing page at
`/` that explains the service and hands off via one CTA.

Scrolling was the progression until the steps were measured: the dinner grid alone was 1,959px of
a 4,408px page, so every other step was competing with it no matter how much was trimmed from them.
Separate routes give each step the screen, and give the URL, the back button and a refresh
something meaningful to point at.

Rules:

- **One numbered step per full-width section.** Never two steps in adjacent columns.
- The step you're on is the only thing asking for input.
- **Columns are fine *inside* a step** — a shopping list beside its running total is one step.
  Columns *across* steps are not.
- **Full width is a maximum, not a target.** Step 02 is two counters; it sits in a 400px card
  rather than stretching a 100px stepper across 1300px of nothing.
- **One visual language for controls.** An audit found 44 buttons in 13 distinct styles — two
  adjacent buttons at different sizes and weights, pills at two different radii. Everything is now
  one of four primitives: `.btn-primary`, `.btn-secondary`, `.btn-icon`, `.chip`.
- **Routes, but not a wizard.** The step bar is always present and every step is always
  reachable — nothing is gated on completing the one before. A "Next" link is a convenience, not a
  rail. The numbers are signposts, not gates.

Step 04 shows four panels, ordered so the two that answer the actual questions — what do I cook,
what does it cost — come first; shopping list and waste forecast follow as reference.

**Recipe cards carry one of everything**: one title, one reason (only when there *is* one), one
time, one price. Removed along the way: the source badge, which never helped anyone decide what to
cook; and a caption that fell back to the recipe tag and so often just restated the title
("Vegan Lasagna" captioned "Vegan lasagna"). The price sits **on the add button** — `+$16` to add,
`−$26` to remove — so the cost of the decision is on the control that makes it.

---

## Step 01 — Pantry

**Pre-filled by default: salt, black pepper, water.** Safe for everyone; recipes name them
explicitly, and nobody wants to type "water." The user edits or removes them like anything else.

Everything else is typed in fresh each visit. Because that's the whole cost of statelessness,
this screen has to be genuinely fast:

- **Searchable** — type-to-filter over the registry, matching labels *and* aliases, so "scallion"
  finds Green onion. Picking a known id means nothing needs normalizing later, and it replaced a
  204-option `<select>` per row (over 11,000 characters of DOM text).
- Common staples as **one-tap chips** (olive oil, butter, rice, garlic…).
- **Instant exit** — *"my kitchen's basically empty"* skips straight to step 02.
- Target: **under a minute**, every visit.

**Don't over-invest here.** Step 04's **+** button catches what this screen misses, and catches
it better — see below.

> ⚠️ Today's code also silently assumes **olive oil and cooking oil** are owned — they're in
> the `staples` set that's skipped when building the shopping list. Salt/pepper/water are safe;
> cooking oil is a shakier bet and quietly makes the total look better. Decide whether it's
> pre-filled (visible, editable) or assumed (invisible). Recommend pre-filled.

---

## Step 02 — How much food

**Two counts. No days of the week, and no cook-count either.**

1. **How many meals** you want
2. **How many servings** each of those meals should make

**One selected recipe is one meal**, cooked to exactly the servings asked for. `meals` is a *target
you fill*, not a total divided among your picks: ask for 6 meals of 2 servings and the step reads
*"6 of 6 dinners · 12 of 12 servings"*.

Nothing is derived from these two numbers. A `NIGHTS_PER_DISH = 2` constant used to silently double
the second one, so the screen could read *"Servings each: 2"* directly above *"each dish makes 4"*.
Leftovers are still perfectly available — ask for more servings than there are eaters — but that is
now the user's decision to state rather than the planner's to assume.

How often you cook is not asked — it *is* how many recipes you pick in the next step. A separate
"times you'll cook" counter could contradict the selection (pick 5 recipes, claim 3 sessions) with
no honest way to reconcile the two. Recipe selection is **capped at the meal count**.

Days of the week are gone, deliberately. Naming Monday and Wednesday implies a schedule you're
agreeing to — exactly the commitment this product refuses to ask for. If the output is advice, it
doesn't matter which night is which; it matters how much food exists and how often you're at the
stove. Counts say the same thing without the pretence.

```
perDish = servingsPerMeal                   # fixed, independent of the selection
batches = ceil(perDish / recipe.baseServings)
dishes needed = meals                       # one recipe is one meal
```

Dish size deliberately does **not** depend on how many dishes you pick. When it did, adding a dish
shrank the others and the cart went non-monotonic — a superset could cost less than its subset, so
removing a dish sometimes charged you. See [algorithm.md](algorithm.md).

Output is a **sequence, not a calendar**: *"Cook these three, in this order. The first uses your
kale before it turns."* Fresh ingredients get cooked first, sturdier ones carry the week.

**This is advice, not a contract.** No calendar export, no reminders, no notifications, no tracking
whether you followed it. If a night turns into takeout, that's fine — it just means more is left in
the kitchen next time, which step 01 already handles.

> Today's app has four controls: servings, **cook days**, **eat days**, and max cook time. All four
> change. The two day-pickers collapse into two counts, and max-cook-time is deleted outright —
> it currently does nothing but append a sentence to the summary string.
>
> This also retires two live bugs for free: leftovers could **time-travel** (an eat day before the
> first cook day fell back to `assignments[0]`, so Monday ate Wednesday's leftovers), and the
> day-ordering logic disappears entirely.

---

## Step 03 — Pick dinners: two interwoven algorithms

The heart of the product. One grid, two sources, blended:

| | **Use what you have** | **Something you'd want** |
|---|---|---|
| Optimizes for | Least waste, least added cost | Appetite, variety, novelty |
| Ranks by | Urgency (days to expiry) × value at risk ($) × how much a recipe consumes — bonus for clearing **multiple** items | **Nothing — random.** Wide variety, no model, no tuning |
| Card says | *"Uses your kale + tomatoes"* · **+$4** | recipe tag · **+$11** · 25 min |

Both kinds of card live in **one grid**, each labeled with why it's there. Not two rails,
not a "recommended" tab — the user shouldn't have to shop in two places.

**The blend shifts on its own.** Lots expiring → use-it-up cards dominate and a banner earns
its place (*"$9 of food goes bad in 3 days"*). Empty kitchen → it's all enticement, which is
exactly the first-visit experience, with no special-casing.

**Fallbacks:**
- Expiring items don't compose into a meal → surface the recipe needing the **fewest added
  purchases**, not the one using the most.
- Everything for a meal is already home → say it loudly. *"Thursday costs you $0."*

---

## Step 04 — Order

The simplest step. No address forms, no payment flows, no delivery-slot picker:

> **"Here's what we'll buy — 14 items, $58.40. Accept?"**

Line items grouped by recipe, the pantry savings called out, and one button. Accept hands the
cart to DoorDash via the `dd` CLI. Decline goes back to step 02 with everything intact.

### "I already have this" — the **+** button

Every line item has a **+**. Tap it → the item moves into the pantry, the cart recomputes, the
line disappears, the total drops.

**This is the highest-yield pantry input in the product.** Step 01 asks you to *recall* your
kitchen from nothing. Step 04 shows you a list and asks you to *recognize* — a far easier task,
at the exact moment you're motivated to look, because every item you claim makes the bill smaller.

**Defaults, so it stays one tap:**

- **Quantity** — assume enough for this plan, and say so: *"Got it — assuming you have at least 2 oz."* Editable inline, never a required field.
- **Expiry** — default to the registry's typical shelf life. Barely matters; an item added here earns little waste credit either way.
- **Undo** — a **−** puts it back. Empty bottles happen.

**What recomputes — and what must not:**

| | |
|---|---|
| ✅ Prices, package choice, cart, total | `cartCost` is pure — just re-run it against the new pantry |
| ✅ Card scores behind the scenes | they're scored against the pantry |
| ❌ **The user's recipe picks** | pantry edits change *prices*, never *choices*. Never silently swap a recipe. |
| ❌ **Batch counts** | `batches = ceil(servings / baseServings)` depends only on servings requested — owning more soy sauce doesn't change how much you cook |

> **Claiming an item can make the total go UP — accepted, by decision.** Free delivery kicks in
> at $35 (`planner.ts:62`), so going $36 → $33 brings back $3.99 of delivery.
>
> We do **not** game this: never hide the **+**, never suggest padding the cart to hold the
> threshold. Buying soy sauce you already own to preserve free delivery is precisely the waste
> this product exists to prevent — a worse outcome than a $3.99 surprise.
>
> Just say it plainly — *"you're $2 from free delivery"* — so it reads as a fact rather than a bug.

---

## Deliberately not doing

- **No subscription.** Order when you want. That's the differentiator from meal kits.
- **No accounts.** Nothing to log into, and nothing stored on a server. A plan is kept in the
  browser that made it and goes no further; `Forget this browser` deletes it immediately, with no
  hidden snapshot and no Undo.
- **No calendar integration, reminders, streaks, or adherence tracking.** It's not a habit app.
- **No user-supplied recipes** (for now). Curated catalog only — we can't price or shelf-life
  what we didn't vet, and pricing accuracy makes the savings claim honest.
- **No nutrition tracking / macro targets.** Adjacent product, different user.
- **No barcode scanning or receipt OCR.** Manual entry, made fast.
- **Never block on the pantry being accurate.** Always let people just… pick food and order.

---

## How we prototype (now)

Runs locally. **DoorDash is the fulfillment partner, reached through `dd-cli`** — no partner API
integration, no payment stack, no hosting. Statelessness means no database and no auth either,
which removes most of what would otherwise stand between here and working.

`dd-cli` is installed at `~/.local/bin/dd-cli`. Confirmed capabilities:

| Command | Use |
|---|---|
| `find-nearby-stores --vertical grocery` | pick the store (Safeway, 811 m, `store_id 1741309`) |
| `find-items --store-id X -q a -q b -q c` | **batch** price/size lookup, results keyed per query |
| `item-details --store-id X --item-id Y` | verify pricing, sizes, options; source of `menu_id` |
| `cart add-items` → `order submit` | step 04's accept button |
| `--json-output` | machine-readable on every command |

Login is via `dd-cli login`, cached in the OS keychain. `build-grocery-list` exists and resolves
raw ingredient names in bulk, but it makes its own package/quantity choices — we want
`find-items` + our own `chooseSKUs` instead, so the waste math stays ours.

The optimizer already takes prices and package sizes as *inputs*, so the adapter is a real
seam, not a rewrite:

```
curated recipes ──┐
                  ├──▶ optimizer (pure, deterministic) ──▶ plan
  dd CLI adapter ─┘         prices · availability · fees
       ▲
   the only thing that talks to DoorDash
```

---

## Open questions

1. **Name → SKU resolution.** `find-items -q "brown rice"` returns rice *vinegar* as the top two
   hits at our Safeway. A wrong resolution is silent, plausible, and ends up in a cart someone
   pays for. Needs verified `item_id`s per (ingredient, store), curated once rather than
   re-searched at runtime — see [algorithm.md §3](algorithm.md).
   **Now the biggest risk in the project.**
2. **Does one blended grid read as one thing?** If users can't tell why a card is there, or
   feel like they're being sold leftovers, step 02 fails and we're back to two rails.
3. **Does re-typing the pantry every visit stay tolerable?** Statelessness charges rent at
   step 01 on *every* visit. The step 04 **+** button offsets it; visit 3 is the real test.
   **Candidate middle path:** `localStorage` as a *convenience*, not a source of truth —
   pre-filled but always re-confirmed, no account, nothing server-side.

**Settled:**

- ~~Pantry-first cold open~~ — **accepted.** The chore lands before the payoff, and that's fine; staple chips, instant skip, and the step 04 **+** carry it.
- ~~What does the CLI expose?~~ — **answered.** `dd-cli` is installed; batch lookups confirmed.
- ~~Business model~~ — **deferred. This is a prototype.** No revenue question worth answering yet.

> 🚫 **Never place a real order without explicit confirmation for that specific order.**
> `dd-cli cart add-items` and `order submit` spend real money. Everything else —
> `find-items`, `find-nearby-stores`, `item-details`, `--help` — is read-only and safe to run freely.

---

## Next sections to write

- [x] **[Algorithm](algorithm.md)** — canonical ingredients, ranking, package selection, data model
- [ ] **Tech stack** — `dd` adapter boundary, what (if anything) persists
- [ ] **Milestones** — what ships first, and what proves it works
