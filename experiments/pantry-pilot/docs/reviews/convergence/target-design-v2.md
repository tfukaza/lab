# Pantry Pilot target design v2

## Executive decision

Pantry Pilot remains an **order-grounded recommended dinner plan with exception editing**, but recommendation is now a guaranteed launch artifact rather than the optimistic result of generation. The selected direction uses a versioned curated baseline that can always produce the supported default week within 60 seconds, then replaces it only with a complete, constraint-compatible improvement. A timeout screen can report that improvement stopped; it can never replace the promised baseline.

The Brief also becomes task-shaped without becoming conversationally open-ended. It accepts natural statements such as `one dinner for two tonight, no more than $40 delivered, not spicy`, converts them into a compact editable summary, and keeps formal planning terms behind progressive detail. Initial output uses `dinner`, `cook`, `feeds`, and `leftovers`; formal yield/allocation records remain available for audit.

The active ceiling moves into proposal eligibility. A catalog-estimate range wholly above the maximum is nonviable before recommendation. This preserves the existing estimate → fresh quote → cart → provider-confirmed order truth boundary while preventing a known over-ceiling plan from becoming the default.

## Evidence, priority, and limitations

The [solo weekly speed planner](round-2/primary-solo-weekly-speed-planner.md) remains the primary launch actor and default-workflow tiebreaker. The other Round 2 reports are constraint stress tests: [quick order](round-2/quick-order-pragmatist.md), [complexity-sensitive novice](round-2/complexity-sensitive-novice.md), [meticulous audit](round-2/meticulous-plan-auditor.md), [family boundary](round-2/large-family-coordinator.md), [keyboard/zoom return](round-2/keyboard-magnification-returning-cook.md), and [budget variety](round-2/solo-budget-variety-cook.md). Their P0/P1 dispositions are recorded in [round-2-decision-log.md](round-2-decision-log.md).

All reports are source-only synthetic evaluations. No rendered flow, actual latency, recipe coverage, arithmetic fixture, assistive technology, live DoorDash quote, or representative participant was observed. The target is a falsifiable specification, not validation evidence.

### Outcome ladder

| Level | Outcome |
| --- | --- |
| Immediate job | Turn one rough statement into a complete, understandable, ceiling-aware dinner plan without inventory setup. |
| Proof of planning completion | Every requested dinner is assigned; every cook has verified yield, feeds/leftover intent, difficulty, equipment, heat fit, and complete recipe detail; the default plan appears within 60 seconds. |
| Proof of sourcing completion | Missing groceries reconcile to a fresh, fully resolved DoorDash quote with named products, packages, every charge, delivery window, and explicit cart-not-order handoff. |
| Higher-level goal | Remove weeknight dinner and grocery decisions while retaining control of appetite, quantities, storage burden, price, substitutions, and purchase. |

## Architecture selection

| Direction | Strength | Failure mode | Decision |
| --- | --- | --- | --- |
| Incremental timer and copy repair | Smallest conceptual change. | Still lets network/model delay determine whether the core recommendation exists and leaves nondefault setup terminology exposed. | Reject as insufficient. |
| **Task-shaped brief plus deterministic curated baseline** | Guarantees value, keeps one primary action, supports natural short jobs, and preserves inspectable transactional records. | Curated coverage can be too narrow or repetitive; catalog/estimate maintenance becomes a launch dependency. | **Selected.** |
| Conversation-only planner | Accepts natural tasks flexibly. | Hides committed constraints, comparisons, revision scope, quantity lineage, and fulfillment state in a transcript. | Reject as the primary model; retain natural language only as input. |

The selected direction is falsified if the versioned launch library cannot cover the default constraints, if the baseline misses the deadline, if a task summary changes the user's hard meaning, or if progressive detail makes quantity/price decisions less reconcilable.

## Product contract

The default task is five Monday–Friday dinners for one person, three cooks, two linked leftover dinners, about 30 active minutes per cook, a $70 delivered target, a $90 maximum, and the earliest practical window.

For the default task:

