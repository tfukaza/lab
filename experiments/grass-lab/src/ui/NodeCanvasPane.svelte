<script lang="ts">
import { Camera, Engine } from '@snap-engine/asset-base-svelte';
import { Placement, Select } from '@snap-engine/snapline-svelte';
import {
  PlacementController,
  getConnectors,
  getSelectedNodes,
  type PlacementSnapshot,
} from '@snap-engine/snapline';
import type { Engine as CoreEngine } from '@snap-engine/core';
import { tick } from 'svelte';
import type { MeadowSoundConfigV2, MeadowSoundId, MeadowSoundStatus } from '../generator/meadow-soundscape.js';
import { addNode, currentGraph, graph, removeNodes } from './graph/store.js';
import { NODE_KIND_LABELS, type NodeKind } from './graph/types.js';
import GlobalSettingsSidebar from './GlobalSettingsSidebar.svelte';
import BladeMaterialNode from './nodes/BladeMaterialNode.svelte';
import VectorMapNode from './nodes/VectorMapNode.svelte';
import ColorRampNode from './nodes/ColorRampNode.svelte';
import ColorAdjustNode from './nodes/ColorAdjustNode.svelte';
import ColorMixNode from './nodes/ColorMixNode.svelte';
import BladeModelNode from './nodes/BladeModelNode.svelte';
import ShrubClumpNode from './nodes/ShrubClumpNode.svelte';
import ShrubShapeNode from './nodes/ShrubShapeNode.svelte';
import FoliageModelNode from './nodes/FoliageModelNode.svelte';
import GroupNode from './nodes/GroupNode.svelte';
import LayerNode from './nodes/LayerNode.svelte';
import UvMapNode from './nodes/UvMapNode.svelte';
import MathNode from './nodes/MathNode.svelte';
import NoiseTextureNode from './nodes/NoiseTextureNode.svelte';
import OutputNode from './nodes/OutputNode.svelte';
import RandomFieldNode from './nodes/RandomFieldNode.svelte';
import { connectorMetadata } from './nodes/TypedConnector.svelte';

type AddableNodeKind = Exclude<NodeKind, 'output'>;
type PlacementKind = AddableNodeKind;
type PaletteItem = {
  kind: PlacementKind;
  label: string;
  previewWidth?: number;
  previewHeight: number;
};
type CameraControlHandle = {
  camera: {
    getCameraFromScreen(screenX: number, screenY: number): [number, number];
    getWorldFromCamera(cameraX: number, cameraY: number): [number, number];
  } | null;
  getCameraCenterPosition(): { x: number; y: number };
};

let cameraCtl: CameraControlHandle | null = $state(null);
let snapEngine: CoreEngine | null = $state(null);
let addMenuOpen = $state(false);

const nodeCategories: Array<{
  label: string;
  items: PaletteItem[];
}> = [
  {
    label: 'Layers',
    items: [
      { kind: 'grass-layer', label: NODE_KIND_LABELS['grass-layer'], previewHeight: 360 },
      { kind: 'foliage', label: NODE_KIND_LABELS.foliage, previewHeight: 330 },
      { kind: 'shrub', label: NODE_KIND_LABELS.shrub, previewHeight: 330 },
    ],
  },
  {
    label: 'Geometry & materials',
    items: [
      { kind: 'blade-model', label: NODE_KIND_LABELS['blade-model'], previewHeight: 300 },
      { kind: 'foliage-model', label: NODE_KIND_LABELS['foliage-model'], previewHeight: 240 },
      { kind: 'blade-material', label: NODE_KIND_LABELS['blade-material'], previewHeight: 360 },
      { kind: 'shrub-shape', label: NODE_KIND_LABELS['shrub-shape'], previewHeight: 300 },
      { kind: 'shrub-clump', label: NODE_KIND_LABELS['shrub-clump'], previewHeight: 280 },
      { kind: 'uv-map', label: NODE_KIND_LABELS['uv-map'], previewHeight: 280 },
    ],
  },
  {
    label: 'Fields & math',
    items: [
      { kind: 'noise-texture', label: NODE_KIND_LABELS['noise-texture'], previewHeight: 300 },
      { kind: 'random-field', label: NODE_KIND_LABELS['random-field'], previewHeight: 150 },
      { kind: 'math', label: NODE_KIND_LABELS.math, previewHeight: 230 },
      { kind: 'clump-field', label: NODE_KIND_LABELS['clump-field'], previewHeight: 360 },
    ],
  },
  {
    label: 'Color',
    items: [
      { kind: 'color-ramp', label: NODE_KIND_LABELS['color-ramp'], previewHeight: 240 },
      { kind: 'color-adjust', label: NODE_KIND_LABELS['color-adjust'], previewHeight: 330 },
      { kind: 'color-mix', label: NODE_KIND_LABELS['color-mix'], previewHeight: 300 },
    ],
  },
];
const groupPaletteItem: PaletteItem = {
  kind: 'group',
  label: NODE_KIND_LABELS.group,
  previewWidth: 400,
  previewHeight: 300,
};

