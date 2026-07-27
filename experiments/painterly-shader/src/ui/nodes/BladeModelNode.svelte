<script lang="ts">
import { paramSchemaFor } from '../graph/param-schema.js';
import { setNodeParam } from '../graph/store.js';
import { MODEL_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'blade-model' }> } = $props();

const schema = paramSchemaFor('blade-model');
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="preview-row">
    {#await import('./BladeModelPreview.svelte')}
      <div class="preview-loading" style="width: 156px; height: 132px;"></div>
    {:then { default: BladeModelPreview }}
      <BladeModelPreview
        params={node.params}
        label={node.label}
        revision={JSON.stringify(node.params)}
      />
    {/await}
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
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
