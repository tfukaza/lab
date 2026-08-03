import { describe, expect, it } from 'vitest';
import { commit, undo, restore, createSession, SCHEMA_VERSION, type Session } from './session';

/**
 * Revision integrity and restore behaviour.
 *
 * These survived the three-step simplification untouched in spirit: the session got smaller, but
 * every mutation still commits with an inverse, and a saved session still restores exactly or
 * quarantines. This is what keeps the single Undo honest at zero UI cost.
 */

describe('revision integrity', () => {
  const base = (): Session => createSession('2026-08-02T10:00:00.000Z', 'test');

  it('increments the revision on every committed change', () => {
    const { session } = commit(base(), 'Picked a meal', '2026-08-02T10:01:00.000Z', (draft) => ({
      ...draft,
      selectedIds: ['med-bowl']
    }));
    expect(session.revision).toBe(1);
  });

  it('restores the exact previous revision, not a diff of it', () => {
    const start = base();
    const { session, change } = commit(start, 'Picked a meal', '2026-08-02T10:01:00.000Z', (draft) => ({
      ...draft,
      selectedIds: ['med-bowl'],
      feeds: 2
    }));
    const back = undo(session, change);
    expect(back).toEqual(start);
  });

  it('declines to undo a change that no longer applies', () => {
    const start = base();
    const first = commit(start, 'One', '2026-08-02T10:01:00.000Z', (draft) => ({ ...draft, feeds: 2 }));
    const second = commit(first.session, 'Two', '2026-08-02T10:02:00.000Z', (draft) => ({ ...draft, feeds: 3 }));
    // Restoring the older snapshot here would silently discard the newer change.
    expect(undo(second.session, first.change)).toBeNull();
  });

  it('keeps the undo snapshot detached from later mutation', () => {
    const start = base();
    const { session, change } = commit(start, 'One', '2026-08-02T10:01:00.000Z', (draft) => ({
      ...draft,
      selectedIds: ['a']
    }));
    // A buggy caller mutating the committed session must not reach into the snapshot.
    session.selectedIds.push('b');
    expect(change.previous.selectedIds).toEqual([]);
  });
});

describe('restoring a saved session', () => {
  it('round-trips a current session exactly', () => {
    const saved: Session = {
      ...createSession('2026-08-02T10:00:00.000Z', 'test'),
      selectedIds: ['med-bowl', 'kale-caesar'],
      feeds: 2,
      craving: 'tacos'
    };
    const outcome = restore(JSON.stringify(saved));
    expect(outcome.kind).toBe('restored');
    if (outcome.kind === 'restored') expect(outcome.session).toEqual(saved);
  });

  it('quarantines an incompatible schema rather than half-loading it', () => {
    // A v2 four-mode session (schemaVersion 1) lands here: its shape is gone, and a quarantine
    // with a reason beats a guessed migration.
    const old = { ...createSession('2026-08-02T10:00:00.000Z', 'test'), schemaVersion: SCHEMA_VERSION - 1 };
    const outcome = restore(JSON.stringify(old));
    expect(outcome.kind).toBe('quarantined');
  });

  it('quarantines unreadable or incomplete data', () => {
    expect(restore('{not json').kind).toBe('quarantined');
    expect(restore(`{"schemaVersion":${SCHEMA_VERSION}}`).kind).toBe('quarantined');
  });

  it('treats no saved session as no session, not as an error', () => {
    expect(restore(null).kind).toBe('none');
  });
});
