<script lang="ts">
import { addEdge, removeEdgeAt } from '../graph/store.js';
import type { GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'output' }> } = $props();

function connectInput(inputId: string, peer: TypedConnectorComponent): void {
  addEdge({ node: peer.graphNodeId, port: peer.portName }, { node: node.id, port: inputId });
}

function disconnectInput(inputId: string): void {
  removeEdgeAt(node.id, inputId);
}
</script>

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y}>
  <div class="seed-row">Seed <strong>{node.params.seed}</strong></div>
  {#each node.params.inputs as input, index (input.id)}
    <div class="port-row">
      <TypedConnector
        name={input.id}
        portType="layer"
        maxConnectors={1}
        allowDragOut={false}
        onConnect={(peer) => connectInput(input.id, peer)}
        onDisconnect={() => disconnectInput(input.id)}
      />
      <span>Layer {index + 1}</span>
    </div>
  {/each}
</BaseNode>

<style>
  .seed-row {
    padding-bottom: 6px;
    border-bottom: 1px solid #30392c;
    margin-bottom: 6px;
  }
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 24px;
  }
</style>
