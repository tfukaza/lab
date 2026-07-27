<script lang="ts">
  import Wordmark from './Wordmark.svelte';
  import painterlyShaderPreview from './assets/painterly-shader.png';

  const experiments = [
    {
      title: 'Painterly Shader',
      description: 'How do you render objects as if they were painted by hand?',
      href: '/experiments/painterly-shader/',
      image: painterlyShaderPreview,
      alt: 'Reflective geometric objects arranged in a bright procedural meadow',
      objectPosition: '50% 50%',
      available: true,
    },
    {
      title: 'Agentic Interview',
      description: 'Can an AI be the best pal for your mock interviews?',
      href: '/experiments/interview/',
      image: null,
      alt: 'Agentic Interview is coming soon',
      objectPosition: '50% 0%',
      available: false,
    },
  ] as const;

  const comingSoonGrid = Array.from({ length: 160 }, (_, index) => index);
</script>

<svelte:head>
  <title>Exist Lab</title>
  <meta
    name="description"
    content="Tomoki's assortment of playful browser experiments."
  />
</svelte:head>

<main>
  <header class="hero">
    <h1 class="sr-only">Exist Lab</h1>
    <div class="hero-copy">
      <Wordmark text="Exist.Lab" label="Exist Lab" />
      <p>Tomoki’s assortment of fun web experiments</p>
    </div>
  </header>

  <section class="experiment-list" aria-labelledby="experiments-title">
    <h2 id="experiments-title" class="sr-only">Experiments</h2>

    {#each experiments as experiment}
      <article class="experiment" data-status={experiment.available ? 'available' : 'coming-soon'}>
        {#if experiment.available}
          <a class="experiment-card" href={experiment.href} aria-label={`Open ${experiment.title}`}>
            <img
              src={experiment.image}
              alt={experiment.alt}
              style:object-position={experiment.objectPosition}
            />
          </a>
        {:else}
          <div
            class="experiment-card coming-soon-card"
            role="img"
            aria-label={experiment.alt}
          >
            <div class="coming-soon-grid" aria-hidden="true">
              {#each comingSoonGrid as cell (cell)}
                <span>+</span>
              {/each}
            </div>
            <span class="coming-soon-label">Coming Soon</span>
          </div>
        {/if}

        <svelte:element
          this={experiment.available ? 'a' : 'div'}
          class="experiment-copy"
          href={experiment.available ? experiment.href : undefined}
        >
          <h3><Wordmark text={experiment.title} label="" /></h3>
          <p>{experiment.description}</p>
        </svelte:element>
      </article>
    {/each}
  </section>

  <footer>
    <span>Exist Lab</span>
    <span>More experiments are growing here.</span>
  </footer>
</main>