function placementSize(item: PaletteItem): { width: number; height: number } {
  return { width: item.previewWidth ?? 250, height: item.previewHeight };
}

function screenToWorld(screenX: number, screenY: number): { x: number; y: number } | null {
  const camera = cameraCtl?.camera;
  if (!camera) return null;
  const [cameraX, cameraY] = camera.getCameraFromScreen(screenX, screenY);
  const [x, y] = camera.getWorldFromCamera(cameraX, cameraY);
  return { x, y };
}

let placementSnapshot: PlacementSnapshot<PaletteItem> = $state({
  active: false,
  payload: null,
  position: null,
  size: null,
  allowed: false,
});
const placement = new PlacementController<PaletteItem>({
  screenToWorld: ({ x, y }) => screenToWorld(x, y),
  callbacks: {
    canPlace: (event) => {
      const rect = document.getElementById('terrain-node-canvas')?.getBoundingClientRect();
      return (
        !!rect &&
        event.screen.x >= rect.left &&
        event.screen.x <= rect.right &&
        event.screen.y >= rect.top &&
        event.screen.y <= rect.bottom
      );
    },
    onCommit: ({ payload, position }) => addNode(payload.kind, position),
    onChange: (snapshot) => {
      placementSnapshot = snapshot;
    },
  },
});
placementSnapshot = placement.snapshot;

function beginPlacement(item: PaletteItem, event: MouseEvent): void {
  addMenuOpen = false;
  placement.begin(item, placementSize(item), {
    screen: { x: event.clientX, y: event.clientY },
  });
}

function handleWindowPointerDown(event: PointerEvent): void {
  addMenuOpen = false;
}

function handleWindowKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    addMenuOpen = false;
    placement.cancel('escape', event);
    return;
  }
  if (event.key !== 'Delete' && event.key !== 'Backspace') return;
  const target = event.target as Element | null;
  if (target?.closest('input, textarea, select, button, [contenteditable="true"]')) return;
  if (!snapEngine) return;
  const ids = getSelectedNodes(snapEngine).flatMap((node) => {
    const id = node.metadata.nodeId;
    return typeof id === 'string' ? [id] : [];
  });
  const removable = new Set(
    currentGraph().nodes
      .filter((node) => node.kind !== 'output')
      .map((node) => node.id),
  );
  if (!ids.some((id) => removable.has(id))) return;
  event.preventDefault();
  removeNodes(ids);
}

let {
  soundConfig,
  soundStatus,
  copyNodesLabel,
  copyEnvironmentLabel,
  soakRunning,
  onSound,
  onReset,
  onCopyNodes,
  onCopyEnvironment,
  onPreviewSound,
}: {
  soundConfig: MeadowSoundConfigV2;
  soundStatus: MeadowSoundStatus;
  copyNodesLabel: string;
  copyEnvironmentLabel: string;
  soakRunning: boolean;
  onSound: (config: MeadowSoundConfigV2) => void;
  onReset: () => void;
  onCopyNodes: () => void;
  onCopyEnvironment: () => void;
  onPreviewSound: (sound: MeadowSoundId) => void;
} = $props();

