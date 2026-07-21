<script lang="ts">
import { addEdge, removeEdgeAt, setOutputSeed } from '../graph/store.js';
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

function changeSeed(event: Event): void {
  const raw = Number((event.currentTarget as HTMLInputElement).value);
  setOutputSeed(Math.max(0, Math.min(9999, Math.round(Number.isFinite(raw) ? raw : 0))));
}
</script>

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y} deletable={false}>
  <label class="seed-row">
    Seed
    <input aria-label="Global seed" type="number" min="0" max="9999" step="1" value={node.params.seed} onchange={changeSeed} />
  </label>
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
    display: flex;
    align-items: center;
    gap: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid #30392c;
    margin-bottom: 6px;
  }
  .seed-row input {
    width: 72px;
    padding: 2px 3px;
    font-size: 10px;
  }
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 24px;
  }
</style>
