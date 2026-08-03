<script lang="ts">
  /**
   * Step 2 — pick what you want to eat.
   *
   * One grid, recommendation-ordered: meals that use up what's about to expire come first with a
   * reason on the card ("Uses your kale"), everything else follows. Search and a few filter chips
   * narrow it; they never reorder it. Tapping the price adds or removes a meal.
   *
   * Two escape hatches for two moods, per the user's framing:
   *   "I want these"      → search your craving (the hero's text lands here) and tap them
   *   "I don't care"      → `Pick for me`, which fills the selection from the engine — complete,
   *                         variety-checked, never over budget, in about a millisecond. Undoable.
   *
   * Filters are on REAL data only. The catalog has no breakfast/lunch/dinner field (all 96 were
   * imported as standalone lunch-or-dinner meals), so there is deliberately no meal-type toggle —
   * they're meals; eat them whenever.
   */
  import { Clock3, Eye, FileDown, Minus, Plus, Search, Sparkles } from '@lucide/svelte';
  import { flip } from 'svelte/animate';
  import { goto } from '$app/navigation';
  import { RECIPES } from '$lib/recipes';
  import { buildRecipeDoc } from '$lib/recipe-doc';
  import { resolvePantry, cartCost, type PlanInput } from '$lib/planner';
  import { buildGrid } from '$lib/recommend';
  import { pickForMe, coversMeals } from '$lib/pick';
  import { optimizeSet, type Objective } from '$lib/optimize';
  import { Button, TaskSheet, announce } from '$lib/ui';
  import { store } from '$lib/stores/session.svelte';

  const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'fridge', label: 'Uses your fridge' },
    { id: 'meatless', label: 'Meatless' },
    { id: 'chicken', label: 'Chicken' },
    { id: 'seafood', label: 'Seafood' },
    { id: 'quick', label: '≤15 min' },
    { id: 'easy', label: 'Easy' }
  ] as const;

  let query = $state(store.session.craving);
  let filter = $state<typeof FILTERS[number]['id']>('all');
  let visible = $state(12);

  // --- Pick-for-me state -----------------------------------------------------------------------
  /** How many to auto-pick. A visible control, not a constant. */
  let pickCount = $state(3);

  /**
   * Plan styles — what "pick for me" optimizes. Surprise is the original recommendation pick;
   * the rest run the exact set optimizer with different objectives. Every style obeys the
   * substance rule (no sides, light meals capped), so Budget cannot win with three bowls of soup.
   */
  const STYLES = [
    { id: 'surprise', label: 'Surprise', objective: null },
    { id: 'budget', label: 'Budget', objective: 'cheapest' },
    { id: 'gourmet', label: 'Gourmet', objective: 'gourmet' },
    { id: 'fridge', label: 'Fridge-first', objective: 'use-fridge' }
  ] as const satisfies readonly { id: string; label: string; objective: Objective | null }[];
  let styleId = $state<typeof STYLES[number]['id']>('surprise');
  /**
   * True while the current selection is Pick-for-me's work, untouched. That ownership is what
   * makes re-choosing on a filter change safe: the feature only ever replaces its own picks.
   * Any manual add or remove takes ownership back and re-choosing stops.
   */
  let autoActive = $state(false);
  /** Bumped on every repeat press — same filters, different hand. */
  let autoSalt = $state(0);

  // The craving typed on the landing page arrives after hydration; adopt it ONCE. The flag
  // matters: without it, this refills the box every time the user clears it — emptying the search
  // became impossible, because "empty" was indistinguishable from "not yet adopted".
  let adoptedCraving = $state(false);
  $effect(() => {
    if (!store.hydrated || adoptedCraving) return;
    adoptedCraving = true;
    if (!query && store.session.craving) query = store.session.craving;
  });

  const selected = $derived(store.session.selectedIds);
  const feeds = $derived(store.session.feeds);

  const planInput = $derived<PlanInput>({
    selectedIds: selected,
    pantry: store.session.pantry,
    meals: Math.max(1, selected.length),
    servingsPerMeal: feeds
  });

  const resolvedPantry = $derived(resolvePantry(store.session.pantry));

  /** Seeded from the session id: stable within a session so cards never move under the cursor. */
  const seed = $derived(
    [...store.session.id].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7)
  );

  const grid = $derived(buildGrid(resolvedPantry, planInput, { seed }));
  const cardById = $derived(new Map(grid.cards.map((card) => [card.recipeId, card])));

  const filtered = $derived(RECIPES.filter((recipe) => {
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || [recipe.name, recipe.area, recipe.category, ...recipe.ingredients.map((i) => i.canonical)]
      .some((value) => value.toLowerCase().includes(q));
    const card = cardById.get(recipe.id);
    const matchesFilter = filter === 'all'
      || (filter === 'fridge' && (card?.kind === 'use-it-up' || (card?.rescues.length ?? 0) > 0))
      || (filter === 'meatless' && recipe.vegetarian)
      || (filter === 'chicken' && recipe.category === 'Chicken')
      || (filter === 'seafood' && recipe.category === 'Seafood')
      || (filter === 'quick' && recipe.minutes <= 15)
      || (filter === 'easy' && recipe.fit?.difficulty === 'easy');
    return matchesQuery && matchesFilter;
  }));

  // The grid carries the recommendation; search and filters only narrow it.
  const rank = $derived(new Map(grid.cards.map((card, index) => [card.recipeId, index])));

  /**
   * Picked meals lead, in the order they were picked; everything else follows in recommendation
   * order. So the top of the grid is always "what you've chosen so far" at a glance, and the
   * `animate:flip` on the cards makes a tapped card visibly fly there rather than teleport —
   * which is what keeps this from breaking the old "cards never move under the cursor" rule: they
   * move, but you watch them go.
   */
  const pickRank = $derived(new Map(selected.map((id, index) => [id, index])));
  const ordered = $derived(
    [...filtered].sort((a, b) => {
      const aPicked = pickRank.has(a.id);
      const bPicked = pickRank.has(b.id);
      if (aPicked !== bPicked) return aPicked ? -1 : 1;
      if (aPicked && bPicked) return pickRank.get(a.id)! - pickRank.get(b.id)!;
      return (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999);
    })
  );

  /** Flip duration, honoring reduced-motion. Checked once; a session doesn't change its mind. */
  const flipMs =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260;

  /**
   * The pool Pick-for-me draws from: the FILTERED list in pure recommendation order. Deliberately
   * not `ordered`, which boosts current picks to the top — a pool biased toward what is already
   * picked would make every reroll echo itself.
   */
  const recommendationPool = $derived(
    [...filtered]
      .sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999))
      .map((recipe) => recipe.id)
  );

  /** The REAL total for the set — packages shared, pantry claimed once. Card prices don't sum. */
  const runningTotal = $derived(cartCost(selected, resolvedPantry, planInput).cash);

  function toggle(recipeId: string) {
    const recipe = RECIPES.find((candidate) => candidate.id === recipeId);
    if (!recipe) return;
    // A manual edit takes ownership of the selection: Pick-for-me stops re-choosing.
    autoActive = false;
    if (selected.includes(recipeId)) {
      store.apply(`Removed ${recipe.name}`, (draft) => ({
        ...draft, selectedIds: draft.selectedIds.filter((id) => id !== recipeId)
      }));
    } else {
      store.apply(`Added ${recipe.name}`, (draft) => ({
        ...draft, selectedIds: [...draft.selectedIds, recipeId]
      }));
    }
  }

  /**
   * The three behaviours of one button, distinguished by state rather than by extra buttons:
   *
   *   first press            the style's best answer from whatever is filtered right now
   *   press again            Surprise deals a different hand (salt bump); optimizer styles cycle
   *                          through their ranked runner-up sets — #2, #3, … — so "again" stays
   *                          meaningful without breaking determinism
   *   change a filter after  re-choose from the NEW pool automatically — but only while the
   *                          selection is still Pick-for-me's own work
   */
  function autoPick(rechoose = false) {
    if (autoActive && !rechoose) autoSalt += 1;
    const style = STYLES.find((candidate) => candidate.id === styleId)!;

    let ids: string[];
    let money: number | null = null;
    if (style.objective) {
      const result = optimizeSet({
        count: pickCount,
        feeds,
        pantry: store.session.pantry,
        pool: recommendationPool,
        objective: style.objective,
        top: 10
      });
      if (!result.sets.length) {
        announce('Nothing matches those filters — clear one and try again.', 'pick-for-me', 'assertive');
        return;
      }
      const set = result.sets[autoSalt % result.sets.length];
      ids = set.ids;
      money = set.cash;
    } else {
      ids = pickForMe({ count: pickCount, pool: recommendationPool, salt: autoSalt });
      if (!ids.length) {
        announce('Nothing matches those filters — clear one and try again.', 'pick-for-me', 'assertive');
        return;
      }
    }

    const short = ids.length < pickCount ? ` — only ${ids.length} match your filters` : '';
    const cost = money !== null ? ` — $${money.toFixed(2)} of groceries` : '';
    store.apply(
      `${style.label}-picked ${ids.length} ${ids.length === 1 ? 'meal' : 'meals'}${cost}${short}`,
      (draft) => ({ ...draft, selectedIds: ids })
    );
    autoActive = true;
  }

  /** Style switches re-choose immediately while the selection is Pick-for-me's own work. */
  function setStyle(next: typeof STYLES[number]['id']) {
    styleId = next;
    autoSalt = 0;
    if (autoActive) autoPick(true);
  }

  /** Filter chips route through here so an active auto-pick follows the filters. */
  function setFilter(next: typeof FILTERS[number]['id']) {
    filter = next;
    visible = 12;
    if (autoActive) autoPick(true);
  }

  function setFeeds(next: number) {
    store.apply(`Cooking for ${next}`, (draft) => ({ ...draft, feeds: Math.max(1, Math.min(8, next)) }));
  }

  // --- Recipe preview -----------------------------------------------------------------------------
  // See a recipe before committing to it: photo, ingredients, the actual steps. One sheet for the
  // whole grid; the apply action is the same toggle the price button performs.
  let previewId = $state<string | null>(null);
  let previewOpen = $state(false);
  let previewDownloading = $state(false);
  const previewRecipe = $derived(previewId ? RECIPES.find((recipe) => recipe.id === previewId) ?? null : null);
  const previewDoc = $derived(previewRecipe ? buildRecipeDoc(previewRecipe) : null);
  const previewPicked = $derived(previewId ? selected.includes(previewId) : false);

  function openPreview(recipeId: string) {
    previewId = recipeId;
    previewOpen = true;
  }

  async function downloadPreviewPdf() {
    if (!previewDoc) return;
    previewDownloading = true;
    try {
      const { downloadRecipePdf } = await import('$lib/pdf/recipe-pdf');
      await downloadRecipePdf(previewDoc);
    } finally {
      previewDownloading = false;
    }
  }
