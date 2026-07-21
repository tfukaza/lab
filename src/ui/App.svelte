<script lang="ts">
import { onMount } from 'svelte';
import {
  GUIDED_STAGES,
  type TerrainDebugView,
  type TerrainLayersConfigV27,
  type TerrainStageKey,
} from '../generator/config.js';
import {
  type CameraPreset,
  type TerrainLabDiagnostics,
  type TerrainLabProfileSuite,
  type TerrainLabStutterSoak,
  TerrainLabScene,
} from '../generator/scene.js';
import {
  createDefaultMeadowSoundConfig,
  type MeadowEnvironmentState,
  type MeadowSoundConfigV1,
  type MeadowSoundStatus,
  MeadowSoundscape,
  windSoundMix,
} from '../generator/meadow-soundscape.js';
import { compileGraph } from './graph/compile.js';
import {
  currentGraph,
  graph,
  onGraphChange,
  resetGraph,
  setKindLadder,
  type GraphChangeClass,
} from './graph/store.js';
import TopBar from './TopBar.svelte';
import ViewportPane from './ViewportPane.svelte';
import NodeCanvasPane from './NodeCanvasPane.svelte';

const visibleStageKeys: readonly TerrainStageKey[] = ['bladeCover', 'flowerCover', 'leafCover'];
const visibleGuidedStages = GUIDED_STAGES
  .filter((stage) => stage.key !== 'base' && visibleStageKeys.includes(stage.key))
  .map((stage) => ({ ...stage, label: stage.label.replace(/^\d+\s+/, '') }));
const emptyDiagnostics: TerrainLabDiagnostics = {
  fps: 0,
  frameMs: 0,
  frameP95Ms: 0,
  frameP99Ms: 0,
  frameMaxMs: 0,
  framesOver25Ms: 0,
  framesOver33Ms: 0,
  gpuFrameMs: 0,
  drawCalls: 0,
  activeMeshes: 0,
  textures: 0,
  shaderVariant: 'loading',
  textureSamples: 0,
  groundCoverInstances: 0,
  bladeCoverInstances: 0,
  flowerCoverInstances: 0,
  leafCoverInstances: 0,
  shaderCompileMs: 0,
  ready: false,
};

let canvas: HTMLCanvasElement;
let renderer: TerrainLabScene | null = null;
let soundscape: MeadowSoundscape | null = null;
let compiled = compileGraph(currentGraph()).config;
let soundConfig = createDefaultMeadowSoundConfig();
let soundStatus: MeadowSoundStatus = 'locked';
let debugView: TerrainDebugView = 'final';
let guidedStage: TerrainStageKey | 'base' | null = null;
let referenceMode = false;
let photoOpMode = false;
let autoFlyby = false;
let captureLabel = 'Capture PNG';
let diagnostics = emptyDiagnostics;
let errorMessage = '';
let copyLabel = 'Copy JSON';
let splitOrientation: 'vertical' | 'horizontal' = 'vertical';
let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let profileResult: TerrainLabProfileSuite | null = null;
let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let soakResult: TerrainLabStutterSoak | null = null;
let soakCopyLabel = 'Copy soak JSON';
$: exportJson = JSON.stringify({ formatVersion: 1, graph: $graph, compiled }, null, 2);
$: windAudioActive = windSoundMix(soundEnvironment(compiled)).active;

let rafHandle: number | null = null;
let debounceHandle: number | null = null;

function applyCompiled(): void {
  renderer?.apply(compiled, debugView, referenceMode);
  soundscape?.apply(soundConfig, soundEnvironment(compiled));
}

// Graph edits recompile immediately; live (uniform-only) changes apply on the
// next frame while rebuild-class changes coalesce behind a short debounce so
// slider drags cost one instance rebuild, not one per input event.
function handleGraphChange(changeClass: GraphChangeClass): void {
  if (changeClass === 'layout') return;
  compiled = compileGraph(currentGraph()).config;
  referenceMode = false;
  if (changeClass === 'live') {
    if (rafHandle !== null) return;
    rafHandle = requestAnimationFrame(() => {
      rafHandle = null;
      applyCompiled();
    });
  } else {
    if (debounceHandle !== null) window.clearTimeout(debounceHandle);
    debounceHandle = window.setTimeout(() => {
      debounceHandle = null;
      applyCompiled();
    }, 120);
  }
}

