# Independent UI concepts review

## Pre-inspection concept set

This concept set was formed from only the durable product goal: a person tells the service what food they already have, chooses food they want to eat, and the service determines and sources missing ingredients through DoorDash while reducing effort, cost, and waste without a subscription. It was recorded before inspecting `docs/plan.md`, routes, stores, planner logic, styles, or any rendered product. These are interface hypotheses, not claims about the current implementation.

### A. Guided handoff

A short, explicit sequence: capture what is on hand; choose a dish; review ingredient matches, substitutions, and missing items; approve a DoorDash basket. Each screen has one decision and a compact persistent recap.

- Best case: low initial ambiguity and clear recovery boundaries for a first-time user.
- Core failure mode: pantry corrections and dish comparison force backtracking; a long or uncertain inventory turns the first screen into a toll gate.
- Architecture: step-by-step wizard with a shared session summary.

### B. Meal-and-gap workbench

A responsive workspace keeps meal discovery and the evolving ingredient gap visible together. On wide screens, meals occupy the main pane and a sticky “have / need / cost” rail occupies the side. On narrow screens, the rail becomes a resumable bottom sheet and a compact pinned total.

- Best case: users compare meals without forgetting price or pantry context.
- Core failure mode: simultaneous regions create dense scanning, especially at tablet width and 200% zoom; frequent rail updates can be noisy for assistive technology.
- Architecture: non-wizard, continuously updating split workspace.

### C. Mobile meal deck

A mobile-first stack presents one meal at a time with fast “save,” “not tonight,” and serving controls. A bottom dock always shows missing-item count and estimated total; expanding it reveals pantry matches and substitutions. Inventory can be entered by text, chips, barcode/photo-assisted input, or later correction.

- Best case: one-handed use, quick evaluation, and uninterrupted price context.
- Core failure mode: card-by-card browsing hides the option set, gestures can be undiscoverable, and a bottom dock can obscure content or clash with the virtual keyboard.
- Architecture: non-wizard mobile deck with layered disclosure and a persistent bottom summary.

### D. Craving-first requirement checklist

The first question is “What do you want to eat?” Choosing or describing a meal generates a requirement checklist split into “probably have,” “confirm,” and “need.” Pantry knowledge is collected only where it can change the basket.

- Best case: challenges pantry-first entry, removes low-value cataloguing, and makes every inventory question explainable by a desired meal.
- Core failure mode: incorrect assumptions about staples undermine trust; users with a large pantry may repeatedly reconfirm the same items.
- Architecture: intent-first progressive form, followed by auditable gap confirmation.

### E. Ingredient ledger board

A single board has three semantic lanes—On hand, Needed, and In order—with meals rendered as filters or overlays rather than separate steps. Users can move or edit items; cost, quantity, and meal dependencies stay attached to each row.

- Best case: direct manipulation makes system reasoning inspectable and recovery local.
- Core failure mode: drag-and-drop is difficult to make efficient and equivalent for keyboard and screen-reader users; many ingredients turn the board into inventory administration.
- Architecture: non-wizard state canvas with a list/table equivalent at every breakpoint.

### F. Multi-meal waste optimizer

Users start with outcomes—number of meals, diners, budget, time, dietary constraints, and cravings. The service proposes a small meal bundle that reuses both pantry ingredients and purchased pack sizes, then exposes the combined gap and DoorDash basket. Pantry capture is requested selectively after candidate bundles exist.

- Best case: directly optimizes cost and waste across meals rather than treating each meal independently.
- Core failure mode: optimization can feel paternalistic, is difficult to explain, and increases the cost of changing one meal; it depends on reliable package-size and price data.
- Architecture: outcome-first bundle comparison, not pantry-first.

### G. Conversational command center

Users describe pantry, cravings, exclusions, and budget in natural language. Conversation handles ambiguity, while a fixed adjacent ledger—not the transcript—holds authoritative pantry facts, chosen meal, missing items, substitutions, and price.

- Best case: accepts messy real-world input and lets users correct the system in ordinary language.
- Core failure mode: conversational turns are slower for precise bulk edits, interpretation errors may be hidden, and an unstructured transcript has weak keyboard navigation unless the ledger remains the source of truth.
- Architecture: non-wizard conversation plus structured, persistent confirmation surface.

### H. Tonight-first quick match

The landing surface offers a small set of meal intents (“fast,” “cheap,” “use produce soon,” or a search box). Only after a candidate is selected does the interface ask for the few high-impact pantry facts needed to price it, with an optional saved-pantry shortcut for returning users.

- Best case: another challenge to pantry-first entry; users reach recognizable food before doing data entry.
- Core failure mode: early recommendations may be generic or infeasible, and delayed pantry questions can make an apparently good choice deteriorate late in the interaction.
- Architecture: progressive recommendation funnel with just-in-time inventory checks.

## 1. Executive summary

The current interface is a coherent prototype with a strong task vocabulary, a recognizable food-oriented visual language, and several unusually good trust instincts: recipe choices remain user-owned, pantry corrections recompute rather than silently swapping meals, free-delivery effects are named, and mock DoorDash behavior is not presented as a real order. The architecture is nevertheless fragile where a grocery product cannot be fragile: initial pantry facts can be false, contradictory compact-header rules are expected to crowd or overflow the supposedly free step navigation, the pantry editor becomes a horizontally scrolling table, final-list corrections have no undo, and estimate-only package data is rendered with cent-level precision before there is a verified DoorDash product match.

No P0 is established in the current default mock mode. Enabling live ordering before an item-level verified-cart review exists would create a P0 safety defect because the current result surface does not show the DoorDash products, substitutions, or line-level price changes a person would be confirming.

After comparing the directions in section 8, the recommended architecture is a **choice workspace between two explicit handoffs**:

1. Keep a dedicated pantry editor, but do not make it a mandatory toll gate before food appears.
2. Merge the two counters from `/meals` into dinner selection and keep pantry status, selected dishes, servings, price confidence, and the next action in one persistent summary.
3. Turn `/plan` into a staged estimate → DoorDash resolution → verified review → explicit handoff/confirmation surface, with line-level correction and undo.