- one `Build my week` activation yields a complete, editable, internally coherent plan no later than 60 seconds;
- the plan comes from a bundled/versioned curated baseline when a slower improvement is unavailable;
- every cook has verified recipe instructions, supported yield, fit metadata, and mapped ingredient identities;
- no baseline whose catalog-estimate range is wholly above $90 is eligible;
- no timeout, retry, partial schedule, or loading screen satisfies the result claim.

For a custom task, Pantry Pilot first performs deterministic feasibility checks against launch scope, verified yields, hard heat/equipment/time constraints, active maximum, optional variety/storage constraints, and the curated catalog. It commits generation only when at least one eligible complete baseline exists. Otherwise it preserves the statement and returns one aggregated boundary or a named nonviable constraint; it does not call the task supported or the partial output a recommendation.

## Supported scope and retained boundaries

| Area | Launch contract | Boundary behavior |
| --- | --- | --- |
| Dinners | One to seven dinner occasions, one to four diners, and up to four cooks. | Values outside range are aggregated before generation. |
| Meal types | Dinner planning only. Extra portions may be intentionally saved `for later—unplanned`. | Lunch, breakfast, snacks, and mixed meal schedules are not modeled or quoted. |
| Preparation | One verified preparation path per cook. | Mild/spicy branches are preserved in the raw statement but unsupported. |
| Safety | Raw ingredient/avoidance identity remains visible. | Allergy-safe and clinical planning stop recommendation and fulfillment; no safety equivalence is asserted. |
| Pantry | Current-session rough claims, uncertainty, optional amount, `Use soon`, or absolute use-by date; optional review of a dated prior list. | No inferred ownership, automatic expiry surveillance, or persistent kitchen ledger. |
| Storage | Known storage facts; optional qualitative `Compact cold storage`. | No exact appliance-capacity model or guaranteed future use. |
| Persistence | Same-browser reload, tab handling, and provider return. | No live cross-device sync/account continuation. |
| Fulfillment | One supported merchant/service area per fresh quote; cart creation and DoorDash handoff. | No multi-store optimization or in-product payment/order confirmation. |

## Target journey

### 1. State the dinner task

The Brief keeps one optional text field and one primary `Build my week` action. The field accepts pantry facts, avoidances, and task statements together:

`one dinner for two tonight, no more than $40 delivered, not spicy; chicken, bell pepper, some rice`

Parsing produces one compact editable sentence such as:

`1 dinner · feeds 2 · cook once · no leftovers · $40 maximum · not spicy · 3 pantry items uncertain`

The default remains visible when the field is blank:

`5 dinners · feeds 1 · cook 3 times · 2 leftover dinners · about 30 active minutes · aim for $70 delivered · $90 maximum`

The summary is not a required second decision when correct. `Adjust details` opens one task sheet for dinner count, people fed, cook count, per-cook feeds/saved portions, time, target/maximum, heat, equipment, delivery priority, and optional compact-storage behavior. User-facing labels do not expose `occasion`, `batch`, `produced`, or `allocated` as setup concepts.

Low-confidence pantry interpretations stay collapsed and nonblocking. Only a possible safety requirement or materially ambiguous hard constraint interrupts Build. An optional pantry-claim sheet can mark `Use soon` or a confirmed absolute date. The interface never invents freshness.

### 2. Resolve boundaries and feasibility once

Before accepting generation, the product evaluates all supplied constraints together. Any unsupported constraints appear in one focusable summary, not serial stop/retry screens. The summary:

- quotes each untouched raw constraint;
- shows every structured value that was understood;
- distinguishes unsupported scope from malformed or ambiguous input;
- offers editing plus one manual export;
- produces no recipe, package, price, safety, quote, or ordering claim.

The export is a human-readable UTF-8 text file containing the raw statement, parsed dinner/feeds/leftover/time/budget/equipment/heat facts, pantry phrases with uncertainty, and the boundary list. Its heading says `Manual planning notes—not a Pantry Pilot recommendation`. It also says that allergy safety, recipes, products, prices, and DoorDash availability were not checked. It contains no generated recommendation or transactional state and is not a live cross-device plan.

Feasibility then removes any candidate set that violates verified yield, hard time/equipment/heat facts, dinner allocation, food-safety bounds, or optional compact storage. A catalog-estimate range whose lower bound exceeds the active maximum is removed. If nothing remains, show `No dinner plan fits this maximum yet`, the lowest known complete estimate, and one best coherent adjustment such as a cheaper cook, fewer saved portions, or explicit maximum change.