onMount(() => {
  try {
    renderer = new TerrainLabScene(canvas, compiled, (message) => (errorMessage = message));
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
  }
  soundscape = new MeadowSoundscape(
    (status) => (soundStatus = status),
    (message) => (errorMessage = message),
  );
  soundscape.apply(soundConfig, soundEnvironment(compiled));
  const unsubscribeGraph = onGraphChange(handleGraphChange);
  const activateSound = (): void => {
    if (soundConfig.enabled) void soundscape?.activate();
  };
  window.addEventListener('pointerdown', activateSound, { once: true });
  window.addEventListener('keydown', activateSound, { once: true });
  let idlePending = false;
  let idleId: number | null = null;
  let idleUsesCallback = false;
  const refreshDiagnostics = (): void => {
    if (idlePending || profileStatus === 'running' || captureLabel === 'Capturing…') return;
    idlePending = true;
    const update = (): void => {
      idlePending = false;
      idleId = null;
      if (renderer) diagnostics = renderer.getDiagnostics();
    };
    if (typeof window.requestIdleCallback === 'function') {
      idleUsesCallback = true;
      idleId = window.requestIdleCallback(update, { timeout: 500 });
    } else {
      idleUsesCallback = false;
      idleId = window.setTimeout(update, 0);
    }
  };
  refreshDiagnostics();
  const interval = window.setInterval(refreshDiagnostics, 1000);
  return () => {
    unsubscribeGraph();
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    if (debounceHandle !== null) window.clearTimeout(debounceHandle);
    window.removeEventListener('pointerdown', activateSound);
    window.removeEventListener('keydown', activateSound);
    window.clearInterval(interval);
    if (idleId !== null) {
      if (idleUsesCallback) window.cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
    }
    renderer?.dispose();
    renderer = null;
    void soundscape?.dispose();
    soundscape = null;
  };
});

function soundEnvironment(value: TerrainLayersConfigV27): MeadowEnvironmentState {
  const hasEnabled = (kind: 'blades' | 'leaves'): boolean =>
    value.layers.some((layer) => layer.kind === kind && layer.enabled);
  let leafWindInfluence = 0;
  for (const layer of value.layers)
    if (layer.kind === 'leaves' && layer.enabled)
      leafWindInfluence = Math.max(leafWindInfluence, layer.params.windInfluence);
  return {
    windTiltDegrees: value.wind.tiltDegrees,
    windSpeed: value.wind.speed,
    bladeCover: value.stages.bladeCover && hasEnabled('blades'),
    leafCover: value.stages.leafCover && hasEnabled('leaves'),
    leafWindInfluence,
  };
}

function applySound(next: MeadowSoundConfigV1): void {
  soundConfig = next;
  soundscape?.apply(soundConfig, soundEnvironment(compiled));
}

function chooseGuidedStage(stage: TerrainStageKey | 'base'): void {
  guidedStage = stage;
  setKindLadder(stage);
}

function chooseDebugView(event: Event): void {
  debugView = (event.currentTarget as HTMLSelectElement).value as TerrainDebugView;
  referenceMode = false;
  renderer?.apply(compiled, debugView, false);
}

function showProductionReference(): void {
  referenceMode = true;
  debugView = 'final';
  renderer?.apply(compiled, debugView, true);
}

function resetAll(): void {
  if (autoFlyby) renderer?.setAutoFlyby(false);
  autoFlyby = false;
  debugView = 'final';
  guidedStage = null;
  resetGraph();
  applySound(createDefaultMeadowSoundConfig());
  void soundscape?.activate();
}

function toggleSplitOrientation(): void {
  splitOrientation = splitOrientation === 'vertical' ? 'horizontal' : 'vertical';
}

function togglePhotoOp(): void {
  if (!photoOpMode && autoFlyby) {
    renderer?.setAutoFlyby(false);
    autoFlyby = false;
  }
  photoOpMode = !photoOpMode;
  renderer?.setPhotoOpMode(photoOpMode);
}

function chooseCameraPreset(preset: CameraPreset): void {
  autoFlyby = false;
  photoOpMode = false;
  renderer?.setCameraPreset(preset);
}

function toggleAutoFlyby(): void {
  autoFlyby = !autoFlyby;
  if (autoFlyby) photoOpMode = false;
  renderer?.setAutoFlyby(autoFlyby);
}