The three highest-impact UI actions are therefore:

- Remove false pantry commitments and make adding an ingredient a draft-until-selected action.
- Restore continuous context and navigation at 1024px, 768px, 375px, 320px, and 200% zoom; replace the mobile pantry table with a reflowing list and an accessible combobox/details editor.
- Encode price provenance as an interface state, not a footnote: estimated values use approximation language, unresolved SKUs block live confirmation, and verified values name the store and observation time.

## 2. Method and limitations

### Independence protocol

The eight concepts in the pre-inspection set were written before opening product plans, routes, stores, planner code, or CSS. Only the durable product goal and the complete now-removed legacy UI-designer role were known. Source inspection began afterward. No file under `docs/reviews/` was opened, searched, or used as context. Future reviews use `$review-ui-design`; this historical report did not.

### Inspection coverage

| Surface | States inspected from source |
|---|---|
| `/` | Hero, service explanation, recipe showcase, both CTAs, attribution footer |
| `/pantry` | Seeded, restored, cleared, common-staple toggle, added/removed row, open picker, no match, quantity/unit/expiry fields |
| `/meals` | Minimum/maximum counters, dish-target summary, route handoff |
| `/dinners` | Empty selection, filtered/search results, no results, selected card, cap reached, show more, planning/loading/error |
| `/plan` | No plan, result, unresolved pantry rows, free-delivery gap, “already have” recompute, cart loading, simulated cart, refused cart |
| Server boundary | Plan, cart, and guarded order endpoints; mock/live-read/live-order states |

Evidence came from the [journey plan](../plan.md), [algorithm notes](../algorithm.md), [roadmap](../roadmap.md), all five UI routes under [src/routes](../../src/routes), the [shared plan store](../../src/lib/stores/plan.ts), [planner](../../src/lib/planner.ts), [recommender](../../src/lib/recommend.ts), [DoorDash boundary](../../src/lib/server/dd.ts), [ingredient registry](../../src/lib/data/ingredients.json), and the complete [stylesheet](../../src/app.css).

The development server returned HTTP 200 for `/`, `/pantry`, `/meals`, `/dinners`, and `/plan`. `npm test` passed 72 tests in six files, `npm run check` reported zero errors and warnings, and `npm run build` completed. These prove route/build health, not visual or assistive-technology quality.

### Browser limitation

The in-app browser runtime reported **no available browser backend**. I did not substitute a different browser-control tool. Consequently:

- No screenshot, pixel-position, actual clipping, hover, focus traversal, browser zoom, virtual-keyboard, touch, or screen-reader result is claimed.
- The 1440px, 1024px, 768px, 375px, 320px, and 200%-zoom findings below are explicitly **source-inferred** from markup and media queries.
- Popover clipping, sticky-header overlap, and focus loss are predicted from containment, stacking, and event code and must be reproduced in a browser before implementation work is accepted.
- Contrast ratios were calculated from declared CSS colors and opacity; antialiasing and image-backed text were not visually sampled.

## 3. Visual language to preserve

These conclusions are source-inferred because the rendered product could not be viewed.

- The forest, lime, cream, paper, and restrained orange palette gives the product a fresh-food character without copying generic delivery-app red. The Georgia display face against a system sans body separates appetite-led headings from utilitarian controls ([app.css](../../src/app.css)).
- The landing page communicates “no subscription” and “no account” before asking for effort. It uses one primary CTA, real catalog meals, and a plain explanation of package-aware pricing instead of unsupported dashboard statistics ([landing route](../../src/routes/+page.svelte)).
- Recipe cards have a disciplined decision hierarchy: food image and title, one reason only when there is one, time, and the marginal price on the control that changes the bill. The card avoids source/tag clutter while global attribution remains in the footer ([dinners route](../../src/routes/dinners/+page.svelte), [layout](../../src/routes/+layout.svelte)).
- The final plan correctly leads with “what to cook” and “what it costs,” then treats the shopping list and waste forecast as reference. Pantry corrections do not silently replace chosen meals ([plan route](../../src/routes/plan/+page.svelte), [planner](../../src/lib/planner.ts)).
- Existing safety copy is unusually direct: the free-delivery gap is not gamed, a simulated cart says nothing was sent, unresolved pantry units are surfaced, and live order submission has a structural server guard ([plan route](../../src/routes/plan/+page.svelte), [DoorDash boundary](../../src/lib/server/dd.ts)).
- Native links and buttons are used for most actions, the active route receives `aria-current="step"`, loading disables repeat planning/cart actions, and reduced-motion handling at least removes smooth scrolling and recipe-card movement. These are sound foundations, though incomplete.

## 4. Component inventory

| Family | Current variants | What works | System fracture or missing state |
|---|---|---|---|
| Global navigation | Brand, four-link step pill, meals chip, footer | Semantic nav, `aria-current`, sticky context on wide screens | A media rule hides the nav at `max-width: 1050px`, but a later, more-specific `.topbar .steps { display:flex }` overrides it; three children then occupy a two-column fixed-height header with no coherent compact layout |
| Buttons | `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-icon`, `.btn-add`, stepper buttons | Clear primary/secondary intent; plan/cart actions disable while loading | Core targets range from 34–40px; no shared `:focus-visible`; destructive “Clear all” looks secondary; `.btn-add` is a fifth semantic primitive in practice |
| Selection controls | Pantry staple chips, dinner filter chips, recipe add/remove | Compact and understandable labels | Selected state is CSS-only for chips; no `aria-pressed`; disabled opacity is weak; local `.chips-row button` overrides undermine the declared chip primitive |
| Inputs | Search, ingredient picker, number, select, quantity stepper | Native number/select elements; explicit labels on numeric pantry fields | Search removes its outline; custom picker lacks combobox semantics and arrow navigation; unit validity is deferred until the final plan |
| Data entry | Pantry table with ingredient, amount, unit, expiry, remove | Dense comparison on wide screens | Fixed 620px minimum on mobile; tiny 8–11px labels; dropdown lives inside clipping overflow; added rows become facts before selection |
| Choice content | Three/two/one-column recipe grid, cards, show-more, empty state | Search/filter + reason + time + marginal action price is a strong card contract | No rendered aggregate at-risk banner although `grid.banner` exists; reason truncates to one line without an alternate full-text path |
| Plan content | Timeline, cost card, shopping list, waste panel, unresolved panel, checkout | Sensible initial hierarchy and explicit empty state | Summary is not persistent while editing; shopping row markup has four children but declares three grid tracks; checkout sits after lower-priority reference content on mobile |
| Feedback | Restored-pantry note, inline error, unresolved warning, cart result/refusal | Copy distinguishes simulated/refused states | No live-region contract, retry action, focus management, or undo; network failures in cart review are not caught for display |

