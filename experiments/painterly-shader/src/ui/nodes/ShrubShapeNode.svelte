<script lang="ts">
import { paramSchemaFor } from '../graph/param-schema.js';
import { setNodeParam } from '../graph/store.js';
import { SHRUB_SHAPE_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'shrub-shape' }> } = $props();

const schema = paramSchemaFor('shrub-shape');
const sections = $derived([
  ...new Set(
    schema
      .filter((descriptor) => {
        if (descriptor.key === 'assetRef') return node.params.source === 'asset';
        if (['radius', 'subdivisions', 'crossSections', 'sectionSpacing'].includes(descriptor.key))
          return node.params.source === 'capsule';
        return true;
      })
      .map((descriptor) => descriptor.section),
  ),
]);

function visibleInSource(key: string): boolean {
  if (key === 'assetRef') return node.params.source === 'asset';
  if (['radius', 'subdivisions', 'crossSections', 'sectionSpacing'].includes(key))
    return node.params.source === 'capsule';
  return true;
}

function paramValue(key: string): number | string | boolean {
  return (node.params as unknown as Record<string, number | string | boolean>)[key] ?? '';
}
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="port-row output-row">
    <span>{SHRUB_SHAPE_OUTPUT_PORT.label}</span>
    <TypedConnector
      name={SHRUB_SHAPE_OUTPUT_PORT.name}
      portType={SHRUB_SHAPE_OUTPUT_PORT.type}
      maxConnectors={-1}
      allowDragOut={true}
    />
  </div>
  {#each sections as section (section)}
    <details open={section === 'Source'}>
      <summary>{section}</summary>
      {#each schema.filter((descriptor) => descriptor.section === section && visibleInSource(descriptor.key)) as descriptor (descriptor.key)}
        <ParamRow
          {descriptor}
          value={paramValue(descriptor.key)}
          driven={false}
          onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
        />
      {/each}
    </details>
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