async function capturePhotoOp(): Promise<void> {
  if (!renderer) return;
  if (autoFlyby) {
    renderer.setAutoFlyby(false);
    autoFlyby = false;
  }
  photoOpMode = true;
  captureLabel = 'Capturing…';
  try {
    await renderer.capturePhotoOp();
    captureLabel = 'Saved';
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    captureLabel = 'Capture failed';
  }
  window.setTimeout(() => (captureLabel = 'Capture PNG'), 1200);
}

async function runProfiler(): Promise<void> {
  if (!renderer || profileStatus === 'running' || soakStatus === 'running') return;
  profileStatus = 'running';
  profileResult = null;
  try {
    profileResult = await renderer.runProfileSuite();
    profileStatus = 'complete';
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    profileStatus = 'failed';
  }
}

async function runOrCancelStutterSoak(): Promise<void> {
  if (!renderer) return;
  if (soakStatus === 'running') {
    renderer.cancelStutterSoak();
    return;
  }
  if (profileStatus === 'running') return;
  const previousAutoFlyby = autoFlyby;
  soakStatus = 'running';
  soakResult = null;
  autoFlyby = true;
  try {
    soakResult = await renderer.runStutterSoak();
    soakStatus = 'complete';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'Stutter soak cancelled') soakStatus = 'idle';
    else {
      errorMessage = message;
      soakStatus = 'failed';
    }
  } finally {
    autoFlyby = previousAutoFlyby;
  }
}

async function copySoakJson(): Promise<void> {
  if (!soakResult) return;
  await navigator.clipboard.writeText(JSON.stringify(soakResult, null, 2));
  soakCopyLabel = 'Copied';
  window.setTimeout(() => (soakCopyLabel = 'Copy soak JSON'), 1200);
}

async function copyJson(): Promise<void> {
  await navigator.clipboard.writeText(exportJson);
  copyLabel = 'Copied';
  window.setTimeout(() => (copyLabel = 'Copy JSON'), 1200);
}
</script>

<main class="terrain-lab" data-ready={diagnostics.ready} data-shader-variant={diagnostics.shaderVariant} data-reference={referenceMode} data-photo-op={photoOpMode} data-auto-flyby={autoFlyby} data-cover-instances={diagnostics.groundCoverInstances} data-blade-instances={diagnostics.bladeCoverInstances} data-flower-instances={diagnostics.flowerCoverInstances} data-leaf-instances={diagnostics.leafCoverInstances} data-profile-status={profileStatus} data-soak-status={soakStatus} data-audio-status={soundStatus} data-audio-time={soundConfig.timeOfDayHours} data-wind-audio-active={windAudioActive}>
  <TopBar
    {referenceMode}
    {photoOpMode}
    {captureLabel}
    {copyLabel}
    {splitOrientation}
    soakRunning={soakStatus === 'running'}
    onReference={showProductionReference}
    onTogglePhotoOp={togglePhotoOp}
    onCapture={capturePhotoOp}
    onReset={resetAll}
    onCopyJson={copyJson}
    onToggleSplit={toggleSplitOrientation}
  />

  <nav class="stage-strip" aria-label="Guided terrain stages">
    {#each visibleGuidedStages as stage}
      <button class:active={guidedStage === stage.key && !referenceMode} title={stage.description} on:click={() => chooseGuidedStage(stage.key)}>
        <span>{stage.label}</span><small>{stage.description}</small>
      </button>
    {/each}
  </nav>

  {#if errorMessage}
    <div class="error-banner" role="alert">{errorMessage}</div>
  {/if}

  <div class="workspace" data-split={splitOrientation}>
    <ViewportPane
      bind:canvas
      {diagnostics}
      {debugView}
      {autoFlyby}
      {photoOpMode}
      {profileStatus}
      {profileResult}
      {soakStatus}
      {soakResult}
      {soakCopyLabel}
      onCameraPreset={chooseCameraPreset}
      onToggleFlyby={toggleAutoFlyby}
      onDebugView={chooseDebugView}
      onRunProfiler={runProfiler}
      onToggleSoak={runOrCancelStutterSoak}
      onCopySoak={copySoakJson}
    />
    <NodeCanvasPane />
  </div>
</main>
