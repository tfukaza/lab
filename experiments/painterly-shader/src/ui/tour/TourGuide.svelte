<script lang="ts">
  import { onMount } from 'svelte';
  import type { IllustrationTourDefinition } from './illustration-tour.js';
  import {
    CREATOR_CREDIT,
    GRASS_VIDEO_CREDITS,
    SNAP_ENGINE_CREDIT,
    TOUR_MUSIC_CREDIT,
  } from '../credits.js';
  import {
    resolveTourScrollState,
    type TourScrollState,
  } from './tour-scroll.js';

  export let definition: IllustrationTourDefinition;
  export let activeIndex = 0;
  export let onProgress: (state: TourScrollState) => void;
  export let onExit: () => void;

  let scroller: HTMLElement;
  let frame: number | null = null;
  let progress = 0;
  $: activeChapterId = definition.chapters[activeIndex]?.id ?? '';
  $: numberedChapterCount = definition.chapters.filter(
    (chapter) => chapter.id !== 'credits',
  ).length;
  $: progressChapters = definition.chapters.filter(
    (chapter) => chapter.id !== 'credits',
  );

  function reducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function publishProgress(): void {
    frame = null;
    const state = resolveTourScrollState(
      scroller.scrollTop,
      scroller.clientHeight,
      definition.chapters.length,
      reducedMotion(),
    );
    progress = state.progress;
    onProgress(state);
  }

  function handleScroll(): void {
    if (frame !== null) return;
    frame = requestAnimationFrame(publishProgress);
  }

  function goTo(index: number): void {
    const next = Math.max(0, Math.min(definition.chapters.length - 1, index));
    scroller.scrollTo({
      top: next * scroller.clientHeight,
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      onExit();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      goTo(activeIndex + 1);
    }
    if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      goTo(activeIndex - 1);
    }
  }

  onMount(() => {
    scroller.focus();
    publishProgress();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
    };
  });
</script>

<svelte:window on:keydown={handleKeydown} />

<div
  class="tour-guide"
  data-chapter={definition.chapters[activeIndex]?.id}
  data-progress={progress.toFixed(3)}
>
  <div class="tour-controls">
    {#if activeChapterId !== 'credits'}
      <button class="tour-exit" type="button" on:click={onExit}>End Tour <span aria-hidden="true">×</span></button>
    {/if}
  </div>

  <div
    class="tour-story"
    bind:this={scroller}
    tabindex="-1"
    on:scroll={handleScroll}
    aria-label="Illustration Meadow tour chapters"
  >
    {#each definition.chapters as chapter, index}
      <article
        class:active={index === activeIndex}
        class="tour-chapter"
        data-tour-chapter={chapter.id}
        aria-current={index === activeIndex ? 'step' : undefined}
      >
        {#if chapter.id !== 'credits'}
          <div class="tour-chapter-card">
            <p class="tour-kicker">{chapter.kicker}</p>
            <p>{chapter.body}</p>
            <div class="tour-chapter-actions">
              <span>{String(index + 1).padStart(2, '0')} / {String(numberedChapterCount).padStart(2, '0')}</span>
              <span class="tour-scroll-hint">Scroll to continue ↓</span>
            </div>
          </div>
        {/if}
      </article>
    {/each}
  </div>

  {#if activeChapterId === 'credits'}
    <div class="tour-credits-overlay">
      <div class="tour-credit-sequence" aria-label="Credits">
        <a
          class="tour-credit-beat"
          style="--credit-index:0"
          href={CREATOR_CREDIT.url}
          target="_blank"
          rel="noreferrer"
        >
          <strong>Painterly Shader</strong>
          <span>Created by {CREATOR_CREDIT.name}</span>
        </a>
        {#each GRASS_VIDEO_CREDITS as credit, creditIndex (credit.videoUrl)}
          <a
            class="tour-credit-beat"
            style={`--credit-index:${creditIndex + 1}`}
            href={credit.videoUrl}
            target="_blank"
            rel="noreferrer"
          >
            <small>Visual technique reference</small>
            <strong>{credit.title}</strong>
            <span>by {credit.author}</span>
          </a>
        {/each}
        <a
          class="tour-credit-beat"
          style="--credit-index:3"
          href={TOUR_MUSIC_CREDIT.videoUrl}
          target="_blank"
          rel="noreferrer"
        >
          <small>Music</small>
          <strong>{TOUR_MUSIC_CREDIT.title}</strong>
          <span>performed by {TOUR_MUSIC_CREDIT.performer}</span>
        </a>
        <a
          class="tour-credit-beat"
          style="--credit-index:4"
          href={SNAP_ENGINE_CREDIT.url}
          target="_blank"
          rel="noreferrer"
        >
          <small>UI powered by</small>
          <strong>{SNAP_ENGINE_CREDIT.name}</strong>
        </a>
      </div>
      <button class="tour-final-exit" type="button" on:click={onExit}>
        End Tour
      </button>
    </div>
  {/if}

  <nav class="tour-progress" aria-label="Tour progress">
    {#each progressChapters as chapter, index}
      <button
        class:active={index === activeIndex}
        type="button"
        aria-label={`Go to ${chapter.title}`}
        aria-current={index === activeIndex ? 'step' : undefined}
        on:click={() => goTo(index)}
      ><span></span></button>
    {/each}
  </nav>

  <p class="tour-live" aria-live="polite">
    Phase {activeIndex + 1}: {definition.chapters[activeIndex]?.title}
  </p>
</div>
