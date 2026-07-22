<script lang="ts">
import { paramSchemaFor } from '../graph/param-schema.js';
import { setNodeParam } from '../graph/store.js';
import { CLUMP_OUTPUT_PORTS, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'clump-field' }> } = $props();

const schema = paramSchemaFor('clump-field');
</script>

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y}>
  {#each CLUMP_OUTPUT_PORTS as port (port.name)}
    <div class="port-row output-row">
      <span>{port.label}</span>
      <TypedConnector name={port.name} portType={port.type} maxConnectors={-1} allowDragOut={true} />
    </div>
  {/each}
  <div class="port-divider"></div>
  {#each schema as descriptor (descriptor.key)}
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
  }
  .port-divider {
    padding-bottom: 6px;
    border-bottom: 1px solid #30392c;
    margin-bottom: 6px;
  }
</style>
