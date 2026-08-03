# Synthetic persona convergence protocol

## Purpose and boundary

Use independent synthetic personas to stress-test journey and interface proposals, expose incompatible needs, and force explicit product tradeoffs. This process is an expert simulation. It does **not** establish user demand, demographic truth, usability rates, or market validation.

Profiles are constraint-based. Demographics appear only when they materially affect household size, budget, device context, accessibility, cuisine, privacy, or fulfillment behavior; identity is never used as a shortcut for preference.

## Participants

- Independent persona evaluators using `.agents/roles/synthetic-user-evaluator.md`.
- A UX/product design owner using `$review-product-ux`.
- A UI reviewer using `$review-ui-design` for responsive, interaction, and accessibility consequences.
- A coordinator that enforces blinding, artifact boundaries, and convergence rules.

The profile suite and its deliberate conflicts are recorded in [persona-matrix.md](persona-matrix.md). Each profile defines two separate things: an interaction temperament and a concrete household/task situation. This keeps “speed-first,” “complexity-sensitive,” and “detail-driven” from becoming demographic stereotypes. The solo weekly speed planner is the primary launch persona; other profiles are guardrails rather than equal-weight votes.

## Artifact map

- `round-1/`: independent evaluations of the current product.
- `conflict-map.md`: cross-profile needs that align or genuinely conflict.
- `target-design.md`: the design owner's neutral candidate specification.
- `decision-log.md`: disposition and rationale for every Round 1 P0/P1.
- `round-2/`: fresh, blinded evaluations of the neutral candidate.
- `assessment.md`: score comparison, regressions, unresolved conflicts, and convergence verdict.

## Round structure

### Round 0 — independent architecture generation

Generate candidate architectures from the durable product goal before inspecting current plans or prior recommendations. Record idea provenance and falsification tests. This prevents the current implementation or stakeholder proposal from becoming the only frame.

### Round 1 — current-experience stress test

Each persona receives only its profile, the evaluator role, the current product, and the same task framing. Evaluators cannot read each other’s work or existing UX conclusions. Each writes a separate report under `round-1/`.

### Design-owner response

The UX/product agent reads all independent reports and creates:

- A conflict map.
- A shared target-design proposal.
- A decision log with one row per P0/P1: `accept`, `modify`, `reject`, or `needs evidence`.
- Rationale tied to the durable goal and evidence.
- Explicit costs imposed on other personas.
- Open hypotheses and tests.

The design owner does not seek unanimity and cannot erase minority blockers by averaging scores.

When a primary launch persona is declared, it determines the default workflow and resolves preference-level conflicts. The design owner must still classify every other P0/P1 as either:

- **Universal:** can affect the primary user or basic product integrity and must be addressed.
- **Segment-specific safety/accessibility:** must have a safe scoped behavior or an explicit unsupported-state boundary.
- **Segment capability:** may be deferred without adding complexity to the primary path.

### Round 2 — blinded candidate validation

Each persona receives only its original profile and the revised target design under a neutral candidate label. It does not receive the design rationale, other feedback, or decision log. Evaluators repeat the same task and scorecard under `round-2/`, calling out regressions as well as improvements.

### Convergence assessment

A launch candidate with an explicit primary persona is provisionally converged only when:

- The primary persona has no unresolved P0 or P1 in the core task.
- The primary persona scores task completion, time/effort, meal/serving control, price trust, revision, and DoorDash confidence at least 4/5.
- No universal trust, accessibility, safety, data-loss, or fulfillment P0 remains.
- Every guardrail P0/P1 has an accepted mitigation, an explicit segment-specific boundary, a documented deferral, or a named real-user test.
- A new round introduces no new shared P1 and changes fewer than 10% of target-design decisions.
- The result is stable for two consecutive assessment rounds.

Run at most three design rounds. If convergence fails, preserve the conflict, segment the experience where justified, or escalate to real-user research. Never manufacture a singular design by deleting inconvenient personas.

## Bias controls

- Fresh agent context for each evaluator.
- No cross-persona reading before submission.
- Neutral candidate labels and no author/rationale disclosure.
- Fixed task, scorecard, and severity definitions across rounds.
- Required rejection arguments and falsification tests.
- Provenance labels for stakeholder, pre-inspection, source-derived, and persona-derived ideas.
- Same-model convergence is treated as correlated expert opinion, not independent population evidence.

## Required real-user follow-up

Before implementing a high-cost structural migration, test the leading candidates with representative people from the key behavioral segments. Compare completion, time to first meal, serving comprehension, delivered-price comprehension, pantry-entry effort, revision success, and confidence in the DoorDash basket. Synthetic findings should shape the research questions, not substitute for the study.