The stylesheet carries two eras of several primitives: `.recipe-card`, `.recipe-image`, `.filters`, and `.chips-row` are defined more than once, while selectors such as `.weekly-plan`, `.checkout-button`, `.recipe-price`, `.catalog-count`, `.recipe-reason`, `.select-button`, `.privacy-note`, and `.plan-section` have no matching route markup. The result is only 22KB of built CSS, so bundle size is not the concern; unpredictable cascade and page-local exceptions are ([app.css](../../src/app.css)).

## 5. Responsive and overflow audit

All entries are source-inferred and require browser reproduction.

| Viewport | Expected current behavior | User consequence | Severity / confidence |
|---|---|---|---|
| 1440px desktop | Step nav visible; landing hero and result use two columns; recipes use three; centered max widths keep line length bounded | Broad hierarchy is likely coherent. The final cost and cooking sequence can be compared without scrolling between routes | P3 / medium |
| 1024px compact desktop | The header changes from three to two grid columns. Its media rule says to hide the nav, but the later `.topbar .steps` rule wins and keeps it flex; the meals chip is expected to auto-flow to an implicit second row inside a fixed 76px height. Recipe grid becomes two columns while result remains two | Free-route access is likely crowded or vertically clipped rather than intentionally transformed. Exact geometry needs browser reproduction | P1 / medium |
| 768px tablet | The same contradictory header cascade remains; hero stacks; recipe and result grids remain two columns until 720px | The intermediate header has three competing regions without a defined placement, while plan content stays dense | P1 / medium |
| 375px mobile | Four step links remain `display:flex` despite the hide rule, competing with the brand in a two-column 64px header; recipes and plan become one column; the pantry table contains a 620px child | Header links are expected to overflow or wrap outside the fixed bar. Pantry also requires concealed horizontal scrolling, and checkout follows sequence, cost, list, and waste with no pinned next action | P1 / medium for header geometry; high for table overflow |
| 320px / 200% zoom | Mobile rules apply, but the pantry table still has a 620px minimum and many controls stay 34–40px | Reflow fails for the core pantry task, while zoom magnifies the amount of two-dimensional panning | P1 / high |

### Dropdown, scroll-container, and stacking risks

- `.pantry-table` uses `overflow: hidden` on wide layouts and `overflow: auto` below 720px. `.picker-list` is absolutely positioned inside that container, always opens downward, and has no collision/flip logic. Opening a lower row is therefore expected to clip the list at the table boundary; mobile adds nested horizontal/vertical scrolling ([app.css](../../src/app.css), [pantry route](../../src/routes/pantry/+page.svelte)).
- The picker list has `z-index: 20`, but the sticky top bar has `z-index: 40`. That ordering is reasonable when content scrolls under the header, yet no scroll-padding or focus-scroll behavior prevents the active picker from being obscured near the top.
- Filter rows combine `overflow-x: auto`, hidden scrollbars, and a later `flex-wrap: wrap` rule. The cascade makes the intended scroll direction unclear and leaves no visible affordance when content overflows.
- The plan shopping row declares three explicit columns for four direct children. The implicit fourth track can squeeze or overflow when names and prices are long; it should be an explicit `8px minmax(0,1fr) auto 44px` contract.
- No overlay repositions upward, no safe-area inset is defined for a future bottom action, and no tested rule covers the on-screen keyboard. The recommended mobile sheet must address all three rather than copy the current absolute dropdown.

## 6. Interaction and accessibility audit

| Dimension | Source evidence | Assessment and required rule |
|---|---|---|
| Keyboard focus | `.search input` sets `outline: none`; there is no `.search:focus-within` and no global `:focus-visible` rule | The primary catalog search is expected to have no visible keyboard focus. Every interactive primitive needs a consistent, non-clipped focus ring with at least 3:1 component contrast |
| Ingredient picker | Input handles only Escape and Enter-first-match; list is a plain `ul` of buttons; blur closes it after 140ms | This is not a complete combobox. Add an accessible name, `aria-expanded`, `aria-controls`, active descendant or roving focus, Up/Down/Home/End, Escape, selection announcement, and focus return |
| Touch targets | Steppers, chips, add/remove price buttons, and icon buttons are 34px; primary/secondary buttons and search are 40px | Core controls should have a minimum 44×44 CSS-pixel hit area without forcing dense desktop visuals to be 44px tall internally |
| Selection semantics | Step nav uses `aria-current`; chips use only `.on`; recipe selection is conveyed by border and button label | Preserve `aria-current`; add `aria-pressed` to binary chips. Recipe card headings and add/remove labels are useful, but cap-disabled cards need an explained reason |
| Loading and errors | Planning and cart buttons disable and change text; errors are plain paragraphs; cart fetch has no displayed catch | Preventing repeats is good. Add `aria-busy` at the affected region, a polite completion status, alert semantics for blocking errors, retry, and preservation of the last valid plan |
| Contrast | Declared `--muted` on paper calculates to 4.29:1; step-kicker color at `.5` opacity to about 1.79:1; ink at `.55` opacity to about 3.27:1 | Normal text needs at least 4.5:1. Tiny 8–12px metadata needs stronger colors, not more opacity. Disabled state must remain identifiable without relying on unreadable text |
| Color independence | Use-it-up uses badge text plus orange; free delivery and saved values use color plus labels; chips use color alone | Several important states already include text. Chips and filter selection require semantic state and a non-color cue; waste meter needs an accessible textual equivalent tied to it |
| Motion | Reduced motion disables smooth scroll and recipe-card transition; showcase and button transitions remain | Centralize motion tokens and suppress nonessential transforms/transitions under reduced motion; do not animate live price changes spatially |
| Destructive/recovery | Clear/remove and “already have” mutate immediately; there is no confirmation or undo | Prefer undo for reversible list edits. “Clear all” requires a distinct destructive treatment plus confirmation or an immediately available restore action |

