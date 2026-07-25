<script lang="ts">
import type { TerrainDebugView } from '../generator/config.js';
import {
  type CameraPreset,
  type TerrainLabDiagnostics,
  type TerrainLabProfileSuite,
  type TerrainLabStutterSoak,
  type TerrainPreviewState,
} from '../generator/scene.js';
import type {
  EditorCubeTool,
  WorldEditorState,
} from '../generator/world-editor.js';
import ViewportToolRail from './ViewportToolRail.svelte';
import type { ViewMode } from './view-mode.js';

export let canvas: HTMLCanvasElement;
export let diagnostics: TerrainLabDiagnostics;
export let debugView: TerrainDebugView;
export let previewState: TerrainPreviewState;
export let previewLayers: Array<{ id: string; label: string; kind: string }> = [];
export let worldEditorState: WorldEditorState;
export let cubeSelected = false;
export let autoFlyby = false;
export let viewMode: ViewMode;
export let captureLabel = 'Capture PNG';
export let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let profileResult: TerrainLabProfileSuite | null = null;
export let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let soakResult: TerrainLabStutterSoak | null = null;
export let soakCopyLabel = 'Copy soak JSON';
export let onCameraPreset: (preset: CameraPreset) => void;
export let onToggleFlyby: () => void;
export let onCapture: () => void;
export let onCycleViewMode: () => void;
export let onDebugView: (event: Event) => void;
export let onPreviewLayer: (event: Event) => void;
export let onPreviewMotion: (kind: 'wind' | 'viewFacing', enabled: boolean) => void;
export let onPreviewNormalDebug: (mode: TerrainPreviewState['normalDebugMode']) => void;
export let onCubeTool: (tool: EditorCubeTool) => void;
export let onCubeVisibility: (visible: boolean) => void;
export let onRustedCarVisibility: (visible: boolean) => void;
export let onStopSignVisibility: (visible: boolean) => void;
export let onInteractionSphereVisibility: (visible: boolean) => void;
export let onCubeVector: (kind: 'position' | 'size', axis: number, value: number) => void;
export let onGroundCube: () => void;
export let onResetCube: () => void;
export let onDeselectCube: () => void;
export let onRunProfiler: () => void;
export let onToggleSoak: () => void;
export let onCopySoak: () => void;
</script>

<section class="viewport" aria-label="Terrain preview">
  <canvas bind:this={canvas} aria-label="Rendered terrain preview"></canvas>
  <ViewportToolRail
    {viewMode}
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
    {onCycleViewMode}
    {onCameraPreset}
    {onToggleFlyby}
    {onCapture}
    {onDebugView}
    {onPreviewLayer}
    {onPreviewMotion}
    {onPreviewNormalDebug}
    {onCubeTool}
    {onCubeVisibility}
    {onRustedCarVisibility}
    {onStopSignVisibility}
    {onInteractionSphereVisibility}
    {onCubeVector}
    {onGroundCube}
    {onResetCube}
    {onDeselectCube}
    {onRunProfiler}
    {onToggleSoak}
    {onCopySoak}
  />
  <p class="viewport-help">{previewState.layerId ? 'Specimen · Drag to orbit · Scroll to inspect the production mesh and shader' : 'Drag to rotate · Scroll to zoom'}</p>
</section>
