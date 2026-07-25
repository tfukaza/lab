<script lang="ts">
import { onMount } from 'svelte';
import { type TerrainDebugView, type CompiledMeadow } from '../generator/config.js';
import type {
  CameraPreset,
  TerrainLabDiagnostics,
  TerrainLabProfileSuite,
  TerrainLabStutterSoak,
  TerrainPreviewState,
  TerrainLabScene,
} from '../generator/scene.js';
import {
  type MeadowSoundId,
  type MeadowEnvironmentState,
  type MeadowSoundConfigV2,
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
  type GraphChangeClass,
} from './graph/store.js';
import ViewportPane from './ViewportPane.svelte';
import NodeCanvasPane from './NodeCanvasPane.svelte';
import {
  currentEnvironment,
  onEnvironmentChange,
  resetEnvironment,
  setEnvironmentSound,
} from './environment/store.js';
import {
  clearStoredWorldEditorState,
  createDefaultWorldEditorState,
  loadStoredWorldEditorState,
  normalizeWorldEditorState,
  saveWorldEditorStateDebounced,
  type EditorCubeTool,
  type EditorVector3,
  type WorldEditorState,
} from './world-editor-state.js';
import { initialViewMode, nextViewMode, type ViewMode } from './view-mode.js';
import IntroOverlay from './IntroOverlay.svelte';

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
  shrubCoverInstances: 0,
  shrubVisibleInstances: 0,
  shrubCulledInstances: 0,
  shrubNearInstances: 0,
  shrubMidInstances: 0,
  shrubFarInstances: 0,
  shrubCardCount: 0,
  shrubLeafCardCount: 0,
  shrubVisibleCardCount: 0,
  shrubVisibleLeafCardCount: 0,
  shrubVisibleCoreTriangles: 0,
  shrubActiveVariants: 0,
  shrubShadowCasters: 0,
  shrubScaleBuckets: 0,
  shrubSurfaceArea: 0,
  shrubBuildMs: 0,
  shrubLoadState: 'idle',
  shrubSurfaceWarning: null,
  shrubDensityBudgetScale: 1,
  shaderCompileMs: 0,
  groundDisplacementMaximum: 0,
  groundDisplacementPhysical: false,
  terrainShadowCoverage: 0,
  terrainShadowBuildMs: 0,
  ready: false,
};

