<script lang="ts">
import { FOLIAGE_CATALOG, type UvRegionSpec } from '../../generator/foliage-catalog.js';
import { graph, setUvMapColor } from '../graph/store.js';
import { UV_MAP_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'uv-map' }> } = $props();

// The swatch list matches the selected model, like a texture painted for a
// UV layout: follow map-out to the consuming foliage layer, then its model
// port to the Foliage Model node. This is UI-only sugar — the compiler
// resolves regions (and their fallbacks) independently.
const regions = $derived.by((): { list: readonly UvRegionSpec[]; resolved: boolean } => {
  const consumer = $graph.edges.find((edge) => edge.from.node === node.id && edge.from.port === 'map-out');
  const modelEdge = consumer
    ? $graph.edges.find((edge) => edge.to.node === consumer.to.node && edge.to.port === 'model')
    : undefined;
  const source = modelEdge ? $graph.nodes.find((candidate) => candidate.id === modelEdge.from.node) : undefined;
  if (source?.kind === 'foliage-model') {
    const entry = FOLIAGE_CATALOG[source.params.model];
    if (entry) return { list: entry.regions, resolved: true };
  }
  return {
    list: Object.keys(node.params.colors).map((id) => ({ id, label: id, defaultColor: '#ffffff' })),
    resolved: false,
  };
});
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="port-row output-row">
    <span>{UV_MAP_OUTPUT_PORT.label}</span>
    <TypedConnector
      name={UV_MAP_OUTPUT_PORT.name}
      portType={UV_MAP_OUTPUT_PORT.type}
      maxConnectors={-1}
      allowDragOut={true}
    />
  </div>
  {#if !regions.resolved}
    <p class="hint">Connect to a foliage layer with a model to match its UV regions.</p>
  {/if}
  {#each regions.list as region (region.id)}
    <label class="swatch-row">
      <span>{region.label}</span>
      <input
        aria-label={`${region.label} color`}
        type="color"
        value={node.params.colors[region.id] ?? region.defaultColor}
        oninput={(event) => setUvMapColor(node.id, region.id, event.currentTarget.value)}
      />
    </label>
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
  .hint {
    margin: 0 0 4px;
    color: #8fa17e;
    font-size: 9px;
  }
  .swatch-row {
    display: grid;
    grid-template-columns: 82px 1fr;
    gap: 6px;
    align-items: center;
    min-height: 22px;
    color: #aebaa2;
    font-size: 10px;
  }
  .swatch-row input[type='color'] {
    width: 100%;
    height: 20px;
    padding: 1px;
  }
</style>
