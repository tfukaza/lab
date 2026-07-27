<script lang="ts">
  import Wordmark from './Wordmark.svelte';
  import painterlyShaderPreview from './assets/painterly-shader.png';
  import interviewPreview from './assets/interview-prep.png';

  const experiments = [
    {
      title: 'Painterly Shader',
      description: 'How do you render objects as if they were painted by hand?',
      href: '/experiments/painterly-shader/',
      image: painterlyShaderPreview,
      alt: 'Reflective geometric objects arranged in a bright procedural meadow',
      objectPosition: '50% 50%',
    },
    {
      title: 'Agentic Interview',
      description: 'Can an AI be the best pal for your mock interviews?',
      href: '/experiments/interview/',
      image: interviewPreview,
      alt: 'The Interview Prep level picker for mock system-design interviews',
      objectPosition: '50% 0%',
    },
  ] as const;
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
      <article class="experiment">
        <a class="experiment-card" href={experiment.href} aria-label={`Open ${experiment.title}`}>
          <img
            src={experiment.image}
            alt={experiment.alt}
            style:object-position={experiment.objectPosition}
          />
        </a>

        <a class="experiment-copy" href={experiment.href}>
          <h3><Wordmark text={experiment.title} label="" /></h3>
          <p>{experiment.description}</p>
        </a>
      </article>
    {/each}
  </section>

  <footer>
    <span>Exist Lab</span>
    <span>More experiments are growing here.</span>
  </footer>
</main>
