<script lang="ts">
  import { onMount } from 'svelte';

  export let active = false;

  interface YouTubePlayer {
    destroy(): void;
    mute(): void;
    playVideo(): void;
    seekTo(seconds: number, allowSeekAhead: boolean): void;
    setVolume(volume: number): void;
    unMute(): void;
  }

  interface YouTubeApi {
    Player: new (
      element: HTMLElement,
      options: {
        videoId: string;
        width: number;
        height: number;
        playerVars: Record<string, string | number>;
        events: {
          onAutoplayBlocked: () => void;
          onError: (event: { data: number }) => void;
          onReady: (event: { target: YouTubePlayer }) => void;
          onStateChange: (event: { data: number }) => void;
        };
      },
    ) => YouTubePlayer;
  }

  let host: HTMLDivElement;
  let player: YouTubePlayer | null = null;
  let ready = false;
  let primed = false;
  let primeRequested = false;
  let playerState = -1;
  let playerError = 0;
  let autoplayBlocked = false;
  let lastActive: boolean | null = null;

  $: syncPlayback(ready, active);

  function loadYouTubeApi(): Promise<YouTubeApi> {
    const browserWindow = window as Window & {
      YT?: YouTubeApi;
      onYouTubeIframeAPIReady?: () => void;
    };
    if (browserWindow.YT?.Player) return Promise.resolve(browserWindow.YT);
    return new Promise((resolve) => {
      const previousReady = browserWindow.onYouTubeIframeAPIReady;
      browserWindow.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        if (browserWindow.YT) resolve(browserWindow.YT);
      };
      if (!document.querySelector('script[data-tour-youtube-api]')) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.dataset.tourYoutubeApi = 'true';
        document.head.append(script);
      }
    });
  }

  function syncPlayback(isReady: boolean, shouldPlay: boolean): void {
    if (!isReady || !player || lastActive === shouldPlay) return;
    lastActive = shouldPlay;
    if (shouldPlay) {
      player.seekTo(0, true);
      player.setVolume(72);
      player.unMute();
      player.playVideo();
    } else {
      player.mute();
      player.playVideo();
    }
  }

  export function prime(): void {
    primeRequested = true;
    if (!ready || !player || primed) return;
    primed = true;
    // Run an inaudible, unmuted play call inside the Take a Tour click. This
    // grants the persistent player audible playback permission without leaking
    // music into the early chapters.
    player.setVolume(0);
    player.unMute();
    player.playVideo();
    window.setTimeout(() => {
      if (!player || active) return;
      player.mute();
      player.setVolume(72);
    }, 0);
  }

  onMount(() => {
    let disposed = false;
    void loadYouTubeApi().then((api) => {
      if (disposed) return;
      player = new api.Player(host, {
        videoId: '-VIZpkiwZcg',
        width: 200,
        height: 200,
        playerVars: {
          autoplay: 1,
          controls: 0,
          loop: 1,
          mute: 1,
          origin: window.location.origin,
          playlist: '-VIZpkiwZcg',
          playsinline: 1,
        },
        events: {
          onAutoplayBlocked: () => (autoplayBlocked = true),
          onError: (event) => (playerError = event.data),
          onReady: (event) => {
            player = event.target;
            player.mute();
            player.setVolume(72);
            player.playVideo();
            ready = true;
            lastActive = null;
            if (primeRequested) prime();
          },
          onStateChange: (event) => (playerState = event.data),
        },
      });
    });
    return () => {
      disposed = true;
      player?.destroy();
      player = null;
    };
  });
</script>

<div
  class="tour-background-music"
  data-ready={ready}
  data-primed={primed}
  data-player-state={playerState}
  data-player-error={playerError}
  data-autoplay-blocked={autoplayBlocked}
  aria-hidden="true"
>
  <div bind:this={host}></div>
</div>