### 3. Produce a deterministic complete plan

The generator maintains one complete eligible baseline from a bundled/versioned launch library before attempting slower ranking or personalization. Background improvement may replace it only atomically with another complete plan that satisfies the same hard constraints and does not move from ceiling-compatible to wholly over-ceiling.

The default baseline contains:

| Dinner | Plain result | Formal allocation |
| --- | --- | --- |
| Monday | Cook A · feeds 1 · saves 1 for Tuesday | Produce 2; assign 1 Monday and 1 Tuesday. |
| Tuesday | Leftovers from Monday · feeds 1 · no remainder | Assign the linked saved portion within its safe-use bound. |
| Wednesday | Cook B · feeds 1 · saves 1 for Thursday | Produce 2; assign 1 Wednesday and 1 Thursday. |
| Thursday | Leftovers from Wednesday · feeds 1 · no remainder | Assign the linked saved portion within its safe-use bound. |
| Friday | Cook C · feeds 1 · no leftovers | Produce the verified displayed yield with no silent extra portion. |

By 60 seconds the complete baseline is visible even if improvement fails. The product may announce `Your complete week is ready; personalization could not finish` without replacing the result. A late response cannot overwrite a newer revision.

### 4. Make the week understandable before selection

Chronological dinners remain the sole Week structure. Each cook record shows, before any detail opens:

- recipe name;
- `Feeds N at this dinner`;
- `Saves N for [linked dinner/later]` or `No leftovers`;
- plain difficulty (`Easy`, `Moderate`, or `Advanced`);
- critical equipment;
- verified heat outcome (`Not spicy`, `Mild`, `Spicy`, or a specific adjustable outcome compatible with the chosen path);
- active/total time;
- estimate range and maximum status;
- one short fit reason, including a user-marked freshness fact when it influenced selection.

Formal recipe yield, requested/produced/allocated quantities, complete ingredients/instructions, storage/reheat, and source data remain in the routable recipe detail and audit disclosure. A leftover record names its source, deadline, and one occasion-only change action; it does not repeat cook-wide actions.

For three or more cooks, recipes carry a verified variety signature: primary base, dish format, dominant flavor family, and cooking method. Every pair in the recommended set differs on at least two dimensions. Week shows one `Variety check` sentence; the signature matrix and a materially different in-maximum alternative remain in detail.

When `Compact cold storage` is active, the plan permits no unassigned material chilled/frozen package remainder and at most one scheduled prepared-food remainder per diner at a time. Unknown material volume cannot be declared fitting. A violation prevents Basket readiness and offers one lower-remainder package, yield, or cook change.

### 5. Correct exceptions

Swaps, dinner-only changes, portions/leftovers, ingredient rejection, freshness edits, and plan settings use the existing one-sheet transaction contract: one heading/scroll owner, impact preview as the final section, atomic apply, retained previous version while busy, deterministic focus return, and one persistent Undo.

The first alternative is explicitly recommended using hard constraints, active time, estimate/maximum, variety, package reuse, and storage burden. A one-dinner leftover change recommends the lowest-effort safe surplus disposition but never applies it silently.

### 6. Reconcile Basket and audit economics

Basket retains the attention order: blockers; estimate/maximum status; `Not sure`, `Need to buy`, `Confirmed at home`, `Not used`; then `Go to DoorDash review`. Every ingredient appears once. Material availability, one-use, remainder, storage, coverage, and price facts stay visible; contribution arithmetic remains in disclosure.

An available line with at least two verified adequate choices exposes `Choose package`. The sheet compares SKU, size/count, coverage, price, buy/use/remain, chilled/frozen remainder, affected cooks, instruction effects, fee/total delta, and maximum/storage status. Apply is atomic and undoable; a quote becomes stale.

`Cost audit` is optional detail. It contains:

