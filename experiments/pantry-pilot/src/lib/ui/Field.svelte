<script lang="ts">
  /**
   * One field anatomy for every input in the product.
   *
   *   label · optional marker · help · control · unit · inline error · error-summary anchor
   *
   * P1-6 named the absence of this: text, number, address and search fields each grew their own
   * label placement, their own error treatment, and their own idea of whether a unit belonged
   * inside or outside the control.
   *
   * Two details are load-bearing rather than cosmetic. The label is a real `<label>` tied by `for`,
   * so tapping it focuses the control and a screen reader reads them together. And help text and
   * errors are wired through `aria-describedby`, so they are announced with the field instead of
   * being visual-only text a keyboard user never encounters.
   */
  import type { Snippet } from 'svelte';

  let {
    id,
    label,
    /** Marked explicitly rather than marking required fields — most fields here are optional. */
    optional = false,
    help = null,
    /** Non-null puts the field in an invalid state and links the message to it. */
    error = null,
    /** A unit shown beside the control: `oz`, `min`, `$`. Never a placeholder. */
    unit = null,
    children
  }: {
    id: string;
    label: string;
    optional?: boolean;
    help?: string | null;
    error?: string | null;
    unit?: string | null;
    children?: Snippet;
  } = $props();

  /**
   * Call sites put these on their control's `aria-describedby`, in this order, so help is read
   * before the error rather than after it.
   */
  const helpId = $derived(help ? `${id}-help` : null);
  const errorId = $derived(error ? `${id}-error` : null);
</script>

<div class="field" class:invalid={Boolean(error)}>
  <label for={id}>
    {label}
    {#if optional}<span class="optional">(optional)</span>{/if}
  </label>

  {#if help}
    <p class="help" id={helpId}>{help}</p>
  {/if}

  <div class="control">
    {@render children?.()}
    {#if unit}<span class="unit" aria-hidden="true">{unit}</span>{/if}
  </div>

  {#if error}
    <!--
      In flow, beneath the control, and never a tooltip. P1-3 prohibits tooltip-only error, status
      or price information — it is unreachable by touch and by keyboard.
    -->
    <p class="error" id={errorId}>{error}</p>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-width: var(--measure);
  }

  label {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .optional {
    color: var(--muted);
    font-weight: 500;
    font-size: var(--text-xs);
  }

  .help {
    margin: 0;
    color: var(--muted);
    font-size: var(--text-xs);
    line-height: var(--leading-readable);
  }

  .control {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  /*
   * Applied to whatever control the caller passes, so a bare <input>, <select> or <textarea> picks
   * up the shared anatomy without every call site restating it.
   */
  .control :global(input),
  .control :global(select),
  .control :global(textarea) {
    flex: 1;
    min-height: var(--target);
    padding: 0 var(--space-3);
    /* The border IS the control boundary, so it needs the 3:1 token, not the decorative hairline. */
    border: 1px solid var(--line-control);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    font-size: var(--text-base);
  }

  .control :global(textarea) {
    padding: var(--space-3);
    line-height: var(--leading-readable);
    resize: vertical;
  }

  .invalid .control :global(input),
  .invalid .control :global(select),
  .invalid .control :global(textarea) {
    /* Thicker AND recoloured. Width alone survives greyscale; colour alone does not. */
    border-width: 2px;
    border-color: var(--danger-border);
  }

  .unit {
    color: var(--muted);
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .error {
    margin: 0;
    color: var(--danger-fg);
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: var(--leading-readable);
  }
</style>
