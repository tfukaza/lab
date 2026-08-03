<script lang="ts">
  import { ArrowRight, Check, Clock3, Leaf } from '@lucide/svelte';
  import { goto } from '$app/navigation';
  import { RECIPES } from '$lib/recipes';
  import { store } from '$lib/stores/session.svelte';

  /**
   * Six real meals from the catalog — not stock photography, not mockups. Drawn from the
   * `source !== 'TheMealDB'` recipes, whose imagery is Unsplash; a fixed list rather than a random
   * sample so the page renders identically on the server and the client.
   */
  const SHOWCASE = ['kale-caesar', 'med-bowl', 'salmon-dill', 'shawarma-bowl', 'ginger-beef', 'black-bean-tacos']
    .map((id) => RECIPES.find((recipe) => recipe.id === id))
    .filter((recipe): recipe is NonNullable<typeof recipe> => Boolean(recipe));

  const STEPS = [
    { n: 1, title: 'Say what’s in the fridge', body: 'One-tap staples, a quick search for the rest — or skip it entirely. Knowing what you own is what makes the savings real.' },
    { n: 2, title: 'Pick what sounds good', body: 'Meals that use up what’s about to spoil come first. Tap what you fancy, or tap “Pick for me” and let it choose.' },
    { n: 3, title: 'Send it to DoorDash', body: 'One list, whole packages, whatever your kitchen already covered taken off. A cart, not an order — you check out.' }
  ];

  const POINTS = [
    { title: 'Nothing to keep up with', body: 'No subscription, no account, no streaks, nothing stored on a server. Come back in a week or in three months — it works the same either way.' },
    { title: 'Cooks the perishables first', body: 'Your kale has three days left; the recommendations know. Meals that rescue it come first with the reason on the card.' },
    { title: 'Counts the whole package', body: 'You can’t buy six ounces of rice. It prices the bag you’d actually put in the basket — and tells you what’s left over.' }
  ];

  /** The craving box. Whatever is typed here is waiting in step 2's search. */
  let craving = $state('');

  function makeAPlan(event: SubmitEvent) {
    event.preventDefault();
    store.setCraving(craving.trim());
    goto('/fridge');
  }
</script>

<svelte:head>
  <title>Pantry Pilot — Meal-kit convenience, grocery-store economics</title>
  <meta name="description" content="Say what you feel like eating, tell us what's in the fridge, and send one low-waste grocery order to DoorDash." />
</svelte:head>

<main class="landing">
  <section class="hero" id="top">
    <div class="hero-inner">
      <div class="hero-copy">
        <h1>Meals that<br /><em>use what you have.</em></h1>
        <p>Fridge, pick, order. Three steps to a week of meals and one low-waste grocery run — and “I don’t care, pick for me” is always an option.</p>
        <!-- The input IS the call to action. Typing is optional; the button works blank. -->
        <form class="hero-ask" onsubmit={makeAPlan}>
          <label class="sr-only" for="craving">What do you feel like eating?</label>
          <input id="craving" bind:value={craving} placeholder="What do you feel like? Tacos, salmon, something quick…" />
          <button class="btn btn-primary" type="submit">Make a plan <ArrowRight size={16} /></button>
        </form>
        <ul class="hero-points">
          <li><Check size={15} /> No subscription, no account</li>
          <li><Check size={15} /> Three steps, or just “pick for me”</li>
          <li><Check size={15} /> Real packages, real prices</li>
        </ul>
      </div>
      <div class="hero-art" aria-hidden="true">
        <img src="/images/pantry-pilot-hero.jpg" alt="" fetchpriority="high" />
      </div>
    </div>
  </section>

  <section class="band" id="how">
    <div class="band-inner">
      <header class="band-head">
        <span class="band-kicker">How it works</span>
        <h2>Three steps, then you’re done.</h2>
        <p>No planning ritual to maintain. Open it when you want food, close it when you’ve ordered.</p>
      </header>
      <ol class="steps-grid">
        {#each STEPS as step (step.n)}
          <li>
            <span class="step-num">{step.n}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        {/each}
      </ol>
    </div>
  </section>

  <section class="band band-cream" id="why">
    <div class="band-inner">
      <header class="band-head">
        <span class="band-kicker">Why it’s different</span>
        <h2>Built around the food you already own.</h2>
      </header>
      <div class="points-grid">
        {#each POINTS as point (point.title)}
          <article>
            <span class="point-mark"><Leaf size={16} /></span>
            <h3>{point.title}</h3>
            <p>{point.body}</p>
          </article>
        {/each}
      </div>
    </div>
  </section>

  <section class="band" id="meals">
    <div class="band-inner">
      <header class="band-head band-head-row">
        <div>
          <span class="band-kicker">The meals</span>
          <h2>{RECIPES.length} of them, all shoppable.</h2>
          <p>Real recipes with real ingredient lists — every one priced down to the package.</p>
        </div>
        <a class="btn btn-secondary" href="/pick">See them all <ArrowRight size={15} /></a>
      </header>
      <div class="showcase">
        {#each SHOWCASE as recipe (recipe.id)}
          <a class="showcase-card" href="/pick" style={`background-image:linear-gradient(180deg,transparent 40%,rgba(8,25,17,.85)),url(${recipe.image})`}>
            <h3>{recipe.name}</h3>
            <span><Clock3 size={12} /> {recipe.minutesEstimated ? '~' : ''}{recipe.minutes} min</span>
          </a>
        {/each}
      </div>
    </div>
  </section>

  <section class="closing">
    <div class="closing-inner">
      <h2>Ready to cook what you’ve got?</h2>
      <p>Three steps. You can change anything, and skip most of it.</p>
      <a class="btn btn-primary" href="/fridge">Make a plan <ArrowRight size={16} /></a>
    </div>
  </section>
</main>

<style>
  .hero-ask {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
    margin: var(--space-4) 0;
  }
  .hero-ask input {
    flex: 1 1 260px;
    min-height: var(--target);
    padding: 0 var(--space-3);
    border: 1px solid var(--line-control);
    border-radius: var(--radius);
    background: var(--paper);
    font: inherit;
    font-size: var(--text-base);
  }
  .sr-only {
    position: absolute;
    width: 1px; height: 1px;
    padding: 0; margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>
