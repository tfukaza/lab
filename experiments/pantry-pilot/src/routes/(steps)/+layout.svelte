<script lang="ts">
  /**
   * The three-step shell.
   *
   * One small header — brand, then `1 Fridge · 2 Pick · 3 Order` as plain navigation links. The
   * numbers are signposts, not gates (the original docs/plan.md principle): every step is
   * reachable at any time, nothing is disabled, and Back always works because these are real
   * links with real URLs.
   *
   * The shell also owns the things that must exist exactly once: the two live regions, the single
   * Undo notice, the storage/conflict/quarantine notices, and the TheMealDB attribution footer
   * that /pick's imagery requires.
   */
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { Leaf } from '@lucide/svelte';
  import { LiveStatus, Notice, Button } from '$lib/ui';
  import { store } from '$lib/stores/session.svelte';

  let { children } = $props();

  const STEPS = [
    { n: 1, slug: 'fridge', label: 'Fridge' },
    { n: 2, slug: 'pick', label: 'Pick' },
    { n: 3, slug: 'order', label: 'Order' }
  ] as const;

  const current = $derived(page.url.pathname);

  onMount(() => {
    store.hydrate();
    // A terminal session: `pantry-pilot browse` opened this tab with ?cli=1. The flag lives in
    // sessionStorage so it survives step navigation but never a fresh, human-opened session —
    // which is what keeps the order page's Finish button out of normal use entirely.
    if (page.url.searchParams.get('cli') === '1') {
      try { sessionStorage.setItem('pp:cli', '1'); } catch { /* private mode */ }
    }
  });
</script>

<LiveStatus />

<header class="shell">
  <a class="brand" href="/" aria-label="Pantry Pilot home">
    <span class="mark"><Leaf size={18} /></span>pantry<span class="accent">pilot</span>
  </a>

  <nav aria-label="Steps">
    <ul>
      {#each STEPS as step (step.slug)}
        {@const href = `/${step.slug}`}
        <li>
          <a {href} aria-current={current === href ? 'page' : undefined} class:current={current === href}>
            <span class="n" aria-hidden="true">{step.n}</span>{step.label}
          </a>
        </li>
      {/each}
    </ul>
  </nav>
</header>

<div class="stage">
  {#if store.quarantine}
    <Notice tone="warning" heading="Your last plan could not be restored">
      {store.quarantine} Nothing was partly loaded — this is a fresh start rather than a repaired
      copy of something we could not fully read.
    </Notice>
  {/if}

  {#if store.storageUnavailable}
    <Notice tone="warning" heading="This browser is not saving your work">
      Private browsing or a full storage quota is preventing Pantry Pilot from keeping your list.
      It will be lost if you reload or close this tab.
    </Notice>
  {/if}

  {#if store.conflict}
    <Notice tone="danger" heading="Another tab has a newer version of this plan">
      Nothing has been merged or overwritten. Choose which version to keep.
    </Notice>
    <div class="conflict-actions">
      <Button variant="secondary" onclick={() => store.adoptOtherTab()}>Load the other tab's version</Button>
      <Button variant="secondary" onclick={() => store.keepAsNewCopy()}>Keep this as a new copy</Button>
    </div>
  {/if}

  {@render children()}

  <!--
    No Undo notice, deliberately. It surfaced after EVERY commit — add a meal, see a bar; change
    the feeds, see a bar — which made it wallpaper: constant, and therefore ignored. In a
    three-step flow every action is trivially reversible by hand (untap the card, re-add the row),
    so the safety net cost more attention than it saved. The revision machinery in the store stays
    intact for the places reversal genuinely matters and for the tests that pin it.
  -->
</div>

<footer class="steps-foot">
  <span>
    Saved in this browser only · Recipe data and imagery from
    <a href="https://www.themealdb.com/" target="_blank" rel="noreferrer">TheMealDB</a>
    · Prices are estimates
  </span>
</footer>

<style>
  .shell {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-5);
    padding: var(--space-2) var(--space-4);
    padding-top: calc(var(--space-2) + var(--safe-top));
    border-bottom: 1px solid var(--line);
    background: var(--paper);
    /* The one sticky layer in the product. */
    position: sticky;
    top: 0;
    z-index: var(--layer-shell);
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--target);
    font-size: var(--text-lg);
    font-weight: 850;
    letter-spacing: -0.5px;
    text-decoration: none;
    color: var(--ink);
  }
  .accent { color: var(--accent); }
  .mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-sm);
    background: var(--lime);
    color: var(--on-lime);
  }

  nav ul {
    display: flex;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  nav a {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--target);
    padding: 0 var(--space-3);
    border-radius: var(--radius);
    font-size: var(--text-sm);
    font-weight: 700;
    text-decoration: none;
    color: var(--muted);
  }
  nav a:hover { background: var(--cream); color: var(--ink); }

  .n {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 1.5px solid currentColor;
    font-size: var(--text-xs);
    font-weight: 800;
  }

  .current { background: var(--forest); color: var(--on-forest); }

  .stage {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-5) var(--space-4) var(--space-7);
    max-width: 1100px;
    margin: 0 auto;
    width: 100%;
  }

  .conflict-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }

  .steps-foot {
    padding: var(--space-4);
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: var(--text-xs);
    text-align: center;
  }
  /* The attribution link is small text but still a target. */
  .steps-foot a {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    padding: 0 var(--space-1);
  }
</style>
