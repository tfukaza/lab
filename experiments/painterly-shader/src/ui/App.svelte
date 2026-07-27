<script lang="ts">
import { onMount } from 'svelte';
import { type TerrainDebugView, type CompiledMeadow } from '../generator/config.js';
import type { ShowcaseEffectsDebugView } from '../generator/showcase-effects-pipeline.js';
import type {
  CameraPreset,
  PainterlyShaderDiagnostics,
  PainterlyShaderProfileSuite,
  PainterlyShaderStutterSoak,
  TerrainPreviewState,
  PainterlyShaderScene,
  TerrainCameraState,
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
import MaterialEditorPane from './MaterialEditorPane.svelte';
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
import {
  initialAppMode,
  initialViewMode,
  nextViewMode,
  type AppMode,
  type ViewMode,
} from './view-mode.js';
import IntroOverlay from './IntroOverlay.svelte';
import TourMusicPlayer from './TourMusicPlayer.svelte';
import TourGuide from './tour/TourGuide.svelte';
import {
  createIllustrationTour,
  type IllustrationTourDefinition,
} from './tour/illustration-tour.js';
import type { TourScrollState } from './tour/tour-scroll.js';
import {
  clearStoredShowcaseMaterialState,
  createDefaultShowcaseMaterialState,
  loadStoredShowcaseMaterialState,
  normalizeShowcaseMaterialState,
  saveShowcaseMaterialStateDebounced,
  type ShowcaseMaterialState,
  type ShowcaseObjectId,
  type ShowcasePreviewMode,
} from './showcase-material-state.js';

const emptyDiagnostics: PainterlyShaderDiagnostics = {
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
  showcaseEffectsActive: false,
  showcaseSourceAttachments: 0,
  showcaseProbeDirty: 0,
  showcaseProbeQueued: 0,
  showcaseProbeInFlight: false,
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
  groundNormalStrength: 0,
  groundVertices: 0,
  ready: false,
  bladeRebuilds: 0,
  shrubRebuilds: 0,
};

let canvas: HTMLCanvasElement;
let renderer: PainterlyShaderScene | null = null;
let soundscape: MeadowSoundscape | null = null;
let environmentConfig = currentEnvironment();
let compiled = compileGraph(currentGraph(), environmentConfig).compiled;
let soundConfig = environmentConfig.sound;
let soundStatus: MeadowSoundStatus = 'locked';
let debugView: TerrainDebugView = 'final';
let showcaseEffectsDebugView: ShowcaseEffectsDebugView | null = null;
let showcaseEffectsDebugViews: readonly ShowcaseEffectsDebugView[] = [];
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
const appMode: AppMode = initialAppMode(window.location.search);
let viewMode: ViewMode = initialViewMode(window.location.search, appMode);
const hasExplicitViewMode = new URLSearchParams(window.location.search).has('view');
let viewModeWasChosen = false;
let introVisible = appMode === 'public';
let sceneReady = false;
let tourActive = false;
let tourLoading = false;
let tourDefinition: IllustrationTourDefinition | null = null;
let tourChapterIndex = 0;
let tourScrollProgress = 0;
let tourSoundEnabled = false;
let tourMusicEnabled = false;
let tourCameraState = '';
let tourMusicPlayer: { prime: () => void } | null = null;
let savedTourCamera: TerrainCameraState | null = null;
let applyingTourRendererState = false;
let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let profileResult: PainterlyShaderProfileSuite | null = null;
let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let soakResult: PainterlyShaderStutterSoak | null = null;
let soakCopyLabel = 'Copy soak JSON';
const storedWorldEditorState = loadStoredWorldEditorState();
let worldEditorState = storedWorldEditorState ?? createDefaultWorldEditorState();
let cubeSelected = worldEditorState.cube.visible;
const storedShowcaseMaterialState = loadStoredShowcaseMaterialState();
let showcaseMaterialState =
  storedShowcaseMaterialState ?? createDefaultShowcaseMaterialState();
let selectedShowcaseObject: ShowcaseObjectId | null = null;
let showcasePreviewMode: ShowcasePreviewMode = 'composite';
$: entryPhase =
  appMode === 'dev'
    ? 'editor'
    : introVisible
      ? !sceneReady
        ? 'loading'
        : tourLoading
          ? 'starting-tour'
          : tourActive
            ? 'revealing-tour'
            : 'landing'
      : tourActive
        ? 'tour'
        : 'editor';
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
  if (tourActive) return;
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
  const mobileEditorQuery = window.matchMedia('(max-width: 800px)');
  const syncResponsiveEditorLayout = (): void => {
    if (appMode !== 'dev' || hasExplicitViewMode || viewModeWasChosen) return;
    // "horizontal" is the editor's top/bottom split: the preview is above the
    // node or material editor, which is the useful orientation on a phone.
    viewMode = mobileEditorQuery.matches ? 'horizontal' : 'vertical';
  };
  syncResponsiveEditorLayout();
  mobileEditorQuery.addEventListener('change', syncResponsiveEditorLayout);
  // Babylon and the scene stack load behind the intro overlay so first paint
  // is not blocked by the WebGL/shader code.
  void (async () => {
    try {
      const [
        { PainterlyShaderScene },
        {
          DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
          SHOWCASE_EFFECTS_DEBUG_VIEWS,
        },
      ] = await Promise.all([
        import('../generator/scene.js'),
        import('../generator/showcase-effects-pipeline.js'),
      ]);
      showcaseEffectsDebugViews = SHOWCASE_EFFECTS_DEBUG_VIEWS;
      showcaseEffectsDebugView ??= DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW;
      // Guarantee one painted frame of the overlay before the long
      // constructor task blocks the main thread.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      if (disposed) return;
      renderer = new PainterlyShaderScene(
        canvas,
        compiled,
        (message) => (errorMessage = message),
        {
          initialWorldEditorState: worldEditorState,
          onWorldEditorChange: (state, selected) => {
            if (applyingTourRendererState) return;
            worldEditorState = state;
            cubeSelected = selected;
            saveWorldEditorStateDebounced(state);
          },
          groundInitialCube: storedWorldEditorState === null,
          initialShowcaseMaterialState: showcaseMaterialState,
          onShowcaseMaterialChange: (state) => {
            showcaseMaterialState = state;
            saveShowcaseMaterialStateDebounced(state);
          },
          onShowcaseSelectionChange: (objectId) => {
            selectedShowcaseObject = objectId;
          },
        },
      );
      // Replay UI state the user may have changed while the chunk loaded;
      // renderer?.* calls during that window were silent no-ops.
      renderer.setPreviewState(previewState);
      if (appMode === 'dev' && showcaseEffectsDebugView !== null)
        renderer.setShowcaseEffectsDebugView(showcaseEffectsDebugView);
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
    if (!tourActive) {
      renderer?.applyEnvironment(compiled);
      soundscape?.apply(soundConfig, soundEnvironment(compiled));
    }
  });
  const activateSound = (event: Event): void => {
    // pointerdown/keydown reaches window before a tour button's click handler
    // can set tourLoading. Never interpret that initiating gesture as a request
    // to begin the ordinary editor ambience.
    const startsTour = event.composedPath().some(
      (target) =>
        target instanceof HTMLElement &&
        target.hasAttribute('data-start-tour'),
    );
    if (
      !startsTour &&
      soundConfig.enabled &&
      !tourLoading &&
      (!tourActive || tourSoundEnabled)
    ) {
      void soundscape?.activate();
    }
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
    mobileEditorQuery.removeEventListener('change', syncResponsiveEditorLayout);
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

function applyTourCheckpoint(index: number, force = false): void {
  if (!renderer || !tourDefinition) return;
  const next = Math.max(0, Math.min(tourDefinition.chapters.length - 1, index));
  const chapter = tourDefinition.chapters[next];
  if (!chapter) return;
  if (!force && next === tourChapterIndex) return;
  tourChapterIndex = next;
  renderer.applyTourChapter(chapter.config, chapter.presentation);
  renderer.setTourCameraLocked(chapter.id === 'credits');
  const ambienceIndex = tourDefinition.chapters.findIndex(
    (candidate) => candidate.id === 'ambience',
  );
  const musicIndex = tourDefinition.chapters.findIndex(
    (candidate) => candidate.id === 'music',
  );
  tourSoundEnabled = ambienceIndex >= 0 && next >= ambienceIndex;
  tourMusicEnabled = musicIndex >= 0 && next >= musicIndex;
  const tourSound = {
    ...structuredClone(tourDefinition.environment.sound),
    enabled: tourDefinition.environment.sound.enabled && tourSoundEnabled,
  };
  soundscape?.apply(tourSound, soundEnvironment(chapter.config), !tourSoundEnabled);
  if (tourSoundEnabled) void soundscape?.activate();
}

function applyTourProgress(state: TourScrollState): void {
  if (!renderer || !tourDefinition) return;
  tourScrollProgress = state.progress;
  applyTourCheckpoint(state.activeIndex);
  const from = tourDefinition.chapters[state.fromIndex];
  const to = tourDefinition.chapters[state.toIndex];
  if (from && to) {
    renderer.scrubCamera(from.camera, to.camera, state.cameraProgress);
    const camera = renderer.captureCameraState();
    tourCameraState = [
      camera.alpha,
      camera.beta,
      camera.radius,
      ...camera.target,
    ].map((value) => value.toFixed(3)).join(',');
  }
}

function restoreEditorRendererState(): void {
  if (!renderer) return;
  renderer.cancelCameraTransition();
  renderer.finishTour();
  applyingTourRendererState = true;
  renderer.setPreviewState(previewState);
  renderer.setWorldEditorState(worldEditorState, cubeSelected);
  applyingTourRendererState = false;
  renderer.apply(compiled, debugView, referenceMode);
  tourSoundEnabled = false;
  tourMusicEnabled = false;
  soundscape?.apply(soundConfig, soundEnvironment(compiled));
  if (savedTourCamera) renderer.restoreCameraState(savedTourCamera, 0);
  savedTourCamera = null;
}

async function startTour(): Promise<string | null> {
  if (tourActive) return null;
  if (tourLoading) return 'The tour is already starting.';
  if (!renderer) return errorMessage || 'The scene is not ready yet.';
  tourMusicPlayer?.prime();
  tourLoading = true;
  soundscape?.apply(
    { ...structuredClone(soundConfig), enabled: false },
    soundEnvironment(compiled),
    true,
  );
  // Construct/resume the browser audio graph inside the click gesture, but
  // keep its master mix at zero until applyTourCheckpoint reaches ambience.
  void soundscape?.prime();
  try {
    tourDefinition ??= await createIllustrationTour();
    savedTourCamera = renderer.captureCameraState();
    if (autoFlyby) renderer.setAutoFlyby(false);
    autoFlyby = false;
    tourChapterIndex = 0;
    tourScrollProgress = 0;
    tourSoundEnabled = false;
    tourMusicEnabled = false;
    applyingTourRendererState = true;
    renderer.setSelectedShowcaseObject(null);
    renderer.setWorldEditorState(createDefaultWorldEditorState(), false);
    applyingTourRendererState = false;
    const finalChapter = tourDefinition.chapters.at(-1);
    if (!finalChapter) throw new Error('The tour has no chapters.');
    await renderer.prepareTour(finalChapter.config);
    finalChapter.camera = renderer.frameCameraStateToFieldBottom(
      finalChapter.camera,
    );
    tourActive = true;
    const first = tourDefinition.chapters[0]!;
    applyTourCheckpoint(0, true);
    renderer.restoreCameraState(first.camera, 0);
    // Keep the public shell opaque until Babylon has had a chance to paint the
    // first authored tour checkpoint behind it.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    return null;
  } catch (error) {
    applyingTourRendererState = false;
    tourActive = false;
    restoreEditorRendererState();
    const message = error instanceof Error ? error.message : String(error);
    errorMessage = message;
    return message;
  } finally {
    tourLoading = false;
  }
}

function exitTour(): void {
  if (!tourActive || !renderer) return;
  tourActive = false;
  restoreEditorRendererState();
  if (appMode === 'public') viewMode = 'vertical';
}

function chooseDebugView(event: Event): void {
  debugView = (event.currentTarget as HTMLSelectElement).value as TerrainDebugView;
  referenceMode = false;
  renderer?.apply(compiled, debugView, false);
}

function chooseShowcaseEffectsDebugView(event: Event): void {
  if (appMode !== 'dev') return;
  showcaseEffectsDebugView = (event.currentTarget as HTMLSelectElement)
    .value as ShowcaseEffectsDebugView;
  renderer?.setShowcaseEffectsDebugView(showcaseEffectsDebugView);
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

function applyShowcaseMaterialState(next: ShowcaseMaterialState): void {
  showcaseMaterialState = normalizeShowcaseMaterialState(next);
  saveShowcaseMaterialStateDebounced(showcaseMaterialState);
  renderer?.setShowcaseMaterialState(showcaseMaterialState);
}

function selectShowcaseObject(objectId: ShowcaseObjectId): void {
  renderer?.setSelectedShowcaseObject(objectId);
}

function previewShowcaseMaterial(mode: ShowcasePreviewMode): void {
  showcasePreviewMode = mode;
  renderer?.setShowcasePreviewMode(mode);
}

function deselectShowcaseObject(): void {
  showcasePreviewMode = 'composite';
  renderer?.setShowcasePreviewMode('composite');
  renderer?.setSelectedShowcaseObject(null);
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

function toggleShowcaseObjectsVisibility(visible: boolean): void {
  applyWorldEditorState({
    ...structuredClone(worldEditorState),
    showcaseObjectsVisible: visible,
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
  clearStoredShowcaseMaterialState();
  renderer?.resetWorldEditor();
  showcaseMaterialState = createDefaultShowcaseMaterialState();
  showcasePreviewMode = 'composite';
  renderer?.setShowcaseMaterialState(showcaseMaterialState);
  renderer?.setShowcasePreviewMode('composite');
  renderer?.setSelectedShowcaseObject(null);
  void soundscape?.activate();
}

function cycleViewMode(): void {
  viewModeWasChosen = true;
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

<main class="painterly-shader" data-app-mode={appMode} data-entry-phase={entryPhase} data-ready={diagnostics.ready} data-shader-variant={diagnostics.shaderVariant} data-reference={referenceMode} data-post-dof={environmentConfig.postProcessing.depthOfFieldEnabled} data-post-bloom={environmentConfig.postProcessing.bloomEnabled} data-auto-flyby={autoFlyby} data-cover-instances={diagnostics.groundCoverInstances} data-blade-instances={diagnostics.bladeCoverInstances} data-flower-instances={diagnostics.flowerCoverInstances} data-leaf-instances={diagnostics.leafCoverInstances} data-shrub-instances={diagnostics.shrubCoverInstances} data-shrub-card-count={diagnostics.shrubCardCount} data-shrub-leaf-card-count={diagnostics.shrubLeafCardCount} data-shrub-visible-card-count={diagnostics.shrubVisibleCardCount} data-shrub-visible-leaf-count={diagnostics.shrubVisibleLeafCardCount} data-shrub-visible-core-triangles={diagnostics.shrubVisibleCoreTriangles} data-blade-rebuilds={diagnostics.bladeRebuilds} data-shrub-rebuilds={diagnostics.shrubRebuilds} data-ground-normal-strength={diagnostics.groundNormalStrength.toFixed(3)} data-ground-vertices={diagnostics.groundVertices} data-profile-status={profileStatus} data-soak-status={soakStatus} data-audio-status={soundStatus} data-wind-audio-active={windAudioActive} data-editor-cube-visible={worldEditorState.cube.visible} data-editor-cube-selected={cubeSelected} data-editor-cube-tool={worldEditorState.cube.tool} data-editor-cube-position={worldEditorState.cube.position.join(',')} data-editor-cube-size={worldEditorState.cube.size.join(',')} data-rusted-car-visible={worldEditorState.rustedCarVisible} data-stop-sign-visible={worldEditorState.stopSignVisible} data-interaction-sphere-visible={worldEditorState.interactionSphereVisible} data-showcase-objects-visible={worldEditorState.showcaseObjectsVisible} data-selected-showcase-object={selectedShowcaseObject ?? ''} data-showcase-preview-mode={showcasePreviewMode} data-specular-sphere-material={showcaseMaterialState.assignments['specular-sphere']} data-specular-sphere-position={showcaseMaterialState.positions['specular-sphere'].join(',')} data-specular-cube-material={showcaseMaterialState.assignments['specular-cube']} data-specular-cube-position={showcaseMaterialState.positions['specular-cube'].join(',')} data-specular-cylinder-vertical-material={showcaseMaterialState.assignments['specular-cylinder-vertical']} data-specular-cylinder-vertical-position={showcaseMaterialState.positions['specular-cylinder-vertical'].join(',')} data-specular-cylinder-horizontal-material={showcaseMaterialState.assignments['specular-cylinder-horizontal']} data-specular-cylinder-horizontal-position={showcaseMaterialState.positions['specular-cylinder-horizontal'].join(',')} data-tour-active={tourActive} data-tour-chapter={tourDefinition?.chapters[tourChapterIndex]?.id ?? ''} data-tour-progress={tourScrollProgress.toFixed(3)} data-tour-camera={tourCameraState} data-tour-sound-enabled={tourSoundEnabled} data-tour-music-enabled={tourMusicEnabled}>
  <TourMusicPlayer bind:this={tourMusicPlayer} active={tourMusicEnabled} />

  {#if errorMessage}
    <div class="error-banner" role="alert">{errorMessage}</div>
  {/if}

  {#if introVisible}
    <IntroOverlay ready={sceneReady}
      ontour={startTour}
      onrevealed={() => (introVisible = false)}
    />
  {/if}

  <div class="workspace" data-view-mode={viewMode} data-tour={tourActive}>
    <ViewportPane
      bind:canvas
      {diagnostics}
      {debugView}
      {showcaseEffectsDebugView}
      {showcaseEffectsDebugViews}
      showShowcaseEffectsDebug={appMode === 'dev'}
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
      tourMode={tourActive}
      onCycleViewMode={cycleViewMode}
      onStartTour={() => void startTour()}
      onCameraPreset={chooseCameraPreset}
      onToggleFlyby={toggleAutoFlyby}
      onCapture={capturePng}
      onDebugView={chooseDebugView}
      onShowcaseEffectsDebugView={chooseShowcaseEffectsDebugView}
      onPreviewLayer={choosePreviewLayer}
      onPreviewMotion={togglePreviewMotion}
      onPreviewNormalDebug={setPreviewNormalDebug}
      onCubeTool={chooseCubeTool}
      onCubeVisibility={toggleCubeVisibility}
      onRustedCarVisibility={toggleRustedCarVisibility}
      onStopSignVisibility={toggleStopSignVisibility}
      onInteractionSphereVisibility={toggleInteractionSphereVisibility}
      onShowcaseObjectsVisibility={toggleShowcaseObjectsVisibility}
      onCubeVector={setCubeVector}
      onGroundCube={placeCubeOnGround}
      onResetCube={resetCube}
      onDeselectCube={deselectCube}
      onRunProfiler={runProfiler}
      onToggleSoak={runOrCancelStutterSoak}
      onCopySoak={copySoakJson}
    />
    {#if selectedShowcaseObject}
      <MaterialEditorPane
        state={showcaseMaterialState}
        selectedObject={selectedShowcaseObject}
        previewMode={showcasePreviewMode}
        onChange={applyShowcaseMaterialState}
        onSelectObject={selectShowcaseObject}
        onPreviewMode={previewShowcaseMaterial}
        onBack={deselectShowcaseObject}
      />
    {:else}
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
    {/if}
    {#if tourActive && tourDefinition}
      <TourGuide
        definition={tourDefinition}
        activeIndex={tourChapterIndex}
        onProgress={applyTourProgress}
        onExit={exitTour}
      />
    {/if}
  </div>
</main>
