<script lang="ts">
  /**
   * Show and hide content in place. The surface for short read-only facts.
   *
   * The surface taxonomy from candidate-x-ui-review.md P1-3 assigns work to exactly one kind of
   * surface, and this is the smallest: task parsing, variety and storage status, per-cook
   * contributions, fee metadata, and the cost audit. Anything longer — a full recipe — becomes a
   * routable subview; anything editable becomes a task sheet. Putting a multi-field edit in here
   * would be the "long-form content in a popover" the audit prohibits.
   *
   * Built on native `<details>` so it keeps browser find-in-page, works with no JavaScript, and
   * gets `aria-expanded` for free. The one thing added is that opening it does NOT change any
   * acceptance state — P1-5 is explicit that expanding a basket line must never count as reviewing
   * it.
   */
  import type { Snippet } from 'svelte';

  let {
    summary,
    open = $bindable(false),
    /** Rendered beside the summary text — a count, a status, a total. */
    aside = null,
    children
  }: { summary: string; open?: boolean; aside?: Snippet | null; children?: Snippet } = $props();
</script>

<details class="disclosure" bind:open>
  <summary>
    <span class="chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
    <span class="label">{summary}</span>
    {#if aside}<span class="aside">{@render aside()}</span>{/if}
  </summary>
  <div class="body">
    {@render children?.()}
  </div>
</details>

<style>
  .disclosure {
    border-top: 1px solid var(--line);
  }

  summary {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    /*
     * The chevron used to be the whole target in products like this and was routinely ~16px. P1-6
     * requires 44px of ANY interactive control, disclosure chevrons named explicitly.
     */
    min-height: var(--target);
    padding: var(--space-2) 0;
    cursor: pointer;
    font-size: var(--text-sm);
    font-weight: 700;
    /* Removes the default triangle; the chevron span replaces it so it can be sized and aligned. */
    list-style: none;
  }
  summary::-webkit-details-marker { display: none; }

  .chevron {
    display: inline-flex;
    justify-content: center;
    min-width: 1em;
    color: var(--muted);
  }

  .label { flex: 1; }

  .aside {
    color: var(--muted);
    font-weight: 600;
    font-size: var(--text-xs);
  }

  .body {
    padding: 0 0 var(--space-3) calc(1em + var(--space-2));
    font-size: var(--text-sm);
    line-height: var(--leading-readable);
    max-width: var(--measure);
  }
</style>
