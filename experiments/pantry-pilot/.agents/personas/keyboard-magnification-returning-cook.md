# Persona: Keyboard-and-magnification returning cook

## Behavioral style

Confident with the product goal and patient with meaningful detail, but intolerant of interaction mechanics that create physical or visual effort. This person relies on keyboard navigation and 200% browser zoom. The profile tests accessibility behavior, not assumptions about diagnosis or identity.

## Situation

- Lives with one other adult and plans on a 13-inch laptop at 200% zoom.
- Uses keyboard navigation; precise pointer interaction is tiring.
- Returns weekly and expects pantry and prior choices to remain understandable.
- Wants two dinners, one for two servings and one for four servings with leftovers.
- Has a well-stocked pantry with a few expiring vegetables.
- Budget target is $65 delivered.
- Cooking confidence is intermediate and cuisine choice is flexible.

## Trigger and task

“Use the vegetables that need attention, choose two dinners, revise one serving count, and verify the order without losing focus or content off-screen.”

## Product-relevant constraints

- Every action, menu, disclosure, and dialog must be keyboard reachable with visible focus.
- Reflow at 200% cannot hide controls or require two-dimensional scrolling for the core task.
- Dynamic updates need understandable focus and status behavior.
- Persistent state must distinguish remembered facts from current-session assumptions.
- Dense detail is acceptable when it is structured and navigable.

## Success

The entire task is operable by keyboard at 200% zoom, pantry freshness influences recommendations transparently, serving edits announce and reconcile changes, and no dropdown or summary is clipped.

## Abandonment conditions

- Focus becomes trapped, lost, or visually obscured.
- A table or multi-column layout hides required actions at zoom.
- Status depends only on color or visual position.
- Returning-state assumptions silently contaminate the new plan.

## Required stress cases

- Navigate and select meals without a pointer.
- Open every menu or disclosure near viewport edges at 200% zoom.
- Change servings and locate the resulting basket update.
- Clear or correct remembered pantry information.

