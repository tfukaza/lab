<script lang="ts">
import { Camera, Engine } from '@snap-engine/asset-base-svelte';
import { Select } from '@snap-engine/snapline-svelte';
import { tick } from 'svelte';
import { addNode, currentGraph, graph, setFieldSize } from './graph/store.js';
import BladeMaterialNode from './nodes/BladeMaterialNode.svelte';
import ClumpFieldNode from './nodes/ClumpFieldNode.svelte';
import ColorRampNode from './nodes/ColorRampNode.svelte';
import BladeModelNode from './nodes/BladeModelNode.svelte';
import GroundTextureNode from './nodes/GroundTextureNode.svelte';
import LayerNode from './nodes/LayerNode.svelte';
import MathNode from './nodes/MathNode.svelte';
import NoiseTextureNode from './nodes/NoiseTextureNode.svelte';
import OutputNode from './nodes/OutputNode.svelte';
import RandomFieldNode from './nodes/RandomFieldNode.svelte';
import { connectorRegistry, TypedConnectorComponent } from './nodes/TypedConnector.svelte';

const hasGround = $derived($graph.nodes.some((node) => node.kind === 'ground-texture'));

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
  for (const from of connectorRegistry.values()) {
    for (const line of [...from.outgoingLines]) {
      const target = line.target;
      if (!(target instanceof TypedConnectorComponent) || line.isDeleteRequested) continue;
      const key = `${from.graphNodeId}:${from.portName}->${target.graphNodeId}:${target.portName}`;
      if (!edgeKeys.has(key)) from.deleteLine(from.outgoingLines.indexOf(line));
    }
  }
  for (const edge of doc.edges) {
    const from = connectorRegistry.get(`${edge.from.node}:${edge.from.port}`);
    const to = connectorRegistry.get(`${edge.to.node}:${edge.to.port}`);
    if (!from || !to) continue;
    if (from.outgoingLines.some((line) => line.target === to)) continue;
    from.connectToConnector(to, null);
  }
}

$effect(() => {
  $graph;
  void reconcileLines();
});
</script>

<section class="node-canvas" aria-label="Node graph">
  <Engine id="terrain-node-canvas">
    <Camera id="terrain-node-camera" wheelZoomModifier="ctrlOrMeta" cameraConfig={{ zoomBounds: { min: 0.2, max: 2.5 } }}>
      <div class="node-layer">
        <div class="node-layer-background"></div>
        <Select />
        {#each $graph.nodes as node (node.id)}
          {#if node.kind === 'output'}
            <OutputNode {node} />
          {:else if node.kind === 'ground-texture'}
            <GroundTextureNode {node} />
          {:else if node.kind === 'noise-texture'}
            <NoiseTextureNode {node} />
          {:else if node.kind === 'math'}
            <MathNode {node} />
          {:else if node.kind === 'random-field'}
            <RandomFieldNode {node} />
          {:else if node.kind === 'clump-field'}
            <ClumpFieldNode {node} />
          {:else if node.kind === 'blade-model'}
            <BladeModelNode {node} />
          {:else if node.kind === 'blade-material'}
            <BladeMaterialNode {node} />
          {:else if node.kind === 'color-ramp'}
            <ColorRampNode {node} />
          {:else if node.kind === 'grass-layer' || node.kind === 'flower-layer' || node.kind === 'leaf-layer'}
            <LayerNode {node} />
          {/if}
        {/each}
      </div>
    </Camera>
  </Engine>
  <!-- Meadow-level globals live outside the node graph on purpose: in the
       future palette-of-brushes spec, an output node is a paintable preset
       and the field extent belongs to the canvas, not any brush. -->
  <div class="globals-card" onpointerdown={(event) => event.stopPropagation()}>
    <span class="globals-title">Globals</span>
    <label>
      Field size
      <input
        type="number"
        min="10"
        max="256"
        step="1"
        value={$graph.globals.fieldSize}
        oninput={(event) => setFieldSize(Number(event.currentTarget.value))}
      />
    </label>
  </div>
  <!-- Palette floats above the engine layer; stop pointer events so adding a
       node never doubles as a canvas interaction. -->
  <div class="palette" onpointerdown={(event) => event.stopPropagation()}>
    <button onclick={() => addNode('grass-layer')}>+ Grass</button>
    <button onclick={() => addNode('flower-layer')}>+ Flower</button>
    <button onclick={() => addNode('leaf-layer')}>+ Leaf</button>
    <button onclick={() => addNode('noise-texture')}>+ Noise</button>
    <button onclick={() => addNode('math')}>+ Math</button>
    <button onclick={() => addNode('random-field')}>+ Random</button>
    <button onclick={() => addNode('clump-field')}>+ Clump</button>
    <button onclick={() => addNode('color-ramp')}>+ Ramp</button>
    <button onclick={() => addNode('blade-model')}>+ Blade model</button>
    <button onclick={() => addNode('blade-material')}>+ Material</button>
    <button disabled={hasGround} onclick={() => addNode('ground-texture')}>+ Ground</button>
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
  /* Oversized so panning never runs off the pannable surface. */
  .node-layer-background {
    position: absolute;
    inset: -4000px;
    pointer-events: auto;
    background:
      radial-gradient(circle at 1px 1px, #222920 1px, transparent 0) 0 0 / 24px 24px,
      #10130f;
  }
  .globals-card {
    position: absolute;
    top: 10px;
    left: 12px;
    z-index: 1100;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px 8px;
    border: 1px solid #3c4737;
    border-radius: 7px;
    background: rgb(20 24 19 / 90%);
    backdrop-filter: blur(7px);
    font-size: 10px;
    color: #aebaa2;
  }
  .globals-title {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: #dce3d2;
  }
  .globals-card label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .globals-card input {
    width: 56px;
    padding: 2px 3px;
    font-size: 10px;
  }
  .palette {
    position: absolute;
    top: 10px;
    right: 12px;
    z-index: 1100;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    max-width: 300px;
    gap: 6px;
    padding: 6px;
    border: 1px solid #3c4737;
    border-radius: 7px;
    background: rgb(20 24 19 / 90%);
    backdrop-filter: blur(7px);
  }
  .palette button {
    padding: 4px 8px;
    font-size: 10px;
  }
</style>