## 7. Prioritized findings

### P1 — The interface can invent pantry facts

- **Route / viewport / state:** `/pantry`; all viewports; first clean visit and “Add item.”
- **Evidence:** The store starts with brown rice, balsamic vinegar, parsley flakes, kale, and grape tomatoes rather than an empty or explicitly demonstrated pantry. `addPantryItem` immediately commits the first unused canonical ingredient with `1 oz` and seven days of life before the user chooses anything ([plan store](../../src/lib/stores/plan.ts)).
- **Impact:** A person can unknowingly omit required groceries, see false use-it-up recommendations, and accept a lower total based on food they never said they own. That is more serious than a cosmetic demo artifact because pantry subtraction directly drives the order.
- **Cause:** Demo-state convenience and committed domain state share the same store representation; the picker has no empty/draft row.
- **Confidence:** High from source.
- **Recommendation:** Start an actual session empty except for explicitly visible/editable assumed staples. Put sample data behind a clearly labeled demo action. “Add item” should create a transient combobox draft that enters the pantry only after a canonical item is selected.
- **Acceptance criteria:** A clean session contributes no non-assumed pantry quantity to `cartCost`; canceling or blurring an unselected draft leaves the pantry unchanged; demo data is visibly labeled and cannot survive into a real DoorDash review without explicit adoption.

### P1 — Compact navigation has contradictory layout rules, while target changes silently discard choices

- **Route / viewport / state:** All step routes at 1024px, 768px, 375px, 320px, and 200% zoom; especially returning from dinners to lower the meal target.
- **Evidence:** Below 1050px the header switches to two columns and `.topbar nav` is set to `display:none`, but the later and more-specific `.topbar .steps { display:flex }` overrides that declaration. Three direct header children therefore have no explicit compact placement inside a fixed-height bar ([layout](../../src/routes/+layout.svelte), [app.css](../../src/app.css)). Changing meals also calls `selectedIds.slice(0, dishTarget)`, silently dropping later picks ([plan store](../../src/lib/stores/plan.ts)). The header shows only total meals, not chosen dishes or estimated basket.
- **Impact:** Route freedom is exposed through a header expected to crowd, overflow, or create an implicit row at compact widths rather than through a designed compact control. Independently, lowering the target destroys choices with no warning, identity list, or undo.
- **Cause:** Old and new header selectors conflict across the breakpoint; the store enforces a cap without an interaction contract.
- **Confidence:** High for the CSS cascade and silent truncation; medium for exact rendered header geometry because it was not browser-tested.
- **Recommendation:** Provide an always-reachable compact journey menu and persistent plan summary. When the target shrinks below current picks, show which dinners exceed the target and ask the user to remove or keep them; never truncate silently.
- **Acceptance criteria:** Every step and every edit action is reachable at all required widths and 200% zoom; focus order includes the compact navigation; reducing the target never changes `selectedIds` without an explicit choice and reversible confirmation.

### P1 — Price precision outruns price evidence and the “review” omits the actual products

- **Route / viewport / state:** `/dinners` selected cards and `/plan` result/cart states; all widths.
- **Evidence:** The registry contains 208 ingredients and 613 package records, all with `confidence: "estimate"`, and zero ingredients have a store mapping ([ingredient registry](../../src/lib/data/ingredients.json)). Cards show signed whole-dollar changes without `~`; the plan renders an “Estimated delivery total” to cents and a precise meal-kit comparison; cart review renders units, subtotal, mode, and unresolved count but not `$cart.lines` ([dinners route](../../src/routes/dinners/+page.svelte), [plan route](../../src/routes/plan/+page.svelte)). The algorithm itself says estimates must not be styled as confirmed prices ([algorithm notes](../algorithm.md)).
- **Impact:** Apparent precision can become the primary trust promise before store, availability, package identity, or actual DoorDash price is known. A future live user could not inspect what products the service chose.
- **Cause:** Price provenance exists in the data type but is not carried into the view model; estimate and verified-cart states share one cost-card treatment.
- **Confidence:** High from source and registry count.
- **Recommendation:** Introduce an explicit price state machine: planning estimate, resolving at a named store, verified with timestamp, changed since estimate, unresolved/replacement required, and refused/offline. Render item-level DoorDash names, sizes, quantities, prices, substitutions, and delta from estimate before any live confirmation.
- **Acceptance criteria:** Estimate-only values use approximation language and never claim an exact delivered total or exact savings; unresolved items block live confirmation; verified totals name store and observation time; each line is reviewable; a price change is announced and requires renewed confirmation.

### P1 — “I already have this” has no undo and can erase the valid plan on failure

- **Route / viewport / state:** `/plan`; populated plan; tap/click a shopping-list plus; plan request fails or the item was claimed accidentally.
- **Evidence:** The 34px plus immediately appends pantry state and calls `buildPlan`; the store invalidates `result` as soon as pantry changes. `alreadyHave` ignores the returned error and exposes no undo. A failed recompute can therefore leave the route in “Nothing planned yet.” Cart review similarly has `finally` but no catch-to-message path ([plan route](../../src/routes/plan/+page.svelte), [plan store](../../src/lib/stores/plan.ts)).
- **Impact:** The product’s highest-yield correction is also an easy one-tap destructive action. Network or planner failure destroys the last useful view and gives no local recovery.
- **Cause:** Input invalidation is global and immediate; mutation, recompute, feedback, and recovery are not modeled as a transaction.
- **Confidence:** High from source; network failure not injected in a browser.
- **Recommendation:** Keep the previous plan visible and mark it “updating.” Commit the new plan atomically on success; on failure restore the previous pantry/result and focus an error with retry. Each claim gets an undo action and a plain-language explanation of delivery-fee changes.
- **Acceptance criteria:** Failed recompute never blanks the last valid plan; success and failure are announced; undo restores pantry, shopping line, and total; touch target is at least 44×44; recipe IDs and batch counts remain unchanged.

