<script lang="ts">
import { Node, Connector, Line } from '@snap-engine/snapline-svelte';

let { title = 'Node', x = 0, y = 0 } = $props();
</script>

<Node className="node-card node" LineSvelteComponent={Line} {x} {y}>
  <div class="node-header">
    <h3>{title}</h3>
  </div>
  <div class="node-body">
    <div class="port-row input-row">
      <div class="connector-wrapper">
        <Connector name="value" maxConnectors={1} allowDragOut={false} />
      </div>
      <span>Input</span>
    </div>
    <div class="port-row output-row">
      <span>Output</span>
      <div class="connector-wrapper">
        <Connector name="value" maxConnectors={-1} allowDragOut={true} />
      </div>
    </div>
  </div>
</Node>

<style>
  :global(.node-card) {
    display: flex;
    flex-direction: column;
    width: 180px;
    border: 1px solid #3c4737;
    border-radius: 7px;
    background: #171b16;
    box-shadow: 0 4px 14px rgb(0 0 0 / 45%);
    color: #dce3d2;
  }
  :global(.node-card[data-selected='true']) {
    border-color: #8fb573;
  }
  .node-header {
    padding: 8px 10px;
    border-bottom: 1px solid #30392c;
    background: #1e241c;
    border-radius: 7px 7px 0 0;
  }
  .node-header h3 {
    margin: 0;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }
  .node-body {
    padding: 8px 10px;
    font-size: 11px;
    color: #aebaa2;
  }
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 22px;
  }
  .output-row {
    justify-content: flex-end;
  }
  .connector-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
  }
</style>
