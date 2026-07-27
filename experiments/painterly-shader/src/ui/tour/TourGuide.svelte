<script lang="ts">
  import { onMount } from 'svelte';
  import type { IllustrationTourDefinition } from './illustration-tour.js';
  import {
    GRASS_VIDEO_CREDITS,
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
  let veilStrength = 0;
  const musicChapterIds = new Set(['music', 'credits']);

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
    veilStrength = state.veilStrength;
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

  export function scrollByDelta(deltaY: number): void {
    if (!scroller || !Number.isFinite(deltaY)) return;
    scroller.scrollTop += deltaY;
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

  function chapterStyle(index: number): string {
    const distance = index - progress;
    const proximity = Math.max(0, 1 - Math.abs(distance));
    const scale = 0.94 + proximity * 0.06;
    const opacity = 0.18 + proximity * 0.82;
    const shift = Math.max(-28, Math.min(28, distance * 28));
    return `--tour-card-opacity:${opacity};--tour-card-scale:${scale};--tour-card-shift:${shift}px`;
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
  <div
    class="tour-transition-veil"
    style:opacity={veilStrength}
    aria-hidden="true"
  ></div>

  {#if musicChapterIds.has(definition.chapters[activeIndex]?.id ?? '')}
    <iframe
      class="tour-background-music"
      src={TOUR_MUSIC_CREDIT.embedUrl}
      title={`${TOUR_MUSIC_CREDIT.title} by ${TOUR_MUSIC_CREDIT.performer}`}
      allow="autoplay; encrypted-media"
      aria-hidden="true"
      tabindex="-1"
    ></iframe>
  {/if}

  <div class="tour-controls">
    <button class="tour-exit" type="button" on:click={onExit}>Skip Tour <span aria-hidden="true">×</span></button>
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
        style={chapterStyle(index)}
        data-tour-chapter={chapter.id}
        aria-current={index === activeIndex ? 'step' : undefined}
      >
        <div class="tour-chapter-card">
          <p class="tour-kicker">{chapter.kicker}</p>
          {#if chapter.id === 'credits'}
            <div class="tour-credit-sequence" aria-label="Credits">
              <div class="tour-credit-beat" style="--credit-index:0">
                <strong>Painterly Shader</strong>
                <span>Created by Tomoki Fukazawa</span>
              </div>
              {#each GRASS_VIDEO_CREDITS as credit, creditIndex (credit.videoUrl)}
                <div
                  class="tour-credit-beat"
                  style={`--credit-index:${creditIndex + 1}`}
                >
                  <small>Visual technique reference</small>
                  <strong>{credit.title}</strong>
                  <span>by {credit.author}</span>
                </div>
              {/each}
              <div class="tour-credit-beat" style="--credit-index:3">
                <small>Music</small>
                <strong>{TOUR_MUSIC_CREDIT.title}</strong>
                <span>performed by {TOUR_MUSIC_CREDIT.performer}</span>
              </div>
              <div class="tour-credit-beat" style="--credit-index:4">
                <strong>Node UI powered by Snap Engine</strong>
              </div>
            </div>
          {:else}
            <p>{chapter.body}</p>
          {/if}
          <div class="tour-chapter-actions">
            <span>{String(index + 1).padStart(2, '0')} / {String(definition.chapters.length).padStart(2, '0')}</span>
            {#if index === definition.chapters.length - 1}
              <button class="primary" type="button" on:click={onExit}>Return to Painterly Shader</button>
            {:else}
              <span class="tour-scroll-hint">Scroll to continue ↓</span>
            {/if}
          </div>
        </div>
      </article>
    {/each}
  </div>

  <nav class="tour-progress" aria-label="Tour progress">
    {#each definition.chapters as chapter, index}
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
