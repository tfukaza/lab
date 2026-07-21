<script lang="ts">
import { generateGroundTextureData } from '../../generator/ground-color.js';
import { paramSchemaFor } from '../graph/param-schema.js';
import { setNodeParam } from '../graph/store.js';
import { GROUND_OUTPUT_PORTS, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'ground-texture' }> } = $props();

const schema = paramSchemaFor('ground-texture');
const PREVIEW_SIZE = 72;

let previewCanvas: HTMLCanvasElement | null = $state(null);

// Cosmetic thumbnail using the meadow's default seed; the real texture is
// baked by the engine from the output node's seed.
$effect(() => {
  const params = node.params;
  const context = previewCanvas?.getContext('2d');
  if (!context) return;
  const data = generateGroundTextureData(PREVIEW_SIZE, 256, 1337, params);
  const image = new ImageData(new Uint8ClampedArray(data), PREVIEW_SIZE, PREVIEW_SIZE);
  context.putImageData(image, 0, 0);
});
</script>

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y}>
  <div class="preview-row">
    <canvas bind:this={previewCanvas} width={PREVIEW_SIZE} height={PREVIEW_SIZE} aria-label={`${node.label} preview`}
    ></canvas>
    <div class="port-column">
      {#each GROUND_OUTPUT_PORTS as port (port.name)}
        <div class="port-row">
          <span>{port.label}</span>
          <TypedConnector name={port.name} portType={port.type} maxConnectors={-1} allowDragOut={true} />
        </div>
      {/each}
    </div>
  </div>
  <details>
    <summary>Ground settings</summary>
    {#each schema as descriptor (descriptor.key)}
      <ParamRow
        {descriptor}
        value={(node.params as unknown as Record<string, number | string | boolean>)[descriptor.key] ?? 0}
        onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
      />
    {/each}
  </details>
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
  .port-column {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .port-row {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    height: 22px;
  }
  details {
    border-top: 1px solid #30392c;
    padding: 4px 0;
  }
  summary {
    cursor: pointer;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #8fa17e;
    padding: 3px 0;
  }
</style>