</script>

<svelte:head><title>Pick your meals · Pantry Pilot</title></svelte:head>

<main class="step step-wide">
  <div class="step-head">
    <span class="step-kicker">Step 2 of 3</span>
    <h1>What sounds good?</h1>
    <p class="step-sub">
      {selected.length ? `${selected.length} ${selected.length === 1 ? 'meal' : 'meals'} picked` : 'Tap a price to add a meal'}
      {#if selected.length} · <b>${runningTotal.toFixed(2)}</b> of groceries so far{/if}
    </p>
  </div>

  <!--
    Two intentional rows instead of one flex-wrap free-for-all. Row one is HOW you choose —
    search your craving, or don't choose at all. Row two is what to narrow by, with the one
    portion control at its end.
  -->
  <div class="toolbar-rows">
    <div class="toolbar-row">
      <label class="search"><Search size={16} /><span class="sr-only">Search</span>
        <input bind:value={query} oninput={() => visible = 12} placeholder="Search meals or ingredients" /></label>
      <!--
        The "I don't care" path: how many, then one button that respects whatever search and
        filters are active. Press it again for a different hand.
      -->
      <div class="auto-pick" role="group" aria-label="Pick for me">
        <label class="sr-only" for="pick-count">How many meals to pick</label>
        <select id="pick-count" bind:value={pickCount} onchange={() => { if (autoActive) autoPick(true); }}>
          {#each [1, 2, 3, 4, 5, 6, 7] as n (n)}<option value={n}>{n}</option>{/each}
        </select>
        <label class="sr-only" for="pick-style">Plan style</label>
        <select id="pick-style" value={styleId} onchange={(event) => setStyle(event.currentTarget.value as typeof STYLES[number]['id'])}>
          {#each STYLES as style (style.id)}<option value={style.id}>{style.label}</option>{/each}
        </select>
        <Button variant="secondary" onclick={() => autoPick()}>
          <Sparkles size={15} /> {autoActive ? 'Pick again' : `Pick ${pickCount} for me`}
        </Button>
      </div>
    </div>
    <div class="toolbar-row">
      <div class="filters">
        {#each FILTERS as f (f.id)}
          <button class="chip" class:on={filter === f.id} onclick={() => setFilter(f.id)}>{f.label}</button>
        {/each}
      </div>
      <div class="feeds">
        <label for="feeds">Feeds</label>
        <select id="feeds" value={feeds} onchange={(event) => setFeeds(Number(event.currentTarget.value))}>
          {#each [1, 2, 3, 4, 5, 6] as n (n)}<option value={n}>{n}</option>{/each}
        </select>
      </div>
    </div>
  </div>

  <div class="recipe-grid">
    {#each ordered.slice(0, Math.max(visible, selected.length)) as recipe (recipe.id)}
      {@const card = cardById.get(recipe.id)}
      {@const picked = selected.includes(recipe.id)}
      {@const price = card?.cash ?? 0}
      <article class="recipe-card" class:selected={picked} animate:flip={{ duration: flipMs }}>
        <div class="recipe-image" style={`background-image:linear-gradient(180deg,transparent 45%,rgba(8,25,17,.82)),url(${recipe.image})`}>
          {#if card?.kind === 'use-it-up' && !picked}<span class="badge-useitup">Use it up</span>{/if}
          <h3>{recipe.name}</h3>
        </div>
        <div class="recipe-foot">
          <div class="recipe-info">
            {#if card?.reason}<p class="reason" class:rescue={card.kind === 'use-it-up'}>{card.reason}</p>{/if}
            <span class="time">
              <Clock3 size={13} /> {recipe.minutesEstimated ? '~' : ''}{recipe.minutes} min{#if recipe.fit}
                · {recipe.fit.difficulty}{#if recipe.fit.heat !== 'not_spicy'} · {recipe.fit.heat.replace('_', ' ')}{/if}{#if recipe.fit.substance !== 'entree'} · {recipe.fit.substance}{/if}{/if}
            </span>
            {#if picked && coversMeals(recipe, feeds).covers > 1}
              <!-- Leftovers as information, never as scheduling. -->
              <span class="covers">{coversMeals(recipe, feeds).label}</span>
            {/if}
          </div>
          <div class="card-actions">
            <Button variant="tertiary" icon label={`Preview ${recipe.name}`} onclick={() => openPreview(recipe.id)}>
              <Eye size={15} />
            </Button>
            <button class="btn-add" class:remove={picked}
              onclick={() => toggle(recipe.id)}
              aria-label={`${picked ? 'Remove' : 'Add'} ${recipe.name}, $${price.toFixed(0)} of groceries`}>
              {#if picked}<Minus size={14} />{:else}<Plus size={14} />{/if}
              ${price.toFixed(0)}
            </button>
          </div>
        </div>
      </article>
    {/each}
  </div>

  {#if !ordered.length}<div class="no-recipes"><Search size={20} /><p>Nothing matches that.</p></div>{/if}
  {#if visible < ordered.length}<button class="btn btn-secondary show-more" onclick={() => visible += 12}>Show more</button>{/if}
</main>

<!--
  The selection bar. Appears only once something is picked, and replaces a Next button that lived
  below 96 cards and a Show-more — pick three meals from the first row and the way forward is
  already on screen. This is the product's one contextual bottom region (the shell rule): it goes
  back into normal flow on short viewports so it can never blind a zoomed-in screen, and the main
  column reserves matching bottom padding so it covers nothing.
-->
{#if selected.length}
  <div class="select-bar">
    <p>
      <b>{selected.length}</b> {selected.length === 1 ? 'meal' : 'meals'} ·
      <b>${runningTotal.toFixed(2)}</b> of groceries
    </p>
    <Button variant="primary" onclick={() => goto('/order')}>Next: your order</Button>
  </div>
{/if}

{#if previewDoc}
  <TaskSheet
    bind:open={previewOpen}
    heading={previewDoc.title}
    applyLabel={previewPicked ? 'Remove from plan' : 'Add to plan'}
    onapply={() => { if (previewId) toggle(previewId); previewOpen = false; }}
    onclose={() => { previewId = null; }}
  >
    <img class="preview-photo" src={previewDoc.imageUrl} alt={previewDoc.title} />
    <p class="preview-meta">{previewDoc.metaLine}</p>

    <div>
      <h3 class="preview-heading">Ingredients</h3>
      <ul class="preview-ingredients">
        {#each previewDoc.ingredients as ingredient (ingredient.label)}
          <li><b>{ingredient.amountLabel}</b> {ingredient.label}{#if ingredient.optional} <i>(optional)</i>{/if}</li>
        {/each}
      </ul>
    </div>

    <div>
      <h3 class="preview-heading">Steps</h3>
      {#if previewDoc.steps.length}
        <ol class="preview-steps">
          {#each previewDoc.steps as step, index (index)}<li>{step}</li>{/each}
        </ol>
      {:else}
        <p class="preview-meta">
          No verified cooking steps in this catalog yet{#if previewDoc.sourceUrl} —
            <a href={previewDoc.sourceUrl} target="_blank" rel="noreferrer">see the source</a>{/if}.
        </p>
      {/if}
    </div>

    <div class="preview-links">
      <a href={`/recipes/${previewDoc.id}`}>Open full page →</a>
      <Button variant="tertiary" busy={previewDownloading} busyLabel="Preparing…" onclick={downloadPreviewPdf}>
        <FileDown size={15} /> Download PDF
      </Button>
    </div>
  </TaskSheet>
{/if}

<style>
  .select-bar {
    position: sticky;
    bottom: 0;
    z-index: var(--layer-shell);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex-wrap: wrap;
    margin: 0 calc(-1 * var(--space-4));
    padding: var(--space-2) var(--space-4);
    padding-bottom: calc(var(--space-2) + var(--safe-bottom));
    background: var(--paper);
    border-top: 1px solid var(--line);
  }
  .select-bar p {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--muted);
  }
  .select-bar b { color: var(--ink); font-size: var(--text-base); }

  @media (max-height: 450px) {
    /*
     * Truly constrained viewports — 200% zoom on a laptop is ~400px tall — get the bar in flow
     * rather than losing a strip of an already-short screen. The threshold is deliberately BELOW
     * phone height: a 568px phone keeps the sticky bar, because reaching Next without scrolling
     * past ninety cards is the entire point of it there.
     */
    .select-bar { position: static; margin: 0; }
  }

  /* Two tidy rows: how-to-choose above, what-to-narrow-by below with the portion control at end. */
  .toolbar-rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-bottom: 22px;
  }
  .toolbar-row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    flex-wrap: wrap;
  }
  .toolbar-row .filters { flex: 1; }

  .auto-pick {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }
  .auto-pick select {
    min-height: var(--target);
    padding: 0 var(--space-2);
    border: 1px solid var(--line-control);
    border-radius: var(--radius);
    background: var(--paper);
    font: inherit;
    font-weight: 700;
  }

  .feeds {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
    font-weight: 700;
  }
  .feeds select {
    min-height: var(--target);
    padding: 0 var(--space-2);
    border: 1px solid var(--line-control);
    border-radius: var(--radius);
    background: var(--paper);
    font: inherit;
  }
  .covers {
    display: block;
    color: var(--success-fg);
    font-size: var(--text-xs);
    font-weight: 700;
  }

  .card-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    flex: none;
  }

  /* --- Preview sheet body --- */
  .preview-photo {
    width: 100%;
    max-height: 220px;
    object-fit: cover;
    border-radius: var(--radius);
    border: 1px solid var(--line);
  }
  .preview-meta { margin: 0; color: var(--muted); font-size: var(--text-sm); }
  .preview-heading {
    margin: 0 0 var(--space-2);
    font-size: var(--text-sm);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }
  .preview-ingredients,
  .preview-steps {
    margin: 0;
    padding-left: var(--space-4);
    line-height: var(--leading-readable);
    font-size: var(--text-sm);
  }
  .preview-steps { display: flex; flex-direction: column; gap: var(--space-2); }
  .preview-steps li::marker { font-weight: 800; }
  .preview-links {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  .preview-links a {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    font-size: var(--text-sm);
    font-weight: 700;
  }
</style>
