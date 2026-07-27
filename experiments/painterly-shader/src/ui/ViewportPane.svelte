<script lang="ts">
import type { TerrainDebugView } from '../generator/config.js';
import type { ShowcaseEffectsDebugView } from '../generator/showcase-effects-pipeline.js';
import type {
  CameraPreset,
  PainterlyShaderDiagnostics,
  PainterlyShaderProfileSuite,
  PainterlyShaderStutterSoak,
  TerrainPreviewState,
} from '../generator/scene.js';
import type {
  EditorCubeTool,
  WorldEditorState,
} from '../generator/world-editor.js';
import ViewportToolRail from './ViewportToolRail.svelte';
import type { ViewMode } from './view-mode.js';

export let canvas: HTMLCanvasElement;
export let diagnostics: PainterlyShaderDiagnostics;
export let debugView: TerrainDebugView;
export let showcaseEffectsDebugView: ShowcaseEffectsDebugView | null;
export let showcaseEffectsDebugViews: readonly ShowcaseEffectsDebugView[] = [];
export let showShowcaseEffectsDebug = false;
export let previewState: TerrainPreviewState;
export let previewLayers: Array<{ id: string; label: string; kind: string }> = [];
export let worldEditorState: WorldEditorState;
export let cubeSelected = false;
export let autoFlyby = false;
export let viewMode: ViewMode;
export let tourMode = false;
export let captureLabel = 'Capture PNG';
export let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let profileResult: PainterlyShaderProfileSuite | null = null;
export let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let soakResult: PainterlyShaderStutterSoak | null = null;
export let soakCopyLabel = 'Copy soak JSON';
export let onCameraPreset: (preset: CameraPreset) => void;
export let onStartTour: () => void;
export let onTourWheel: (deltaY: number) => void;
export let onToggleFlyby: () => void;
export let onCapture: () => void;
export let onCycleViewMode: () => void;
export let onDebugView: (event: Event) => void;
export let onShowcaseEffectsDebugView: (event: Event) => void;
export let onPreviewLayer: (event: Event) => void;
export let onPreviewMotion: (kind: 'wind' | 'viewFacing', enabled: boolean) => void;
export let onPreviewNormalDebug: (mode: TerrainPreviewState['normalDebugMode']) => void;
export let onCubeTool: (tool: EditorCubeTool) => void;
export let onCubeVisibility: (visible: boolean) => void;
export let onRustedCarVisibility: (visible: boolean) => void;
export let onStopSignVisibility: (visible: boolean) => void;
export let onInteractionSphereVisibility: (visible: boolean) => void;
export let onShowcaseObjectsVisibility: (visible: boolean) => void;
export let onCubeVector: (kind: 'position' | 'size', axis: number, value: number) => void;
export let onGroundCube: () => void;
export let onResetCube: () => void;
export let onDeselectCube: () => void;
export let onRunProfiler: () => void;
export let onToggleSoak: () => void;
export let onCopySoak: () => void;

function handleCanvasWheel(event: WheelEvent): void {
  if (!tourMode) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  onTourWheel(event.deltaY);
}
</script>

<section class="viewport" aria-label="Terrain preview">
  <canvas
    bind:this={canvas}
    aria-label="Rendered terrain preview"
    on:wheel|capture|nonpassive={handleCanvasWheel}
  ></canvas>
  {#if !tourMode}
    <ViewportToolRail
    {viewMode}
    {diagnostics}
    {debugView}
    {showcaseEffectsDebugView}
    {showcaseEffectsDebugViews}
    {showShowcaseEffectsDebug}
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
    {onCycleViewMode}
    {onStartTour}
    {onCameraPreset}
    {onToggleFlyby}
    {onCapture}
    {onDebugView}
    {onShowcaseEffectsDebugView}
    {onPreviewLayer}
    {onPreviewMotion}
    {onPreviewNormalDebug}
    {onCubeTool}
    {onCubeVisibility}
    {onRustedCarVisibility}
    {onStopSignVisibility}
    {onInteractionSphereVisibility}
    {onShowcaseObjectsVisibility}
    {onCubeVector}
    {onGroundCube}
    {onResetCube}
    {onDeselectCube}
    {onRunProfiler}
    {onToggleSoak}
    {onCopySoak}
    />
    <p class="viewport-help">{previewState.layerId ? 'Specimen · Drag to orbit · Scroll to inspect the production mesh and shader' : 'Drag to rotate · Scroll to zoom'}</p>
  {/if}
</section>
