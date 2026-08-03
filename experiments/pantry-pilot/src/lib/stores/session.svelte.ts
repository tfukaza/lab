import { browser } from '$app/environment';
import {
  commit, createSession, restore, undo as undoChange,
  STORAGE_KEY, type ChangeSet, type Session
} from '$lib/session';
/*
 * Imported from the module directly, NOT from the `$lib/ui` barrel.
 *
 * The barrel re-exports every Svelte component, and the shell imports both it and this store — so
 * going through it made a cycle in which `announce` could be undefined at call time. The store
 * throwing there swallowed the whole build, silently: no plan, no navigation, no visible error.
 * A store depending on a component barrel was wrong layering anyway.
 */
import { announce } from '$lib/ui/feedback.svelte';

/**
 * The live planning session.
 *
 * Replaces src/lib/stores/plan.ts. The old store held four independent writables and invalidated a
 * computed result whenever any of them changed — which worked, but had no notion of "the state the
 * user has decided", so there was nothing for an Undo to restore or for a quote to be bound to.
 *
 * Three things this owns that the pure module cannot:
 *
 *   PERSISTENCE      browser-local only. `Saved in this browser only` is a promise, not a caveat.
 *   THE SINGLE UNDO  one change set, replaced by the next commit. Never a stack.
 *   TAB CONFLICT     another tab writing a newer revision blocks confirmation here rather than
 *                    silently winning or silently losing.
 */

/** Mirrors CartResult from $lib/server/dd, plus the error shape the route can return. */
export type CartView = {
  mode?: string; simulated?: boolean; cartId?: string; itemCount?: number;
  subtotal?: number; lines?: unknown[]; unresolved?: string[]; message?: string; error?: string;
};

const now = () => new Date().toISOString();

const RETURNING_KEY = 'pantry-pilot:same-session';

/**
 * Seeded with two perishables so the app demonstrates what it does on first run. With an
 * all-shelf-stable kitchen the pick grid is correctly, but uninformatively, entirely random.
 * (Carried over from the original pantry store — same reasoning, same rows.)
 */
const SEED = [
  { id: 'p1', canonical: 'brown rice', quantity: 15, unit: 'oz' as const, expiresInDays: 180 },
  { id: 'p2', canonical: 'balsamic vinegar', quantity: 16, unit: 'oz' as const, expiresInDays: 365 },
  { id: 'p3', canonical: 'parsley flake', quantity: 0.25, unit: 'oz' as const, expiresInDays: 180 },
  { id: 'p4', canonical: 'kale', quantity: 16, unit: 'oz' as const, expiresInDays: 2 },
  { id: 'p5', canonical: 'grape tomato', quantity: 10, unit: 'oz' as const, expiresInDays: 3 }
];

