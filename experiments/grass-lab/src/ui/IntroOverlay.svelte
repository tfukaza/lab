<script lang="ts">
  import Wordmark from './Wordmark.svelte';

  let { ondismiss, ready = false }: { ondismiss: () => void; ready?: boolean } = $props();

  let leaving = $state(false);
  let enterButton: HTMLButtonElement | undefined = $state();

  $effect(() => {
    if (ready) enterButton?.focus();
  });

  function enter(): void {
    if (leaving || !ready) return;
    leaving = true;
    // Fixed timer instead of transitionend: prefers-reduced-motion disables the
    // transition, so no event would ever fire. Must exceed the 0.6s fade.
    window.setTimeout(ondismiss, 650);
  }
</script>

<div
  class="intro-overlay"
  class:leaving
  role="dialog"
  aria-modal="true"
  aria-label="Welcome to Touch Grass"
>
  <h1 class="intro-title"><Wordmark text="Touch Grass" /></h1>
  <button
    class="intro-enter primary"
    type="button"
    disabled={!ready}
    aria-busy={!ready}
    bind:this={enterButton}
    onclick={enter}
  >
    {ready ? 'Enter' : 'Loading'}
  </button>
</div>

<style>
  .intro-overlay {
    position: fixed;
    inset: 0;
    z-index: 2000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 32px;
    background: rgb(16 19 15 / 35%);
    -webkit-backdrop-filter: blur(18px);
    backdrop-filter: blur(18px);
    transition:
      opacity 0.6s ease,
      backdrop-filter 0.6s ease,
      -webkit-backdrop-filter 0.6s ease;
  }

  .intro-overlay.leaving {
    pointer-events: none;
    opacity: 0;
    -webkit-backdrop-filter: blur(0px);
    backdrop-filter: blur(0px);
  }

  .intro-title {
    margin: 0;
    color: #f2f9e8;
    font-size: clamp(3.25rem, 9.5vw, 8.5rem);
    text-shadow: 0 2px 24px rgb(0 0 0 / 35%);
  }

  .intro-enter {
    padding: 12px 44px;
    font-family: "Bitcount Single Variable", ui-monospace, monospace;
    font-size: 1.05rem;
    font-weight: 350;
    border-radius: 0;
  }

  .intro-enter:disabled {
    cursor: progress;
    opacity: 0.65;
  }

  @media (prefers-reduced-motion: reduce) {
    .intro-overlay {
      transition: none;
    }
  }
</style>
