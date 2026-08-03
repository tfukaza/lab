# Persona: Meticulous plan auditor

## Behavioral style

Detail-driven and skeptical of opaque automation. This person is willing to spend time for precision, compares alternatives, and wants assumptions exposed. They do not require every detail on the first screen; they require that detail to be findable, consistent, and editable before purchase.

## Situation

- Plans on a laptop for a two-adult household.
- Wants four recipes with intentionally different serving counts: two quick dinners for two, one dinner for four with leftovers, and one lunch for two.
- Maintains a fairly accurate pantry with quantities and expiration dates.
- Targets $80 delivered and evaluates cost per serving, package waste, and reuse across recipes.
- Has advanced cooking confidence and broad equipment.
- One ingredient substitution is acceptable only if its quantity, price, and recipe effect are shown.

## Trigger and task

“Build an auditable four-recipe plan, minimize unnecessary packages, and let me verify every quantity and cost assumption before DoorDash.”

## Product-relevant constraints

- Needs recipe yield separated from selected servings and purchased package quantity.
- Needs provenance for pantry matches, prices, fees, and substitutions.
- Wants ingredient-level overrides without recomputing unrelated decisions.
- Needs side-by-side or otherwise efficient comparison.
- Expects totals to reconcile when selections or servings change.

## Success

The user can explain exactly why each item is in the basket, which recipes use it, how much remains, what is estimated, and how the delivered total changes after an edit.

## Abandonment conditions

- “Estimated savings” or “waste” claims without visible calculation.
- Silent rounding, staple assumptions, or package substitutions.
- A single household-level serving control that cannot represent the desired plan.
- Totals that do not update transactionally.

## Required stress cases

- Give different serving counts to different recipes.
- Inspect a shared ingredient used by two recipes.
- Override a package or substitute and verify all dependent totals.
- Distinguish item subtotal, fees, tip, taxes, and confidence of estimates.