- whole-plan delivered cash per intentional portion: the estimate's low/high bounds divided separately by dinner-assigned plus explicitly saved-later portions, or the fresh quote total divided by the same denominator;
- per-cook attributed cash per produced portion;
- line-cost allocation by each cook's verified required-quantity share;
- unallocated package cash as a separate remainder, never silently assigned to a cook;
- fee, tax, tip, promotion, and credit allocation proportional to attributed item cash, with zero-subtotal handling stated;
- visible numerators/denominators and exact reconciliation to both estimate bounds or the fresh displayed total.

### 7. Preserve quote, cart, order, and return truth

Basket readiness only enables navigation to DoorDash review. The active serviceability stage owns the primary `Check DoorDash` submission button. A catalog estimate remains distinct from a current quote.

A fresh quote requires one store/service area, checked/expires times and timezone, earliest window, every ingredient/product/SKU, package/count/coverage, availability/replacement state, line price, every known charge, delivered total, and maximum status. Unknown charges, stale revisions, unresolved lines, insufficient coverage, unapproved replacements, and over-maximum totals block cart creation.

The final Pantry Pilot action remains `Create DoorDash cart—no purchase yet`, revision-bound and idempotent. DoorDash is authoritative for payment and order status. The five fulfillment states remain mutually exclusive: `cart_created_no_order`, `checkout_abandoned_no_order`, `order_confirmed`, `order_cancelled_after_confirmation`, and `status_unknown`. Reviewed quote amounts are never called paid without provider confirmation; older callbacks cannot downgrade a newer authoritative state.

### 8. Reload and exit safely

Same-browser reload restores the complete user-decision revision, including task statement, parsed summary, feeds/leftovers, freshness facts, variety/storage settings, edits, package choices, and review position. Commercial facts restore only as stale/refreshing. Corrupt data is quarantined; multi-tab conflicts stop confirmation; Start/Clear/Forget keep their distinct Undo/privacy semantics.

`Saved in this browser only` is visible before Build and in resume messaging. The manual boundary export is portable notes, not sync, restore, or a live plan.

## UI and interaction-system delta

The four-mode shell, stable routes, chronological Week hierarchy, one transaction summary, semantic primitive taxonomy, responsive rail thresholds, sticky/keyboard/safe-area rules, detail/edit surface taxonomy, focus fallback, live-status queue, and persistent single Undo remain unchanged from the settled contract. New behavior fits those primitives:

| New content/task | Surface and interaction contract |
| --- | --- |
| Parsed task statement | Compact inline summary after the Brief field; `Adjust details` opens one task sheet. |
| Per-cook feeds/leftovers and fit | Essential lines in the cook record; formal yield math in one audit disclosure. |
| Freshness | Optional pantry-claim task sheet with `Use soon` choice or absolute date, source/status, Remove, Apply, and Undo. |
| Variety/storage checks | One set-level status record with non-color state; detail is an inline disclosure; violations link to affected cooks/lines. |
| Package choice | Basket/quote-line task sheet only when verified adequate alternatives exist. |
| Cost audit | Read-only inline disclosure; wrapping record layout at narrow/zoom, table enhancement only when it fits. |
| Unsupported boundary | Focusable in-flow summary in Brief, raw constraint records, one edit action, and one manual-export button. It is not an error modal. |

No new navigation mode, persistent rail, sticky layer, wizard step, or nested overlay is introduced.

### Complete menu keyboard outcomes

Menus contain secondary commands only. Enter, Space, or Arrow Down opens and focuses the first enabled item; Arrow Up opens and focuses the last. Arrow Up/Down moves to the previous/next enabled item and wraps at the ends; Home/End moves first/last; character search moves to the next matching label and cycles through matches. Enter/Space invokes and closes, moving focus to the resulting record/action or otherwise the trigger/shared fallback. Escape closes and returns focus to the trigger. Tab/Shift+Tab close and continue in document order. Disabled items are skipped. Pointer dismissal returns no unexpected focus. Menus render in the top layer, remain fully visible at every edge/200% zoom, and cannot be the only location for recovery or a primary action.

## Information and invariant additions

