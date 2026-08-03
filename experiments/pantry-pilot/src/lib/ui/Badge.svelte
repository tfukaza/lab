<script lang="ts">
  /**
   * Static status. Never interactive, never focusable.
   *
   * candidate-x-ui-review.md §4 singles this out: the phrase "editable chips/rows" in the earlier
   * spec risked collapsing three different things into one. A badge states a fact, a chip performs
   * a compact selection or removal, and a record holds multi-field data with its own actions. This
   * is only the first of those, and it renders a `<span>` so it cannot accidentally become the
   * second.
   *
   * Every tone pairs colour with an icon glyph AND its own words, because a status conveyed by
   * colour alone is invisible to a screen reader and ambiguous in high-contrast mode.
   */
  import type { Snippet } from 'svelte';

  type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

  let {
    tone = 'neutral',
    /** The non-colour cue. Defaults per tone; pass explicitly to override. */
    mark = null,
    children
  }: { tone?: Tone; mark?: string | null; children?: Snippet } = $props();

  const MARKS: Record<Tone, string> = {
    neutral: '·',
    success: '✓',
    warning: '!',
    danger: '×',
    info: 'i'
  };

  const glyph = $derived(mark ?? MARKS[tone]);
</script>

<span class="badge {tone}">
  <span class="mark" aria-hidden="true">{glyph}</span>{@render children?.()}
</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: 2px var(--space-2);
    border: 1px solid;
    border-radius: var(--radius-sm);
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: var(--leading-compact);
    /* Long status text wraps rather than truncating. Essential words are never hidden. */
    white-space: normal;
  }

  .mark {
    font-weight: 900;
    /* Reserved so badges of different tones align on their text, not their glyph. */
    min-width: 0.75em;
    text-align: center;
  }

  .neutral { color: var(--muted); background: var(--cream); border-color: var(--line-control); }
  .success { color: var(--success-fg); background: var(--success-bg); border-color: var(--success-border); }
  .warning { color: var(--warning-fg); background: var(--warning-bg); border-color: var(--warning-border); }
  .danger { color: var(--danger-fg); background: var(--danger-bg); border-color: var(--danger-border); }
  .info { color: var(--info-fg); background: var(--info-bg); border-color: var(--info-border); }
</style>
