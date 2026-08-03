/**
 * One feedback queue for the whole product.
 *
 * candidate-x-ui-review.md P1-8: "multiple generic live regions can still speak the same
 * transition. The system needs one polite queue for progress/success and one assertive region only
 * for blocking errors, with deduplication and replacement of obsolete messages."
 *
 * So there is exactly one of each, module-scoped, and `LiveStatus.svelte` renders them once in the
 * shell. A component that wants to say something calls `announce()` rather than rendering its own
 * `aria-live` region — which is how a screen reader ends up hearing "quote updated" three times.
 *
 * What must NEVER be announced, per the same finding: keystrokes, countdowns, individual row
 * updates, and intermediate recalculation. Those are the noise that makes users turn live regions
 * off entirely, at which point the important announcements are lost too.
 */

export type Politeness = 'polite' | 'assertive';

type Announcement = {
  message: string;
  /**
   * Identifies WHAT transitioned, not when. Two announcements sharing a key are the same event, so
   * the later one replaces the earlier rather than queueing behind it — a stale "refreshing quote"
   * must not be read out after "quote ready".
   */
  key: string;
};

/** Aggregate progress and success. Read when the user is idle; never interrupts. */
export const politeStatus = $state<Announcement>({ message: '', key: '' });

/**
 * Newly blocking errors ONLY.
 *
 * Assertive output interrupts whatever the user is currently reading, so it is reserved for the
 * case where continuing would waste their time: something is now blocked that was not blocked a
 * moment ago. A warning, a price change, or a completed background task is polite.
 */
export const assertiveStatus = $state<Announcement>({ message: '', key: '' });

export function announce(message: string, key: string, politeness: Politeness = 'polite') {
  const target = politeness === 'assertive' ? assertiveStatus : politeStatus;
  // Deduplicate by transition. Re-announcing an identical message for the same key means the same
  // thing happened twice in a row, which is a repaint, not news.
  if (target.key === key && target.message === message) return;
  target.key = key;
  target.message = message;
}

/** Called when a blocker clears, so an obsolete assertive message cannot be re-read on navigation. */
export function clearAssertive(key: string) {
  if (assertiveStatus.key === key) {
    assertiveStatus.key = '';
    assertiveStatus.message = '';
  }
}