function newId(): string {
  // crypto.randomUUID is unavailable in older Safari and in some test environments.
  return globalThis.crypto?.randomUUID?.() ?? `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

class SessionStore {
  session = $state<Session>(createSession(now(), 'pending'));

  /** The one Undo. Replaced by the next commit, cleared when used. Never a stack. */
  lastChange = $state<ChangeSet | null>(null);

  /** Set when a restore failed. Shown as a notice; the session starts fresh alongside it. */
  quarantine = $state<string | null>(null);

  /** Set when another tab has a newer revision. Blocks confirmation until resolved. */
  conflict = $state<boolean>(false);

  /** False until the first read of localStorage completes, so nothing is saved over unread data. */
  hydrated = $state<boolean>(false);

  /** True when storage is unavailable — private mode, quota. Warned about BEFORE relying on it. */
  storageUnavailable = $state<boolean>(false);

  /**
   * True when the pantry came back from a PREVIOUS visit, so the fridge page can ask "still have
   * these?" rather than silently trusting week-old data. A mid-session reload does not count —
   * being greeted as a returning visitor moments after reloading is the "welcome back" the
   * no-modes principle rules out.
   */
  restoredFromLastTime = $state<boolean>(false);

  get revision() {
    return this.session.revision;
  }

  /**
   * Applies a change, records its inverse, and persists.
   *
   * Every mutation in the product goes through here. That is what guarantees the revision actually
   * counts committed decisions, rather than counting whichever mutations someone remembered to
   * route through the store.
   */
  apply(description: string, mutate: (draft: Session) => Session) {
    /*
     * Snapshotted before it leaves this file.
     *
     * `this.session` is a reactive proxy, and `structuredClone` refuses to clone one — it throws
     * DataCloneError. Because that happened inside an async click handler the rejection was
     * swallowed whole: no plan, no navigation, no console error, nothing to see. The snapshot also
     * makes the undo record genuinely detached from live state, which is what it was always meant
     * to be.
     */
    const current = $state.snapshot(this.session) as Session;
    const result = commit(current, description, now(), mutate);
    this.session = result.session;
    this.lastChange = result.change;
    this.persist();
    // Announced once, politely. An applied edit is not a blocking error and must not interrupt.
    announce(description, `commit-${result.session.revision}`);
  }

  /**
   * Restores the previous revision.
   *
   * Deliberately does NOT create a new change set — undoing an undo is a redo, and a single-slot
   * Undo that could flip back and forth would make "the previous version" ambiguous. The notice
   * disappears once used.
   */
  undo() {
    if (!this.lastChange) return;
    const restored = undoChange(this.session, this.lastChange);
    if (!restored) {
      this.lastChange = null;
      return;
    }
    const description = this.lastChange.description;
    this.session = restored;
    this.lastChange = null;
    this.persist();
    announce(`Undone: ${description}`, `undo-${restored.revision}`);
  }

  dismissUndo() {
    this.lastChange = null;
  }

  /**
   * The hero's craving text. Set directly, without a commit: it prefills step 2's search box and
   * is not a decision — an Undo notice reading "Set craving" would be noise, and a revision bump
   * would make it look like one.
   */
  setCraving(text: string) {
    this.session = { ...this.session, craving: text };
    this.persist();
  }

  // ------------------------------------------------------------------------- persistence

  hydrate() {
    if (!browser || this.hydrated) return;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Private mode or blocked storage. Warn BEFORE the user relies on reload, not after.
      this.storageUnavailable = true;
      this.hydrated = true;
      this.session = createSession(now(), newId());
      return;
    }

    const outcome = restore(raw);
    if (outcome.kind === 'restored') {
      this.session = outcome.session;
      // "Still have these?" only when the data is from a PREVIOUS visit, and only when there is
      // pantry data worth re-confirming.
      try {
        const sameSession = sessionStorage.getItem(RETURNING_KEY) === '1';
        this.restoredFromLastTime = !sameSession && this.session.pantry.length > 0;
      } catch { /* private mode — no returning note, which is fine */ }
    } else {
      if (outcome.kind === 'quarantined') this.quarantine = outcome.reason;
      // First run (or quarantine): seed the demo pantry so the pick grid has something to
      // recommend against. The seed is ordinary editable rows, not a mode.
      this.session = { ...createSession(now(), newId()), pantry: SEED };
    }
    try { sessionStorage.setItem(RETURNING_KEY, '1'); } catch { /* private mode */ }
    this.hydrated = true;

    // Another tab committing a newer revision must not silently overwrite this one, and must not
    // be silently overwritten by it. Either way the user gets the choice.
    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      const other = restore(event.newValue);
      if (other.kind === 'restored' && other.session.revision > this.session.revision) {
        this.conflict = true;
        announce('Another tab has a newer version of this plan.', 'tab-conflict', 'assertive');
      }
    });
  }

  private persist() {
    if (!browser) return;
    /*
     * NEVER write before reading.
     *
     * Persisting an un-hydrated store means writing the empty default session over whatever the
     * user actually had — their whole plan, destroyed by a mutation that happened to land before
     * onMount. The old store guarded its save subscription for a milder version of this (it wrote
     * its own seed pantry and read it straight back); the cost here is the entire transaction, so
     * the guard is on the write itself rather than on a subscription.
     */
    if (!this.hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify($state.snapshot(this.session)));
    } catch {
      this.storageUnavailable = true;
    }
  }

  /** Takes the other tab's version wholesale. No merge — a merged plan is nobody's plan. */
  adoptOtherTab() {
    if (!browser) return;
    try {
      const outcome = restore(localStorage.getItem(STORAGE_KEY));
      if (outcome.kind === 'restored') this.session = outcome.session;
    } catch { /* falls through to simply clearing the conflict */ }
    this.conflict = false;
    this.lastChange = null;
  }

  /** Keeps this tab's work under a new identity, so neither version is destroyed. */
  keepAsNewCopy() {
    this.session = { ...this.session, id: newId() };
    this.conflict = false;
    this.persist();
  }

  // ------------------------------------------------------------------------- privacy actions

  /**
   * Three actions with genuinely different meanings, kept separate (P2-4).
   *
   * The audit's finding was that they shared one broad "destructive reset" statement despite
   * differing in reversibility and in what leaves the machine. Undoable and permanent must not look
   * the same.
   */
  clearPantry() {
    this.apply('Cleared your fridge list', (draft) => ({ ...draft, pantry: [] }));
    this.restoredFromLastTime = false;
  }

  startFresh() {
    this.apply('Started a new plan', (draft) => ({
      ...createSession(draft.createdAt, draft.id),
      revision: draft.revision
    }));
  }

  /** Immediate, permanent, and no hidden snapshot. There is deliberately no Undo for this one. */
  forgetThisBrowser() {
    if (browser) {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* already gone */ }
    }
    this.session = createSession(now(), newId());
    this.lastChange = null;
    this.quarantine = null;
    this.conflict = false;
  }
}

export const store = new SessionStore();
