<script lang="ts">
import { addEdge, removeEdgeAt, setLayerEnabled } from '../graph/store.js';
import { LAYER_INPUT_PORTS, LAYER_OUTPUT_PORT, type GraphNode, type LayerNodeKind } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: LayerNodeKind }> } = $props();

const inputPorts = LAYER_INPUT_PORTS[node.kind];

function connectPort(port: string, peer: TypedConnectorComponent): void {
  addEdge({ node: peer.graphNodeId, port: peer.portName }, { node: node.id, port });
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
  {/each}
  <!-- TODO(phase2-commit3): inline parameter rows (sliders/colors/selects). -->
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
</style>
