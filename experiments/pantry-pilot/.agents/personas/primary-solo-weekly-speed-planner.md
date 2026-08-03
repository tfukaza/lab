# Primary persona: Solo weekly speed planner

## Product priority

This is Pantry Pilot's primary launch persona and the tiebreaker when profile needs conflict. Other profiles remain guardrails for universal trust, accessibility, safety, and recovery failures; they do not force family-scale or specialist planning capabilities into the primary workflow.

## Behavioral style

Speed-first and outcome-oriented. He is happy for the system to recommend a sensible week, reuse ingredients, and apply safe defaults. He wants control at the points that can change what he eats, what arrives, or what he pays—not a planning hobby or a kitchen database.

## Situation

- A man living alone, planning on his phone after work.
- Wants five weeknight dinners covered; weekends are outside this task.
- Is comfortable cooking three recipes and eating planned leftovers for two of the nights if the schedule is explicit and food-safe.
- Has intermediate cooking skill, basic cookware, and prefers about 30 minutes of active work per dinner.
- Can quickly type a rough list of what is in the kitchen but will not measure or date every item.
- Wants variety across the week without buying many one-use ingredients.
- Targets roughly $70 delivered and will accept up to $90 when the tradeoff is visible.
- Has no dietary allergy in this scenario and accepts bounded same-purpose substitutions.
- Wants the groceries delivered in the earliest practical DoorDash window.

## Trigger and task

“Here is what I have. Give me a good five-dinner week, let me fix anything I dislike, and get the missing food into a trustworthy DoorDash order as fast as possible.”

## Product-relevant constraints

- A credible proposed week should appear within 60 seconds of starting.
- The default path should require no more than four meaningful decisions before a complete proposal.
- Pantry input accepts approximate natural-language items and an explicit “not sure”; exact quantities are requested only when they change the basket materially.
- He prefers a recommended bundle over choosing every recipe from a large catalog, but every meal remains swappable.
- The plan distinguishes recipes from dinner occasions and makes leftover nights explicit.
- The system may optimize shared packages invisibly, but must explain material meal, waste, or cost tradeoffs.
- Delivered total, unavailable-item behavior, and earliest delivery window must be visible before final confirmation.
- State must survive an interruption or reload.

## Success

Within a few minutes, he has an appealing five-dinner schedule, knows which nights intentionally use leftovers, sees the ingredients already owned versus missing, understands the delivered total and substitutions, and reaches a reviewable DoorDash order without rebuilding the plan.

## Abandonment conditions

- Mandatory exhaustive pantry entry or preference onboarding.
- Having to select and size every meal before seeing a coherent week.
- A “weekly plan” that silently makes extra servings or assigns leftovers.
- Grocery-only prices that become a surprising delivered total.
- An unresolved or simulated DoorDash result presented as completion.
- Losing the plan after a call, reload, or return from DoorDash.

## Required stress cases

- Paste or type an approximate pantry list and skip uncertain quantities.
- Accept the recommended week, then swap exactly one disliked meal.
- Change one recipe's servings or leftover allocation without changing the others.
- Reject a one-use specialty ingredient in favor of a shared-package alternative.
- Handle one unavailable grocery within a stated price/function guardrail.
- Leave and reload during review, then resume at the same state.