let canvas: HTMLCanvasElement;
let renderer: TerrainLabScene | null = null;
let soundscape: MeadowSoundscape | null = null;
let environmentConfig = currentEnvironment();
let compiled = compileGraph(currentGraph(), environmentConfig).compiled;
let soundConfig = environmentConfig.sound;
let soundStatus: MeadowSoundStatus = 'locked';
let debugView: TerrainDebugView = 'final';
let previewState: TerrainPreviewState = {
  layerId: null,
  windEnabled: false,
  viewFacingEnabled: true,
  normalDebugMode: 'off',
};
let referenceMode = false;
let autoFlyby = false;
let captureLabel = 'Capture PNG';
let diagnostics = emptyDiagnostics;
let errorMessage = '';
let copyNodesLabel = 'Copy Nodes';
let copyEnvironmentLabel = 'Copy Environment';
let viewMode: ViewMode = initialViewMode(window.location.search);
let introVisible = new URLSearchParams(window.location.search).get('intro') !== 'off';
let sceneReady = false;
let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let profileResult: TerrainLabProfileSuite | null = null;
let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let soakResult: TerrainLabStutterSoak | null = null;
let soakCopyLabel = 'Copy soak JSON';
const storedWorldEditorState = loadStoredWorldEditorState();
let worldEditorState = storedWorldEditorState ?? createDefaultWorldEditorState();
let cubeSelected = worldEditorState.cube.visible;
$: windAudioActive = windSoundMix(soundEnvironment(compiled)).active;
$: previewLayers = compiled.layers.map((layer) => ({
  id: layer.id,
  label: $graph.nodes.find((node) => node.id === layer.id)?.label ?? layer.id,
  kind: layer.kind,
}));
$: if (previewState.layerId && !compiled.layers.some((layer) => layer.id === previewState.layerId)) {
  previewState = { ...previewState, layerId: null };
  renderer?.setPreviewState(previewState);
}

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
  compiled = compileGraph(currentGraph(), environmentConfig).compiled;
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
  let disposed = false;
  let readyPoll: number | null = null;
  // Babylon and the scene stack load behind the intro overlay so first paint
  // is not blocked by the WebGL/shader code.
  void (async () => {
    try {
      const { TerrainLabScene } = await import('../generator/scene.js');
      // Guarantee one painted frame of the overlay before the long
      // constructor task blocks the main thread.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      if (disposed) return;
      renderer = new TerrainLabScene(
        canvas,
        compiled,
        (message) => (errorMessage = message),
        worldEditorState,
        (state, selected) => {
          worldEditorState = state;
          cubeSelected = selected;
          saveWorldEditorStateDebounced(state);
        },
        storedWorldEditorState === null,
      );
      // Replay UI state the user may have changed while the chunk loaded;
      // renderer?.* calls during that window were silent no-ops.
      renderer.setPreviewState(previewState);
      if (debugView !== 'final' || referenceMode) renderer.apply(compiled, debugView, referenceMode);
      readyPoll = window.setInterval(() => {
        if (renderer && renderer.getDiagnostics().ready) {
          sceneReady = true;
          if (readyPoll !== null) window.clearInterval(readyPoll);
          readyPoll = null;
        }
      }, 250);
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : String(error);
      sceneReady = true; // never softlock the intro; the error banner sits above it
    }
  })();
  soundscape = new MeadowSoundscape(
    (status) => (soundStatus = status),
    (message) => (errorMessage = message),
  );
  soundscape.apply(soundConfig, soundEnvironment(compiled));
  const unsubscribeGraph = onGraphChange(handleGraphChange);
  const unsubscribeEnvironment = onEnvironmentChange(() => {
    environmentConfig = currentEnvironment();
    soundConfig = environmentConfig.sound;
    compiled = compileGraph(currentGraph(), environmentConfig).compiled;
    renderer?.applyEnvironment(compiled);
    soundscape?.apply(soundConfig, soundEnvironment(compiled));
  });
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
    disposed = true;
    if (readyPoll !== null) window.clearInterval(readyPoll);
    unsubscribeGraph();
    unsubscribeEnvironment();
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

function soundEnvironment(value: CompiledMeadow): MeadowEnvironmentState {
  const bladeCover = value.layers.some((layer) => layer.kind === 'blades' && layer.enabled);
  const broadleafLayers = value.layers.filter(
    (layer): layer is Extract<(typeof value.layers)[number], { kind: 'foliage' }> =>
      layer.kind === 'foliage' && layer.enabled && layer.model.model === 'broadleaf',
  );
  let leafWindInfluence = 0;
  for (const layer of broadleafLayers)
    leafWindInfluence = Math.max(leafWindInfluence, layer.params.windInfluence);
  return {
    windTiltDegrees: value.wind.tiltDegrees,
    windSpeed: value.wind.speed,
    bladeCover: value.stages.bladeCover && bladeCover,
    leafCover: value.stages.leafCover && broadleafLayers.length > 0,
    leafWindInfluence,
  };
}

function applySound(next: MeadowSoundConfigV2): void {
  setEnvironmentSound(next);
}

function previewMeadowSound(sound: MeadowSoundId): void {
  void soundscape?.auditionSound(sound);
}

function chooseDebugView(event: Event): void {
  debugView = (event.currentTarget as HTMLSelectElement).value as TerrainDebugView;
  referenceMode = false;
  renderer?.apply(compiled, debugView, false);
}

function choosePreviewLayer(event: Event): void {
  const layerId = (event.currentTarget as HTMLSelectElement).value || null;
  previewState = { ...previewState, layerId };
  renderer?.setPreviewState(previewState);
}

function togglePreviewMotion(kind: 'wind' | 'viewFacing', enabled: boolean): void {
  previewState = {
    ...previewState,
    [kind === 'wind' ? 'windEnabled' : 'viewFacingEnabled']: enabled,
  };
  renderer?.setPreviewState(previewState);
}

