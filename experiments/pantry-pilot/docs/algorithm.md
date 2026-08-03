# Pantry Pilot — Algorithm

Status: draft · 2026-08-01 · covers **step 02** (recipe ranking) and the data model it needs.
Overview lives in [plan.md](plan.md).

---

## 1. Three layers

Package data must not live in recipes. Today it does — `chicken breast` carries
`16, '1 lb pack', 8.82` copied identically across four recipes in `recipes.ts`, and `lemon`
carries an 8-count `'3 lb bag'` in three. Only `amount` ever differs.

| Layer | Owns | Source | Changes |
|---|---|---|---|
| **Recipe** | `{ ingredientId, amount, unit }` | Us | Rarely |
| **Registry** | canonical id, display, aliases, category, typical shelf life, **reference $/oz** | Us | Rarely |
| **Store catalog** | **SKUs** — size, price, availability | `dd` | Constantly |

A recipe says *"6 oz brown rice."* It never knows what sizes exist, because sizes are
store facts and differ by store.

### Canonical identity: the food, not the format

- Brown rice ≠ white rice — **different ingredients**.
- Instant brown rice = brown rice — **same ingredient, different SKU**.

Convenience format is a purchasing choice, so it belongs in the store catalog. Rule of thumb:
same id if swapping it wouldn't change the recipe's instructions.

*(Substitution — "you have jasmine, the recipe wants brown" — is a third concept. Deferred.)*

### Pantry entry — a dropdown, not free text

Users pick from the registry. **No free-text ingredient entry anywhere**, so there is nothing to
normalize at request time and no runtime LLM call at all.

**Matching raw text to ingredients is done by an LLM at build time, never by regex.** Regex
normalization is what produced `of scallion` (9 oz of a nonexistent product), `ginger,`,
`carrots, thinly`, and a bell pepper modelled as a 6-tbsp spice jar — it cannot tell "red pepper
(flakes)" from "red pepper (bell)", and every near-miss silently invents a new ingredient.

`scripts/standardize-vocabulary.mjs` consolidates every raw ingredient string into a closed
vocabulary in batches, each batch seeing the vocabulary accumulated so far. Output is reviewed by a
human and committed; the importer then resolves by **exact lookup** in that committed map. Closure
is enforced in code (every assignment must reference a defined canonical) and, on the repair pass,
structurally by a JSON-schema `enum`.

Net effect on the three LLM roles:

| | Before | Now |
|---|---|---|
| Recipe ingredient parsing | regex in the importer | LLM at build time, reviewed, committed |
| Pantry name normalization | LLM per request (`server/openrouter.ts`) | **gone** — dropdown emits canonical ids |
| Runtime | one LLM call per plan | none |

---

## 2. The objective

**Net cost per serving.** Minimize.

```
perDish     = servingsPerMeal                                # stated by the user, nothing derived
batches     = ceil(perDish / baseServings)                   # whole recipes only
made        = batches × baseServings
need_i      = amount_i × batches
missing_i   = max(0, need_i − have_i)
cost        = Σ sku_cost(missing_i)                          # whole packages
wasteCredit = Σ min(need_i, atRisk_i) × refPrice_i × urgency_i
score       = (cost − wasteCredit) / made
```

Why not `wasteCredit − λ·cost`: every score comes out negative, so "cook nothing" always wins, and
λ becomes a knob nobody can tune. Cost-per-serving has no free parameter and is directly
comparable to the **$13.16/serving** meal-kit benchmark the product is selling against.

> **`perServing` is a ranking score, not a price.** Three deliberate distortions, all correct
> for ordering and none of them showable:
> 1. **amortized** cost, not cash — so a $3.49 box of cornstarch counts as the $0.11 you'll use
> 2. **minus waste credit** — money already spent, netted against money about to be
> 3. **over `made`**, not servings requested — counts leftovers you didn't ask for
>
> Cards display `cash`. Step 04 displays the `dd`-priced cart. Nothing user-facing renders
> `perServing`.

### Why dish size is fixed

