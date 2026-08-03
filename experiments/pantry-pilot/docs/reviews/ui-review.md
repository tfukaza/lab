# Pantry Pilot UI review

Status: source-grounded specialist audit · 2026-08-01

> **Rendered-browser limitation:** the Browser runtime exposed no browser backend after the required discovery and troubleshooting steps. Initial live-server checks reached every requested route, and current check/build/tests are green, but no current source was visually rendered in this audit. This report therefore does **not** claim current screenshots, computed styles, pointer, keyboard, screen-reader, device, or zoom testing. Viewport and interaction conclusions are source-grounded predictions that require rendered confirmation.

> **Idea provenance:** the merged Meals/Dinners direction was supplied by the stakeholder after the initial UI audit. The architecture comparison below evaluates its interface consequences; agreement with it is not independent ideation or proof from user research.

## 1. Executive summary

Pantry Pilot has a strong visual direction: the forest/lime/orange palette is memorable, the editorial serif headings make the product feel warmer than a utility dashboard, and the landing page now pairs a clear promise with purposeful food photography instead of decorative emojis. The routed steps are visually restrained, the recipe cards avoid excess metadata, and the dark cost card gives the result page a useful anchor.

The interface is not yet a dependable system. A newer control layer was appended after older global and responsive rules, producing cascade conflicts in the header, chips, filters, and recipe cards. The most serious source-predicted defects are a mobile header that can overflow because its “hide navigation” rule is overridden, a pantry picker that is both clipped by its table and incomplete as a keyboard combobox, and a mobile pantry editor intentionally held at 620px inside a horizontal scroller. The current four-step flow now consistently derives its dish target and per-dish servings, but the result page still has a deterministic four-items/three-columns shopping-row mismatch and unstable asynchronous feedback when a user says they already own an item.

The stronger interface architecture is not a repaired version of all four current steps. Merge Meals and Dinners into one chooser: users select recipes directly, each selection is one planned meal, servings are editable per selected recipe, and a persistent tray shows selections plus live marginal grocery impact. This yields a three-part architecture—**Pantry → Choose meals → Review/order**—that matches “tell us what you have, choose what you want to eat, and we source the rest.” It removes an abstract up-front quantity screen without collapsing the whole product into an overloaded workspace.

The three highest-impact actions are:

1. Adopt the merged three-part architecture and resolve its product dependency: one selected recipe should mean one planned meal, with servings stored per selection rather than inferred from a global counter.
2. Build the responsive chooser and persistent selected/order tray, including per-meal servings and live marginal grocery impact.
3. Replace the pantry table/picker and legacy responsive shell on a clean accessible layout foundation, then apply shared focus, type, contrast, target-size, and async-state contracts.

There is no current P0: final verification is green. Eight findings are P1 because the source predicts core controls or screen boundaries that are clipped, spatially broken, visually inaccessible, fragmented, or unstable.

## 2. Method and limitations

### Coverage

| Route | States inspected from markup/state | Key UI surfaces |
|---|---|---|
| `/` | Default landing state | Sticky header, hero copy, primary CTA, proof points, hero image, footer |
| `/pantry` | Seeded pantry, restored-data note, staple selected/unselected, picker open/query/no-match, added/removed/empty rows | Chips, data-entry grid, combobox-like picker, number/select fields, destructive actions |
| `/meals` | Default, minimum/maximum counter logic | Count card, two steppers, summary, primary next action |
| `/dinners` | Empty initial selection, filtered/search/no-results, selected, at-cap disabled, show-more, planning/loading/error | Search, filter chips, responsive recipe grid, cards, signed marginal-price buttons, derived dish/serving status and CTA |
| `/plan` | Empty plan, populated result markup, unresolved pantry, already-have update, cart loading/success/refusal | Timeline, cost summary, shopping list, waste forecast, checkout and feedback panels |