function setPreviewNormalDebug(mode: TerrainPreviewState['normalDebugMode']): void {
  previewState = {
    ...previewState,
    normalDebugMode: mode,
    windEnabled: mode === 'off' ? previewState.windEnabled : false,
    // A view-facing ribbon aims its surface normal at the camera. In screen
    // space that 3D arrow collapses or projects radially along the blade,
    // which is a poor default for inspecting normal direction. Start normal
    // diagnostics from the authored ribbon; the checkbox remains available
    // when intentionally testing view-facing deformation.
    viewFacingEnabled: mode === 'off' ? previewState.viewFacingEnabled : false,
  };
  renderer?.setPreviewState(previewState);
}

function applyWorldEditorState(next: WorldEditorState, selectCube = cubeSelected): void {
  const normalized = normalizeWorldEditorState(next);
  if (!normalized) return;
  worldEditorState = normalized;
  cubeSelected = selectCube && normalized.cube.visible;
  saveWorldEditorStateDebounced(normalized);
  renderer?.setWorldEditorState(normalized, cubeSelected);
}

function chooseCubeTool(tool: EditorCubeTool): void {
  applyWorldEditorState(
    {
      ...structuredClone(worldEditorState),
      cube: { ...structuredClone(worldEditorState.cube), tool },
    },
    true,
  );
}

function toggleCubeVisibility(visible: boolean): void {
  applyWorldEditorState(
    {
      ...structuredClone(worldEditorState),
      cube: { ...structuredClone(worldEditorState.cube), visible },
    },
    visible,
  );
}

function toggleRustedCarVisibility(visible: boolean): void {
  applyWorldEditorState({
    ...structuredClone(worldEditorState),
    rustedCarVisible: visible,
  });
}

function toggleStopSignVisibility(visible: boolean): void {
  applyWorldEditorState({
    ...structuredClone(worldEditorState),
    stopSignVisible: visible,
  });
}

function toggleInteractionSphereVisibility(visible: boolean): void {
  applyWorldEditorState({
    ...structuredClone(worldEditorState),
    interactionSphereVisible: visible,
  });
}

function setCubeVector(
  kind: 'position' | 'size',
  axis: number,
  value: number,
): void {
  if (axis < 0 || axis > 2 || !Number.isFinite(value)) return;
  const next = structuredClone(worldEditorState);
  const vector = [...next.cube[kind]] as EditorVector3;
  vector[axis] = value;
  next.cube[kind] = vector;
  applyWorldEditorState(next, true);
}

function placeCubeOnGround(): void {
  renderer?.placeEditorCubeOnGround();
}

function resetCube(): void {
  renderer?.resetEditorCube();
}

function deselectCube(): void {
  renderer?.setEditorCubeSelected(false);
}

function resetAll(): void {
  if (autoFlyby) renderer?.setAutoFlyby(false);
  autoFlyby = false;
  debugView = 'final';
  previewState = {
    layerId: null,
    windEnabled: false,
    viewFacingEnabled: true,
    normalDebugMode: 'off',
  };
  renderer?.setPreviewState(previewState);
  resetGraph();
  resetEnvironment();
  clearStoredWorldEditorState();
  renderer?.resetWorldEditor();
  void soundscape?.activate();
}

function cycleViewMode(): void {
  viewMode = nextViewMode(viewMode);
}

function chooseCameraPreset(preset: CameraPreset): void {
  autoFlyby = false;
  renderer?.setCameraPreset(preset);
}

function toggleAutoFlyby(): void {
  autoFlyby = !autoFlyby;
  renderer?.setAutoFlyby(autoFlyby);
}

