<script lang="ts">
  import Wordmark from './Wordmark.svelte';

  let {
    ontour,
    onrevealed,
    ready = false,
  }: {
    ontour: () => Promise<string | null>;
    onrevealed: () => void;
    ready?: boolean;
  } = $props();

  let leaving = $state(false);
  let starting = $state(false);
  let startError = $state('');
  let tourButton: HTMLButtonElement | undefined = $state();

  $effect(() => {
    if (ready) tourButton?.focus();
  });

  async function chooseTour(): Promise<void> {
    if (leaving || starting || !ready) return;
    starting = true;
    startError = '';
    const error = await ontour();
    if (error) {
      starting = false;
      startError = error;
      tourButton?.focus();
      return;
    }
    leaving = true;
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : 650;
    window.setTimeout(onrevealed, delay);
  }
</script>

<div class="intro-shell" class:leaving>
  <div
    class="loading-screen"
    class:ready
    role="status"
    aria-label="Loading"
    aria-hidden={ready}
  >
    <span class="loading-label" aria-hidden="true">Loading<span class="loading-dots">...</span></span>
  </div>

  <div
    class="intro-overlay"
    class:ready
    role="dialog"
    aria-modal="true"
    aria-label="Welcome to painterly shader"
    aria-hidden={!ready}
  >
    <h1 class="intro-title"><Wordmark text="painterly shader" /></h1>
    <button
      class="intro-tour"
      type="button"
      data-start-tour
      disabled={!ready || starting}
      aria-busy={starting}
      bind:this={tourButton}
      onclick={chooseTour}
    >
      Take a Tour
    </button>
    {#if startError}
      <p class="intro-error" role="alert">{startError}</p>
    {/if}
  </div>
</div>

<style>
  .intro-shell,
  .loading-screen,
  .intro-overlay {
    position: fixed;
    inset: 0;
    z-index: 2000;
  }

  .intro-shell {
    overflow: hidden;
    color: #eceeeb;
    background: #101110;
    transition: opacity 0.6s ease;
  }

  .intro-shell.leaving {
    pointer-events: none;
    opacity: 0;
  }

  .loading-screen,
  .intro-overlay {
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: "Bitcount Single Variable", ui-monospace, monospace;
  }

  .loading-screen {
    font-size: 1rem;
    letter-spacing: 0.04em;
    opacity: 1;
    transition: opacity 0.45s ease;
  }

  .loading-screen.ready {
    pointer-events: none;
    opacity: 0;
  }

  .loading-label {
    display: inline-flex;
    align-items: baseline;
  }

  .loading-dots {
    display: inline-block;
    width: 3ch;
    overflow: hidden;
    vertical-align: bottom;
    white-space: nowrap;
    clip-path: inset(0 2ch 0 0);
    animation: loading-dots 1.2s steps(1, end) infinite;
  }

  @keyframes loading-dots {
    0%,
    32% {
      clip-path: inset(0 2ch 0 0);
    }
    33%,
    65% {
      clip-path: inset(0 1ch 0 0);
    }
    66%,
    100% {
      clip-path: inset(0);
    }
  }

  .intro-overlay {
    pointer-events: none;
    flex-direction: column;
    gap: 36px;
    visibility: hidden;
  }

  .intro-overlay.ready {
    pointer-events: auto;
    visibility: visible;
  }

  .intro-title {
    margin: 0;
    color: #f1f2f0;
    font-size: clamp(3.25rem, 9.5vw, 8.5rem);
    opacity: 0;
    transform: translateY(12px);
    transition:
      opacity 0.7s ease 0.25s,
      transform 0.7s ease 0.25s;
  }

  .intro-overlay.ready .intro-title {
    opacity: 1;
    transform: translateY(0);
  }

  .intro-tour {
    padding: 12px 44px;
    color: #eceeeb;
    background: #1a1b1a;
    border: 1px solid #777a76;
    font-family: "Bitcount Single Variable", ui-monospace, monospace;
    font-size: 1.05rem;
    font-weight: 350;
    border-radius: 0;
    opacity: 0;
    transform: translateY(10px);
    transition:
      opacity 0.55s ease 0.5s,
      transform 0.55s ease 0.5s,
      color 0.15s ease,
      background 0.15s ease,
      border-color 0.15s ease;
  }

  .intro-overlay.ready .intro-tour {
    opacity: 1;
    transform: translateY(0);
  }

  .intro-tour:hover,
  .intro-tour:focus-visible {
    color: #fff;
    background: #292a29;
    border-color: #c4c6c2;
  }

  .intro-tour:disabled {
    cursor: progress;
  }

  .intro-error {
    position: absolute;
    top: calc(50% + 145px);
    max-width: min(82vw, 520px);
    margin: 0;
    color: #e2b9b9;
    font-size: 0.85rem;
    line-height: 1.4;
    text-align: center;
  }

  @media (max-width: 640px) {
    .intro-overlay {
      gap: 28px;
      padding:
        max(24px, env(safe-area-inset-top))
        max(16px, env(safe-area-inset-right))
        max(24px, env(safe-area-inset-bottom))
        max(16px, env(safe-area-inset-left));
    }

    .intro-title {
      max-width: calc(100vw - 32px);
      font-size: clamp(2rem, 11.5vw, 3rem);
      text-align: center;
    }

    .intro-tour {
      width: min(82vw, 320px);
      min-height: 44px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .intro-shell,
    .loading-screen,
    .intro-title,
    .intro-tour {
      transition: none;
    }

    .loading-dots {
      clip-path: inset(0);
      animation: none;
    }
  }
</style>
