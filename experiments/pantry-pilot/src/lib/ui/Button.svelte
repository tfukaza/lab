<script lang="ts">
  /**
   * An action. Submits, mutates, applies, retries, confirms, cancels, or queries status.
   *
   * It NEVER navigates. candidate-x-ui-review.md P1-6 requires "links navigate and buttons
   * mutate/submit", and this component enforces half of that by construction: it renders `<button>`
   * and has no `href`. Navigation uses `<a>`, so browser Back, middle-click, and "open in new tab"
   * keep working — which is what made the four-mode shell recoverable in the first place.
   *
   * Rules this holds to:
   *
   *   - at most ONE primary per active surface (a lint-able convention, not enforceable here);
   *   - `danger` is for broad irreversible deletion only, and Cancel is never danger;
   *   - a loading label reserves its own width so the button does not resize mid-action;
   *   - every variant meets 44x44 regardless of visual density, including `icon`;
   *   - disabled state is never colour-only — it carries reduced opacity AND `aria-disabled`
   *     semantics, and a reason may be shown beside the control.
   */
  import type { Snippet } from 'svelte';

  type Variant = 'primary' | 'secondary' | 'tertiary' | 'danger';

  let {
    variant = 'secondary',
    type = 'button',
    disabled = false,
    busy = false,
    /** Shown in place of the label while busy. Width is reserved so nothing reflows. */
    busyLabel = null,
    /** Required when the button has no visible text. */
    label = null,
    /** Square control sized to the target minimum. For icon-only actions. */
    icon = false,
    onclick,
    children,
    ...rest
  }: {
    variant?: Variant;
    type?: 'button' | 'submit';
    disabled?: boolean;
    busy?: boolean;
    busyLabel?: string | null;
    label?: string | null;
    icon?: boolean;
    onclick?: (event: MouseEvent) => void;
    children?: Snippet;
    [key: string]: unknown;
  } = $props();
</script>

<button
  {type}
  class="btn-ui {variant}"
  class:icon
  class:busy
  disabled={disabled || busy}
  aria-busy={busy ? 'true' : undefined}
  aria-label={label ?? undefined}
  {onclick}
  {...rest}
>
  {#if busy && busyLabel}
    <!--
      Both labels occupy the grid cell, so the widest one sets the width and the button does not
      jump when it starts working. The idle label stays in the DOM but is hidden from assistive
      technology, which would otherwise read both.
    -->
    <span class="swap">
      <span class="ghost" aria-hidden="true">{@render children?.()}</span>
      <span class="live">{busyLabel}</span>
    </span>
  {:else}
    {@render children?.()}
  {/if}
</button>

<style>
  .btn-ui {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    /*
     * The old .btn was 40px tall and .btn-ghost / .btn-icon were 34px — all under the 44px
     * requirement. Height is the visual size; min-height and min-width guarantee the hit area even
     * when a variant looks smaller.
     */
    min-height: var(--target);
    min-width: var(--target);
    padding: 0 var(--space-4);
    border: 1px solid transparent;
    border-radius: var(--radius);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 700;
    line-height: var(--leading-tight);
    text-align: center;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, opacity 0.12s;
  }

  .primary {
    background: var(--forest);
    color: var(--on-forest);
  }
  .primary:hover:not(:disabled) { background: #10382b; }

  .secondary {
    background: transparent;
    color: var(--ink);
    border-color: var(--line-control);
  }
  .secondary:hover:not(:disabled) { background: var(--cream); }

  /* Lowest emphasis, still a real control with a real hit area. */
  .tertiary {
    background: transparent;
    color: var(--ink);
    border-color: transparent;
    font-weight: 600;
  }
  .tertiary:hover:not(:disabled) { background: var(--cream); }

  .danger {
    background: transparent;
    color: var(--danger-fg);
    border-color: var(--danger-border);
  }
  .danger:hover:not(:disabled) { background: var(--danger-bg); }

  .icon {
    width: var(--target);
    padding: 0;
  }

  .btn-ui:disabled {
    /* Opacity alone would be a colour-only signal. `disabled` is also exposed programmatically, and
       a material reason belongs next to the control rather than in a tooltip. */
    opacity: 0.45;
    cursor: not-allowed;
  }

  .swap { display: grid; }
  .swap > * { grid-area: 1 / 1; }
  .ghost { visibility: hidden; }

  @media (prefers-reduced-motion: reduce) {
    .btn-ui { transition: none; }
  }
</style>