### P1 — The pantry editor does not reflow and its picker is not an operable combobox

- **Route / viewport / state:** `/pantry`; 375px, 320px, 200% zoom, keyboard-only; open a lower ingredient picker row.
- **Evidence:** The table forces `min-width: 620px` below 720px. Its overflow container encloses an always-downward absolute picker. The input implements Escape and Enter-first-result but no arrow traversal, listbox relationship, active option, expanded state, or controlled focus return ([pantry route](../../src/routes/pantry/+page.svelte), [app.css](../../src/app.css)).
- **Impact:** Mobile entry becomes two-dimensional panning, the dropdown is expected to clip, and keyboard/screen-reader users cannot use standard combobox interaction. This is the first core task in the current architecture.
- **Cause:** Desktop table density was preserved on mobile instead of reprioritized; a visual autocomplete was built without a semantic behavior contract.
- **Confidence:** High for markup/containment, medium for exact clipping geometry because no browser was available.
- **Recommendation:** Use a list of ingredient summaries on narrow layouts; editing opens an anchored popover when space permits and a modal sheet when it does not. Use a tested ARIA combobox or native-equivalent pattern, restrict units to compatible choices, and surface conversion errors inline.
- **Acceptance criteria:** No horizontal page or component scroll is required at 320px or 200% zoom; all fields and remove actions remain visible; picker can open, traverse, select, close, and return focus by keyboard; it flips or becomes a sheet near edges; selection is announced.

### P1 — Core focus, target, state, and contrast rules are incomplete

- **Route / viewport / state:** `/dinners` keyboard search/filter/select, `/meals` steppers, `/pantry` chips/remove, `/plan` shopping corrections; all viewports.
- **Evidence:** Search explicitly removes its outline, no shared focus-visible rule exists, frequent targets are 34–40px, chips lack `aria-pressed`, tiny metadata uses opacity that calculates below 4.5:1, and status/error paragraphs are not live regions ([app.css](../../src/app.css), route files above).
- **Impact:** Keyboard users can lose location, touch users can hit adjacent actions, and selected/loading/error states can be missed by assistive technology or low-vision users.
- **Cause:** Component primitives specify geometry and color but not semantic state or input modality.
- **Confidence:** High from source for missing contracts; actual user-agent focus fallback was not observed.
- **Recommendation:** Make accessibility states part of each primitive contract, not route patches.
- **Acceptance criteria:** Every interactive control has a visible non-clipped focus indicator; important targets meet 44×44; normal text meets 4.5:1; pressed/expanded/current/busy/invalid states are programmatic; blocking errors are announced once; all core tasks complete without pointer input.

### P2 — Users lose decision context between small routes

- **Route / viewport / state:** `/meals`, `/dinners`, and `/plan`; any state after at least one dinner is selected.
- **Evidence:** `/meals` is only two counters and a summary sentence; the header retains only meal count; selected dinner names and running estimate are visible only inside dinner cards; `grid.banner` is computed but never rendered; populated `/plan` has no direct edit controls ([meals route](../../src/routes/meals/+page.svelte), [dinners route](../../src/routes/dinners/+page.svelte), [recommender](../../src/lib/recommend.ts)).
- **Impact:** People must remember the effect of earlier decisions, bounce between routes to compare, and rediscover how to edit. The architecture reduces page length but charges memory and backtracking instead.
- **Cause:** Route boundaries follow numbered steps rather than the coupling between meal quantity, dinner selection, pantry impact, and marginal price.
- **Confidence:** High for architecture, medium for user impact absent observation.
- **Recommendation:** Merge meal quantity into dinner choice and introduce a persistent summary rail/sheet with direct edits, at-risk context, selection identities, servings, missing-item count, price confidence, and CTA.
- **Acceptance criteria:** Changing quantity, pantry, or a dinner updates one visible summary without navigating; previous values remain inspectable during recompute; the summary is reachable and dismissible by keyboard and never obscures content or the virtual keyboard.

### P2 — CSS primitives still permit page-local exceptions and dead states

- **Route / viewport / state:** Global; hover, focus, selected, disabled, loading, and responsive variants.
- **Evidence:** Duplicate primitive selectors and unused legacy selectors coexist with local specificity overrides; motion, typography, hit size, and focus are not tokenized together ([app.css](../../src/app.css)).
- **Impact:** A visually small fix can regress another route or breakpoint, and the documented four-primitive promise is not mechanically true.
- **Cause:** Layered declutter passes appended new rules without retiring the previous contracts.
- **Confidence:** High from source.
- **Recommendation:** Consolidate only the primitives needed by the recommended architecture, delete confirmed-dead selectors, and add visual regression coverage before changing brand styling.
- **Acceptance criteria:** Each semantic primitive has one base definition and explicit variants; no route selector changes shared button/chip geometry; unused-selector audit is clean; responsive and state screenshots cover every primitive after a browser is available.

## 8. Recommended interface architecture and UI system

### Current architecture map

| Route | Current primary decision | Persistent state | What the user must remember |
|---|---|---|---|
| `/` | Whether to start | None | Product promise |
| `/pantry` | What and how much is at home | Pantry in shared store and local storage | Why expiry/unit accuracy matters later |
| `/meals` | Meal count and servings | Two counts | Existing dinner picks may be affected by a lower target |
| `/dinners` | Which recipes to add | Pantry, counts, selected IDs, session grid seed | Current pantry completeness, selected identities outside the viewport, estimate confidence |
| `/plan` | Correct list and review cart | Computed result and cart | How to edit earlier choices; whether shown prices are estimates or DoorDash facts |

