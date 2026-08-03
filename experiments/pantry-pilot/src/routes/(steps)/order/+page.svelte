<script lang="ts">
  /**
   * Step 3 — the order.
   *
   * One list of what to buy, one total, one button. The list keeps the highest-yield interaction
   * from the original design: every line has a + meaning "I already have this", which moves it to
   * the fridge and drops the total on the spot — recognition beats recall.
   *
   * The total is a RANGE, because every catalog price is a category default; a single number would
   * claim precision the data doesn't have. And the DoorDash button creates a CART: the copy keeps
   * the cart-not-order truth boundary from the v2 work, because that part protected users rather
   * than complicating their day.
   *
   * Everything analytical — cook-first sequence, waste forecast, cost per portion — lives one
   * quiet link away on /details. This page is for checking and sending.
   */
  import { Check, Copy, FileDown, Plus, ShoppingBasket, Sparkles } from '@lucide/svelte';
  import { getIngredient, RECIPES } from '$lib/recipes';
  import { buildRecipeDoc } from '$lib/recipe-doc';
  import { buildAgentHandoff, HANDOFF_STORE_ID } from '$lib/handoff';
  import { optimizePlan, resolvePantry } from '$lib/planner';
  import { estimateWeek, formatMoney } from '$lib/estimate';
  import { weekFromSelection } from '$lib/pick';
  import { Button, Notice } from '$lib/ui';
  import { store, type CartView } from '$lib/stores/session.svelte';

  import { onMount } from 'svelte';

  let cart = $state<CartView | null>(null);
  let cartLoading = $state(false);
  /** Flips the copy button's label briefly — the only feedback a clipboard write can give. */
  let copied = $state(false);

  /**
   * True only when this tab was opened by `pantry-pilot browse` (?cli=1, stamped by the step
   * shell). A normal human session never sees the Finish button, so the one-CTA rule holds.
   */
  let cliSession = $state(false);
  let finished = $state(false);
  onMount(() => {
    try { cliSession = sessionStorage.getItem('pp:cli') === '1'; } catch { /* private mode */ }
  });

  /** Hands the selection back to the terminal that spawned this tab, and tries to close it. */
  async function finishToTerminal() {
    await fetch('/api/cli-handoff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selectedIds: store.session.selectedIds,
        feeds: store.session.feeds,
        pantry: store.session.pantry
      })
    });
    finished = true;
    // Best-effort: browsers only honor close() for script-opened tabs. The fallback message
    // below covers the rest.
    setTimeout(() => window.close(), 400);
  }

  const selected = $derived(store.session.selectedIds);
  const feeds = $derived(store.session.feeds);

  const result = $derived(
    selected.length
      ? optimizePlan({
          selectedIds: selected,
          pantry: store.session.pantry,
          meals: selected.length,
          servingsPerMeal: feeds
        })
      : null
  );

  /** The honest total: the same demand, priced as a range. */
  const estimate = $derived(
    selected.length
      ? estimateWeek(weekFromSelection(selected, feeds, resolvePantry(store.session.pantry)), resolvePantry(store.session.pantry))
      : null
  );

  /**
   * "I already have this" — moves the line into the fridge at the needed amount and recomputes.
   * Must never change which meals are picked; only prices move.
   */
  function alreadyHave(canonical: string, needLabel: string) {
    const definition = getIngredient(canonical);
    const needed = Number.parseFloat(needLabel) || (definition.unit === 'count' ? 1 : 8);
    store.apply(`You already have ${definition.label}`, (draft) => ({
      ...draft,
      pantry: [
        ...draft.pantry.filter((row) => row.canonical !== canonical),
        { id: `have-${canonical}`, canonical, quantity: needed, unit: definition.unit, expiresInDays: Math.min(definition.shelfLifeDays, 30) }
      ]
    }));
  }

  /**
   * The order, packaged for any AI agent with dd-cli access.
   *
   * The practical ordering path for v1: our ingredient names don't always match the store's, and
   * an agent reading the live catalog handles that (plus availability and substitutions) far
   * better than token matching — the live e2e turned "cornstarch" into baby powder. The handoff
   * tells the agent to build the cart, report it, and never order without explicit confirmation.
   */
  async function copyForAgent() {
    if (!result || !estimate) return;
    const mealNames = selected
      .map((id) => RECIPES.find((recipe) => recipe.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    const handoff = buildAgentHandoff({ result, mealNames, feeds, estimate, storeId: HANDOFF_STORE_ID });
    await navigator.clipboard.writeText(handoff);
    copied = true;
    setTimeout(() => { copied = false; }, 2000);
  }

  /** The selected recipes, in pick order — the cookbook the shopping list exists to serve. */
  const selectedRecipes = $derived(
    selected
      .map((id) => RECIPES.find((recipe) => recipe.id === id))
      .filter((recipe): recipe is NonNullable<typeof recipe> => Boolean(recipe))
  );

  /** null = idle, 'all' = combined download, otherwise the recipe id being downloaded. */
  let pdfBusy = $state<string | null>(null);
  async function downloadPdf(which: 'all' | string) {
    if (pdfBusy) return;
    pdfBusy = which;
    try {
      const renderer = await import('$lib/pdf/recipe-pdf');
      if (which === 'all') {
        await renderer.downloadCombinedPdf(selectedRecipes.map(buildRecipeDoc));
      } else {
        const recipe = selectedRecipes.find((candidate) => candidate.id === which);
        if (recipe) await renderer.downloadRecipePdf(buildRecipeDoc(recipe));
      }
    } finally {
      pdfBusy = null;
    }
  }

  async function reviewCart() {
    if (!result) return;
    cartLoading = true;
    try {
      const response = await fetch('/api/cart', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shoppingList: result.shoppingList })
      });
      cart = await response.json();
    } finally { cartLoading = false; }
  }
