<script lang="ts">
  /**
   * Step 1 — what's in the fridge.
   *
   * The original pantry page, back where the user asked for it. Staple chips for one-tap common
   * items, a closed-vocabulary typeahead for everything else, and a prominent Skip — telling the
   * app what you own makes the recommendations and the savings real, but nothing about the flow
   * depends on it.
   *
   * Edits commit on discrete actions (add, remove, chip, blur of a field) so the single Undo has
   * sensible grain — one keystroke is not a decision, one changed row is.
   */
  import { ArrowRight, Check, Plus, Trash2 } from '@lucide/svelte';
  import { PANTRY_OPTIONS, PANTRY_UNITS, INGREDIENT_REGISTRY, getIngredient } from '$lib/recipes';
  import type { PantryItem } from '$lib/planner';
  import { Button } from '$lib/ui';
  import { store } from '$lib/stores/session.svelte';

  const STAPLES = ['olive oil', 'butter', 'garlic', 'brown rice', 'lemon', 'yellow onion', 'egg', 'parmesan']
    .filter((canonical) => INGREDIENT_REGISTRY.has(canonical));

  let openRow = $state<string | null>(null);
  let query = $state('');

  const pantry = $derived(store.session.pantry);

  /** Matches labels AND aliases, so "scallion" finds Green onion. The vocabulary stays closed. */
  function matches(text: string) {
    const q = text.trim().toLowerCase();
    if (!q) return PANTRY_OPTIONS.slice(0, 8);
    const scored: { option: typeof PANTRY_OPTIONS[number]; rank: number }[] = [];
    for (const option of PANTRY_OPTIONS) {
      const label = option.label.toLowerCase();
      let rank = -1;
      if (label.startsWith(q)) rank = 0;
      else if (label.includes(q)) rank = 1;
      else if (option.aliases?.some((alias) => alias.toLowerCase().includes(q))) rank = 2;
      if (rank >= 0) scored.push({ option, rank });
    }
    return scored.sort((a, b) => a.rank - b.rank || a.option.label.localeCompare(b.option.label))
      .slice(0, 8).map((entry) => entry.option);
  }

  function updateRows(description: string, next: PantryItem[]) {
    store.apply(description, (draft) => ({ ...draft, pantry: next }));
  }

  function choose(item: PantryItem, canonical: string) {
    updateRows(`Changed to ${getIngredient(canonical).label}`, pantry.map((row) =>
      row.id === item.id ? { ...row, canonical } : row
    ));
    openRow = null;
    query = '';
  }

  function toggleStaple(canonical: string) {
    const label = INGREDIENT_REGISTRY.get(canonical)?.label ?? canonical;
    if (pantry.some((item) => item.canonical === canonical)) {
      updateRows(`Removed ${label}`, pantry.filter((row) => row.canonical !== canonical));
      return;
    }
    const definition = getIngredient(canonical);
    updateRows(`Added ${label}`, [...pantry, {
      id: `chip-${canonical}`, canonical,
      quantity: definition.unit === 'count' ? 2 : 8,
      unit: definition.unit,
      expiresInDays: Math.min(definition.shelfLifeDays, 30)
    }]);
  }

  function addRow() {
    const taken = new Set(pantry.map((item) => item.canonical));
    const first = PANTRY_OPTIONS.find((option) => !taken.has(option.canonical)) ?? PANTRY_OPTIONS[0];
    updateRows(`Added ${first.label}`, [...pantry, {
      id: `p-${Date.now()}`, canonical: first.canonical, quantity: 1, unit: 'oz', expiresInDays: 7
    }]);
  }

  function removeRow(item: PantryItem) {
    const label = INGREDIENT_REGISTRY.get(item.canonical)?.label ?? item.canonical;
    updateRows(`Removed ${label}`, pantry.filter((row) => row.id !== item.id));
  }

  /** Field edits commit on blur/change, not per keystroke. */
  function editRow(item: PantryItem, patch: Partial<PantryItem>) {
    updateRows('Updated your fridge', pantry.map((row) => (row.id === item.id ? { ...row, ...patch } : row)));
  }
</script>

<svelte:head><title>What’s in your fridge? · Pantry Pilot</title></svelte:head>

