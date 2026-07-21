<script lang="ts">
import { Engine } from '@snap-engine/asset-base-svelte';
import { Select } from '@snap-engine/snapline-svelte';
import { onMount, tick } from 'svelte';
import { currentGraph, graph } from './graph/store.js';
import GroundTextureNode from './nodes/GroundTextureNode.svelte';
import LayerNode from './nodes/LayerNode.svelte';
import OutputNode from './nodes/OutputNode.svelte';
import { connectorRegistry } from './nodes/TypedConnector.svelte';

// Persisted edges become snapline lines only after every connector has
// mounted and measured; the store's addEdge dedupe makes the resulting
// onConnect callbacks re-entrant no-ops.
async function hydrateEdges(): Promise<void> {
  await tick();
  for (const edge of currentGraph().edges) {
    const from = connectorRegistry.get(`${edge.from.node}:${edge.from.port}`);
    const to = connectorRegistry.get(`${edge.to.node}:${edge.to.port}`);
    if (!from || !to) continue;
    if (from.outgoingLines.some((line) => line.target === to)) continue;
    from.connectToConnector(to, null);
  }
}

onMount(() => {
  void hydrateEdges();
});
</script>

<section class="node-canvas" aria-label="Node graph">
  <Engine id="terrain-node-canvas">
    <div class="node-layer">
      <div class="node-layer-background"></div>
      <Select />
      {#each $graph.nodes as node (node.id)}
        {#if node.kind === 'output'}
          <OutputNode {node} />
        {:else if node.kind === 'ground-texture'}
          <GroundTextureNode {node} />
        {:else if node.kind === 'grass-layer' || node.kind === 'flower-layer' || node.kind === 'leaf-layer'}
          <LayerNode {node} />
        {/if}
      {/each}
    </div>
  </Engine>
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
  .node-layer-background {
    position: absolute;
    inset: 0;
    pointer-events: auto;
    background:
      radial-gradient(circle at 1px 1px, #222920 1px, transparent 0) 0 0 / 24px 24px,
      #10130f;
  }
</style>