The planner already supports an empty pantry, deterministic selection-set costing, and recomputation without changing recipe picks. Therefore pantry-first is a product choice, not a technical requirement ([planner](../../src/lib/planner.ts), [recommender](../../src/lib/recommend.ts)). The 96-recipe closed catalog and 208-ingredient registry favor structured controls over unconstrained conversation ([recipes module](../../src/lib/recipes.ts)).

### Direction comparison

| Criterion | Incremental: repair four routes | Structural: choice workspace **recommended** | Radical: auto-optimized bundle/conversational ledger |
|---|---|---|---|
| Hierarchy | One decision per page remains very clear; add edit links and better final ordering | One main choice surface; meal amount, dinner cards, pantry impact, and next action are coupled visibly | Strong outcome focus, but system proposals can dominate the user’s appetite and make rationale the primary content |
| Continuous context | A richer header can show picks/price, but every route still needs summary duplication | Desktop rail / mobile sheet is the authoritative session summary across edits | Structured ledger can preserve truth, but transcript/proposal state adds another layer users must reconcile |
| Responsiveness | Lowest conceptual risk once nav and pantry reflow are fixed | Requires deliberate rail → drawer → bottom-sheet transformation; avoids a standalone sparse route | Highest risk: conversation, bundles, comparison, and ledger compete on a phone and at 200% zoom |
| Accessibility | Straightforward route landmarks and native page changes; combobox still needs rebuilding | Fewer page changes and local edits, but live recalculation must not create announcement noise; sheet needs robust focus handling | Natural language is flexible but not efficient for precise correction; AI ambiguity and complex dynamic regions raise cognitive/AT cost |
| Interaction cost | Pantry still charges recall before appetite; quantity remains a separate visit | People can browse first, add pantry when useful, change counts in place, and use recognition before verification | Lowest click count only when proposals are right; corrections can take more turns than structured selection |
| Error recovery | Browser back and URLs remain useful; silent truncation and final correction can be repaired | Last valid summary can stay visible; every edit can have local undo; route-backed pantry/final review remain recoverable | Explaining and undoing an optimizer’s multi-meal ripple is difficult; one correction may invalidate a whole bundle |
| Price confidence | Can add provenance labels and verified-cart review without route change | Persistent estimate is useful only if clearly approximate; final verification becomes an explicit state transition | Optimizer appears authoritative before store mappings exist, amplifying false precision and hidden assumptions |
| Implementation risk | Low–medium; preserves store/routes and most CSS | Medium; reuses planner, cards, pantry logic, and final panels but recomposes routes and responsive regions | High; needs bundle optimization, preference/constraint model, explanation, conversational parsing, and substantially new UI |

### Why the structural direction wins

Incremental repair can make the current flow safe and accessible, and it is the correct fallback if validation shows the workspace adds density without reducing backtracking. It does not remove the root discontinuity: a two-control page separates quantities from the recipe prices and serving counts they directly govern, while a mandatory pantry page demands recall before the first appetite payoff.

The radical direction exposes a valuable future hypothesis—optimize several meals around shared package sizes—but current price inputs are entirely estimated, the recommender does not choose a bundle, and auto-selection would need an explanation and override model. Shipping that paradigm now would turn data uncertainty into interface authority.

The structural direction reuses the parts with evidence behind them and changes the boundaries that create memory cost:

```text
Landing
   ↓
Choice workspace ─────────────── Full pantry editor
meal target + dinner grid          ↕ route or responsive sheet
   │
   ├─ persistent summary: pantry confirmed? · selected dishes · servings
   │                      at-risk food · missing count · ~estimate
   ↓
Missing-item recognition check
   ↓
DoorDash review: resolve → verify lines/replacements/price → explicit confirmation or handoff
```

This is not a wizard: pantry and dinner editing remain directly addressable, and no step is gated merely to preserve sequence. It is also not a dashboard: only the dinner choice asks for input while the summary exposes consequences and edit links.

### Screen and responsive contract

- **Choice workspace:** Reuse `/dinners` as the main route. Put meals and servings controls above or beside the grid. Let a user browse with an empty/unconfirmed pantry; label prices as baseline estimates and prompt, never force, pantry confirmation until order review. Surface the existing at-risk summary only when pantry data supports it.
- **Pantry editor:** Keep `/pantry` for bulk editing and deep links. At wide widths it may open as a route-backed side surface from the workspace; at narrow widths it is a full screen or modal sheet, not a table inside horizontal scroll. Restored browser data is “unconfirmed this session” until acknowledged or edited.
- **Recognition checkpoint:** Before resolving DoorDash lines, show the computed missing list and let the user claim what is already home. Skipping is explicit: “Continue assuming I need all of these.” Claims are undoable and never alter recipe IDs.
- **Verified review:** Preserve cooking sequence and cost/list hierarchy, but make the primary order card sticky on wide screens and a non-obscuring bottom action on mobile. The CTA advances through `Estimate`, `Checking DoorDash`, `Review changed items`, and only then `Confirm/handoff`; simulated mode stays unmistakable.
- **≥1100px:** Three-column dinner grid when card content fits, plus a sticky 300–340px summary rail. Do not let the rail reduce cards below their tested minimum.
- **720–1099px:** Two-column grid and a persistent summary button/region above it; compact journey navigation remains visible through a menu or horizontally scrollable semantic list.
- **<720px:** One-column compact meal list/card, 44px targets, safe-area-aware bottom summary button, and full-height details sheet. The bottom region must move above the virtual keyboard and never cover the last card or footer.
- **320px and 200%:** One content column, no horizontal scroll, no fixed panel width, no truncated essential labels, and all sheet/dialog controls reachable at the same zoom.

### Minimal UI system

