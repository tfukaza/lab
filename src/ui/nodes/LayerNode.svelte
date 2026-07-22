<script lang="ts">
import { paramSchemaFor, portDescriptorsFor, portPairedKeySet, DRIVEN_KEYS_BY_PORT } from '../graph/param-schema.js';
import { addEdge, removeEdgeAt, setLayerEnabled, setNodeParam } from '../graph/store.js';
import { graph } from '../graph/store.js';
import { LAYER_INPUT_PORTS, LAYER_OUTPUT_PORT, type GraphNode, type LayerNodeKind } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: LayerNodeKind }> } = $props();

const inputPorts = LAYER_INPUT_PORTS[node.kind];
const schema = paramSchemaFor(node.kind);
const sections = [...new Set(schema.map((descriptor) => descriptor.section))];
// Fallback-value rows move up next to their port; the sections below only
// list params no port already claimed.
const portKeys = portPairedKeySet(inputPorts);

// Params whose inline values are overridden by a connected field.
const drivenKeys = $derived(
  new Set(
    $graph.edges
      .filter((edge) => edge.to.node === node.id)
      .flatMap((edge) => DRIVEN_KEYS_BY_PORT[edge.to.port] ?? []),
  ),
);

function connectPort(port: string, peer: TypedConnectorComponent): void {
  addEdge({ node: peer.graphNodeId, port: peer.portName }, { node: node.id, port });
}

function paramValue(key: string): number | string | boolean {
  return (node.params as Record<string, number | string | boolean>)[key] ?? 0;
}
</script>

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y}>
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
  {#each inputPorts as port (port.name)}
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
    {#each portDescriptorsFor(schema, port.name) as descriptor (descriptor.key)}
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
  {#each sections as section (section)}
    <details>
      <summary>{section}</summary>
      {#each schema.filter((descriptor) => descriptor.section === section && !portKeys.has(descriptor.key)) as descriptor (descriptor.key)}
        <ParamRow
          {descriptor}
          value={paramValue(descriptor.key)}
          driven={drivenKeys.has(descriptor.key)}
          onChange={(value) => setNodeParam(node.id, descriptor.key, value, descriptor.rebuild ? 'rebuild' : 'live')}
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