// Reconcile snapline lines with the document on every doc change: doc edges
// and lines can each outlive the other (e.g. resetting the graph re-adds an
// edge whose connector row was removed, and drops edges whose lines still
// hang around). Adding is idempotent (addEdge dedupes the onConnect
// callbacks) and removing is safe mid-drag: a line being dragged has no
// target yet, so the sweep skips it.
async function reconcileLines(): Promise<void> {
  await tick();
  const doc = currentGraph();
  const edgeKeys = new Set(
    doc.edges.map((edge) => `${edge.from.node}:${edge.from.port}->${edge.to.node}:${edge.to.port}`),
  );
  if (!snapEngine) return;
  const connectors = getConnectors(snapEngine);
  for (const from of connectors) {
    const fromMetadata = connectorMetadata(from);
    if (!fromMetadata) continue;
    for (const line of [...from.outgoingLines]) {
      const target = line.target;
      const targetMetadata = target ? connectorMetadata(target) : null;
      if (!targetMetadata || line.isDeleteRequested) continue;
      const key = `${fromMetadata.graphNodeId}:${fromMetadata.portName}->${targetMetadata.graphNodeId}:${targetMetadata.portName}`;
      if (!edgeKeys.has(key)) from.deleteLine(from.outgoingLines.indexOf(line));
    }
  }
  for (const edge of doc.edges) {
    const from = connectors.find((connector) => {
      const metadata = connectorMetadata(connector);
      return metadata?.graphNodeId === edge.from.node && metadata.portName === edge.from.port;
    });
    const to = connectors.find((connector) => {
      const metadata = connectorMetadata(connector);
      return metadata?.graphNodeId === edge.to.node && metadata.portName === edge.to.port;
    });
    if (!from || !to) continue;
    if (from.outgoingLines.some((line) => line.target === to)) continue;
    from.connectToConnector({ target: to, origin: 'programmatic' });
  }
}

$effect(() => {
  $graph;
  void reconcileLines();
});
</script>

<svelte:window
  onkeydown={handleWindowKeydown}
  onpointerdown={handleWindowPointerDown}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<section
  class="node-canvas"
  aria-label="Node graph"
  data-placement-mode={placementSnapshot.active ? 'true' : 'false'}
  onmousedowncapture={(event) => {
    // Middle button pans; suppress the browser default so Chrome's
    // autoscroll orb never appears (pointerdown's preventDefault can't).
    if (event.button === 1) event.preventDefault();
  }}
