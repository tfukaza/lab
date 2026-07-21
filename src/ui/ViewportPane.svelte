<script lang="ts">
import { TERRAIN_DEBUG_VIEWS, type TerrainDebugView } from '../generator/config.js';
import {
  CAMERA_PRESETS,
  type CameraPreset,
  type TerrainLabDiagnostics,
  type TerrainLabProfileSuite,
  type TerrainLabStutterSoak,
} from '../generator/scene.js';

export let canvas: HTMLCanvasElement;
export let diagnostics: TerrainLabDiagnostics;
export let debugView: TerrainDebugView;
export let autoFlyby = false;
export let photoOpMode = false;
export let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let profileResult: TerrainLabProfileSuite | null = null;
export let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let soakResult: TerrainLabStutterSoak | null = null;
export let soakCopyLabel = 'Copy soak JSON';
export let onCameraPreset: (preset: CameraPreset) => void;
export let onToggleFlyby: () => void;
export let onDebugView: (event: Event) => void;
export let onRunProfiler: () => void;
export let onToggleSoak: () => void;
export let onCopySoak: () => void;
</script>

<section class="viewport" aria-label="Terrain preview">
  <canvas bind:this={canvas} aria-label="Rendered terrain preview"></canvas>
  <div class="viewport-toolbar">
    <div class="camera-presets" aria-label="Camera presets">
      {#each CAMERA_PRESETS as preset}
        <button disabled={soakStatus === 'running'} on:click={() => onCameraPreset(preset)}>{preset}</button>
      {/each}
      <button class:active={autoFlyby} aria-pressed={autoFlyby} disabled={soakStatus === 'running'} on:click={onToggleFlyby}>Auto flyby</button>
    </div>
    <label>Debug view
      <select value={debugView} on:change={onDebugView}>
        {#each TERRAIN_DEBUG_VIEWS as view}<option value={view}>{view}</option>{/each}
      </select>
    </label>
  </div>
  <aside class="diagnostics" aria-label="Rendering diagnostics">
    <strong>{diagnostics.ready ? 'Ready' : 'Compiling'}</strong>
    <dl>
      <div><dt>FPS</dt><dd>{diagnostics.fps.toFixed(0)}</dd></div>
      <div><dt>Frame</dt><dd>{diagnostics.frameMs.toFixed(2)} ms</dd></div>
      <div><dt>p95</dt><dd>{diagnostics.frameP95Ms.toFixed(2)} ms</dd></div>
      <div><dt>p99</dt><dd>{diagnostics.frameP99Ms.toFixed(2)} ms</dd></div>
      <div><dt>Max</dt><dd>{diagnostics.frameMaxMs.toFixed(2)} ms</dd></div>
      <div><dt>≥25 ms</dt><dd>{diagnostics.framesOver25Ms}</dd></div>
      <div><dt>≥33 ms</dt><dd>{diagnostics.framesOver33Ms}</dd></div>
      <div><dt>GPU</dt><dd>{diagnostics.gpuFrameMs.toFixed(2)} ms</dd></div>
      <div><dt>Draw calls</dt><dd>{diagnostics.drawCalls}</dd></div>
      <div><dt>Active meshes</dt><dd>{diagnostics.activeMeshes}</dd></div>
      <div><dt>Textures</dt><dd>{diagnostics.textures}</dd></div>
      <div><dt>Est. samples</dt><dd>{diagnostics.textureSamples}</dd></div>
      <div><dt>Cover</dt><dd>{diagnostics.groundCoverInstances}</dd></div>
      <div><dt>Blades</dt><dd>{diagnostics.bladeCoverInstances}</dd></div>
      <div><dt>Flowers</dt><dd>{diagnostics.flowerCoverInstances}</dd></div>
      <div><dt>Leaves</dt><dd>{diagnostics.leafCoverInstances}</dd></div>
      <div><dt>Compile</dt><dd>{diagnostics.shaderCompileMs.toFixed(2)} ms</dd></div>
    </dl>
    <code>{diagnostics.shaderVariant}</code>
    <button class="profile-button" disabled={profileStatus === 'running' || soakStatus === 'running'} on:click={onRunProfiler}>
      {profileStatus === 'running' ? 'Profiling…' : 'Run profiler'}
    </button>
    {#if profileResult}
      <p class:target-hit={profileResult.target60} class="profile-target">
        p95 {profileResult.scenarios[0]!.frameP95Ms.toFixed(2)} ms · {profileResult.target60 ? 'no missed 60 Hz refreshes' : profileResult.gpuHeadroom60 ? 'GPU fits 60; refresh misses detected' : 'GPU below 60'}
      </p>
      <pre class="profile-results">{JSON.stringify(profileResult, null, 2)}</pre>
    {/if}
    <button class="profile-button" disabled={profileStatus === 'running'} on:click={onToggleSoak}>
      {soakStatus === 'running' ? 'Stop stutter soak' : 'Run stutter soak (10 min)'}
    </button>
    {#if soakResult}
      <p class:target-hit={soakResult.target60} class="profile-target">
        {soakResult.target60 ? '60 Hz soak passed' : 'Refresh misses detected'} · max {soakResult.frameMaxMs.toFixed(2)} ms
      </p>
      <button class="profile-button" on:click={onCopySoak}>{soakCopyLabel}</button>
      <pre class="profile-results soak-results">{JSON.stringify(soakResult, null, 2)}</pre>
    {/if}
  </aside>
  <p class="viewport-help">{photoOpMode ? 'Photo Op · Ground clipped to active grass · 1600 × 900 PNG' : 'Arrow keys move sphere · Middle-drag camera · Wheel to zoom · 256 × 256 units'}</p>
</section>
