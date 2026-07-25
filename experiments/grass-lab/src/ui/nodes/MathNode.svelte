<script lang="ts">
import { paramSchemaFor, portDescriptorsFor, portContextKeySet, DRIVEN_KEYS_BY_PORT } from '../graph/param-schema.js';
import { addEdge, graph, removeEdgeAt, setNodeParam } from '../graph/store.js';
import { MATH_INPUT_PORTS, NOISE_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'math' }> } = $props();

const schema = paramSchemaFor('math');
const portKeys = portContextKeySet(MATH_INPUT_PORTS);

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
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="port-row output-row">
    <span>{NOISE_OUTPUT_PORT.label}</span>
    <TypedConnector
      name={NOISE_OUTPUT_PORT.name}
      portType={NOISE_OUTPUT_PORT.type}
      maxConnectors={-1}
      allowDragOut={true}
    />
  </div>
  <!-- invert is unary (1 - a): the b operand is hidden. -->
  {#each MATH_INPUT_PORTS.filter((port) => port.name !== 'b' || node.params.op !== 'invert') as port (port.name)}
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
          value={(node.params as unknown as Record<string, number | string>)[descriptor.key] ?? 0}
          driven={drivenKeys.has(descriptor.key)}
          onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
        />
      </div>
    {/each}
  {/each}
  {#each schema.filter((descriptor) => !portKeys.has(descriptor.key)) as descriptor (descriptor.key)}
    <!-- t is the mix weight; it only means something while op is 'mix'. -->
    {#if descriptor.key !== 't' || node.params.op === 'mix'}
      <ParamRow
        {descriptor}
        value={(node.params as unknown as Record<string, number | string>)[descriptor.key] ?? 0}
        driven={drivenKeys.has(descriptor.key)}
        onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
      />
    {/if}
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
  .port-param {
    padding: 0 0 4px 21px;
  }
</style>
