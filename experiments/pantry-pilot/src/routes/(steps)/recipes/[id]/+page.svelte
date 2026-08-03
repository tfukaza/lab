<script lang="ts">
  /**
   * A recipe as a document — the printable/saveable surface behind every card. Lives inside the
   * step shell (for hydration, live regions and the attribution footer) but is NOT a numbered
   * step, so there is no step-kicker. The same RecipeDoc drives this page, the pick-page preview
   * and the PDF, so what you print is what you saw.
   */
  import { ArrowLeft, FileDown } from '@lucide/svelte';
  import { Button, Notice } from '$lib/ui';

  let { data } = $props();
  const doc = $derived(data.doc);

  let downloading = $state(false);
  async function downloadPdf() {
    downloading = true;
    try {
      const { downloadRecipePdf } = await import('$lib/pdf/recipe-pdf');
      await downloadRecipePdf(doc);
    } finally {
      downloading = false;
    }
  }
</script>

<svelte:head><title>{doc.title} · Pantry Pilot</title></svelte:head>

<main class="step recipe-doc">
  <a class="back-link no-print" href="/pick"><ArrowLeft size={14} /> Back to picking</a>

  <img class="hero" src={doc.imageUrl} alt={doc.title} />

  <div class="step-head">
    <h1>{doc.title}</h1>
    <p class="step-sub">
      {doc.metaLine} ·
      {#if doc.sourceUrl}<a href={doc.sourceUrl} target="_blank" rel="noreferrer">{doc.sourceLine}</a>
      {:else}{doc.sourceLine}{/if}
    </p>
  </div>

  <div class="doc-actions no-print">
    <Button variant="secondary" busy={downloading} busyLabel="Preparing…" onclick={downloadPdf}>
      <FileDown size={15} /> Download PDF
    </Button>
  </div>

  <section aria-labelledby="recipe-ingredients">
    <h2 id="recipe-ingredients">Ingredients</h2>
    <ul class="ingredients">
      {#each doc.ingredients as ingredient (ingredient.label)}
        <li>
          <b>{ingredient.amountLabel}</b>
          {ingredient.label}{#if ingredient.optional} <span class="optional">optional</span>{/if}
        </li>
      {/each}
    </ul>
  </section>

  <section aria-labelledby="recipe-steps">
    <h2 id="recipe-steps">Steps</h2>
    {#if doc.steps.length}
      <ol class="steps">
        {#each doc.steps as step, index (index)}
          <li>{step}</li>
        {/each}
      </ol>
    {:else}
      <Notice tone="info" heading="No verified cooking steps in this catalog yet">
        {#if doc.sourceUrl}
          The original recipe lives at
          <a href={doc.sourceUrl} target="_blank" rel="noreferrer">{doc.sourceLine}</a>.
        {:else}
          This one is a catalog seed without imported instructions.
        {/if}
      </Notice>
    {/if}
  </section>
</main>

<style>
  .recipe-doc {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-width: 720px;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-height: var(--target);
    align-self: flex-start;
    font-size: var(--text-sm);
    font-weight: 700;
    color: var(--muted);
  }
  .back-link:hover { color: var(--ink); }

  .hero {
    width: 100%;
    max-height: 360px;
    object-fit: cover;
    border-radius: var(--radius-lg);
    border: 1px solid var(--line);
  }

  .doc-actions { display: flex; gap: var(--space-2); }

  h2 {
    margin: 0 0 var(--space-2);
    font-size: var(--text-lg);
  }

  .ingredients {
    margin: 0;
    padding-left: var(--space-4);
    line-height: var(--leading-readable);
  }
  .optional { color: var(--muted); font-size: var(--text-sm); }

  .steps {
    margin: 0;
    padding-left: var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    line-height: var(--leading-readable);
  }
  .steps li::marker { font-weight: 800; }

  /* Browser print is a first-class path: just the recipe, nothing app-shaped. */
  @media print {
    :global(.shell),
    :global(.steps-foot),
    .no-print { display: none !important; }
    .recipe-doc { max-width: none; }
    .hero { max-height: 300px; border: 0; }
    .steps li, .ingredients li { break-inside: avoid; }
    .step-sub a { text-decoration: none; color: inherit; }
  }
</style>
