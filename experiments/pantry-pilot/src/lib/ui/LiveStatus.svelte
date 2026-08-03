<script lang="ts">
  /**
   * The two live regions. Rendered ONCE, in the shell, and nowhere else.
   *
   * Both are always present in the DOM rather than being conditionally rendered. A live region
   * inserted at the same moment its content appears is frequently missed entirely by screen
   * readers, because there was no region to observe when the mutation happened.
   *
   * `aria-atomic` is on so a changed message is read whole. Without it, a reader can announce only
   * the diff, which turns "Estimated within maximum" into "within" when only one word changed.
   */
  import { politeStatus, assertiveStatus } from './feedback.svelte';
</script>

<div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{politeStatus.message}</div>
<div class="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{assertiveStatus.message}</div>

<style>
  /* Visually hidden, never display:none — a hidden region is not observed and never speaks. */
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>
