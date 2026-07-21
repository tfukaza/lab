<script lang="ts">
import { GROUND_OUTPUT_PORTS, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import TypedConnector from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'ground-texture' }> } = $props();
</script>

<BaseNode nodeId={node.id} title={node.label} x={node.x} y={node.y}>
  <div class="swatch-row">
    <span class="swatch" style={`background:${node.params.baseColor}`}></span>
    <span class="swatch" style={`background:${node.params.highlightColor}`}></span>
    <span class="swatch" style={`background:${node.params.accentColor}`}></span>
  </div>
  {#each GROUND_OUTPUT_PORTS as port (port.name)}
    <div class="port-row">
      <span>{port.label}</span>
      <TypedConnector name={port.name} portType={port.type} maxConnectors={-1} allowDragOut={true} />
    </div>
  {/each}
  <!-- TODO(phase2-commit3): ground parameter rows + preview thumbnail. -->
</BaseNode>

<style>
  .swatch-row {
    display: flex;
    gap: 6px;
    padding-bottom: 6px;
    border-bottom: 1px solid #30392c;
    margin-bottom: 6px;
  }
  .swatch {
    width: 22px;
    height: 14px;
    border-radius: 3px;
    border: 1px solid #30392c;
  }
  .port-row {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    height: 24px;
  }
</style>