| Record | Added fields/invariant |
| --- | --- |
| Task statement | Raw text; parsed dinner/people/cook/feeds/saved/time/target/maximum/heat/equipment/storage constraints; confidence; confirmation state. Raw text never disappears. |
| Cook intent | People fed at its dinner; linked leftover allocations; saved-later manual portions; verified yield. Produced portions equal dinner allocations plus linked leftovers plus saved-later portions plus visibly unresolved surplus. |
| Recipe fit | Difficulty, critical equipment, verified heat outcome, variety signature, supported yields, freshness-compatible ingredients. Missing required metadata makes a recipe baseline-ineligible. |
| Pantry freshness | `none`, `use_soon`, or absolute date; user-confirmed/source status; updated time. No inferred date becomes fact. |
| Set checks | Variety result; compact-storage active/result; material remainder records; violating objects. A failed active hard check blocks Basket readiness. |
| Cost audit | Total basis, intentional-portion denominator, line-to-cook allocations, unallocated package cash, order-charge allocation, per-cook and plan metrics. The reconciliation delta is zero at display precision. |
| Manual export | Raw/structured constraint snapshot, boundary list, generated time, disclaimer version. No recipe, safety, price, product, quote, cart, or provider state. |

## Failure and recovery additions

| State | Result | Preserved state | Next action |
| --- | --- | --- | --- |
| Baseline improvement timeout | Keep the complete curated week; say improvement stopped. | Full baseline and task. | Continue or retry improvement; no loss of proposal. |
| No baseline within maximum | Do not recommend a week; show lowest known complete estimate and binding maximum. | Raw/parsed task. | One cheapest coherent plan adjustment or explicit maximum edit. |
| Missing verified yield/fit metadata | Treat the recipe as ineligible, not partial. | Other eligible candidates/task. | Use a verified recipe or show feasibility boundary. |
| Variety failure | Do not call the set complete. | Eligible unaffected cooks. | Recommended distinct replacement within constraints. |
| Compact-storage failure | Block Basket readiness and anchor each material remainder. | Complete plan and unaffected records. | Lower-remainder package/yield/cook choice. |
| Freshness correction/removal | Recompute recommendation reason and affected ranking atomically. | Prior revision for Undo. | Continue with current fact or Undo. |
| Package-choice failure | Retain prior package as current and focus the line error. | Plan, pantry, prior quote snapshot. | Retry, choose another verified package, or Cancel. |
| Unsupported constraints | Show all blockers together and no recommendation. | Raw/structured statement. | Edit or download manual notes. |

## Acceptance and falsification gates

### Primary launch gates

- Under delayed improvement and network loss, every accepted default Build produces the complete default week within 60 seconds; timeout UI alone is a failure.
- No complete recommendation has a catalog-estimate range wholly above the active maximum. Forced all-over-maximum fixtures produce a named nonviable state before Basket.
- The default still requires at most four meaningful pre-proposal decisions and no mandatory pantry quantity entry.
- One swap, one feeds/leftover edit, one one-use rejection, one unavailable line, reload, and provider return preserve unrelated state and truthful transaction status.

### Comprehension and progressive-detail gates

- Natural statements for the five-night default, `one dinner/two people/$40/not spicy`, and `two dinners/make two/save one` produce correct editable summaries without internal planning terms.
- Without opening detail, users can state who each cook feeds, what is saved, difficulty, equipment, heat, and the active maximum; formal yield and price audits still reconcile.
- Three-cook fixtures with deceptive title-only variety fail the signature check; compact-storage fixtures fail before DoorDash and recover through one scoped change.
- Cost-audit and package-choice fixtures reconcile every revision exactly without adding a required primary-path decision.

### Boundary, accessibility, and fulfillment gates

- Combined lunch, six-diner, allergy, mild/spicy, and live-cross-device requests produce one complete boundary summary and exact manual export with no recommendation/safety/price/order claim.
- Keyboard-only 200% zoom completes freshness edit, every menu key outcome, package choice, cost audit, Undo, and error recovery with one scroll direction, visible focus, and deterministic return.
- Same-browser reload restores decisions but never commercial freshness. A fresh quote remains required before cart creation; repeated activation creates no duplicate effect; provider states use authoritative facts only.

Representative primary/novice comprehension testing, rendered keyboard/zoom testing, deterministic catalog coverage tests, arithmetic fixtures, allergy-boundary review, and a bounded live DoorDash pilot remain required. The design is not converged merely because the source contract is internally complete.
