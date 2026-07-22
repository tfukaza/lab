<script lang="ts">
import type { LineComponent } from '@snap-engine/snapline';
import { onDestroy, onMount } from 'svelte';
import { TypedConnectorComponent } from './TypedConnector.svelte';

let { line }: { line: LineComponent } = $props();

const portType = line.start instanceof TypedConnectorComponent ? line.start.portType : 'layer';

let style = $state(
  'position: absolute; overflow: visible; pointer-events: none; will-change: transform; transform: translate3d(0px, 0px, 0);',
);
let x1 = $state(0);
let y1 = $state(0);
let x2 = $state(0);
let y2 = $state(0);
let x3 = $state(0);
let y3 = $state(0);

function renderLine(): void {
  const x0 = line.worldTransform.x;
  const y0 = line.worldTransform.y;
  style = `position: absolute; overflow: visible; pointer-events: none; will-change: transform; transform: translate3d(${x0}px, ${y0}px, 0);`;
  const dx = line.endWorldX - x0;
  const dy = line.endWorldY - y0;
  x1 = Math.abs(dx / 2);
  y1 = 0;
  x2 = dx - Math.abs(dx / 2);
  y2 = dy;
  x3 = dx;
  y3 = dy;
}

let lineDOM: SVGElement | null = null;
let cleanupRenderCallback: (() => void) | null = null;

onMount(() => {
  line.element = lineDOM as unknown as HTMLElement;
  cleanupRenderCallback = line.onRender(renderLine);
  renderLine();
});

onDestroy(() => {
  cleanupRenderCallback?.();
});
</script>

<svg data-snapline-type="connector-line" data-port-type={portType} width="4" height="4" style={style} bind:this={lineDOM}>
  <path class="graph-line" d={`M 0,0 C ${x1}, ${y1} ${x2}, ${y2} ${x3}, ${y3}`} />
</svg>

<style>
  svg {
    z-index: 1000;
  }
  path {
    fill: none;
    stroke: #56634c;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  svg[data-port-type='layer'] path {
    stroke: #7fb069;
  }
  svg[data-port-type='field'] path {
    stroke: #8f7fd8;
  }
  svg[data-port-type='color'] path {
    stroke: #d89a4e;
  }
  svg[data-port-type='model'] path {
    stroke: #4ec9b0;
  }
  svg[data-port-type='material'] path {
    stroke: #d86a8a;
  }
  svg[data-port-type='vector'] path {
    stroke: #d8c24e;
  }
</style>
