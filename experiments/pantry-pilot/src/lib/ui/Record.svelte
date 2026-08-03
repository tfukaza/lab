<script lang="ts">
  /**
   * The canonical data structure of this product. A cook, a leftover, a basket line, a quote line.
   *
   * From the global rules in candidate-x-ui-review.md §8: "Tables are an enhancement only where
   * every required column fits. The canonical accessible structure is a labeled record list, so
   * reflow does not reorder or omit fields." This is that record. Nothing here reflows into a
   * different reading order at any width, because there is only one order.
   *
   * The anatomy is fixed so that five kinds of record stay recognisably the same thing:
   *
   *   heading · essential summary · status badge · metadata disclosure · action area
   *
   * `essential` is the part that must be legible BEFORE anything opens — for a cook that is
   * `Feeds 1 · Saves 1 for Dinner 2` plus difficulty, equipment and heat, which is the whole
   * substance of R2-05 and R2-06. Anything that can wait goes in the disclosure.
   */
  import type { Snippet } from 'svelte';

  let {
    /** Anchor target, so an aggregated notice can link straight at this record. */
    id,
    heading,
    /** Heading level. A record inside a section needs to nest correctly, not always be an h3. */
    level = 3,
    /**
     * Marks this record as needing attention. REQUIRES a `status` badge — the badge's glyph and
     * wording are the non-colour cue, and the tinted border and background alone would be a
     * colour-only signal.
     */
    attention = false,
    status,
    essential,
    metadata,
    actions
  }: {
    id: string;
    heading: string;
    level?: 2 | 3 | 4;
    attention?: boolean;
    status?: Snippet;
    essential?: Snippet;
    metadata?: Snippet;
    actions?: Snippet;
  } = $props();
</script>

<article {id} class="record" class:attention aria-labelledby={`${id}-heading`}>
  <div class="head">
    <!--
      svelte-ignore a11y_no_redundant_roles
      The level is data, so the tag has to be chosen at runtime. `role="heading"` with an explicit
      level is the only way to do that without rendering four near-identical branches.
    -->
    <div id={`${id}-heading`} class="heading" role="heading" aria-level={level}>{heading}</div>
    {#if status}<div class="status">{@render status()}</div>{/if}
  </div>

  {#if essential}
    <div class="essential">{@render essential()}</div>
  {/if}

  {#if metadata}
    <div class="metadata">{@render metadata()}</div>
  {/if}

  {#if actions}
    <!--
      One action area, always last, always in the same place. P1-2's failure was the same batch
      action appearing on both an occasion and a batch summary; a fixed action area makes "this
      record owns these actions" visible.
    -->
    <div class="actions">{@render actions()}</div>
  {/if}
</article>

<style>
  .record {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: var(--space-4);
    background: var(--paper);
  }

  /*
   * The whole border takes the tone, at the same weight. No left-edge stripe.
   *
   * The non-colour cue for an attention record is the status Badge the caller passes — which
   * carries a glyph and its own words — not the border. That is why `attention` is documented as
   * requiring a `status` snippet: without one, the state really would be colour-only.
   */
  .attention {
    border-color: var(--warning-border);
    background: var(--warning-bg);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .heading {
    font-size: var(--text-base);
    font-weight: 800;
    line-height: var(--leading-compact);
    /* Long recipe and product names wrap. Truncating essential identity is prohibited. */
    overflow-wrap: anywhere;
  }

  .essential {
    margin-top: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-readable);
    max-width: var(--measure);
  }

  .metadata { margin-top: var(--space-2); }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-3);
  }

  @media (max-width: 480px) {
    /* Full-width stacked actions at narrow widths, rather than three cramped buttons in a row. */
    .actions > :global(*) { flex: 1 1 100%; }
  }
</style>
