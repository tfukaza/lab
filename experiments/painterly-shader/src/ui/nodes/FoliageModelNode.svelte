<script lang="ts">
import { FOLIAGE_GEOMETRY_SCHEMA, FOLIAGE_MODEL_SELECT } from '../graph/param-schema.js';
import { setNodeParam } from '../graph/store.js';
import { MODEL_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'foliage-model' }> } = $props();

// Only the selected model's geometry rows render; the node stores the union
// of every model's keys so switching back restores the previous values.
const geometrySchema = $derived(FOLIAGE_GEOMETRY_SCHEMA[node.params.model] ?? FOLIAGE_GEOMETRY_SCHEMA['flower-disc']);
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="port-row output-row">
    <span>{MODEL_OUTPUT_PORT.label}</span>
    <TypedConnector
      name={MODEL_OUTPUT_PORT.name}
      portType={MODEL_OUTPUT_PORT.type}
      maxConnectors={-1}
      allowDragOut={true}
    />
  </div>
  <ParamRow
    descriptor={FOLIAGE_MODEL_SELECT}
    value={node.params.model}
    onChange={(value) => setNodeParam(node.id, 'model', value, 'rebuild')}
  />
  {#each geometrySchema as descriptor (descriptor.key)}
    <ParamRow
      {descriptor}
      value={(node.params as unknown as Record<string, number>)[descriptor.key] ?? 0}
      onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
    />
  {/each}
</BaseNode>

<style>
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 24px;
  }
  .output-row {
    justify-content: flex-end;
    padding-bottom: 6px;
    border-bottom: 1px solid #30392c;
    margin-bottom: 6px;
  }
</style>