async function capturePng(): Promise<void> {
  if (!renderer) return;
  if (autoFlyby) {
    renderer.setAutoFlyby(false);
    autoFlyby = false;
  }
  captureLabel = 'Capturing…';
  try {
    await renderer.capturePng();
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

async function copyNodes(): Promise<void> {
  await navigator.clipboard.writeText(
    JSON.stringify({ formatVersion: 1, nodeConfig: currentGraph() }, null, 2),
  );
  copyNodesLabel = 'Copied';
  window.setTimeout(() => (copyNodesLabel = 'Copy Nodes'), 1200);
}

async function copyEnvironment(): Promise<void> {
  await navigator.clipboard.writeText(
    JSON.stringify({ formatVersion: 1, environmentConfig: currentEnvironment() }, null, 2),
  );
  copyEnvironmentLabel = 'Copied';
  window.setTimeout(() => (copyEnvironmentLabel = 'Copy Environment'), 1200);
}
</script>

<main class="terrain-lab" data-ready={diagnostics.ready} data-shader-variant={diagnostics.shaderVariant} data-reference={referenceMode} data-post-dof={environmentConfig.postProcessing.depthOfFieldEnabled} data-post-bloom={environmentConfig.postProcessing.bloomEnabled} data-auto-flyby={autoFlyby} data-cover-instances={diagnostics.groundCoverInstances} data-blade-instances={diagnostics.bladeCoverInstances} data-flower-instances={diagnostics.flowerCoverInstances} data-leaf-instances={diagnostics.leafCoverInstances} data-ground-displacement-max={diagnostics.groundDisplacementMaximum.toFixed(3)} data-ground-displacement-physical={diagnostics.groundDisplacementPhysical} data-terrain-shadow-coverage={diagnostics.terrainShadowCoverage.toFixed(4)} data-terrain-shadow-build-ms={diagnostics.terrainShadowBuildMs.toFixed(2)} data-profile-status={profileStatus} data-soak-status={soakStatus} data-audio-status={soundStatus} data-wind-audio-active={windAudioActive} data-editor-cube-visible={worldEditorState.cube.visible} data-editor-cube-selected={cubeSelected} data-editor-cube-tool={worldEditorState.cube.tool} data-editor-cube-position={worldEditorState.cube.position.join(',')} data-editor-cube-size={worldEditorState.cube.size.join(',')} data-rusted-car-visible={worldEditorState.rustedCarVisible} data-stop-sign-visible={worldEditorState.stopSignVisible} data-interaction-sphere-visible={worldEditorState.interactionSphereVisible}>
  {#if errorMessage}
    <div class="error-banner" role="alert">{errorMessage}</div>
  {/if}

  {#if introVisible}
    <IntroOverlay ready={sceneReady} ondismiss={() => (introVisible = false)} />
  {/if}

  <div class="workspace" data-view-mode={viewMode}>
    <ViewportPane
      bind:canvas
      {diagnostics}
      {debugView}
      {previewState}
      {previewLayers}
      {worldEditorState}
      {cubeSelected}
      {autoFlyby}
      {captureLabel}
      {profileStatus}
      {profileResult}
      {soakStatus}
      {soakResult}
      {soakCopyLabel}
      {viewMode}
      onCycleViewMode={cycleViewMode}
      onCameraPreset={chooseCameraPreset}
      onToggleFlyby={toggleAutoFlyby}
      onCapture={capturePng}
      onDebugView={chooseDebugView}
      onPreviewLayer={choosePreviewLayer}
      onPreviewMotion={togglePreviewMotion}
      onPreviewNormalDebug={setPreviewNormalDebug}
      onCubeTool={chooseCubeTool}
      onCubeVisibility={toggleCubeVisibility}
      onRustedCarVisibility={toggleRustedCarVisibility}
      onStopSignVisibility={toggleStopSignVisibility}
      onInteractionSphereVisibility={toggleInteractionSphereVisibility}
      onCubeVector={setCubeVector}
      onGroundCube={placeCubeOnGround}
      onResetCube={resetCube}
      onDeselectCube={deselectCube}
      onRunProfiler={runProfiler}
      onToggleSoak={runOrCancelStutterSoak}
      onCopySoak={copySoakJson}
    />
    <NodeCanvasPane
      {soundConfig}
      {soundStatus}
      {copyNodesLabel}
      {copyEnvironmentLabel}
      soakRunning={soakStatus === 'running'}
      onSound={applySound}
      onReset={resetAll}
      onCopyNodes={copyNodes}
      onCopyEnvironment={copyEnvironment}
      onPreviewSound={previewMeadowSound}
    />
  </div>
</main>
