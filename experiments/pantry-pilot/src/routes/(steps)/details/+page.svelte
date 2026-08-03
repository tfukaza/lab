<script lang="ts">
  /**
   * The full breakdown — everything analytical, off the fast path.
   *
   * Cook-first sequence, waste forecast, carryovers, the reconciling cost audit, and the variety
   * check all live here, behind one quiet link from the order page. They were built for the
   * meticulous reader and they still work; they just no longer sit between an ordinary user and
   * their groceries. Nothing here is a step, and nothing here can change the plan.
   */
  import { Check, ExternalLink } from '@lucide/svelte';
  import { optimizePlan, resolvePantry } from '$lib/planner';
  import { estimateWeek } from '$lib/estimate';
  import { weekFromSelection } from '$lib/pick';
  import { buildCostAudit } from '$lib/audit';
  import { checkVariety } from '$lib/variety';
  import { RECIPES, isBaselineEligible, type EligibleRecipe } from '$lib/recipes';
  import { Badge, Disclosure } from '$lib/ui';
  import { store } from '$lib/stores/session.svelte';

  const selected = $derived(store.session.selectedIds);
  const feeds = $derived(store.session.feeds);
  const pantry = $derived(resolvePantry(store.session.pantry));

  const result = $derived(
    selected.length
      ? optimizePlan({ selectedIds: selected, pantry: store.session.pantry, meals: selected.length, servingsPerMeal: feeds })
      : null
  );
  const week = $derived(selected.length ? weekFromSelection(selected, feeds, pantry) : null);
  const estimate = $derived(week ? estimateWeek(week, pantry) : null);
  const audit = $derived(week && estimate ? buildCostAudit(week, estimate) : null);

  /** Variety is only checkable across recipes with verified signatures. */
  const variety = $derived(
    checkVariety(
      selected
        .map((id) => RECIPES.find((recipe) => recipe.id === id))
        .filter((recipe): recipe is EligibleRecipe => Boolean(recipe && isBaselineEligible(recipe)))
    )
  );
</script>

<svelte:head><title>The full breakdown · Pantry Pilot</title></svelte:head>

<main class="step step-wide">
  <div class="step-head">
    <h1>The full breakdown</h1>
    <p class="step-sub"><a href="/order">← Back to your order</a></p>
  </div>

  {#if !result || !audit}
    <p>Pick some meals first — there is nothing to break down yet.</p>
  {:else}
    <div class="status"><Badge tone={variety.passes ? 'success' : 'warning'}>{variety.summary}</Badge></div>

    <div class="result-grid">
      <div class="panel">
        <h3>Cook in this order</h3>
        <div class="timeline">
          {#each result.sequence as step (step.recipeId)}
            <div class="timeline-row">
              <div class="timeline-day cook">{step.order}</div>
              <div>
                {#if step.sourceUrl}<b><a href={step.sourceUrl} target="_blank" rel="noreferrer">{step.name} <ExternalLink size={10} /></a></b>{:else}<b>{step.name}</b>{/if}
                <small>{step.note}</small>
              </div>
              <span class="timeline-label">{step.servings} servings</span>
            </div>
          {/each}
        </div>
      </div>

      <div class="panel waste-card">
        <h3>Waste forecast</h3>
        <div class="waste-meter"><span style={`width:${100 - result.wasteScore}%`}></span></div>
        <div class="waste-stats">
          <div><strong>{result.wasteScore}%</strong><span>of what you buy gets used</span></div>
          <div><strong>${result.carryoverValue.toFixed(2)}</strong><span>useful carryover</span></div>
        </div>
        <ul>{#each result.carryovers as item (item)}<li><Check size={14} /> {item}</li>{/each}</ul>
      </div>
    </div>

    <Disclosure summary="Cost audit" open>
      {#if !audit.reconciles}
        <p class="audit-error">
          These figures do not reconcile to the displayed total (off by
          ${Math.abs(audit.reconciliationDelta).toFixed(2)}), so they are not shown.
        </p>
      {:else}
        <p>
          <b>${audit.perIntentionalPortion.toFixed(2)} per portion</b> —
          ${audit.totalCash.toFixed(2)} ÷ {audit.intentionalPortions} portions produced.
          Basis: {audit.basis}.
        </p>
        <table class="audit">
          <thead>
            <tr><th scope="col">Meal</th><th scope="col">Groceries</th><th scope="col">Charges</th><th scope="col">Makes</th><th scope="col">Per portion</th></tr>
          </thead>
          <tbody>
            {#each audit.cooks as cook (cook.cookId)}
              <tr>
                <th scope="row">{cook.recipeName}</th>
                <td>${cook.itemCash.toFixed(2)}</td>
                <td>${cook.chargeCash.toFixed(2)}</td>
                <td>{cook.producedPortions}</td>
                <td>${cook.perProducedPortion.toFixed(2)}</td>
              </tr>
            {/each}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Package remainder, used by no meal</th>
              <td colspan="4">${audit.unallocatedPackageCash.toFixed(2)}</td>
            </tr>
            <tr>
              <th scope="row">Reconciles to</th>
              <td colspan="4">${audit.totalCash.toFixed(2)} · difference ${audit.reconciliationDelta.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
        <p class="audit-note">
          Delivery, bag and tip follow each meal's share of the groceries. Attributed cash is what
          this plan's share of each package costs — not what the food is worth, and not money you
          get back.
        </p>
      {/if}
    </Disclosure>
  {/if}
</main>

<style>
  .status { display: flex; gap: var(--space-2); flex-wrap: wrap; }

  .audit {
    display: block;
    overflow-x: auto;
    width: 100%;
    border-collapse: collapse;
    margin: var(--space-3) 0;
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }
  .audit th, .audit td {
    padding: var(--space-2);
    text-align: right;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  .audit th[scope='row'] { text-align: left; font-weight: 600; white-space: normal; }
  .audit thead th { color: var(--muted); font-weight: 800; }
  .audit tfoot th[scope='row'] { font-weight: 800; }
  .audit-error { color: var(--danger-fg); font-weight: 700; }
  .audit-note { color: var(--muted); }
</style>
