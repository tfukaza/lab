<script lang="ts">
  import { base } from '$app/paths';
  import { ArrowLeft, Circle, Square, Type } from '@lucide/svelte';
  import DiagramBoard from '$lib/diagram/DiagramBoard.svelte';
  import type { DiagramEdge, DiagramNode, DiagramNodeKind } from '$lib/interview';

  let board: DiagramBoard;
  let nodes: DiagramNode[] = [
    {
      id: 'clear-bridge-signal',
      kind: 'api-gateway',
      label: 'API',
      notes: '',
      x: 150,
      y: 150,
      width: 190,
      height: 104
    },
    {
      id: 'quiet-river-lantern',
      kind: 'cache',
      label: 'Cache',
      notes: '',
      x: 500,
      y: 140,
      width: 142,
      height: 142
    },
    {
      id: 'steady-garden-table',
      kind: 'sql-database',
      label: 'DB',
      notes: '',
      x: 770,
      y: 300,
      width: 190,
      height: 104
    }
  ];
  let edges: DiagramEdge[] = [
    { id: 'fresh-market-path', source: 'clear-bridge-signal', target: 'quiet-river-lantern', label: '', kind: 'request' }
  ];
  let selectedNodeIds: string[] = [];
  let selectedNodeId: string | null = null;
  let selectedEdgeId: string | null = null;

  function addNode(kind: DiagramNodeKind) {
    board.insertNode(kind);
  }
</script>

<svelte:head>
  <title>Charting Test</title>
</svelte:head>

<main class="chart-test-shell">
  <aside class="chart-test-sidebar">
    <a class="ghost-link" href={`${base}/`}>
      <ArrowLeft size={17} />
      Back
    </a>
    <h1>Charting Test</h1>
    <div class="chart-tools">
      <button onclick={() => addNode('generic-box')}><Square size={16} /> Box</button>
      <button onclick={() => addNode('generic-circle')}><Circle size={16} /> Circle</button>
      <button onclick={() => addNode('text')}><Type size={16} /> Text</button>
    </div>
    <p>Drag from any border to another border. Drag from inside a shape to move it.</p>
    <button onclick={() => board.deleteSelection()} disabled={!selectedNodeId && !selectedEdgeId}>Delete selected</button>
  </aside>

  <DiagramBoard
    bind:this={board}
    bind:nodes
    bind:edges
    bind:selectedNodeId
    bind:selectedNodeIds
    bind:selectedEdgeId
    ariaLabel="Charting canvas"
    markerPrefix="chart"
  />
</main>
