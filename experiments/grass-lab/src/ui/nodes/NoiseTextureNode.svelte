<script lang="ts">
import { scalarNoise2D } from '../../generator/blade-patch-noise.js';
import { adjustNoiseValue } from '../../generator/field-expr.js';
import { paramSchemaFor } from '../graph/param-schema.js';
import { setNodeParam } from '../graph/store.js';
import { NOISE_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'noise-texture' }> } = $props();

const schema = paramSchemaFor('noise-texture');
const PREVIEW_SIZE = 72;
const PREVIEW_WORLD_UNITS = 128;

let previewCanvas: HTMLCanvasElement | null = $state(null);

// Exact thumbnail of the field over ~128 world units: the node's seed is
// absolute, so the preview samples the same values the bake will.
$effect(() => {
  const { noiseType, patchSize, seed, contrast, offset: noiseOffset } = node.params;
  const context = previewCanvas?.getContext('2d');
  if (!context) return;
  const image = context.createImageData(PREVIEW_SIZE, PREVIEW_SIZE);
  const texelToWorld = PREVIEW_WORLD_UNITS / PREVIEW_SIZE;
  const safePatch = Math.max(0.001, patchSize);
  let offset = 0;
  for (let row = 0; row < PREVIEW_SIZE; row++) {
    for (let column = 0; column < PREVIEW_SIZE; column++) {
      const x = column * texelToWorld;
      const z = row * texelToWorld;
      const value = adjustNoiseValue(
        scalarNoise2D(noiseType, x / safePatch, z / safePatch, seed),
        contrast,
        noiseOffset,
      );
      const byte = Math.round(Math.min(1, Math.max(0, value)) * 255);
      image.data[offset] = byte;
      image.data[offset + 1] = byte;
      image.data[offset + 2] = byte;
      image.data[offset + 3] = 255;
      offset += 4;
    }
  }
  context.putImageData(image, 0, 0);
});
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="preview-row">
    <canvas bind:this={previewCanvas} width={PREVIEW_SIZE} height={PREVIEW_SIZE} aria-label={`${node.label} preview`}
    ></canvas>
    <div class="port-row">
      <span>{NOISE_OUTPUT_PORT.label}</span>
      <TypedConnector
        name={NOISE_OUTPUT_PORT.name}
        portType={NOISE_OUTPUT_PORT.type}
        maxConnectors={-1}
        allowDragOut={true}
      />
    </div>
  </div>
  {#each schema as descriptor (descriptor.key)}
    <ParamRow
      {descriptor}
      value={(node.params as unknown as Record<string, number | string>)[descriptor.key] ?? 0}
      onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
    />
  {/each}
</BaseNode>

<style>
  .preview-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid #30392c;
    margin-bottom: 6px;
  }
  canvas {
    border-radius: 4px;
    border: 1px solid #30392c;
  }
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
