<script lang="ts">
import { Engine } from '@snap-engine/asset-base-svelte';
import { Select } from '@snap-engine/snapline-svelte';
import PlaceholderNode from './nodes/PlaceholderNode.svelte';
</script>

<section class="node-canvas" aria-label="Node graph">
  <Engine id="terrain-node-canvas">
    <div class="node-layer">
      <div class="node-layer-background"></div>
      <Select />
      <PlaceholderNode title="Source" x={80} y={80} />
      <PlaceholderNode title="Sink" x={360} y={200} />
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
