<script lang="ts">
import { addEdge, addOutputInput, removeEdgeAt, removeOutputInput } from '../graph/store.js';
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

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y} deletable={false}>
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
      <button
        class="remove-input"
        aria-label={`Remove layer input ${index + 1}`}
        disabled={node.params.inputs.length <= 1}
        onclick={() => removeOutputInput(input.id)}
      >✕</button>
    </div>
  {/each}
  <button class="add-input" onclick={() => addOutputInput()}>+ layer</button>
</BaseNode>

<style>
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 24px;
  }
  .port-row span {
    flex: 1;
  }
  .remove-input {
    padding: 1px 5px;
    color: #98a48f;
    font-size: 10px;
  }
  .remove-input:hover:not(:disabled) {
    color: #ffb4a4;
  }
  .remove-input:disabled {
    opacity: 0.35;
  }
  .add-input {
    width: 100%;
    margin-top: 4px;
    padding: 3px;
    font-size: 10px;
  }
</style>