Each dish is cooked to `servingsPerMeal` **regardless of how many dishes are chosen**. It used to
divide a fixed total, which made the cart non-monotonic — `{honey, lemon, buffalo}` cost $82.33
while `{honey, buffalo}` cost **$83.85**, because dropping to two dishes forced the survivors from
two batches to three. A superset cost less than its subset, so removing a dish could charge you.

> **`NIGHTS_PER_DISH` is gone.** It was a hardcoded `2` that silently doubled the user's input, so
> step 02 could render *"Servings each: 2"* directly above *"each dish makes 4"* — two different
> servings figures on one card, neither wrong, together incoherent. Nothing is derived now: one
> selected recipe is one meal, cooked to exactly the number asked for. A user who wants leftovers
> asks for more servings, which is a decision the product has no business making for them.

Fixing the size per dish buys four properties, all asserted in `src/lib/invariants.test.ts`:

| | |
|---|---|
| **Monotonic** | adding never lowers the total; removing never raises it |
| **Round-trip** | add then remove returns to the exact starting total |
| **Order-independent** | the cart depends only on the set, never the click order |
| **Stable card price** | a dish quotes the same figure for every one of the 128 possible selections |

`meals` becomes a target you fill (`0 of 6 dinners · 0 of 12 servings`) rather than a pot divided
among your picks.

> ⚠️ Monotonicity also required a change in `chooseSKUs`. It minimised `cash + leftover ×
> unitPrice × spoilRisk` as one objective, which is **not** monotone in `missing`: a bigger need
> can select a larger, cheaper-per-unit pack the penalty had ruled out at the smaller need. Swept
> across all 208 ingredients it fired on three — snow pea cost **$3.98 for 2 oz but $3.49 for 4**,
> spinach **$4.48 for 12 but $3.99 for 16**. The penalty was making us pay *more* to avoid
> leftovers. Cash is now primary with the penalty as tie-break, which restores monotonicity by
> construction and is cheaper besides.

### Savings ≠ waste credit

Two different things that both reduce net cost:

- **Savings** — you don't buy what you already have. Automatic, falls out of `missing = need − have`, applies to everything. 20 oz of rice saves real money.
- **Waste credit** — a bonus for consuming food that would otherwise spoil. Applies **only** to at-risk items. That same rice saves nothing from the bin.

Waste credit is what makes the app choose kale over rice. Without it, a $0 meal of shelf-stable
staples outranks the meal that saves your dying greens.