</script>

<svelte:head><title>Your order · Pantry Pilot</title></svelte:head>

<main class="step step-wide">
  <div class="step-head">
    <span class="step-kicker">Step 3 of 3</span>
    <h1>{result ? 'One shop, sorted.' : 'Nothing picked yet'}</h1>
    {#if result}
      <p class="step-sub">
        {selected.length} {selected.length === 1 ? 'meal' : 'meals'}, each feeding {feeds} ·
        {result.shoppingList.length} things to buy
      </p>
    {/if}
  </div>

  {#if cliSession && result}
    <!-- Terminal session: the ONE way back to the CLI that spawned this tab. -->
    <div class="cli-finish">
      {#if finished}
        <p><b>List handed back to the terminal.</b> You can close this tab.</p>
      {:else}
        <p>This session was started from the terminal.</p>
        <Button variant="primary" onclick={finishToTerminal}>Finish — send this list to the terminal</Button>
      {/if}
    </div>
  {/if}

  {#if result && estimate}
    <div class="order-grid">
      <div class="panel shopping-list">
        <div class="list-title"><h3>Shopping list</h3><span>{result.shoppingList.length} items</span></div>
        <p class="list-hint">Already own something? Tap <b>+</b> and the total drops.</p>
        <div class="shopping-items">
          {#each result.shoppingList as item (item.canonical)}
            <div>
              <span class={`category-dot ${item.category}`}></span>
              <div><b>{item.name}</b><small>{item.totalLabel} · need {item.needLabel}</small></div>
              <strong>${item.cash.toFixed(2)}</strong>
              <Button variant="tertiary" icon label={`I already have ${item.name}`} onclick={() => alreadyHave(item.canonical, item.needLabel)}>
                <Plus size={15} />
              </Button>
            </div>
          {/each}
        </div>
      </div>

      <!-- The meals behind the list — each one opens as a page and downloads as a printable PDF. -->
      <div class="panel your-recipes">
        <div class="list-title"><h3>Your recipes</h3><span>{selectedRecipes.length} {selectedRecipes.length === 1 ? 'meal' : 'meals'}</span></div>
        <p class="list-hint">Save or print these — they're the cooking steps for what you're ordering.</p>
        <div class="recipe-rows">
          {#each selectedRecipes as recipe (recipe.id)}
            <div class="recipe-row">
              <a href={`/recipes/${recipe.id}`}>{recipe.name}</a>
              <Button
                variant="tertiary" icon
                label={`Download ${recipe.name} as PDF`}
                busy={pdfBusy === recipe.id}
                onclick={() => downloadPdf(recipe.id)}
              >
                <FileDown size={15} />
              </Button>
            </div>
          {/each}
        </div>
      </div>

      <!--
        The one action surface. The total, its parts, the button that acts on them, and the result
        of pressing it — all in one card, in that order. There is deliberately no second
        "Ready to order?" panel: two calls to action for one act was a hierarchy bug, and the
        button belongs directly under the number it commits to.
      -->
      <div class="cost-card">
        <div class="cost-top">
          <span>Estimated delivery total</span>
          <strong>{formatMoney(estimate.delivered)}</strong>
          <small>A range, because these are catalog estimates — DoorDash sets the real price</small>
        </div>
        <div class="cost-lines">
          <div><span>Groceries ({result.shoppingList.length} items)</span><b>{formatMoney(estimate.subtotal)}</b></div>
          <div><span>Delivery + service</span><b>{formatMoney(estimate.deliveryFee)}</b></div>
          <div><span>Bag estimate</span><b>${estimate.bagFee.toFixed(2)}</b></div>
          <div><span>Tip</span><b>{formatMoney(estimate.tip)}</b></div>
          {#if result.pantrySavings > 0}
            <div class="saved"><span>Saved by your fridge</span><b>−${result.pantrySavings.toFixed(2)}</b></div>
          {/if}
        </div>
        <div class="cost-act">
          <Button variant="primary" busy={cartLoading} busyLabel="Building…" onclick={reviewCart}>
            <ShoppingBasket size={16} /> Review DoorDash cart
          </Button>
          <!--
            The agent path: copy the whole order — list, quantities, instructions — and paste it to
            any AI agent with dd-cli. It matches real store products with judgment we can't encode,
            and its instructions forbid ordering without your say-so.
          -->
          <Button variant="secondary" onclick={copyForAgent}>
            {#if copied}<Check size={15} /> Copied — paste it to your agent{:else}<Copy size={15} /> Copy order for an AI agent{/if}
          </Button>
          <!-- The recipes themselves, to keep: one printable PDF, a recipe per page. -->
          <Button variant="secondary" busy={pdfBusy === 'all'} busyLabel="Preparing…" onclick={() => downloadPdf('all')}>
            <FileDown size={15} /> Download all recipes (PDF)
          </Button>
          {#if cart}
            {#if cart.error}
              <p class="cart-refused">{cart.error}</p>
            {:else}
              <div class="cart-result" class:simulated={cart.simulated}>
                <!-- The truth boundary, kept: a cart is not an order, and this says so plainly. -->
                <b>{cart.simulated ? 'Simulated cart — nothing was sent to DoorDash' : 'DoorDash cart created — no order placed'}</b>
                <p>{cart.itemCount} units · ${(cart.subtotal ?? 0).toFixed(2)} · nothing has been bought; you complete checkout in DoorDash</p>
                {#if cart.unresolved?.length}
                  <p class="cart-unresolved">{cart.unresolved.length} {cart.unresolved.length === 1 ? 'ingredient has' : 'ingredients have'} no verified DoorDash product yet.</p>
                {/if}
                <p class="cart-note">{cart.message}</p>
              </div>
            {/if}
          {/if}
          <a class="details-link" href="/details">See the full breakdown →</a>
        </div>
      </div>
    </div>

    {#if result.unresolvedPantry.length}
      <Notice tone="warning" heading={`Couldn’t use ${result.unresolvedPantry.length} fridge ${result.unresolvedPantry.length === 1 ? 'row' : 'rows'}`}>
        <ul>{#each result.unresolvedPantry as row (row)}<li>{row}</li>{/each}</ul>
        Change the unit on the fridge page — we’d rather say so than quietly buy a duplicate.
      </Notice>
    {/if}
  {:else}
    <div class="empty-plan">
      <span><ShoppingBasket size={25} /></span>
      <p>Pick some meals and your order lands here.</p>
      <a class="btn btn-primary" href="/pick"><Sparkles size={16} /> Pick meals</a>
    </div>
  {/if}
</main>

<style>
  .order-grid {
    display: grid;
    grid-template-columns: 1fr minmax(280px, 360px);
    gap: var(--space-4);
    align-items: start;
  }
  @media (max-width: 860px) {
    /* Card first on mobile: the total and CTA before an 18-row scroll, not after it. */
    .order-grid { grid-template-columns: 1fr; }
    .order-grid > .cost-card { order: -1; }
  }
  @media (min-width: 861px) {
    /*
     * The action card keeps itself in view while the list scrolls, so the total and the button
     * never leave the screen. Desktop only — on mobile it already leads the page — and it is a
     * child of the content column, not another shell layer. Placed explicitly: with the recipes
     * panel as a third grid child, auto-placement would drift it into the right column.
     */
    .order-grid > .cost-card {
      grid-column: 2;
      grid-row: 1 / span 2;
      position: sticky;
      top: calc(var(--shell-height) + var(--space-4));
    }
    .order-grid > .shopping-list { grid-column: 1; }
    .order-grid > .your-recipes { grid-column: 1; }
  }

  .recipe-rows { display: flex; flex-direction: column; }
  .recipe-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-1) 0;
    border-bottom: 1px solid var(--line);
  }
  .recipe-row:last-child { border-bottom: 0; }
  .recipe-row a {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    font-size: var(--text-sm);
    font-weight: 700;
  }

  /*
   * The white action section of the cost card: button, result, breakdown link. Lives on white so
   * the link is ink-on-paper — it was muted-on-forest before, which failed contrast outright.
   */
  .cost-act {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) 25px var(--space-4);
    background: white;
    color: var(--ink);
  }
  .cost-act > :global(button) { width: 100%; }

  .details-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--target);
    font-size: var(--text-sm);
    font-weight: 700;
    color: var(--muted);
  }
  .details-link:hover { color: var(--ink); }

  .cart-refused { margin: 0; color: var(--danger-fg); font-weight: 700; font-size: var(--text-sm); }

  .cli-finish {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex-wrap: wrap;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--info-border);
    border-radius: var(--radius);
    background: var(--info-bg);
    color: var(--info-fg);
  }
  .cli-finish p { margin: 0; font-size: var(--text-sm); font-weight: 700; }

  ul { margin: 0 0 var(--space-2); padding-left: var(--space-4); }
</style>
