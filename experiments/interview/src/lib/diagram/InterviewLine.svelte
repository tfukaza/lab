<script lang="ts">
  import type { LineMirror } from '@snap-engine/snapline';
  import { getContext, onDestroy, onMount } from 'svelte';
  import { DIAGRAM_LINE_CONTEXT, type DiagramLineContext } from './line-context';

  export let line: LineMirror;

  const context = getContext<DiagramLineContext>(DIAGRAM_LINE_CONTEXT);
  const { view } = context;
  let lineElement: SVGSVGElement;
  let style =
    'position: absolute; overflow: visible; pointer-events: none; will-change: transform; transform: translate3d(0px, 0px, 0);';
  let dx = 0;
  let dy = 0;
  let renderRevision = 0;
  let stateRevision = 0;
  let edgeId: string | null = null;
  let isConnected = false;
  let removeRenderCallback: (() => void) | null = null;
  let removeStateCallback: (() => void) | null = null;

  $: {
    renderRevision;
    stateRevision;
    edgeId = typeof line.payload === 'string' ? line.payload : null;
    isConnected = line.phase === 'connected';
  }
  $: edge = edgeId ? $view.edges.find((item) => item.id === edgeId) : undefined;
  $: isPreview = !isConnected || !edge;
  $: selected = Boolean(edge && $view.selectedEdgeId === edge.id);
  $: markerBase = `${$view.markerPrefix}-${line.lineId}`;
  $: markerStart = edge?.kind === 'bidirectional' ? `url(#${markerBase}-arrow-start)` : undefined;
  $: markerEnd = edge && edge.kind !== 'association' ? `url(#${markerBase}-arrow)` : undefined;

  onMount(() => {
    removeRenderCallback = line.bindGeometryWriter((geometry) => {
      dx = geometry.delta.x;
      dy = geometry.delta.y;
      renderRevision += 1;
      style = `position: absolute; overflow: visible; pointer-events: none; will-change: transform; transform: translate3d(${geometry.start.x}px, ${geometry.start.y}px, 0);`;
    });
    removeStateCallback = line.onStateChange(() => {
      stateRevision += 1;
    });
  });

  onDestroy(() => {
    removeRenderCallback?.();
    removeStateCallback?.();
  });
</script>

<svg
  bind:this={lineElement}
  class="interview-diagram-line"
  data-snapline-type="connector-line"
  data-edge-id={edgeId ?? undefined}
  data-edge-source={edge?.source}
  data-edge-target={edge?.target}
  width="4"
  height="4"
  {style}
>
  <defs>
    <marker id={`${markerBase}-arrow`} markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
      <path d="M0,0 L0,6 L9,3 z" fill="#303b43" />
    </marker>
    <marker id={`${markerBase}-arrow-start`} markerWidth="10" markerHeight="10" refX="1" refY="3" orient="auto">
      <path d="M9,0 L9,6 L0,3 z" fill="#303b43" />
    </marker>
  </defs>
  <line
    class="chart-line-hit"
    x1="0"
    y1="0"
    x2={dx}
    y2={dy}
    role="button"
    tabindex="0"
    aria-label="Select line"
    onpointerdown={(event) => {
      if (edgeId) context.selectEdge(event, edgeId);
    }}
    ondblclick={(event) => {
      event.stopPropagation();
      if (edgeId) context.editEdge(edgeId);
    }}
    oncontextmenu={(event) => {
      if (edgeId) context.openEdgeMenu(event, edgeId);
    }}
  />
  <line
    class="chart-line"
    class:selected
    class:dotted={edge?.kind === 'event' || edge?.kind === 'replication'}
    class:preview={isPreview}
    x1="0"
    y1="0"
    x2={dx}
    y2={dy}
    marker-start={isPreview ? undefined : markerStart}
    marker-end={isPreview ? undefined : markerEnd}
  />
</svg>

<style>
  .interview-diagram-line {
    z-index: 1;
  }
</style>