>
  <Engine id="terrain-node-canvas" bind:engine={snapEngine}>
    <!-- Trackpad two-finger scroll pans; ctrl/cmd+scroll (and pinch) zooms. The
         middle button also pans, leaving the left button for rubber-band
         selection on the sl-background surface. -->
    <Camera
      id="terrain-node-camera"
      bind:cameraControl={cameraCtl}
      wheelPan={true}
      wheelPanSensitivity={0.75}
      wheelZoomModifier="ctrlOrMeta"
      panButton="middle"
      edgePan={{ enabled: true, edgeDistance: 48, maxSpeed: 600 }}
      cameraConfig={{ zoomBounds: { min: 0.2, max: 2.5 } }}
    >
      <div class="node-layer">
        <div id="sl-background" class="node-layer-background"></div>
        <Select
          callbacks={{
            canStart: ({ originalEvent }: { originalEvent: PointerEvent }) =>
              (originalEvent.target as Element | null)?.id === 'sl-background',
            resolveSelectionMode: ({ originalEvent }: { originalEvent: PointerEvent }) =>
              originalEvent.shiftKey ? 'add' : 'replace',
          }}
        />
        {#each $graph.nodes as node (node.id)}
          {#if node.kind === 'output'}
            <OutputNode {node} />
          {:else if node.kind === 'noise-texture'}
            <NoiseTextureNode {node} />
          {:else if node.kind === 'math'}
            <MathNode {node} />
          {:else if node.kind === 'random-field'}
            <RandomFieldNode {node} />
          {:else if node.kind === 'clump-field'}
            <VectorMapNode {node} />
          {:else if node.kind === 'blade-model'}
            <BladeModelNode {node} />
          {:else if node.kind === 'blade-material'}
            <BladeMaterialNode {node} />
          {:else if node.kind === 'shrub-shape'}
            <ShrubShapeNode {node} />
          {:else if node.kind === 'shrub-clump'}
            <ShrubClumpNode {node} />
          {:else if node.kind === 'foliage-model'}
            <FoliageModelNode {node} />
          {:else if node.kind === 'uv-map'}
            <UvMapNode {node} />
          {:else if node.kind === 'color-ramp'}
            <ColorRampNode {node} />
          {:else if node.kind === 'color-adjust'}
            <ColorAdjustNode {node} />
          {:else if node.kind === 'color-mix'}
            <ColorMixNode {node} />
          {:else if node.kind === 'grass-layer' || node.kind === 'foliage' || node.kind === 'shrub'}
            <LayerNode {node} />
          {:else if node.kind === 'group'}
            <GroupNode {node} />
          {/if}
        {/each}
        <Placement controller={placement}>
          {#snippet preview(snapshot: PlacementSnapshot<PaletteItem>)}
          {#if snapshot.allowed && snapshot.payload && snapshot.position && snapshot.size}
            <div
              class:group-placement-ghost={snapshot.payload.kind === 'group'}
              class="node-placement-ghost"
              data-node-placement-preview={snapshot.payload.kind}
              style={`width:${snapshot.size.width}px;height:${snapshot.size.height}px;transform:translate3d(${snapshot.position.x}px, ${snapshot.position.y}px, 0);`}
              aria-hidden="true"
            >
              <header>{snapshot.payload.label}</header>
              <div class="node-placement-body">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          {/if}
          {/snippet}
        </Placement>
      </div>
    </Camera>
  </Engine>
  <GlobalSettingsSidebar
    {soundConfig}
    {soundStatus}
    {copyNodesLabel}
    {copyEnvironmentLabel}
    {soakRunning}
    {onSound}
    {onReset}
    {onCopyNodes}
    {onCopyEnvironment}
    {onPreviewSound}
  />
  <!-- Add menu floats above the engine layer; stop pointer events so choosing
       a node never doubles as a canvas interaction. -->
  <div class="add-node-menu" role="presentation" onpointerdown={(event) => event.stopPropagation()}>
    <button
      class="add-node-trigger"
      aria-label="Add node"
      aria-haspopup="menu"
      aria-expanded={addMenuOpen}
      onclick={() => (addMenuOpen = !addMenuOpen)}
    >
      <span aria-hidden="true">＋</span> Add node
      <span class="menu-caret" aria-hidden="true">{addMenuOpen ? '▴' : '▾'}</span>
    </button>
    {#if addMenuOpen}
      <div class="add-node-popover" role="menu" aria-label="Add node menu">
        {#each nodeCategories as category}
          <section aria-label={category.label}>
            <h3>{category.label}</h3>
            <div class="add-node-items">
              {#each category.items as item}
                <button role="menuitem" aria-label={`Add ${item.label} node`} onclick={(event) => beginPlacement(item, event)}>
                  {item.label}
                </button>
              {/each}
            </div>
          </section>
        {/each}
        <section aria-label="Organization">
          <h3>Organization</h3>
          <div class="add-node-items">
            <button role="menuitem" aria-label="Add Group node" onclick={(event) => beginPlacement(groupPaletteItem, event)}
              >Group</button
            >
          </div>
        </section>
      </div>
    {/if}
  </div>
  <div class="placement-status" aria-live="polite">
    {placementSnapshot.active && placementSnapshot.payload
      ? `Placing ${placementSnapshot.payload.label}. Click the canvas to place it, or press Escape to cancel.`
      : ''}
  </div>
</section>

<style>
  .node-canvas {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: #10130f;
  }
  /* Layering contract from the SnapEngine node UI demo: the layer itself must
     not capture the pointer, while the background (rect select) and the nodes do. */
  .node-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .node-layer :global(.node) {
    pointer-events: auto;
  }
  /* The rubber-band marquee: snapline fills it with a barely-there 10% black
     that vanishes on the dark canvas, so recolor it (accent green) with a
     border and lift it above nodes (z-index 2) so it reads as an overlay. */
  .node-layer :global(#select-container) {
    z-index: 3;
    background-color: rgb(143 181 115 / 16%) !important;
    border: 1px solid rgb(143 181 115 / 70%);
    border-radius: 2px;
  }
  .node-canvas[data-placement-mode='true'] :global(#terrain-node-canvas) {
    cursor: crosshair;
  }
  .node-placement-ghost {
    position: absolute;
    z-index: 5;
    box-sizing: border-box;
    overflow: hidden;
    border: 1px solid rgb(143 181 115 / 90%);
    border-radius: 7px;
    background: rgb(23 27 22 / 80%);
    box-shadow:
      0 0 0 1px rgb(143 181 115 / 45%),
      0 10px 30px rgb(0 0 0 / 35%);
    color: #dce3d2;
    opacity: 0.82;
    pointer-events: none;
  }
  .node-placement-ghost header {
    padding: 7px 10px;
    border-bottom: 1px solid #46553e;
    background: rgb(30 36 28 / 88%);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }
  .node-placement-body {
    display: grid;
    gap: 9px;
    padding: 12px;
  }
  .node-placement-body span {
    height: 8px;
    border-radius: 999px;
    background: rgb(174 186 162 / 18%);
  }
  .node-placement-body span:nth-child(2) {
    width: 72%;
  }
  .node-placement-body span:nth-child(3) {
    width: 86%;
  }
  .group-placement-ghost {
    border-style: dashed;
    background: rgb(143 181 115 / 8%);
  }
  .placement-status {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  /* Oversized so panning never runs off the pannable surface. */
  .node-layer-background {
    position: absolute;
    inset: -4000px;
    pointer-events: auto;
    background:
      radial-gradient(circle at 1px 1px, #222920 1px, transparent 0) 0 0 / 24px 24px,
      #10130f;
  }
  .add-node-menu {
    position: absolute;
    top: 10px;
    left: 12px;
    z-index: 1100;
  }
  .add-node-trigger {
    display: flex;
    min-width: 116px;
    align-items: center;
    gap: 6px;
    padding: 7px 9px;
    border-color: #53624b;
    background: rgb(28 34 26 / 96%);
    box-shadow: 0 6px 18px rgb(0 0 0 / 28%);
    font-size: 11px;
  }
  .add-node-trigger > span:first-child {
    color: #cbe3b0;
    font-size: 15px;
    line-height: 1;
  }
  .menu-caret {
    margin-left: auto;
    color: #8fa083;
  }
  .add-node-popover {
    display: grid;
    width: min(350px, calc(50vw - 32px));
    max-height: calc(100vh - 118px);
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 12px;
    margin-top: 6px;
    padding: 8px;
    overflow: auto;
    color: #dce3d2;
    border: 1px solid #45523f;
    border-radius: 9px;
    background: rgb(20 24 19 / 97%);
    box-shadow: 0 12px 32px rgb(0 0 0 / 45%);
    backdrop-filter: blur(9px);
  }
  .add-node-popover section {
    min-width: 0;
    padding: 6px;
  }
  .add-node-popover h3 {
    margin: 0 0 5px;
    color: #9eaf94;
    font-size: 9px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .add-node-items {
    display: grid;
    gap: 3px;
  }
  .add-node-items button {
    padding: 5px 7px;
    overflow: hidden;
    border-color: transparent;
    background: transparent;
    font-size: 10px;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .add-node-items button:hover {
    border-color: #53624b;
  }
  @media (max-width: 980px) {
    .add-node-popover {
      width: min(300px, calc(100vw - 40px));
      grid-template-columns: 1fr;
    }
  }
</style>
