<script lang="ts">
  /**
   * The one surface for every multi-field edit: swap a cook, change one dinner, edit feeds and
   * leftovers, reject an ingredient, set a pantry claim's freshness, choose a package.
   *
   * candidate-x-ui-review.md P1-3 found that these actions were described only as "open" or "show",
   * which permitted a conforming implementation to put a full impact preview in a clipped popover
   * or launch a dialog on top of another dialog. Assigning all of them to one component makes the
   * contract structural:
   *
   *   one heading · one scroll owner · initial focus · Escape and close · dirty-close guard ·
   *   impact preview as the FINAL section · deterministic focus return
   *
   * "Impact preview as the final section" is the rule most often broken by building this as two
   * steps. A second dialog confirming the first is the nested-modal pattern the audit prohibits, so
   * the preview lives at the bottom of this same sheet, immediately above the apply action.
   *
   * At narrow widths and 200% zoom it is full-viewport with one scroll container. A constrained
   * side sheet at 200% zoom leaves so little height that the final action becomes unreachable —
   * which is the specific failure P1-7 describes.
   */
  import type { Snippet } from 'svelte';
  import Button from './Button.svelte';

  let {
    open = $bindable(false),
    heading,
    /** Names what applying does. Never a bare "OK" or "Save". */
    applyLabel,
    applyDisabled = false,
    busy = false,
    /** True while the user has unsaved edits, which arms the discard guard. */
    dirty = false,
    onapply,
    onclose,
    /** The editable body. */
    children,
    /** Rendered last, above the actions. What will change if this is applied. */
    impact
  }: {
    open?: boolean;
    heading: string;
    applyLabel: string;
    applyDisabled?: boolean;
    busy?: boolean;
    dirty?: boolean;
    onapply?: () => void;
    onclose?: () => void;
    children?: Snippet;
    impact?: Snippet;
  } = $props();

  let dialog = $state<HTMLDialogElement | null>(null);
  let confirmingDiscard = $state(false);
  /** Where focus goes when this closes. Captured on open, restored on close, always. */
  let returnFocus: HTMLElement | null = null;

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus = document.activeElement as HTMLElement | null;
      // showModal gives focus containment and top-layer rendering for free — the latter is what
      // stops a sheet being clipped by a scrolling ancestor, which P1-3 requires.
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  });

  /**
   * @param force Skip the discard guard. Only the Discard action passes true — everything else
   *              must go through the guard, including Escape and the backdrop.
   */
  function requestClose(force = false) {
    if (dirty && !force) {
      // The guard is INLINE, in this sheet. A confirmation dialog on top of a dialog is the nested
      // modal the audit prohibits outright.
      //
      // `!force` rather than `!confirmingDiscard`: keying off the guard's own visibility meant the
      // Discard button re-armed the very guard it was dismissing, so the sheet could never be
      // closed once dirty.
      confirmingDiscard = true;
      return;
    }
    confirmingDiscard = false;
    open = false;
    // Closed IMPERATIVELY rather than by letting the $effect react to `open`. Effects flush
    // asynchronously, so the focus call below would run while the dialog was still open — and a
    // modal dialog contains focus, silently discarding it. Focus then stayed on the close button,
    // which is the opposite of a deterministic return.
    dialog?.close();
    onclose?.();
    returnFocus?.focus();
  }
</script>

<dialog
  bind:this={dialog}
  class="sheet"
  aria-labelledby="sheet-heading"
  oncancel={(event) => { event.preventDefault(); requestClose(); }}
  onclose={() => { open = false; }}
>
  <div class="frame">
    <header>
      <h2 id="sheet-heading">{heading}</h2>
      <!--
        Wrapped, not passed by reference. `onclick={requestClose}` hands the MouseEvent to `force`,
        where any event object is truthy — so the close button would have silently skipped the
        unsaved-changes guard.
      -->
      <Button variant="tertiary" icon label="Close" onclick={() => requestClose()}>✕</Button>
    </header>

    <!-- THE scroll owner. Header and footer stay put; only this scrolls. -->
    <div class="body">
      {@render children?.()}

      {#if impact}
        <section class="impact" aria-labelledby="sheet-impact-heading">
          <h3 id="sheet-impact-heading">What this changes</h3>
          {@render impact()}
        </section>
      {/if}
    </div>

    <footer>
      {#if confirmingDiscard}
        <p class="guard" role="alert">Discard your changes?</p>
        <Button variant="tertiary" onclick={() => { confirmingDiscard = false; }}>Keep editing</Button>
        <!-- The one call site allowed to skip the guard. -->
        <Button variant="danger" onclick={() => requestClose(true)}>Discard</Button>
      {:else}
        <!-- Cancel is never danger-styled, however destructive discarding the edit feels. -->
        <Button variant="tertiary" onclick={() => requestClose()}>Cancel</Button>
        <Button variant="primary" disabled={applyDisabled} {busy} busyLabel="Applying…" onclick={() => onapply?.()}>
          {applyLabel}
        </Button>
      {/if}
    </footer>
  </div>
</dialog>

<style>
  .sheet {
    padding: 0;
    border: 0;
    background: transparent;
    max-width: none;
    max-height: none;
  }
  .sheet::backdrop { background: rgb(8 25 17 / 0.45); }

  .frame {
    display: flex;
    flex-direction: column;
    background: var(--paper);
    color: var(--ink);
    border-radius: var(--radius-lg);
    /* Constrained on a roomy screen… */
    width: min(560px, calc(100vw - var(--space-6)));
    max-height: min(80vh, 720px);
    overflow: hidden;
  }

  header,
  footer {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    flex: none;
  }
  header { border-bottom: 1px solid var(--line); }
  footer {
    border-top: 1px solid var(--line);
    justify-content: flex-end;
    /* Clears the home indicator on a phone, so the apply action is never half off-screen. */
    padding-bottom: calc(var(--space-3) + var(--safe-bottom));
  }

  h2 {
    flex: 1;
    margin: 0;
    font-size: var(--text-lg);
    line-height: var(--leading-compact);
  }

  .body {
    /* The single scroll owner. Two scrolling regions in one sheet is the "competing scroll owner"
       failure listed in the audit's falsification criteria. */
    overflow-y: auto;
    padding: var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .impact {
    border-top: 1px solid var(--line);
    padding-top: var(--space-3);
  }
  .impact h3 {
    margin: 0 0 var(--space-2);
    font-size: var(--text-sm);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }

  .guard {
    flex: 1;
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  /*
   * Full-viewport below 640px OR whenever the viewport is short — which is what 200% zoom on a
   * 1280x800 screen looks like. Keyed on available space, never on device type.
   */
  @media (max-width: 640px), (max-height: 600px) {
    .frame {
      width: 100vw;
      max-height: 100vh;
      height: 100dvh;
      border-radius: 0;
    }
    footer { flex-wrap: wrap; }
    footer > :global(button) { flex: 1 1 auto; }
  }
</style>
