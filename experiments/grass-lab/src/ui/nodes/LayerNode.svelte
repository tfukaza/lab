<script lang="ts">
import { FOLIAGE_CATALOG } from '../../generator/foliage-catalog.js';
import {
  FOLIAGE_STYLE_KEYS,
  paramSchemaFor,
  portDescriptorsFor,
  portContextKeySet,
  DRIVEN_KEYS_BY_PORT,
} from '../graph/param-schema.js';
import { addEdge, removeEdgeAt, setLayerEnabled, setNodeParam } from '../graph/store.js';
import { graph } from '../graph/store.js';
import { LAYER_INPUT_PORTS, LAYER_OUTPUT_PORT, type GraphNode, type LayerNodeKind } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: LayerNodeKind }> } = $props();

const inputPorts = LAYER_INPUT_PORTS[node.kind];
const schema = paramSchemaFor(node.kind);
// Every param that belongs to a port renders next to that port; whatever's
// left (seed, ground offset, wind influence…) is a standalone "Layer" group.
const portKeys = portContextKeySet(inputPorts);

// A foliage node hides the placement rows and ports of the style its connected
// model doesn't use (unconnected models default to flower heads).
const foliageStyle = $derived.by((): 'heads' | 'rosettes' => {
  if (node.kind !== 'foliage') return 'heads';
  const modelEdge = $graph.edges.find((edge) => edge.to.node === node.id && edge.to.port === 'model');
  const source = modelEdge ? $graph.nodes.find((candidate) => candidate.id === modelEdge.from.node) : undefined;
  return source?.kind === 'foliage-model'
    ? (FOLIAGE_CATALOG[source.params.model]?.placementStyle ?? 'heads')
    : 'heads';
});
const hiddenStyleKeys = $derived(
  node.kind === 'foliage' ? new Set(FOLIAGE_STYLE_KEYS[foliageStyle === 'heads' ? 'rosettes' : 'heads']) : new Set<string>(),
);
const visibleInputPorts = $derived(
  node.kind === 'foliage' && foliageStyle === 'rosettes'
    ? inputPorts.filter((port) => port.name !== 'height')
    : inputPorts,
);
const standaloneParams = $derived(
  schema.filter((descriptor) => !portKeys.has(descriptor.key) && !hiddenStyleKeys.has(descriptor.key)),
);
const standaloneSections = $derived.by(() => [
  ...new Set(standaloneParams.map((descriptor) => descriptor.section)),
]);

// Params whose inline values are overridden by a connected field.
const drivenKeys = $derived(
  new Set(
    $graph.edges
      .filter((edge) => edge.to.node === node.id)
      .flatMap((edge) => DRIVEN_KEYS_BY_PORT[edge.to.port] ?? []),
  ),
);

function connectPort(port: string, peer: TypedConnectorComponent): void {
  addEdge({ node: peer.metadata.graphNodeId, port: peer.metadata.portName }, { node: node.id, port });
}

function paramValue(key: string): number | string | boolean {
  return (node.params as unknown as Record<string, number | string | boolean>)[key] ?? 0;
}
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="port-row output-row">
    <label class="enable-row">
      <input
        type="checkbox"
        aria-label={`${node.label} enabled`}
        checked={node.enabled}
        onchange={(event) => setLayerEnabled(node.id, event.currentTarget.checked)}
      />
      Enabled
    </label>
    <span>{LAYER_OUTPUT_PORT.label}</span>
    <TypedConnector
      name={LAYER_OUTPUT_PORT.name}
      portType={LAYER_OUTPUT_PORT.type}
      maxConnectors={-1}
      allowDragOut={true}
    />
  </div>
  {#each visibleInputPorts as port (port.name)}
    <div class="port-row">
      <TypedConnector
        name={port.name}
        portType={port.type}
        maxConnectors={1}
        allowDragOut={false}
        onConnect={(peer) => connectPort(port.name, peer)}
        onDisconnect={() => removeEdgeAt(node.id, port.name)}
      />
      <span>{port.label}</span>
    </div>
    {#each portDescriptorsFor(schema, port.name).filter((descriptor) => !hiddenStyleKeys.has(descriptor.key)) as descriptor (descriptor.key)}
      <div class="port-param">
        <ParamRow
          {descriptor}
          value={paramValue(descriptor.key)}
          driven={drivenKeys.has(descriptor.key)}
          onChange={(value) => setNodeParam(node.id, descriptor.key, value, descriptor.rebuild ? 'rebuild' : 'live')}
        />
      </div>
    {/each}
  {/each}
  {#if standaloneParams.length > 0}
    {#if node.kind === 'shrub'}
      {#each standaloneSections as section (section)}
        <details open={section === 'Performance'}>
          <summary>{section}</summary>
          {#each standaloneParams.filter((descriptor) => descriptor.section === section) as descriptor (descriptor.key)}
            <ParamRow
              {descriptor}
              value={paramValue(descriptor.key)}
              driven={drivenKeys.has(descriptor.key)}
              onChange={(value) => setNodeParam(node.id, descriptor.key, value, descriptor.rebuild ? 'rebuild' : 'live')}
            />
          {/each}
        </details>
      {/each}
    {:else}
      <div class="layer-group">Layer</div>
      {#each standaloneParams as descriptor (descriptor.key)}
        <ParamRow
          {descriptor}
          value={paramValue(descriptor.key)}
          driven={drivenKeys.has(descriptor.key)}
          onChange={(value) => setNodeParam(node.id, descriptor.key, value, descriptor.rebuild ? 'rebuild' : 'live')}
        />
      {/each}
    {/if}
  {/if}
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
  .enable-row {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-right: auto;
    cursor: pointer;
  }
  .port-param {
    padding: 0 0 4px 21px;
  }
  .layer-group {
    margin-top: 4px;
    padding: 4px 0 2px;
    border-top: 1px solid #30392c;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #8fa17e;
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