> ⚠️ **Waste credit is not money. Never show it on the cart.**
> It is avoided loss on food the user already paid for — so the score subtracts
> money-already-spent from money-about-to-be-spent. Legitimate as a *ranking* device,
> a lie on a *receipt*. `scoreRecipe` returns `perServing` (uses it) and `cash` (doesn't)
> precisely so step 04 can never render it as a discount line.

### Urgency weights (tunable)

| Days left | Weight |
|---|---|
| ≤ 2 | 1.5 |
| 3–4 | 1.0 |
| 5–7 | 0.6 |
| > 7 | 0.1 |

Input is the user's `expiresInDays` — collected in the UI today and **never read** by
`optimizePlan`. Not the catalog's `shelfLifeDays`, which describes a freshly bought package.

---

## 3. Prices: estimates rank, `dd` decides

Ranking and display have different error tolerances. Ranking needs only the *ordering* to be
right, and gaps between candidates run ~2× — a ±20% estimate error won't flip that. A wrong
number at checkout is a broken promise.

| | Ranks on | Tolerates |
|---|---|---|
| **Step 02** — recipe cards | Registry estimates | ±20%, shown as `~$12` |
| **Step 04** — the cart | `dd` prices | Nothing. Exact. |

**Never style an estimate like a confirmed price.**

**Batch lookup is confirmed.** `dd-cli find-items --store-id <id> -q "a" -q "b" -q "c"` resolves
many queries in one call, returning `results` keyed per query (~20–25 items each). So the whole
~60-ingredient vocabulary can be priced in one or two calls per store per day, and **estimates
demote to a cold-start/offline fallback** rather than the main ranking path.

### ⚠️ Name → SKU resolution is the real risk

`find-items --store-id 1741309 -q "brown rice"` (local Safeway) returns, in order:

| # | Item | Price |
|---|---|---|
| 1 | Marukan Genuine Brewed Rice **Vinegar** (12 fl oz) | $5.59 |
| 2 | Marukan Seasoned Gourmet Rice **Vinegar** (24 fl oz) | $7.99 |
| 3 | Signature Select Whole Grain Long Grain **Brown Rice** (32 oz) | $3.49 |

Taking `results[0]` buys **rice vinegar**. This is the biggest integration hazard in the project:
a wrong resolution is silent, plausible, and ends up in a cart the user actually pays for.

**So the registry stores verified `item_id`s per (ingredient, store)** — not a search string
re-resolved at runtime. `find-items` becomes a *discovery* tool used once during curation, not
the live lookup. Re-verify on a schedule; handle "item no longer available" as a real case.

Field notes from the probe:
- `unit_price` is **null** — compute $/oz from `main_price` ÷ parsed `quantity_display`.
- `quantity_display` is a **string** (`"32 oz"`, `"12 fl oz"`) — needs parsing, and `fl oz` ≠ `oz` for anything we weigh.
- `purchase_type` distinguishes `PURCHASE_TYPE_UNIT` from `PURCHASE_TYPE_MEASUREMENT` (sold by weight), which changes what `quantity` means.
- The $3.49 / 32 oz brown rice matches `recipes.ts` exactly — the seed prices are real and current.

- **Cold start:** seed the registry from the ~40 real prices already in `recipes.ts`. Unseen items fall back to a category $/oz default.
- **Self-correcting:** every `dd` lookup is a free price observation. Write it back keyed by *(store, zip, day)* and the estimates become observed local prices within a few sessions.
- **Waste credit never needs `dd`.** Food already in the fridge was bought at an unknowable past price; a reference $/oz is the only sensible valuation. Estimates are correct there, not a compromise.

---

## 4. Pipeline

```
1. Resolve pantry → canonical ids. Sum duplicates. Compute urgency.
2. Prune candidates: recipes touching ≥1 at-risk ingredient.
   └─ nothing at risk? fall back to the whole catalog (= the enticement algorithm)
3. Score every candidate on ESTIMATE prices.          ← no network
4. Take top ~15.
5. Batch-price the union of their missing ingredients via dd, cached per store per day.
6. Re-score the finalists on real prices → these are the card prices. Show the grid.
7. User picks. Each pick → cartCost(selected set) → warn on collisions.
```

**On efficiency:** at 50 recipes × ~7 ingredients this is ~350 operations. Microseconds.
An inverted index and bitmask sets are correct engineering at 10k+ recipes and premature here.
**The real cost is `dd` lookups** — network, not CPU. Steps 3–5 exist to bound *those*, not CPU time.

Note the vocabulary is small and bounded (~60 today, maybe 200 mature). If `dd` supports batch
lookups, price the **whole vocabulary** once per day and ranking runs on real prices — estimates
demote to a cold-start/offline fallback. *Whether that's possible is still unconfirmed.*

### The other half of the grid: random

Everything above ranks recipes by what they save. The rest of the grid is **pure variety** —
no ranking, no model, no preference learning, nothing to tune.

```
useItUp = candidates where wasteCredit > MIN_CREDIT, sorted by perServing
entice  = random sample from everything else
grid    = useItUp ++ entice,  up to GRID_SIZE
```

Two properties fall out for free:

- **Empty pantry → the grid is 100% random.** No waste credit exists anywhere, so `useItUp`
  is empty and enticement fills every slot. That *is* the first-visit experience, produced with
  no special-casing — the **no modes** principle holding at the algorithm level, not just in the UI.
- **Full fridge → use-it-up dominates**, and the *"$9 of food goes bad in 3 days"* banner earns
  its place. The blend shifts on its own; there is no mode flag anywhere.

Two implementation notes:

- **Seed the shuffle per session, not per render.** A grid that reshuffles every time the user
  selects a card is disorienting. The app is stateless, so there's nothing to persist — just
  hold the seed in memory for the page.
- **Use a seedable RNG**, or the tests are non-deterministic.

> Uniform sampling doesn't actually guarantee variety — three chicken dinners is a perfectly
> likely draw. If that shows up in practice, stratify: bucket by protein or cuisine and sample
> one from each. Two lines, and it delivers what "wide variety" actually means.

---

## 5. Where sharing gets accounted for

Recipes share ingredients, and that has to be handled somewhere. The decision: **not in the
card scores.**

> ⚠️ **REVERSED, THEN REVERSED BACK.** Cards show the **standalone** price again, as originally
> designed. The marginal experiment and its retraction are both kept, because the round trip is the
> useful part.
>
> **The marginal attempt.** Cards briefly showed `cartCost(S ∪ {R}) − cartCost(S)` — the true change
> to the bill — which deleted `collisionWarning` and made add/remove round-trip by construction.
> Every number it produced was correct. It was reverted anyway, on a report that a dish's price
> *"jumped from $22 to $27"* when a different dish was selected. Measured on the seed pantry, Lemon
> Caper Chicken quoted **$26.44** alone, **$22.47** beside Teriyaki Casserole (shared chicken breast
> and cornstarch), **$29.23** beside Kale Caesar, which claims the pantry's 16 oz of kale first.
> Watching a price move because you touched something else reads as a bug even when it is arithmetic.
>
> **What the retraction cost.** Card prices no longer sum to the cart, and they miss in **both**
> directions:
>
> | Force | Effect on the real cart |
> |---|---|
> | packages are shared | **cheaper** than the sum of cards |
> | the pantry is claimed once | **dearer** than the sum of cards |
>
> The second dominates, because every card is priced as though it had the whole pantry to itself.
> Three dishes competing for the same kale and chicken quote **$50.87** between them and actually
> cost **$71.65** — cards understating by 41%. With an empty pantry the same three quote $95.80 and
> cost $92.62, understating nothing. Both directions are pinned in `invariants.test.ts`.
>
> **Therefore `/dinners` shows the real running total.** That is not a nicety; it is the thing that
> makes a standalone card price honest rather than merely stable. The pleasant direction could be
> left to be discovered at checkout. The unpleasant one cannot.
>
> **A retraction, then a re-instatement — worth keeping because it shows what the model controls.**
> The claim "a second recipe wanting the same kale simply costs more" was measured false and
> retracted: under a fixed-TOTAL model (a fixed total divided among the dishes) total ingredient
> demand never changed, so scarcity was invisible and the figures were byte-identical.
>
> Switching to fixed-per-dish batching makes demand grow with the selection, so contention is real
> again — measured at **$29.25 with scarce kale vs $24.26 with plenty**. The claim holds now. It was
> never about the display; it was about whether dishes divide a fixed pot or each add their own food.
> It is also precisely why standalone cards cannot sum to the cart.

| | Scored against | Why (original reasoning) |
|---|---|---|
| **Cards** (step 02) | The **original pantry**, per recipe | Stable and comparable. A card must never re-price because you clicked a different card. |
| **Cart** (step 04) | The **selected set**, aggregated | Truth. Pantry subtracted once; shared packages bought once. |

Aggregation inside `cartCost` is what prevents double-claiming: two kale recipes can't both eat
the same 8 oz, because demand is summed *before* the pantry is subtracted. No threaded state,
no mutation, and no way for a scorer and a committer to drift apart — there is no committer.

The upside lands there too. A second chicken recipe may add **$0** if the pack already covers it.
That shared-ingredient efficiency is the real meal-kit economics we're selling; it shows up in
the cart total rather than in a card price.

**How this is surfaced now:** each card shows `$X`, what that dish costs on its own — the same
figure to add and to remove, and the same whatever else is selected. The real cart is rendered live
beside the grid, so the gap between "these three cards say $50.87" and "your groceries are $71.65"
is visible while choosing rather than at checkout. Neither number is a warning; together they are
the whole story.

---

## 6. Package selection

Given `missing` and a set of SKUs, choosing is a decision, not a lookup:

```
minimize  Σ price + wastePenalty(excess, shelfLife)
s.t.      Σ size ≥ missing

wastePenalty = excess × refPrice × spoilRisk
spoilRisk:  ≤7d → 0.8 · ≤21d → 0.4 · ≤90d → 0.1 · else → 0
```

Coin-change over 1–5 options. Brute-force it.

Shelf life decides how much excess hurts: 26 oz of leftover rice costs ~nothing and is genuine
carryover; 8 oz of leftover kale is trash in five days. Same excess, opposite conclusion — which
one hardcoded `packageSize` per ingredient can never express.

**Aggregate before choosing.** Two recipes needing 6 oz rice = 12 oz → one 16 oz pack, not two
8 oz. One lemon → loose at $0.79; eight → the bag wins. Per-recipe package decisions can't see this.
Today's code already aggregates first (`planner.ts:34-39`), so that ordering survives.

---

## 7. Two corrections the worked example forced

### Amortize pantry investment when ranking

Lemon Caper ranks terribly almost entirely because capers + cornstarch + parsley = **$10.27 of
jars you'll own for a year and consume $0.30 of this week.** Ranking on cash price permanently
buries every recipe needing a staple you happen not to own.

```
amortized = consumed × refPrice + remainder × refPrice × spoilRisk
```

Cornstarch: `0.5 oz × $0.22 + 15.5 oz × $0.22 × 0` = **$0.11 amortized** vs **$3.49 cash**.

**Rank on amortized. Display cash.** Two numbers, two jobs.

### Recipes cook in whole batches — never fractional

**Nobody uses 83% of a lemon.** Recipes scale by whole multiples or not at all:

```
batches = ceil(servings / recipe.baseServings)
made    = batches × recipe.baseServings
```

Ask for 3 servings of a 2-serving recipe → cook **2 batches, 4 servings**, and the extra is
a lunch. Over-provisioning is on-brand: leftovers are already a designed part of step 03,
where cook nights are deliberately fewer than eat nights.

> ⚠️ Live bug today. `planner.ts:35` scales continuously —
> `ingredient.amount * (servings / baseServings)` — so 3 servings of a 2-serving recipe
> currently orders **1.5 avocados and 1.5 lemons**, which `ceil` then rounds into whole
> packages anyway, silently and inconsistently.

This also retires portion flex. Shrinking a recipe 17% to dodge a $3.99 tomato pack was never
worth trading away a third of a serving, and package granularity absorbed most of the saving
regardless — chickpeas still need a whole can, an avocado is still an avocado.

`made` (not `servings`) is the denominator for cost-per-serving. You genuinely get that many
plates, and the product already assumes you eat them.

---

## 8. Pseudocode

Everything below is a pure function. Nothing mutates the pantry.

### Entry point — building the step 02 grid

```
rankForGrid(pantryInput, catalog, servings):
    pantry     = resolvePantry(pantryInput)
    candidates = prune(catalog, pantry)

    # rank on estimates — no network
    ranked     = sortBy(candidates, R => scoreRecipe(R, pantry, servings).perServing)
    finalists  = ranked[0 : 15]

    # price only what the finalists might buy; cached per (store, zip, day)
    ids    = union(missingIngredientIds(F, pantry) for F in finalists)
    prices = dd.batchPrice(ids)              # falls back to registry estimates

    return rescore(finalists, pantry, prices, servings)   # card prices the user sees
```

The user picks from that grid. `cartCost` then runs over whatever set they chose.

### Pantry resolution

```
resolvePantry(items):
    out = {}
    for item in items:
        id = item.canonicalId ?? lookupAlias(item.name)
        if id == null:
            flagUnknown(item)                       # surface it — never silently drop
            continue
        qty = convert(item.quantity, item.unit, registry[id].baseUnit)
        out[id].qty += qty                          # SUM duplicates
        out[id].expiresInDays = min(out[id].expiresInDays, item.expiresInDays)
    return out

convert(qty, from, to):
    if from == to: return qty
    factor = UNIT_TABLE[from][to]
    if factor == null:
        flagUnconvertible(from, to)                 # ask the user; do NOT assume zero
    return qty × factor
```

> Fixes two live bugs: `planner.ts:41` builds a Map from entries so duplicate pantry rows
> **overwrite** instead of summing, and `planner.ts:23-29` returns `0` for every unhandled unit
> pair — silently meaning *"you have none,"* which buys a duplicate.

### Card scoring — always against the ORIGINAL pantry

Nothing is mutated and no selection state is threaded. Every card answers the same question,
so cards stay stable and comparable while the user browses.

```
scoreRecipe(recipe, pantry, servings):          # pure
    cost = 0; wasteCredit = 0; cash = 0
    batches = ceil(servings / recipe.baseServings)   # whole recipes; never fractional
    made    = batches × recipe.baseServings

    for (id, amount, unit) in recipe.ingredients:
        need = convert(amount × batches, unit, registry[id].baseUnit)

        taken = min(need, pantry[id].qty)        # ← original pantry, never decremented
        need -= taken
        wasteCredit += taken × registry[id].refPrice × urgency(pantry[id].expiresInDays)

        if need > EPSILON and not isPreFilledStaple(id):
            skus  = chooseSKUs(id, need)
            cost += amortized(skus, need, id)    # ranking
            cash += price(skus)                  # display

    return { perServing: (cost − wasteCredit) / made, cash, wasteCredit, made }
```

Waste credit is charged against pantry stock only. There is no surplus concept here at all —
which is what makes issue #2 (double-counting newly bought food) unrepresentable rather than
merely avoided.

### Package selection

```
chooseSKUs(id, qty):
    best = null
    for S in multisets(catalog[id].skus, maxDistinct = 3) where size(S) >= qty:
        excess  = size(S) − qty
        penalty = excess × registry[id].refPrice × spoilRisk(registry[id].shelfLife)
        if price(S) + penalty < best.total: best = S
    return best

amortized(skus, consumed, id):
    remainder = size(skus) − consumed
    p = registry[id].refPrice
    return consumed × p  +  remainder × p × spoilRisk(registry[id].shelfLife)

urgency(days):    days <= 2 ? 1.5 : days <= 4 ? 1.0 : days <= 7 ? 0.6 : 0.1
spoilRisk(days):  days <= 7 ? 0.8 : days <= 21 ? 0.4 : days <= 90 ? 0.1 : 0.0
```

`maxDistinct = 3` bounds the search — nobody buys four different sizes of the same rice.

### The cart — the truth

The cart is a pure function of the **set** of selected recipes. Also no mutation.

```
cartCost(S, pantry, servings):                  # pure; order-independent
    demand = {}
    for R in S:
        batches = ceil(servings / R.baseServings)
        for (id, amount, unit) in R.ingredients:
            demand[id] += convert(amount × batches, unit, registry[id].baseUnit)

    cash = 0; cart = []
    for (id, need) in demand:
        missing = max(0, need − pantry[id].qty)  # ← pantry subtracted ONCE for the whole set
        if missing > EPSILON and not isPreFilledStaple(id):
            skus = chooseSKUs(id, missing)
            cart.append(skus); cash += price(skus)

    return { cash, cart }
```

**That one `missing` line is what makes independent card scoring safe.** Two recipes both
claiming your 8 oz of kale can't double-count it, because the set's demand is aggregated first
and the pantry is subtracted exactly once. No threaded state required.

### Telling the user when picks collide

The cost of card independence: two kale recipes each show *"uses your kale"*, and picking both
costs more than the two cards implied. Don't let that surface as a surprise at step 04.

```
collisionWarning(R, S, pantry, servings):
    solo     = scoreRecipe(R, pantry, servings).cash
    marginal = cartCost(S ∪ {R}, ...).cash − cartCost(S, ...).cash
    if marginal − solo > WARN_THRESHOLD:        # ~$2
        return "Also uses your kale — adding this costs $marginal, not $solo"
```

Cards stay stable; the running total stays truthful; the collision is named at the moment it
happens rather than discovered at checkout.

### Optional: suggest a week

Only needed if we auto-build a week rather than letting the user pick. Marginal cost is a set
difference — still no mutation.

```
suggestWeek(candidates, pantry, servings, cookNights):
    S = {}
    while len(S) < cookNights and candidates:
        best = argmin(candidates, R =>
            (cartCost(S ∪ {R}, ...).cash − cartCost(S, ...).cash) / servings)
        if marginalPerServing(best) > MEAL_KIT_BENCHMARK: break   # $13.16
        S += best; candidates.remove(best)
    return S
```

> **No fractional scaling anywhere.** `batches` is always a whole number, so an ingredient
> measured in `count` can never come out as 0.83 of a lemon. Portion flex is dropped entirely —
> see §7.

---

## 9. Worked example

Pantry: kale 8 oz (**2d**) · grape tomatoes 5 oz (**3d**) · greek yogurt 5.3 oz (4d) · brown rice 20 oz (150d). Servings 2.

**Card prices** — each scored against the original pantry. This is what the user sees in step 02.

| Recipe | Missing | Waste credit | Net /serving |
|---|---|---|---|
| Mediterranean Bowl | $10.96 | $2.57 | **$4.20** |
| Kale Caesar | $14.76 | $5.00 | **$4.88** |
| Lemon Caper | $20.94 | $3.00 | **$8.97** |

Those three numbers never change while browsing. What *does* change is the marginal cost of
adding each recipe to a growing set — which is what `cartCost` computes and what
`collisionWarning` reports.

**User selects Med Bowl.** It consumes the pantry tomatoes, yogurt and rice, and buys a 10 oz
tomato pack. Marginal cost of adding each remaining recipe:

| Recipe | Card says | Actually adds | Why |
|---|---|---|---|
| Kale Caesar | $4.88 | **$5.88** | its tomatoes now come free from the shared pack, but Med Bowl already claimed the waste credit |
| Lemon Caper | $8.97 | $8.97 | shares nothing — no warning |

**User then selects Kale Caesar**, consuming all 8 oz of kale:

| Recipe | Card says | Actually adds | Why |
|---|---|---|---|
| Lemon Caper | $8.97 | **$12.47** | kale is gone → buy a 16 oz bag, 8 oz spoils |

That $8.97 → $12.47 gap is exactly what `collisionWarning` exists to surface: *"Also uses your
kale — adding this costs $12.47, not $8.97."* The card price stays honest about what it measures;
the warning covers the difference. And at $12.47 it's within $0.69 of the meal-kit benchmark,
which is worth telling the user before they commit to it.

---

## 10. Open knobs

1. **Urgency weights and `spoilRisk`** — invented, not measured. Tune against real plans.
2. **How many finalists to price** (~15?) — depends entirely on `dd` batch behavior.
3. **Does `dd` do batch lookups?** Decides whether estimates are the main path or a fallback.
4. ~~**Waste credit for newly bought surplus**~~ — **resolved by construction.** Card scoring
   sees only the original pantry, and `cartCost` awards no waste credit at all, so newly bought
   food can never earn it. Excess is already charged once via `wastePenalty` in `chooseSKUs`;
   crediting it on consumption too would count the same ounces twice.
5. ~~**Enticement ranking**~~ — **settled: random.** Wide variety, no model, no tuning (§4).
   Open sub-question: `MIN_CREDIT` and `GRID_SIZE`, and whether uniform sampling clusters badly
   enough to need stratifying.
6. ~~**Portion-flex policy**~~ — **dropped.** Recipes cook in whole batches (§7). Nobody uses
   83% of a lemon, and package granularity absorbed most of the saving anyway.
7. **`WARN_THRESHOLD` for collisions** — ~$2 is a guess. Too low and every pick nags; too high
   and the checkout total surprises people.
8. **Does `suggestWeek` ship at all?** Step 02 has a human picking, so greedy auto-selection is
   optional. If it does ship: greedy isn't optimal, but 3–5 picks from ~15 finalists is only
   ~1,400 combinations — cheap enough to brute-force if greedy proves visibly wrong.
