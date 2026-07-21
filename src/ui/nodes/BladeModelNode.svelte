<script lang="ts">
import { paramSchemaFor } from '../graph/param-schema.js';
import { setNodeParam } from '../graph/store.js';
import { MODEL_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'blade-model' }> } = $props();

const schema = paramSchemaFor('blade-model');

// A tiny silhouette of the origami blade: root span, shoulder, drooped tip.
const silhouette = $derived.by(() => {
  const { width, topWidth, height, tipDropRatio } = node.params;
  const scale = 44 / Math.max(0.0001, height);
  const half = (width * scale) / 2;
  const halfTop = (Math.min(width, Math.max(0.001, topWidth)) * scale) / 2;
  const shoulderY = 50 - height * scale * (1 - tipDropRatio);
  const tipY = 50 - height * scale;
  return `M ${24 - half},50 L ${24 + half},50 L ${24 + halfTop},${shoulderY} L ${24 - halfTop},${tipY} Z`;
});
</script>

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y}>
  <div class="preview-row">
    <svg width="48" height="54" aria-label={`${node.label} silhouette`}>
      <path d={silhouette} fill="#6f8f5a" stroke="#8fb573" stroke-width="1" />
    </svg>
    <div class="port-row">
      <span>{MODEL_OUTPUT_PORT.label}</span>
      <TypedConnector
        name={MODEL_OUTPUT_PORT.name}
        portType={MODEL_OUTPUT_PORT.type}
        maxConnectors={-1}
        allowDragOut={true}
      />
    </div>
  </div>
  {#each schema as descriptor (descriptor.key)}
    <ParamRow
      {descriptor}
      value={(node.params as unknown as Record<string, number>)[descriptor.key] ?? 0}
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
  svg {
    border: 1px solid #30392c;
    border-radius: 4px;
    background: #10130f;
  }
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
