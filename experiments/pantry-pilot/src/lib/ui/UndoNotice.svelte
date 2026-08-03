<script lang="ts">
  /**
   * The single Undo. Not a toast.
   *
   * candidate-x-ui-review.md P1-8: "a keyboard-reachable Undo notice needs a duration and
   * persistence contract. A short auto-expiring toast would fail keyboard and screen-reader users."
   *
   * That failure is worth spelling out, because auto-dismissing toasts are the default everywhere.
   * A sighted mouse user sees the toast and clicks it within four seconds. A screen-reader user
   * hears the announcement, presses Tab to reach the control — and it is gone, because tabbing
   * through the page took longer than the timer. The action was never really offered to them.
   *
   * So this has no timer at all. It persists until the next committed change replaces it or the
   * user dismisses it, and there is exactly ONE instance, which relocates rather than duplicating.
   */
  import Button from './Button.svelte';

  let {
    /** What was just applied, in the user's terms. `Swapped Dinner 3 to Ful Medames`. */
    description = $bindable<string | null>(null),
    onundo,
    ondismiss
  }: {
    description?: string | null;
    onundo?: () => void;
    ondismiss?: () => void;
  } = $props();
</script>

{#if description}
  <!--
    role="status" rather than "alert": an applied change is not a blocking error, and interrupting
    the user to tell them their own edit worked is the live-region chatter P1-8 rules out.
  -->
  <div class="undo" role="status">
    <p>{description}</p>
    <!-- Grouped so the pair wraps as a unit; loose, they split across two rows at 320px. -->
    <div class="actions">
      <Button variant="secondary" onclick={() => onundo?.()}>Undo</Button>
      <Button variant="tertiary" icon label="Dismiss" onclick={() => ondismiss?.()}>✕</Button>
    </div>
  </div>
{/if}

<style>
  .undo {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-3);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--line-control);
    border-radius: var(--radius);
    background: var(--cream);
  }

  p {
    flex: 1;
    min-width: 12ch;
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
    line-height: var(--leading-compact);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }
</style>
