<script lang="ts">
  /**
   * Persistent visible state: a blocker, a warning, a boundary summary, an expected empty state.
   *
   * Distinct from the live regions in LiveStatus.svelte, which are transient and invisible. A
   * notice stays on screen for as long as the condition holds, and it stays in the MAIN FLOW —
   * P1-7 is explicit that a blocking message must not become another sticky layer competing with
   * the shell and the action bar.
   *
   * Notice priority, from P2-3, is: safety and data integrity, then transactional blocker, then
   * warning, then information. Related problems aggregate into ONE notice with anchors to the
   * affected records rather than stacking duplicate banners — hence `anchors`.
   *
   * `focusable` exists for the error-summary case. On invalid submission, focus moves here rather
   * than to the first bad field, so a person hears how many things are wrong before being dropped
   * into one of them.
   */
  import type { Snippet } from 'svelte';

  type Tone = 'info' | 'success' | 'warning' | 'danger';

  let {
    tone = 'info',
    heading,
    /** Records this notice refers to. Rendered as in-page links, not as a sentence. */
    anchors = [],
    /** Makes the notice programmatically focusable, for use as an error summary. */
    focusable = false,
    element = $bindable(null),
    children
  }: {
    tone?: Tone;
    heading: string;
    anchors?: { id: string; label: string }[];
    focusable?: boolean;
    element?: HTMLElement | null;
    children?: Snippet;
  } = $props();

  const MARKS: Record<Tone, string> = { info: 'i', success: '✓', warning: '!', danger: '×' };
</script>

<!--
  svelte-ignore a11y_no_noninteractive_tabindex
  The value is only ever -1, which makes the notice focusable by SCRIPT but keeps it out of the tab
  order — exactly what an error summary needs. The rule cannot narrow the ternary, and adding a
  role to satisfy it would misrepresent a static notice as a widget.
-->
<div
  bind:this={element}
  class="notice {tone}"
  tabindex={focusable ? -1 : undefined}
  role={tone === 'danger' ? 'group' : undefined}
  aria-labelledby={`notice-heading-${heading.replace(/\W+/g, '-')}`}
>
  <p class="heading" id={`notice-heading-${heading.replace(/\W+/g, '-')}`}>
    <span class="mark" aria-hidden="true">{MARKS[tone]}</span>{heading}
  </p>
  {#if children}
    <div class="body">{@render children()}</div>
  {/if}
  {#if anchors.length}
    <!--
      Anchors, not prose. One aggregated notice linking to five affected records beats five banners,
      and a link is how a keyboard user actually gets to the thing that is wrong.
    -->
    <ul class="anchors">
      {#each anchors as anchor (anchor.id)}
        <li><a href={`#${anchor.id}`}>{anchor.label}</a></li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .notice {
    /*
     * Uniform 1px border, deliberately. The accent-stripe-down-the-left-edge callout is a template
     * cliché, and it was never what carried the accessibility requirement here anyway — the glyph
     * in the heading is the non-colour cue, and it works in greyscale and in a screen reader, which
     * a coloured stripe does not.
     */
    border: 1px solid;
    border-radius: var(--radius);
    padding: var(--space-3) var(--space-4);
    max-width: var(--measure);
  }

  .heading {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 800;
    line-height: var(--leading-compact);
  }

  .mark {
    font-weight: 900;
    min-width: 0.75em;
    text-align: center;
  }

  .body {
    margin-top: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-readable);
  }

  .anchors {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    margin: var(--space-3) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  .anchors a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    /*
     * Anchors are real targets, so they get a real hit area even inside dense prose. min-width
     * matters as much as min-height: a short record name like "Kale" is only ~29px wide, which
     * fails the target rule on the axis nobody checks.
     */
    min-height: var(--target);
    min-width: var(--target);
    padding: 0 var(--space-1);
    font-weight: 700;
  }

  .info { color: var(--info-fg); background: var(--info-bg); border-color: var(--info-border); }
  .success { color: var(--success-fg); background: var(--success-bg); border-color: var(--success-border); }
  .warning { color: var(--warning-fg); background: var(--warning-bg); border-color: var(--warning-border); }
  .danger { color: var(--danger-fg); background: var(--danger-bg); border-color: var(--danger-border); }
</style>