The intended 1440, 1024, 768, 375, 320, and 200%-zoom layouts were traced through the media rules and intrinsic widths in [the stylesheet](../../src/app.css). The product’s “step bar is always present” requirement was cross-checked against [the journey specification](../plan.md#L77-L79).

### Direct checks

- Before the concurrent dinner edit, HTTP requests to `/`, `/pantry`, `/meals`, `/dinners`, `/plan`, and `/images/pantry-pilot-hero.jpg` returned `200`; the hero asset is a 1536×1024 JPEG. Those route responses are historical, not current-build verification.
- Final current-source verification: `npm test` passes **72/72**, `npm run check` reports **0 errors and 0 warnings**, and `npm run build` succeeds. A transient invalid `{@const}` placement observed during concurrent editing was corrected before this report was finalized and is not a current finding.
- Color contrast ratios below were calculated from the declared foreground, background, and opacity values using WCAG relative luminance.
- All route, state-store, stylesheet, relevant product-plan, and concurrently changed planner/recommendation files were inspected completely.

### Not directly tested

- No page was visually rendered, resized, zoomed, or captured.
- No hover, focus, touch, pointer, scroll, keyboard, assistive-technology, high-contrast, reduced-motion, localization, network-throttling, or real API interaction was directly exercised.
- The populated `/plan` view depends on client-held state, so its layout was assessed from its reachable component branch and planner state rather than an SSR response.
- Image crop quality, actual font fallback metrics, browser-specific number-input controls, and the visual severity of predicted overlaps require browser confirmation.

## 3. Visual language to preserve

- **Brand palette:** forest grounds the interface, lime signals optimism and recommendation, and orange supplies a restrained accent. The hero and cost card use this palette coherently.
- **Editorial/utility pairing:** Georgia headings plus a neutral system sans separate appetite-led content from operational controls without adding another font dependency.
- **Single-purpose route composition:** narrow step pages, a wider dinner catalog, and a two-column result at large widths reflect content needs instead of forcing every page into the same density.
- **Landing-page restraint:** one CTA, three short proof points, and a real hero image establish the promise without dashboard theater. See [the landing route](../../src/routes/+page.svelte#L18-L36).
- **Recipe-card economy:** one title, one reason, one time, and one marginal-price action are strong constraints worth retaining. The current code improves the action by separating its add/remove icon from an explicitly signed bill delta and expanding the ARIA label to say whether the choice adds or saves money. Preserve that behavior after moving the calculation to valid Svelte structure, with a neutral label for a zero-dollar change.
- **Honest estimates:** “prototype prices” and delivery-gap language are placed near costs, and simulated-cart feedback is visually distinct.
- **Reduced-motion baseline:** smooth scrolling and recipe-card transitions are disabled under `prefers-reduced-motion`; preserve and extend that rule when adding state transitions. See [the reduced-motion rule](../../src/app.css#L801-L808).

## 4. Component inventory

| Family | Current variants and routes | System assessment |
|---|---|---|
| Global navigation | Brand link, four step links, current step, meals chip; all step routes | Good `aria-current` use, but old `nav` rules and newer `.steps` rules conflict. Responsive behavior is not controlled by one contract. |
| Primary actions | Build plan, each Next action, Plan dinners, Review cart, Pick dinners | A shared `.btn.btn-primary` is a meaningful improvement; 40px height is still below the recommended touch target and no shared focus-visible rule exists. |
| Secondary/destructive actions | Add item, Clear all, Show more, restored-data “Yes” | “Clear all” is visually identical to additive/neutral actions and has no confirmation or undo. Ghost/secondary heights differ. |
| Icon actions | Remove pantry item, “I already have this” | Both reuse `.btn-icon`, but 34px targets and 55% opacity reduce usability; plus and trash semantics rely on accessible names rather than visible labels. |
| Selection actions | Pantry staple chips, dinner filters, recipe add/remove buttons | Visual selected states exist. Chips do not expose `aria-pressed`; pantry chip rules override the nominal shared chip primitive. Recipe actions use a separate 34px `.btn-add` system; their signed total delta and descriptive ARIA label are useful behavior to preserve. |
| Data-entry fields | Search, picker, amounts, units, expiry | Search has no visible focus rule. Pantry fields use 11px type and low-contrast filled backgrounds. Field labels are mostly accessible names, not visible row-level labels on mobile. |
| Picker/popover | Pantry value button, search input, option list, empty result | Visually specified but not an ARIA combobox; opens only downward inside clipping ancestors and lacks active-option/arrow-key behavior. |
| Steppers | Meals and servings | Compact and understandable, with accessible button names. Boundary controls never become disabled and the 34px buttons are undersized. |
| Cards/panels | Recipe, count, general panel, cost, empty, cart result | Brand-consistent overall. Multiple radius/padding/shadow values remain, and recipe-card selectors are defined twice. |
| Feedback | Restored note, at-cap text, no recipes, errors, loading labels, empty plan, cart success/refusal | Useful copy exists, but errors and updates are not live regions; async “already have” has no stable loading/error presentation. |
| Footer | Brand, promise, prototype disclaimer | Clear but rendered at 10px by rule; metadata should not depend on extremely small type. |

## 5. Responsive and overflow audit

All entries in this section are source-predicted and need browser confirmation.

| Viewport | Predicted layout | Risks and required correction |
|---|---|---|
| 1440px desktop | Three-column recipe grid; centered three-part header; pantry grid fits; result uses two columns | Pantry options still clip at the table boundary, especially on the last rows. Result metadata is only 8–10px despite ample space. |
| 1024px compact desktop | Recipes switch to two columns. Header is changed to two grid columns. Result remains two columns. | The later `.topbar .steps { display:flex }` overrides the media query’s `display:none`, leaving three header children in a two-column fixed-height grid. The meals chip can auto-place on a second row. |
| 768px tablet | Two recipe columns and a two-column result remain; pantry table fits by width. | The same header cascade conflict remains. The result’s roughly 56/44 split is too dense for two-column shopping rows, long recipe names, prices, and icon actions; switch the result to one column earlier than 720px. |
| 375px mobile | Hero and recipes become one column; result and shopping columns collapse. Pantry becomes a 620px scroll area. | Header navigation is re-enabled by the late selector and can exceed the viewport. The pantry requires horizontal scrolling to reach amount, unit, expiry, and delete. The picker remains trapped inside that scroller. |
| 320px / 200% zoom | Rules effectively match the mobile branch at a 720px CSS viewport or below. | Header and pantry issues intensify. Critical controls must not require two-dimensional scrolling, and page-level `scrollWidth` must not exceed `clientWidth`. |

### Dropdown, clipping, and stacking

The picker is `position: relative`; its option list is an absolutely positioned, downward-only 260px overlay with `z-index:20` ([picker rules](../../src/app.css#L848-L898)). Its ancestor pantry table uses `overflow:hidden` at desktop and `overflow:auto` below 720px ([table rules](../../src/app.css#L337-L340), [mobile override](../../src/app.css#L775-L780)). A descendant z-index cannot escape ancestor overflow clipping. The last-row menu is therefore predicted to be cut at the table edge, and mobile converts the menu into content inside a two-axis scroll container. There is no upward placement, viewport collision detection, portal/top-layer rendering, or sticky-header avoidance.

### Horizontal scroll containers

- Pantry explicitly sets every header and row to `min-width:620px` under 720px. This makes horizontal scrolling part of the primary task, not a rare overflow fallback.
- Dinner filters retain early `overflow-x:auto`/hidden-scrollbar rules while a later rule also enables wrapping. The browser can satisfy both, but the interaction contract is ambiguous; choose wrap or scroll and give it one visible behavior.
- No focusable label or affordance announces the pantry table as horizontally scrollable. Keyboard users may reach off-screen descendants through tabbing but cannot reliably understand the scroll region itself.

## 6. Interaction and accessibility audit

### Keyboard and focus

- The dinner search input explicitly removes its outline, while its label has no `:focus-within` treatment ([search rules](../../src/app.css#L984-L986)). This predicts an invisible keyboard focus state.
- Pantry text/number/select focus uses `#a4c766` against paper, calculated at **1.89:1**, below the 3:1 focus-indicator target. Buttons and links fall back to browser defaults, so focus styling is inconsistent rather than intentionally absent.
- The pantry picker supports only `Enter` on the first match and `Escape`. It does not support ArrowUp/ArrowDown, Home/End, an active descendant, or focus return. Its 140ms input-blur timer is designed to preserve pointer clicks but is likely to remove the options as a keyboard user tabs into them ([picker events](../../src/routes/pantry/+page.svelte#L89-L102)).
- There is no skip link before the sticky global header.

### Semantics and state communication

- Pantry staples and dinner filters are toggle controls but expose no `aria-pressed`; “on” is only a CSS class and a visible glyph for pantry staples.
- The picker lacks `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete`, `role="listbox"`, and option selection semantics.
- Pantry rows are visually table-like `div` grids. Generic accessible names such as “Amount” do not include the ingredient, and visual column headers are not programmatically associated with each row’s fields.
- Dinner errors are plain 9px paragraphs, not alerts; loading buttons expose changing text but no busy state or live completion. Cart and “already have” changes are not announced.
- Stepper limits are enforced in JavaScript, but the decrement/increment buttons remain visually and semantically enabled at 1, 8, or 14.
- The waste meter is visual-only; the adjacent percentage gives the information in text, which is adequate, but adding meter semantics would improve navigation if the graphic remains meaningful.

### Touch targets

The primary button system is 40px high; chips, steppers, recipe price buttons, and icon buttons are 34px high ([button rules](../../src/app.css#L924-L965), [stepper rules](../../src/app.css#L384-L400), [recipe action](../../src/app.css#L1007-L1017)). None reaches a 44×44 CSS-pixel target without relying on unverified surrounding hit area. This is most consequential for repeated pantry deletion, recipe selection, counter changes, and shopping-list claims.

### Contrast and legibility

Calculated ratios include:

| Token/rule | Effective contrast | Assessment |
|---|---:|---|
| `--muted` on paper | 4.29:1 | Slightly below 4.5:1 for normal text |
| Step kicker (`#77877f` at 50% opacity) on paper | 1.79:1 | Fails normal and large text |
| Recipe time (`--ink` at 55% opacity) on paper | 3.27:1 | Fails 12px normal text |
| White “Use it up” on `#d98324` | 2.91:1 | Fails at 10.5px |
| Rescue text `#b96a12` on paper | 4.02:1 | Fails at 12.5px |
| Green savings `#4f8c58` on white | 4.02:1 | Fails at 10px |
| Focus green `#a4c766` on paper | 1.89:1 | Fails focus-indicator contrast |
| `--line` against paper | 1.34:1 | Too subtle when it is the only control boundary |

The plan compounds contrast problems with extremely small type: timeline notes are 9px, serving labels and shopping metadata are 8px, prices/names are 10px, and waste labels are 8–9px ([result typography](../../src/app.css#L485-L507), [shopping typography](../../src/app.css#L617-L629), [waste typography](../../src/app.css#L660-L678)). These strings communicate servings, required quantities, prices, carryover, and estimate status; they are operational content, not decorative microcopy.

### Motion

The product has little motion and disables scroll smoothing and recipe-card transitions for reduced motion. The hover transform still changes instantaneously under reduced motion; this is low risk but should be removed there if future browser testing shows a distracting jump. New loading or layout transitions should honor the same preference.

## 7. Prioritized findings

### UI-01 — Responsive header rules conflict and predict mobile overflow

- **Evidence:** at `max-width:1050px`, the header becomes a two-column grid and `.topbar nav` is set to `display:none` ([responsive header](../../src/app.css#L694-L700)). The later, more specific `.topbar .steps { display:flex }` wins ([late step rules](../../src/app.css#L1023-L1036)). The step layout still renders brand, nav, and meals chip as three siblings ([layout](../../src/routes/+layout.svelte#L17-L28)).
- **Impact:** at 1024/768 the meals chip can auto-place into an unintended second grid row; at 375/320 the four max-content step links can force header/page overflow. Hiding the nav outright would also violate the product requirement that every step remain reachable.
- **Cause:** legacy responsive rules precede a newer, higher-specificity base component block.
- **Severity / confidence:** **P1 — High / high** (cascade and grid placement are deterministic; visual extent is unrendered).
- **Recommendation:** define the header once. Use three columns on wide screens and an intentional two-row mobile header: brand plus labeled meal count on row one, four equal-width step links on row two. Keep all steps visible/reachable and let header height be content-driven.
- **Acceptance criteria:** at 320, 375, 768, 1024, 1440, and 200% zoom, there is no page-level horizontal scroll; brand, current step, all four route targets, and “N meals” are legible; each target is at least 44px; focus is visible; sticky content never overlaps the first heading.

### UI-02 — Pantry picker is clipped and is not a keyboard-operable combobox

- **Evidence:** the absolutely positioned list is inside a table that clips/scrolls overflow; picker logic handles only first-result Enter and Escape and closes from an input-blur timer. It has no combobox/listbox attributes.
- **Impact:** options near the table bottom or viewport edges can become unreachable by pointer. Keyboard and assistive-technology users cannot discover, traverse, or confirm a specific option reliably.
- **Cause:** a visual dropdown was implemented inside the row rather than as an overlay and interaction primitive.
- **Severity / confidence:** **P1 — High / high**.
- **Recommendation:** build one accessible combobox with a portal/top-layer popover, collision detection, max height based on available viewport space, active-option navigation, and robust focus management.
- **Acceptance criteria:** the menu opens up or down to remain fully within the viewport, is never clipped by the table or sticky header, supports typing/ArrowUp/ArrowDown/Home/End/Enter/Escape/Tab, announces expanded state and active option, returns focus predictably, and remains usable for the final row at every target viewport and 200% zoom.

### UI-03 — Mobile pantry editing requires two-dimensional scrolling

- **Evidence:** below 720px, every pantry row and header remains at least 620px while the container scrolls ([mobile pantry rules](../../src/app.css#L775-L780)).
- **Impact:** on 320–375px, amount, unit, expiry, and remove are initially off-screen. Users must maintain row context while panning, and the dropdown adds a nested vertical overlay to the horizontal scroller.
- **Cause:** the desktop data grid is preserved rather than reflowed.
- **Severity / confidence:** **P1 — High / high**.
- **Recommendation:** below approximately 600px, render each pantry item as a compact card: full-width ingredient combobox, then visibly labeled amount/unit/expiry controls in a wrapping grid, with remove aligned to the item heading. Keep the desktop table at wider sizes.
- **Acceptance criteria:** at 320/375 and 200% zoom, all fields for one item are visible without horizontal scroll, every field retains an on-screen label and ingredient-specific accessible name, long ingredient/unit values wrap or truncate safely, and row actions remain 44px and aligned.

### UI-04 — “I already have this” destabilizes the entire plan during recomputation

- **Evidence:** the handler updates `pantry` before awaiting `buildPlan` ([plan action](../../src/routes/plan/+page.svelte#L15-L23)); every pantry update immediately sets `result` and `cart` to null ([store invalidation](../../src/lib/stores/plan.ts#L56-L63)). The route swaps to its generic empty-plan branch whenever `result` is null, and the rebuild error return is ignored.
- **Impact:** pressing a shopping-list plus is predicted to replace the entire result with “Nothing planned yet” until the request succeeds. A failed rebuild can leave the user in that false empty state without an explanation; repeated clicks have no pending feedback.
- **Cause:** “not computed yet,” “recomputing,” “failed,” and genuinely empty share the same null presentation.
- **Severity / confidence:** **P1 — High / high**.
- **Recommendation:** retain the previous result while recomputing, mark only the affected row and totals busy, prevent duplicate actions, and expose success/undo or failure/retry feedback. Do not change recipe choices.
- **Acceptance criteria:** the plan never disappears after a claim; the pressed row immediately shows a labeled pending state; success removes the line and announces the new total; failure restores the row and announces an actionable error; duplicate requests are blocked; recipe sequence/selection remains unchanged.

### UI-05 — Shopping-list rows define three columns for four children

- **Evidence:** each item renders category dot, name/quantity, price, and icon button ([shopping markup](../../src/routes/plan/+page.svelte#L83-L90)); its grid declares only `8px 1fr auto` ([shopping layout](../../src/app.css#L593-L600)). Standard auto-placement sends the fourth child to a new row.
- **Impact:** the high-value “already have” action is predicted to appear beneath the dot rather than beside the price, weakening association and creating uneven list rows.
- **Cause:** the action was added without updating the component’s grid contract.
- **Severity / confidence:** **P1 — High / high**.
- **Recommendation:** define four columns: category marker, `minmax(0,1fr)` content, tabular price, and 44px action. Give long names and quantities explicit wrapping behavior.
- **Acceptance criteria:** all four elements remain on one aligned row at desktop/tablet; at 320/375 the text may wrap but dot, price, and action retain their columns; prices align vertically; the action never creates an implicit row or overlaps content.

### UI-06 — Focus and selected/boundary states are incomplete

- **Evidence:** search removes its outline with no wrapper focus state; chips use only `.on`; errors are plain text; stepper buttons remain enabled at limits.
- **Impact:** keyboard users can lose their place; screen readers do not receive filter/staple selection; counter boundaries appear interactive after they stop changing; async errors may not be announced.
- **Cause:** state styling is page-local rather than part of the component contracts.
- **Severity / confidence:** **P1 — High / high** for search focus and picker-adjacent keyboard flow; other state gaps are P2.
- **Recommendation:** add one `:focus-visible` token for all interactive primitives plus `:focus-within` for compound fields, `aria-pressed` for chips, actual `disabled` at stepper limits, and `role="alert"`/`aria-live` for async status.
- **Acceptance criteria:** every interactive element has a clearly visible 3:1 focus indicator; selection is announced without color; boundary buttons are disabled and distinguishable; loading/error/success changes are announced once; logical tab order follows visual order.

### UI-07 — Critical metadata is too small and several colors fail contrast

- **Evidence:** operational result text is 8–10px; calculated contrast failures are listed in section 6. Step kickers are 50% opacity, recipe time is 55%, and orange/green status colors do not reach 4.5:1 at their sizes.
- **Impact:** users can miss serving counts, quantities, cost qualifiers, and recommendation reasons—especially under glare, low vision, or compact layouts.
- **Cause:** opacity and microtype are used to create hierarchy where scale, weight, grouping, and whitespace should do the work.
- **Severity / confidence:** **P1 — High / high**.
- **Recommendation:** set 14px as the normal body/control floor and 12px as the metadata floor; reserve smaller type for nonessential legal text only. Replace opacity-driven text colors with explicit accessible tokens.
- **Acceptance criteria:** all normal text reaches 4.5:1, large text 3:1, non-text control/focus cues 3:1; no price, quantity, serving, state, or action explanation is below 12px; the plan remains scannable at 200% zoom without loss of content.

### UI-08 — Touch targets and destructive actions need explicit contracts

- **Evidence:** repeated targets are 34–40px. “Add item” and immediate “Clear all” use the same secondary style ([pantry actions](../../src/routes/pantry/+page.svelte#L117-L123)).
- **Impact:** repeated small targets increase mis-taps. A destructive whole-pantry action is visually indistinguishable from a constructive one and offers no undo.
- **Cause:** the button system defines visual variants but not minimum hit area or destructive behavior.
- **Severity / confidence:** **P2 — Medium / high**.
- **Recommendation:** use a 44px minimum interactive box; keep compact icons visually small within it. Add a danger-text/destructive variant and prefer a recoverable inline undo after clearing.
- **Acceptance criteria:** all core touch targets are at least 44×44; adjacent destructive/constructive actions have sufficient spacing; Clear all has a distinct accessible name and recoverable confirmation/undo; individual removal remains quick and clearly labeled.

### UI-09 — Legacy and new CSS blocks undermine the promised component system

- **Evidence:** `.recipe-card`, `.recipe-image`, `.filters`, `.chips-row`, topbar links, and selected states are defined in separated blocks with different specificity. Pantry’s `.chips-row button.on` overrides `.chip.on`; late step-nav styles override a responsive rule. Ordering rules target nonexistent `.weekly-plan` and an `.checkout` that is outside `.result-grid` ([ordering block](../../src/app.css#L906-L914)).
- **Impact:** visual fixes are fragile, breakpoint behavior is surprising, and components that appear shared can diverge by container.
- **Cause:** phase-specific CSS was appended rather than integrated and purged.
- **Severity / confidence:** **P2 — Medium / high**; it is the root cause of UI-01.
- **Recommendation:** consolidate tokens and primitives first, keep one base block per component, place responsive overrides after base rules, and remove dead selectors after route-by-route confirmation.
- **Acceptance criteria:** every shared primitive has one canonical base definition; pantry/dinner chips share identical state rules unless an explicit variant is named; responsive header behavior is not specificity-dependent; targeted dead selectors are removed; visual regression checks cover all routes and target widths.

### UI-10 — Result and asynchronous feedback need a clearer responsive hierarchy

- **Evidence:** the result stays two columns through 721px while panels keep 30px padding and shopping content uses two CSS columns. Checkout comes after every result panel. `reviewCart` has only `finally`, so a rejected fetch has no visible failure state ([cart action](../../src/routes/plan/+page.svelte#L25-L35)).
- **Impact:** 768px is predicted to be cramped; users may scroll through reference content before reaching the primary review action; network failure can silently return the button to idle.
- **Cause:** one breakpoint controls too many unrelated layouts, and async status is modeled only as a boolean plus optional response object.
- **Severity / confidence:** **P2 — Medium / medium** (hierarchy needs rendering and UX validation; missing failure branch is deterministic).
- **Recommendation:** collapse the result to one column around 900px, retain cost near sequence, and give checkout a clear in-flow summary earlier or a tested sticky treatment. Model cart idle/loading/success/error explicitly.
- **Acceptance criteria:** at 768px, long names/prices do not collide and no panel relies on microtype; checkout remains easy to find without obscuring content; request failure creates an alert with retry; loading prevents repeats and retains the current plan.

### UI-11 — Meals and recipe choice split one planning decision across two screens

- **Evidence:** `/meals` is only two global steppers, a derived “each dish makes X, so pick Y” summary, and a Next link ([meals route](../../src/routes/meals/+page.svelte#L11-L41)); the immediately following `/dinners` route is where users discover the actual recipes, prices, and selections. The current implementation is internally consistent, but it must coordinate global meal/people inputs, `dishTarget`, `perDish`, cap state, and dinner status across two routes.
- **Impact:** users must predict quantity before seeing what they want, then remember that abstraction while browsing. Global servings cannot express “two portions of this meal, four of that one,” and the selected set/cost is not persistently visible while the catalog scrolls.
- **Cause:** route boundaries follow historical controls rather than the user’s coupled decision: choose a meal, size it, and understand what it adds.
- **Severity / confidence:** **P1 — High / medium** (structural evidence is strong; preference and comprehension require user validation).
- **Recommendation:** merge Meals and Dinners into a chooser with per-selection servings and a persistent selected/order tray. Let selected recipe count equal meals planned; remove the up-front meal target and cap. Keep sourcing/review as a separate handoff because it changes from exploration to commitment.
- **Acceptance criteria:** users can add a first meal without preconfiguring a count; every selected recipe exposes its own servings; selected meal count and estimated grocery impact remain visible while browsing; no hidden cap contradicts selections; mobile retains one dominant content region plus a reachable summary; review receives the exact selections and servings without re-entry.

## 8. Recommended interface architecture and UI system

### Architecture options

| Direction | Interface model | Strengths | Costs and risks | Verdict |
|---|---|---|---|---|
| **A. Repaired four-step UI — incremental** | Keep Pantry → Meals → Dinners → Plan. Repair the header, mobile pantry, cards, and result while preserving the now-consistent `dishTarget`/`perDish` behavior. | Lowest product/data-model change; one primary task per route; existing back/deep-link behavior remains understandable. | Preserves a thin Meals route, asks for quantity before appetite, keeps servings global, and forces users to remember an abstract target while browsing. A persistent selection summary would still need to be added. | Viable fallback only if servings and leftover policy cannot change. It repairs symptoms but retains the structural split in UI-11. |
| **B. Merged three-part UI — structural** | Pantry → Choose meals → Review/order. Remove the up-front meal count. One selected recipe equals one planned meal; servings live on each selection. A persistent tray shows selected meals and live grocery impact. | Closely matches the product promise; combines choice, sizing, and consequence in one context; removes the separate target/cap layer; keeps sourcing as a distinct commitment step; adapts cleanly to one-column mobile. | Requires a selected-entry model with per-recipe servings and a product decision about leftovers. The tray, live prices, and mobile disclosure need careful focus and async behavior. | **Recommended.** Strongest balance of clarity, continuity, responsive resilience, and accessibility. |
| **C. Single planning workspace — radical** | One `/planner` surface: dish-first catalog in the main region, pantry as a drawer/side rail, selected/order tray alongside it, and review as a workspace state. | Immediate appetite payoff; pantry and selections can be edited without route changes; excellent continuous feedback on a wide desktop. | Three competing regions create density and a difficult keyboard order; mobile becomes a stack of drawers/sheets; pantry can become invisible and weaken the low-waste promise; URL/back/error boundaries are less clear. | Do not choose for this prototype. Revisit only if research shows pantry-first abandonment or a desktop-heavy expert audience. |

### Recommended direction: merged three-part UI

The merged direction expresses the goal in the interface itself:

1. **Pantry — “Tell us what you have.”** Keep this as a focused route because entering inventory is a distinct, potentially long task. Replace the mobile table with item cards and the current picker with the accessible combobox specified in UI-02/03.
2. **Choose meals — “Choose what you want to eat.”** Merge the current Meals and Dinners routes. Users add any number of recipes; there is no up-front meal count or hidden cap. Each selected recipe is one meal planned and has its own servings value.
3. **Review/order — “We source the rest.”** Preserve a separate result/handoff route because the mode changes from browsing to checking sequence, quantities, cost, and fulfillment.

#### Product decisions this UI depends on

- **Recommended semantic contract:** one selected recipe equals one planned meal. Servings answers “how many people/portions for this meal.” The current automatic two-night `NIGHTS_PER_DISH` model conflicts with that contract and must be resolved by UX/product and planner owners before implementation.
- If automatic leftovers remain a product requirement, the interface must call a selection a **dish** and explicitly say “covers two meals”; it must not simultaneously report selected recipe count as meals planned.
- Give a newly selected recipe a visible default—recommend 2 servings for prototype continuity—but always expose the per-item stepper in the tray. UX/product should validate the default and whether a lightweight “apply to all” convenience is warranted.
- Live grocery impact is an estimate based on pantry plus all current selections/servings. It must be labeled as estimated and must never imply that marginal card amounts sum independently.

#### Header and route navigation

- Replace the four-step bar with three freely reachable labels: **Pantry**, **Choose meals**, **Review**. The landing page remains outside the steps.
- Remove the header’s global “N meals” target chip. In the chooser, use that space for a tray trigger such as “3 meals · ~$42 groceries”; elsewhere show only route status relevant to the screen.
- Wide screens retain a single-row header. At compact widths use a content-driven two-row header with three equal 44px step targets; do not hide navigation or depend on CSS-grid auto-placement.
- If `/meals` has existing links, redirect it to the chooser and preserve state; do not keep an empty legacy step in navigation.

#### Recipe cards and live impact

- Keep cards appetite-led: image, title, one reason, time, and a clear `Add · +$X` action. Do not put a servings stepper on every unselected card.
- Selected cards expose a selected state and a `Remove · −$X` action, while detailed servings/edit controls live in the tray. Zero-dollar impact reads `$0 · pantry covered`, not `+$0`.
- Recompute the card marginal and tray total when pantry, selection, or servings change. Keep the previous value visible while pending, mark it as updating, prevent repeat actions, and announce the settled total through one debounced polite live region.

#### Persistent selected/order tray

- **Desktop ≥1024px:** use a 320–360px sticky `<aside>` beside a two-column catalog. Show selected count, estimated grocery total, each recipe with servings stepper/remove action, and the primary **Review plan** CTA. The catalog remains the dominant region.
- **Tablet:** collapse to a one-column or two-column catalog with a sticky summary bar; opening it reveals an anchored side sheet only when enough width exists.
- **Mobile/zoom:** use a safe-area-aware bottom summary bar—“3 meals · ~$42 · Review”—with matching bottom content padding. It opens a full-height modal sheet containing the selected list, per-recipe servings, total, and CTA. Trap focus only while modal, label the dialog, make close first/last focus behavior deterministic, and restore focus to the trigger.
- The tray is a summary/editor, not a second catalog. Preserve selection order for predictability, but let the result algorithm determine cook order unless product explicitly introduces manual reordering.

#### Result handoff

- The tray CTA builds and navigates to Review. Loading keeps the chooser and tray stable; failure stays in context with retry.
- Review leads with selected meals/servings, sourcing total, and shopping list. “Edit meals” returns to the chooser with tray state intact; “Edit pantry” returns to Pantry without losing selections.
- The current “I already have this” action remains valuable, but use the stable recomputation contract in UI-04 so the result never disappears.

### UI system for the selected architecture

Do not mechanically port the appended legacy CSS into the new chooser. Reuse the successful palette, type character, imagery, and pricing language; build the header, catalog/tray layout, combobox, selection row, and async states as canonical primitives, then discard selectors whose only purpose was the four-step/table layout. This is a focused interface foundation, not a large standalone design-system program.

### Tokens

- **Type:** display; page heading; section heading; body/control 14–16px; metadata minimum 12px; numeric emphasis with `font-variant-numeric: tabular-nums`.
- **Spacing:** 4, 8, 12, 16, 24, 32, 48; replace isolated 7/9/13/14/18/21/26px values only as components are touched.
- **Shape:** 10px controls, 16px cards, 999px pills; keep the brand mark as an intentional exception.
- **Targets:** 44px default interactive height/width; 40px compact desktop only when an enclosing 44px hit area is guaranteed.
- **Color:** explicit `text`, `text-muted`, `text-subtle`, `surface`, `surface-muted`, `border`, `success`, `warning`, `danger`, and inverse tokens, each prechecked for its text/non-text use. Avoid using element opacity for readable text.
- **Focus:** a 3px high-contrast ring plus offset that works on paper, forest, images, and dark cost surfaces; use the same token for `:focus-visible` and compound `:focus-within`.

### Primitives

- **Button:** primary, secondary, danger, ghost, and icon variants; shared 44px target; default/hover/focus/active/disabled/loading contracts. Recipe marginal-cost buttons should be a named compact variant, not an unrelated class.
- **Chip/toggle:** one pantry/filter primitive with `aria-pressed`, selected icon/text support, wrapping rules, and accessible contrast.
- **Field:** visible label, helper/error association, 44px control, border/fill with 3:1 identifiable boundary where needed, shared focus and disabled/error states.
- **Combobox:** trigger/input, listbox, options, active/selected state, portal/top-layer positioning, collision behavior, keyboard/focus contract, loading/empty states.
- **Stepper:** labeled group, output/live value, 44px controls, real min/max disabled states.
- **Selection row:** recipe identity, per-recipe servings stepper, marginal/total contribution, and remove action with long-name and pending-state behavior.
- **Plan tray:** persistent summary plus responsive aside/bar/modal variants sharing one DOM/state contract and one accessible name.
- **Async action/status:** idle/loading/success/error model, repeat prevention, live announcement, stable previous content, recovery/undo where destructive.
- **Panel/list row:** one card radius/padding system and a four-column shopping-row primitive with long-content behavior.

### Responsive rules

- Wide header: brand / three-step nav / contextual tray summary. Compact header: content-driven two-row layout with three equal step links—never an accidental CSS-grid auto row.
- Pantry: tabular editor at larger widths; labeled item cards below about 600px; no core horizontal scroller.
- Chooser: catalog plus sticky tray at wide widths; catalog plus summary bar/sheet at compact widths; exactly one dominant scroll region.
- Result: two columns only while each panel retains a comfortable text measure; switch to one column around 900px, independent of the recipe-grid breakpoint.
- Overlays: top-layer/portal positioning, viewport padding, up/down placement, and a maximum height based on available space.
- Long content: `minmax(0,1fr)`, wrapping for names/reasons, tabular nonshrinking prices, and no action displacement.

## 9. Verification matrix

The build gate records current project verification. Rendered viewport and assistive-technology checks remain requirements for the implementation pass and were not completed in this audit.

| Route/surface | Viewports | States/input | Expected outcome |
|---|---|---|---|
| Build gate | Current source | `npm run check`, `npm run build`, `npm test` | Check and build succeed; all 72 tests remain green; signed dinner deltas and accessible names retain their current semantics |
| Architecture | 320, 375, 768, 1024, 1440 | Pantry → Choose meals → Review/order; forward/back/edit paths | Three route boundaries match the three user decisions; no up-front meal-count gate; chooser and review retain exact selections/servings; browser back and deep links are predictable |
| Global header | 320, 375, 768, 1024, 1440; 200% zoom | All three active routes; keyboard tab | No page overflow/overlap; Pantry, Choose meals, and Review remain reachable; current step is announced; contextual tray summary is labeled; 44px targets; sticky header does not obscure content |
| Landing | 320, 375, 768, 1440; reduced motion | Default, keyboard CTA, slow image | Copy and CTA remain above the fold where reasonable; image crop preserves subject; no layout shift/overflow; focus visible; hero text passes contrast |
| Pantry picker | All target widths; 200% zoom | First/middle/last row; empty and 8 options; keyboard and pointer | Popover remains inside viewport and outside clipping; full combobox keyboard behavior; focus returns; no nested two-axis scrolling |
| Pantry rows | 320, 375, 768, 1024 | Seeded, long names, empty pantry, add/remove/clear, restored note | Mobile cards require no horizontal scroll; labels persist; controls and delete are aligned/44px; empty and destructive states are clear/recoverable |
| Legacy `/meals` transition | All target widths | Direct/deep link with and without existing state | Redirects to Choose meals without a blank/intermediate screen or state loss; route is absent from the three-step header |
| Chooser cards | 320, 375, 768, 1024, 1440 | Search, every filter, no result, selected, add/remove/zero impact, long content | Search focus is visible; filters announce pressed state; no hidden selection cap; one selection equals one meal; cards retain appetite hierarchy; signed impact and selected state are understandable without color |
| Per-meal servings | 320, 375, 768, 1440 | Default, min/max, mixed servings across recipes, keyboard/screen reader | Each selected recipe has an independently named 44px stepper; changes preserve focus, update sourcing, and are announced without moving catalog cards |
| Selected/order tray | 320, 375, 768, 1024, 1440; 200% zoom | Empty, 1/3/10 selections, long names, open/closed mobile sheet, remove, pending/error | Count, estimated total, selections, servings, and Review CTA remain reachable; desktop aside does not create a second confusing scroll; mobile bar does not obscure content; modal focus traps/restores correctly |
| Live grocery impact | All target widths | Rapid add/remove/servings changes, zero cost, shared ingredients, slow/failing recompute | Previous values remain visible while busy; settled card delta and tray total agree with planner; `$0` is neutral; one debounced live announcement avoids speech flooding; failure is recoverable |
| Plan result | 320, 375, 768, 1024, 1440; 200% zoom | Long names/amounts/prices, unresolved pantry, long shopping list | Four shopping-row elements stay aligned; operational text is ≥12px and AA; columns collapse before crowding; no horizontal overflow |
| Result handoff | All target widths | Build loading/failure/success; Edit meals; Edit pantry; browser back | Chooser stays stable during build; review receives exact per-meal servings; editing either input returns with the other state intact; no duplicated or stale global meal count appears |
| Plan claim action | All target widths | Pending, success, failure, double-click, undo | Existing plan stays visible; row busy state and new total are announced; failure restores row with retry; no duplicate requests; choices remain fixed |
| Cart review | 320, 768, 1440 | Loading, simulated/live success, server refusal, network failure | Button prevents repeat; status is live and visually distinct without color alone; failure offers retry; long messages wrap |
| Cross-cutting accessibility | All routes | Tab/Shift+Tab, 200%/400% zoom, forced colors, reduced motion, touch | Logical order, consistent focus, no content loss, 44px targets, AA contrast, motion preference honored |

## 10. Prioritized action list

### P0 — Blocker

- None current. Keep `npm run check`, `npm run build`, and 72/72 tests as a release gate; promote any rendered-confirmed unreachable header route or picker option to P0.

### P1 — High

1. Lock the merged three-part architecture and its product contract: one selected recipe equals one meal, servings live per selection, and leftovers are explicit rather than hidden. **UX/product dependency:** validate semantics/default servings before implementation.
2. Migrate the current global meal/people plus derived dish-target state to selected meal entries and build the persistent chooser tray with live grocery impact. Preserve current four-step consistency until the migration is complete.
3. Rebuild the header as three always-reachable steps with responsive contextual tray summary and no overflow.
4. Replace the pantry picker with an accessible, collision-aware combobox and the mobile pantry table with labeled item cards.
5. Keep chooser/result content stable during recomputation and add pending/success/error/undo feedback. **UX dependency:** confirm copy and undo duration.
6. Correct the shopping-row grid to four explicit columns with long-content behavior.
7. Establish visible focus, pressed-state semantics, accessible type/contrast, 44px targets, and readable result metadata across the new primitives.

### P2 — Medium

1. Collapse the result layout earlier for tablet and model cart failures explicitly. **UX dependency:** validate checkout placement/stickiness in the journey review.
2. Replace rather than port the duplicate/legacy four-step CSS; retain only verified brand tokens and unaffected primitives after visual-regression coverage exists.
3. Add a recoverable destructive pattern for Clear all plus row-specific names/labels, live regions, skip navigation, and clearer empty/loading/error contracts.
4. If product constraints force the repaired four-step fallback, preserve the current `dishTarget`/`perDish` wiring and explain leftovers honestly; do not mix that model with “selected count equals meals.”

### P3 — Polish

1. Normalize card radius, shadow, and spacing tokens while preserving the current brand character.
2. Test hero focal crop and content balance at every target viewport and slow connection.
3. Remove the residual recipe-card hover transform under reduced motion if rendered testing shows a visible jump.
