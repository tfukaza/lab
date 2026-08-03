<script lang="ts">
  /**
   * The public shell — the landing page only.
   *
   * The three steps (/fridge, /pick, /order, plus /details) bring their own chrome via the
   * (steps) group layout, so this one steps aside for them; rendering both would stack two brand
   * marks and two sticky headers. The store hydrates here so the hero's craving box can write to
   * it before any step is visited.
   */
  import '../app.css';
  import { Leaf } from '@lucide/svelte';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { store } from '$lib/stores/session.svelte';

  let { children } = $props();

  const STEP_ROUTES = ['/fridge', '/pick', '/order', '/details', '/recipes'];
  const inSteps = $derived(STEP_ROUTES.some((route) => page.url.pathname.startsWith(route)));

  onMount(() => store.hydrate());
</script>

{#if inSteps}
  {@render children()}
{:else}
  <header class="topbar">
    <a class="brand" href="/" aria-label="Pantry Pilot home"><span class="brand-mark"><Leaf size={19} /></span>pantry<span>pilot</span></a>
    <nav aria-label="Sections">
      <a href="/fridge">Start a plan</a>
    </nav>
  </header>

  {@render children()}

  <footer>
    <div class="brand"><span class="brand-mark"><Leaf size={19} /></span>pantry<span>pilot</span></div>
    <p>Meal-kit convenience, grocery-store economics.</p>
    <span>
      Recipe data and imagery from <a href="https://www.themealdb.com/" target="_blank" rel="noreferrer">TheMealDB</a>
      · Local prototype · Prices are estimates
    </span>
  </footer>
{/if}

<style>
  .topbar nav {
    display: flex;
    gap: var(--space-2);
  }
  .topbar nav a {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    padding: 0 var(--space-3);
    border-radius: var(--radius);
    font-size: var(--text-sm);
    font-weight: 700;
    text-decoration: none;
  }
  .topbar nav a:hover { background: var(--cream); }

  .topbar .brand { min-height: var(--target); }
  footer .brand { min-height: var(--target); }
</style>