| Primitive/token | Contract |
|---|---|
| `ActionButton` | Primary, secondary, ghost, destructive, icon; 44px hit area; loading/busy; visible focus; no opacity-only disabled label |
| `ToggleChip` | `aria-pressed`, text/non-color selected cue, 44px hit area on touch, horizontal overflow affordance if used |
| `IngredientCombobox` | Closed vocabulary; label/alias match; full ARIA keyboard model; draft until selected; edge collision handling; sheet variant |
| `QuantityField` | Label, numeric value, compatible unit, expiry helper, inline validation, stepper buttons with accessible names |
| `MealCard` | Title, reason when real, time, selection action, `PriceValue`; no hidden essential text; selected and disabled explanation |
| `PlanSummary` | Pantry confirmation, selected names/count, servings, at-risk summary, missing count, price state, direct edits, next action |
| `PriceValue` | `estimate`, `resolving`, `verified`, `changed`, `unavailable`; approximation and provenance are textual, never color-only |
| `OrderLine` | Ingredient need, selected DoorDash product, package/quantity, price, substitution/unresolved state, edit action |
| `StatusMessage` | Polite status for completion; alert for blocking failures; retry; focus only when necessary |
| `UndoNotice` | Names the changed item and total effect; keyboard-reachable undo; persists long enough to recover without relying only on timing |

Retain the existing core colors but add semantic tokens whose contrast is verified: `--text`, `--text-muted` at ≥4.5:1 for normal text, `--focus`, `--danger`, `--warning`, `--success`, and separate estimate/verified treatments. Consolidate spacing around a small 4/8/12/16/24/32 scale, keep the existing rounded-but-not-bubbly shape language, and centralize motion durations with a reduced-motion zero/opacity alternative.

State rules are more important than new decoration:

- Never replace the last valid plan with an empty state while recomputing.
- Pantry edits can change package choices and price, never meal identities or batch counts.
- Target changes that conflict with selected meals require an explicit resolution.
- Do not announce every derived price recalculation; announce the result of a user action and any material verification change.
- Do not enable live confirmation when a SKU is unresolved, substituted without consent, stale, or changed after confirmation.

### Product decisions and dependencies

- **Needs a product decision:** allow meal browsing before pantry confirmation. Source proves it is technically possible, but only comparative user evidence can decide whether it improves motivation without harming order accuracy.
- **Needs a product decision:** actual DoorDash submit versus safe handoff. Either path needs the same verified line-item review; a real submit additionally requires explicit per-order confirmation.
- **Needs data work:** store selection, verified ingredient-to-SKU mappings, availability, and observation timestamps. The UI must not simulate confidence while these are absent.
- **Does not need an account:** session state and optional browser-local convenience can remain; the summary should say “unconfirmed” rather than infer current possession.
- **Does not need a new optimizer:** the structural direction uses the existing set-based planner. The radical multi-meal bundle direction does.

### What would falsify this recommendation

The structural recommendation should be reversed or narrowed if any of the following is observed in a controlled comparison against an accessible incremental repair:

| Hypothesis behind recommendation | Falsifying evidence | Decision if falsified |
|---|---|---|
| Merging meal amount with dinner choice reduces memory and route churn | At 375px and 1024px, the workspace does not reduce median completion time or backward edits by a meaningful margin (pre-register 15% time or 25% route/edit reduction), or it increases wrong serving totals | Keep `/meals` separate and apply the incremental navigation/context repair |
| Letting food appear before full pantry entry lowers abandonment without corrupting the order | More than 10% of browse-first sessions reach verified review with pantry corrections that change the cart by over 10%, and pantry-first materially avoids those errors without higher abandonment | Require pantry confirmation earlier; retain browse preview only as non-priced exploration |
| A persistent rail/sheet improves continuous context | Users repeatedly overlook it, mobile content is obscured, keyboard focus escapes the sheet, or screen-reader completion is worse than route pages | Replace it with an inline summary at decision boundaries and keep route-based edits |
| A running estimate helps choice | DoorDash verification commonly changes total by more than 10%, produces more than two unresolved/replaced lines, or users consistently treat `~` values as promises | Remove running dollars; show missing-item count/category until verified, or show a broad evidence-based range only if one can be computed honestly |
| Recognition-based pantry correction is easier than recall for high-impact gaps | Users take longer, claim incorrect items more often, or cannot interpret needed quantities compared with a repaired pantry editor | Make the full pantry editor primary again and keep recognition only as a final safety check |
| Structural reuse is sufficient | A tested bundle optimizer produces materially lower verified cost/waste with equal or better choice confidence, understandable explanations, and no accessibility regression | Reconsider the radical multi-meal bundle architecture rather than extending the workspace piecemeal |

Do not interpret one enthusiastic session as confirmation. Compare clean pantry, large pantry, restored-but-stale pantry, low vision/200% zoom, keyboard-only, and mobile touch cohorts; log pantry corrections, target changes, abandoned selections, price deltas, unresolved SKUs, undo use, and confidence ratings. The recommendation is about fewer errors and less memory cost, not aesthetic preference.

## 9. Verification matrix

This is a post-implementation acceptance matrix, not a record of completed browser tests.

