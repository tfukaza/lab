<script lang="ts">
import { paramSchemaFor, portDescriptorsFor, DRIVEN_KEYS_BY_PORT } from '../graph/param-schema.js';
import { addEdge, addRampStop, graph, removeEdgeAt, removeRampStop, setNodeParam, setRampStop } from '../graph/store.js';
import { RAMP_FACTOR_PORT, RAMP_OUTPUT_PORT, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'color-ramp' }> } = $props();

const schema = paramSchemaFor('color-ramp');

const drivenKeys = $derived(
  new Set(
    $graph.edges
      .filter((edge) => edge.to.node === node.id)
      .flatMap((edge) => DRIVEN_KEYS_BY_PORT[edge.to.port] ?? []),
  ),
);

const gradientCss = $derived.by(() => {
  const stops = [...node.params.stops].sort((left, right) => left.t - right.t);
  if (stops.length === 0) return '#ffffff';
  const parts = stops.map((stop) => `${stop.color} ${Math.round(stop.t * 100)}%`);
  return `linear-gradient(90deg, ${parts.join(', ')})`;
});

function connectFactor(peer: TypedConnectorComponent): void {
  addEdge({ node: peer.metadata.graphNodeId, port: peer.metadata.portName }, { node: node.id, port: RAMP_FACTOR_PORT.name });
}
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="port-row output-row">
    <span>{RAMP_OUTPUT_PORT.label}</span>
    <TypedConnector
      name={RAMP_OUTPUT_PORT.name}
      portType={RAMP_OUTPUT_PORT.type}
      maxConnectors={-1}
      allowDragOut={true}
    />
  </div>
  <div class="gradient-strip" style={`background:${gradientCss}`}></div>
  {#each node.params.stops as stop, index (index)}
    <div class="stop-row">
      <input
        aria-label={`Stop ${index + 1} position`}
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={stop.t}
        oninput={(event) => setRampStop(node.id, index, { t: Number(event.currentTarget.value), color: stop.color })}
      />
      <input
        aria-label={`Stop ${index + 1} color`}
        type="color"
        value={stop.color}
        oninput={(event) => setRampStop(node.id, index, { t: stop.t, color: event.currentTarget.value })}
      />
      <button
        aria-label={`Remove stop ${index + 1}`}
        disabled={node.params.stops.length <= 2}
        onclick={() => removeRampStop(node.id, index)}
      >✕</button>
    </div>
  {/each}
  <button class="add-stop" onclick={() => addRampStop(node.id)}>+ stop</button>
  <div class="port-row">
    <TypedConnector
      name={RAMP_FACTOR_PORT.name}
      portType={RAMP_FACTOR_PORT.type}
      maxConnectors={1}
      allowDragOut={false}
      onConnect={connectFactor}
      onDisconnect={() => removeEdgeAt(node.id, RAMP_FACTOR_PORT.name)}
    />
    <span>{RAMP_FACTOR_PORT.label}</span>
  </div>
  {#each portDescriptorsFor(schema, RAMP_FACTOR_PORT.name) as descriptor (descriptor.key)}
    <div class="port-param">
      <ParamRow
        {descriptor}
        value={(node.params as unknown as Record<string, number>)[descriptor.key] ?? 0}
        driven={drivenKeys.has(descriptor.key)}
        onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
      />
    </div>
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
  .gradient-strip {
    height: 14px;
    border-radius: 4px;
    border: 1px solid #30392c;
    margin-bottom: 6px;
  }
  .stop-row {
    display: grid;
    grid-template-columns: 1fr 44px 24px;
    gap: 6px;
    align-items: center;
    min-height: 24px;
  }
  .stop-row input[type='range'] {
    width: 100%;
    accent-color: #9eb976;
  }
  .stop-row input[type='color'] {
    width: 100%;
    height: 20px;
    padding: 1px;
  }
  .stop-row button {
    padding: 1px 5px;
    font-size: 10px;
  }
  .add-stop {
    width: 100%;
    margin: 4px 0 6px;
    padding: 3px;
    font-size: 10px;
  }
  .port-param {
    padding: 0 0 4px 21px;
  }
</style>
