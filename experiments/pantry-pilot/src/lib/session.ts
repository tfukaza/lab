import type { PantryItem } from './planner';

/**
 * One planning session, and the revision that makes Undo and persistence trustworthy.
 *
 * Slimmed in the three-step redesign. The v2 session carried a parsed task statement, a scheduled
 * week, pantry claims with per-field confidence, and a commercial-freshness axis — machinery for a
 * transaction the user judged too complicated. What a session IS now is exactly what the three
 * steps need:
 *
 *   pantry        what's in the kitchen (planner shape — the fridge page edits this directly)
 *   selectedIds   the meals picked on /pick
 *   feeds         servings each meal is cooked to make
 *   craving       the hero's "what do you feel like?" text, carried into /pick's search
 *
 * What did NOT get slimmed: the revision model. Every mutation still goes through `commit`, every
 * commit still snapshots its inverse, and a saved session still restores exactly or quarantines.
 * Those are the parts that keep Undo honest, and they cost no UI at all.
 *
 * Everything here is PURE. The runtime store in stores/session.svelte.ts owns mutation and
 * persistence; this file owns what a session is and what a legal change to one looks like, so both
 * can be tested without a browser.
 */

/** Bumped when the persisted shape changes incompatibly. Older data is quarantined, never migrated
 *  silently — a half-understood restore is worse than starting fresh. v2 sessions are version 1. */
export const SCHEMA_VERSION = 2;

/**
 * The five mutually exclusive provider outcomes. Never overlapping, never inferred.
 * Used by quote.ts — the truth boundary survives the simplification untouched.
 */
export type FulfillmentStatus =
  | 'cart_created_no_order'
  | 'checkout_abandoned_no_order'
  | 'order_confirmed'
  | 'order_cancelled_after_confirmation'
  | 'status_unknown';

export type Session = {
  id: string;
  schemaVersion: number;
  /** Increments on every committed change. The identity of "what the user has decided so far". */
  revision: number;
  createdAt: string;
  updatedAt: string;
  /** The kitchen, in the planner's own shape. The fridge page edits these rows directly. */
  pantry: PantryItem[];
  /** Meals picked on /pick. Order is insertion order; nothing downstream depends on it. */
  selectedIds: string[];
  /** Servings each meal is cooked to make. The one portion question in the product. */
  feeds: number;
  /** The hero's craving text. Prefills /pick's search; never parsed, never a constraint. */
  craving: string;
};

export function createSession(now: string, id: string): Session {
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    createdAt: now,
    updatedAt: now,
    pantry: [],
    selectedIds: [],
    feeds: 1,
    craving: ''
  };
}

// ------------------------------------------------------------------------------ change sets

/**
 * A committed change, and how to undo it.
 *
 * The inverse is the WHOLE previous session rather than a diff. A diff-based undo has to be correct
 * for every field it does not mention, and the failure mode when it is not — an Undo that restores
 * the selection but leaves the pantry describing a different one — is exactly the incoherence the
 * revision model exists to prevent. Snapshots are cheap here; correctness is not.
 */
export type ChangeSet = {
  /** The revision this change was made against. */
  baseRevision: number;
  /** Shown in the Undo notice, in the user's terms. */
  description: string;
  /** The session as it was immediately before. */
  previous: Session;
};

export type Committed = {
  session: Session;
  change: ChangeSet;
};

/**
 * Applies a change and produces the new revision plus its inverse.
 *
 * `mutate` must return a NEW session; mutating the argument would corrupt the snapshot that undo
 * depends on, which is a bug that only shows up one action later and is miserable to trace.
 */
export function commit(
  session: Session,
  description: string,
  now: string,
  mutate: (draft: Session) => Session
): Committed {
  const previous = structuredClone(session);
  const next = mutate(session);
  return {
    session: { ...next, revision: session.revision + 1, updatedAt: now },
    change: { baseRevision: session.revision, description, previous }
  };
}

/**
 * Restores the exact previous revision.
 *
 * Returns null when the change does not apply to the current state — which happens if another
 * change landed after it. There is only one Undo, so this should not normally occur, and silently
 * restoring the wrong snapshot would be worse than declining.
 */
export function undo(session: Session, change: ChangeSet): Session | null {
  if (change.baseRevision !== session.revision - 1) return null;
  return change.previous;
}

// ------------------------------------------------------------------------------ persistence

export const STORAGE_KEY = 'pantry-pilot:session:v1';

export type RestoreOutcome =
  | { kind: 'none' }
  | { kind: 'restored'; session: Session }
  /** Present but unreadable or from an incompatible schema. Never partially activated. */
  | { kind: 'quarantined'; reason: string };

/**
 * Reads a persisted session.
 *
 * Corrupt or incompatible data is QUARANTINED rather than repaired: a session half-parsed into a
 * working object is how someone ends up ordering against a plan that partly does not exist. A v2
 * (schemaVersion 1) session lands here too — its shape is gone, and quarantine-with-a-reason beats
 * a guessed migration.
 */
export function restore(raw: string | null): RestoreOutcome {
  if (!raw) return { kind: 'none' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'quarantined', reason: 'The saved plan could not be read.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { kind: 'quarantined', reason: 'The saved plan was not in the expected form.' };
  }
  const session = parsed as Session;
  if (session.schemaVersion !== SCHEMA_VERSION) {
    return {
      kind: 'quarantined',
      reason: `The saved plan is from an older version of Pantry Pilot (${session.schemaVersion ?? 'unknown'}).`
    };
  }
  if (
    typeof session.revision !== 'number' ||
    !Array.isArray(session.pantry) ||
    !Array.isArray(session.selectedIds) ||
    typeof session.feeds !== 'number'
  ) {
    return { kind: 'quarantined', reason: 'The saved plan was incomplete.' };
  }
  return { kind: 'restored', session };
}