| Surface / state | Viewports and inputs | Expected outcome |
|---|---|---|
| Global navigation; every route | 1440, 1024, 768, 375, 320, 200%; keyboard and touch | Current location, all edit destinations, and plan summary are reachable; no item is hidden without an accessible compact alternative |
| Fresh session | All widths | No invented pantry ingredients; browse is possible; price state says baseline/unconfirmed; order review requires an explicit missing-item assumption or pantry confirmation |
| Restored pantry | All widths; reload and new tab/session | Items are labeled browser-local and unconfirmed; confirm/edit/clear are explicit; acknowledgement persists only as intended |
| Ingredient combobox | 375, 320, 200%, bottom row, viewport edge; keyboard + screen reader | Opens without clipping, traverses all options, selects and announces, Escape closes, focus returns, cancel creates no pantry item |
| Quantity/unit error | Count and ounce ingredients; invalid conversion | Compatible units are preferred; invalid combinations are caught inline; user can reach and fix the exact row without visiting final plan |
| Choice workspace | 1440 rail, 768 summary, 375/320 sheet | Counts, picked identities, servings, at-risk context, missing count, approximate price, and next action remain available without covering content |
| Search/filter/no results | Keyboard, touch, 200% | Visible focus, pressed filter semantics, clear reset/recovery, no hidden horizontal scroll |
| Selection cap and target reduction | Pick to cap, then reduce target | Excess selections are named; no silent removal; user explicitly chooses and can undo; announcement occurs once |
| Planning request | Loading, success, timeout, server error, repeated activation | Button/region exposes busy state, repeat is blocked, last valid state persists, retry works, focus/status is predictable |
| Missing-item recognition | Claim one/many, mistaken claim, free-delivery threshold crossing | Total recomputes without changing meals; delta is explained; undo restores exact prior state; no focus jump |
| DoorDash resolution | Mock, live-read, verified, unresolved, unavailable, replacement, price change | Mode and provenance are unmistakable; every line is inspectable; unresolved/replacement blocks confirmation; price changes require renewed consent |
| Final confirmation/handoff | Keyboard, touch, screen reader, 375 and 200% | One explicit action names the amount/store/consequence; no real order can occur from estimate or stale state; result/refusal is announced and recoverable |
| Reduced motion | OS reduced-motion on | No spatial card/showcase/button movement; status and price changes remain understandable without animation |
| Contrast/focus | Automated contrast scan plus manual focus pass | Normal text ≥4.5:1, large text and graphical focus indicators meet applicable contrast, focus is never clipped by sticky/overflow regions |

## 10. Prioritized action list

### P0 gate before live ordering

- Do not expose real submission until verified line-item review, unresolved/replacement blocking, price-change consent, and explicit per-order confirmation pass the matrix above.

### P1

- Remove seed/sample facts from real pantry state and make added rows drafts.
- Restore compact navigation, selected-dinner context, and explicit target-conflict handling.
- Add price-provenance states and render actual DoorDash lines before confirmation.
- Make final-list claims transactional with preserved prior result, error recovery, and undo.
- Replace mobile pantry horizontal scrolling and custom picker behavior with responsive list + accessible combobox/sheet.
- Establish focus-visible, 44px target, contrast, pressed/expanded/busy/error, and keyboard contracts across shared primitives.

### P2

- Prototype the recommended merged choice workspace against an accessible incremental repair before deleting `/meals`.
- Add the existing at-risk summary and a persistent, non-noisy plan summary.
- Move verified order action nearer the verified total while preserving line-item review and safety.
- Consolidate duplicate CSS primitives and remove confirmed-dead selectors.

### P3

- After structure is verified in-browser, tune long-name wrapping, metadata scale, image crop, column balance, and reduced-motion transitions without changing the established palette and type character.

Cross-discipline dependencies are price/SKU data, the product choice on browse-first pantry timing, and the real-order versus handoff boundary. They should not be disguised as styling work.

## 11. Novelty ledger

| Idea | Formed before source inspection | Source-derived refinement or convergence | Disposition |
|---|---|---|---|
| Guided handoff | Four explicit decisions with a persistent recap | Current product converges strongly: `/pantry → /meals → /dinners → /plan`, shared store, numbered nav. Conflicting compact-header rules make that route freedom visually fragile | Preserve route-backed recovery, not the full four-route chain |
| Meal-and-gap workbench | Non-wizard split workspace with sticky have/need/cost context | Current product has a two-column result but no continuous selection summary. Planner/store already expose all data needed for one | Primary basis of structural recommendation |
| Mobile meal deck | One meal at a time with bottom missing-count/total dock | Current single-column breakpoint and persistent header are partial convergence, but no deck/dock exists. A deck would hide comparison across 96 recipes | Keep the mobile summary idea; reject swipe/deck browsing |
| Craving-first checklist | Choose meal first, then confirm only requirements that affect its basket | Current final “I already have this” is strong convergence at the opposite end; empty-pantry recommendation fallback proves intent-first is technically viable | Use as pre-verification recognition checkpoint; validate timing |
| Ingredient ledger board | Have / Need / In order as one directly editable state surface | Data model contains these states, but the UI separates them by route. Drag/drop would create avoidable accessibility work | Reject board paradigm; retain structured, undoable row transitions |
| Multi-meal waste optimizer | Outcome-first bundles sharing pantry and package sizes | Current cart already aggregates packages and waste across selected recipes, but recommendation does not choose bundles | Plausible radical experiment after verified prices, not current recommendation |
| Conversational command center | Natural-language input plus authoritative structured ledger | Closed 208-ingredient vocabulary and exact quantity/unit needs make conversation a risky primary editor; no current convergence | Reject as primary architecture; structured ledger principle survives |
| Tonight-first quick match | Start with appetite intent and ask only high-impact pantry questions later | Current landing and dinner grid already emphasize appetite, but CTA still gates on pantry. Empty-pantry grid becomes valid enticement without a special mode | Use as browse-first entry hypothesis within the workspace |
| Persistent summary contents | Not specified beyond have/need/cost in the blind workbench | Source added exact contents: selected IDs, dish target, servings, `grid.banner`, missing count, free-delivery gap, estimate/verified status, and direct route edits | Source-derived refinement |
| Estimate → verify → confirm state machine | Pre-inspection concepts assumed a price summary but did not define provenance states | All 613 packages are estimates, store mappings are empty, and mock cart lines are not rendered | Entirely source-derived trust requirement |
| Transactional pantry correction | Blind concepts included correction but not failure atomicity | Store invalidation can blank the plan; current `alreadyHave` has no undo; pure planner makes atomic recompute feasible | Entirely source-derived recovery rule |
| Merge `/meals` into dinner choice | Not committed in the blind concepts | `/meals` contains only two controls whose values directly change dinner cap, servings, and price; the unstable compact header magnifies the separation cost | Source-derived structural refinement |

The recommendation therefore converges with the implementation more than it replaces it: the guided handoff, blended dinner grid, pure recomputation, fixed user recipe choices, and recognition-based final correction all survive. The independent divergence is architectural—food can appear before exhaustive pantry recall, quantity and dinner choice share a surface, and price confidence becomes a first-class state rather than fine print.
