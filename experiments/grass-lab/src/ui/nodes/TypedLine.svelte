<script lang="ts">
import type { LineComponent } from '@snap-engine/snapline';
import { Line } from '@snap-engine/snapline-svelte';
import { connectorMetadata } from './TypedConnector.svelte';

let { line }: { line: LineComponent } = $props();
const portType = connectorMetadata(line.start)?.portType ?? 'layer';
</script>

<Line
  {line}
  className="graph-line-svg"
  pathClassName="graph-line"
  showArrow={false}
  data={{ 'port-type': portType }}
/>

<style>
  :global(.graph-line-svg) {
    z-index: 1 !important;
  }
  :global(.graph-line) {
    fill: none;
    stroke: #56634c;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  :global(.graph-line-svg[data-port-type='layer'] .graph-line) { stroke: #7fb069; }
  :global(.graph-line-svg[data-port-type='field'] .graph-line) { stroke: #8f7fd8; }
  :global(.graph-line-svg[data-port-type='color'] .graph-line) { stroke: #d89a4e; }
  :global(.graph-line-svg[data-port-type='model'] .graph-line) { stroke: #4ec9b0; }
  :global(.graph-line-svg[data-port-type='material'] .graph-line) { stroke: #d86a8a; }
  :global(.graph-line-svg[data-port-type='vector'] .graph-line) { stroke: #d8c24e; }
  :global(.graph-line-svg[data-port-type='surface'] .graph-line) { stroke: #58a6d8; }
</style>