<main class="step">
  <div class="step-head">
    <span class="step-kicker">Step 1 of 3</span>
    <h1>What’s already at home?</h1>
    <p class="step-sub">The more we know, the less you buy twice — but you can skip this entirely.</p>
  </div>

  {#if store.restoredFromLastTime}
    <div class="restored-note">
      <Check size={15} />
      <div><b>Still have these?</b><span>From your last visit, saved in this browser only.</span></div>
      <Button variant="tertiary" onclick={() => { store.restoredFromLastTime = false; }}>Yes</Button>
      <Button variant="tertiary" onclick={() => store.clearPantry()}>No — clear it</Button>
    </div>
  {/if}

  <div class="chips-row">
    {#each STAPLES as canonical (canonical)}
      <button class="chip" class:on={pantry.some((item) => item.canonical === canonical)} onclick={() => toggleStaple(canonical)}>
        {pantry.some((item) => item.canonical === canonical) ? '✓' : '+'} {INGREDIENT_REGISTRY.get(canonical)?.label}
      </button>
    {/each}
  </div>

  <!--
    No empty-state box, deliberately. This screen once said "you can skip" three different ways —
    the subtitle, a dashed hint card, and the skip link's own copy — which read as clutter, not
    reassurance. One mention in the subtitle and one Skip action is the whole story; an empty
    table needs no caption.
  -->
  {#if pantry.length}
    <div class="pantry-table">
      <div class="table-head"><span>Ingredient</span><span>Amount</span><span>Unit</span><span>Good for</span><span></span></div>
      {#each pantry as item (item.id)}
        <div class="pantry-row">
          <div class="picker">
            {#if openRow === item.id}
              <!-- svelte-ignore a11y_autofocus -->
              <input class="picker-input" autofocus placeholder="Type to search…" bind:value={query}
                onblur={() => setTimeout(() => { if (openRow === item.id) openRow = null; }, 140)}
                onkeydown={(event) => {
                  if (event.key === 'Escape') openRow = null;
                  if (event.key === 'Enter') { const first = matches(query)[0]; if (first) choose(item, first.canonical); }
                }} />
              <ul class="picker-list">
                {#each matches(query) as option (option.canonical)}
                  <li><button onclick={() => choose(item, option.canonical)}>{option.label}</button></li>
                {:else}
                  <li class="picker-empty">Nothing matches “{query}”</li>
                {/each}
              </ul>
            {:else}
              <button class="picker-value" onclick={() => { openRow = item.id; query = ''; }}>
                {INGREDIENT_REGISTRY.get(item.canonical)?.label ?? item.canonical}
              </button>
            {/if}
          </div>
          <input aria-label="Amount" type="number" min="0" step="0.1" value={item.quantity}
            onchange={(event) => editRow(item, { quantity: Number(event.currentTarget.value) || 0 })} />
          <select aria-label="Unit" value={item.unit}
            onchange={(event) => editRow(item, { unit: event.currentTarget.value as PantryItem['unit'] })}>
            {#each PANTRY_UNITS as unit (unit)}<option value={unit}>{unit}</option>{/each}
          </select>
          <div class="days-field">
            <input aria-label="Days until it expires" type="number" min="0" max="999" step="1" value={item.expiresInDays}
              onchange={(event) => editRow(item, { expiresInDays: Number(event.currentTarget.value) || 0 })} />
            <span>days</span>
          </div>
          <Button variant="tertiary" icon label={`Remove ${INGREDIENT_REGISTRY.get(item.canonical)?.label ?? item.canonical}`} onclick={() => removeRow(item)}>
            <Trash2 size={16} />
          </Button>
        </div>
      {/each}
    </div>
  {/if}

  <div class="row-actions">
    <Button variant="secondary" onclick={addRow}><Plus size={15} /> Add item</Button>
    {#if pantry.length}<Button variant="tertiary" onclick={() => store.clearPantry()}>Clear all</Button>{/if}
  </div>

  <div class="step-next">
    <!-- Both are navigation. Skip is deliberately as easy to find as Next. -->
    <a class="btn btn-primary" href="/pick">Next: pick meals <ArrowRight size={16} /></a>
    <a class="skip" href="/pick">Skip this step →</a>
  </div>
</main>

<style>
  .step-next {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex-wrap: wrap;
  }
  .skip {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    color: var(--muted);
    font-size: var(--text-sm);
    font-weight: 700;
  }
  .skip:hover { color: var(--ink); }
</style>
