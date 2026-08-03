<script lang="ts">
  /**
   * A mode whose prerequisite does not exist yet.
   *
   * candidate-x-ui-review.md P2-2 and P1-1 together: every mode stays operable, and a not-yet-
   * started state uses NEUTRAL INFORMATION STYLING — not error styling. Arriving at Basket before
   * building a week is a perfectly reasonable thing to do; being told it is a problem is what makes
   * free navigation feel like a broken wizard.
   *
   * The contract, from candidate-y.md's prerequisite table: a heading naming what is missing, the
   * context that already exists retained and visible, and EXACTLY ONE emphasized next action —
   * which is a navigation link, because going to another mode is navigation, not a mutation.
   */
  import type { Snippet } from 'svelte';

  let {
    heading,
    href,
    linkLabel,
    children
  }: { heading: string; href: string; linkLabel: string; children?: Snippet } = $props();
</script>

<div class="prerequisite">
  <h2>{heading}</h2>
  {#if children}
    <div class="context">{@render children()}</div>
  {/if}
  <!-- A link, styled with emphasis. Not a button: it changes location and nothing else. -->
  <a class="go" {href}>{linkLabel}</a>
</div>

<style>
  .prerequisite {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-5);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--cream);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
    line-height: var(--leading-compact);
  }

  .context {
    font-size: var(--text-sm);
    line-height: var(--leading-readable);
    color: var(--muted);
    max-width: var(--measure);
  }

  .go {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    padding: 0 var(--space-4);
    border-radius: var(--radius);
    background: var(--forest);
    color: var(--on-forest);
    font-size: var(--text-sm);
    font-weight: 700;
    text-decoration: none;
  }
  .go:hover { background: #10382b; }
</style>
