<script lang="ts">
import { Node } from '@snap-engine/snapline-svelte';
import { onMount, setContext, type Snippet } from 'svelte';
import { moveNode } from '../graph/store.js';
import TypedLine from './TypedLine.svelte';

let {
  nodeId,
  title,
  x = 0,
  y = 0,
  children,
}: {
  nodeId: string;
  title: string;
  x?: number;
  y?: number;
  children: Snippet;
} = $props();

setContext('graphNodeId', nodeId);

interface NodeHandle {
  getNodeObject(): { addInputAlias(el: HTMLElement): void; worldTransform: { x: number; y: number } };
}

// The stock Node wrapper is shim-typed loosely; narrow the instance by hand.
let nodeRef: unknown = $state(null);
let headerEl: HTMLElement | null = $state(null);

onMount(() => {
  // The header is the node's only drag surface: sliders and other widgets in
  // the body would otherwise start a node drag after 3px of pointer travel.
  if (nodeRef && headerEl) (nodeRef as NodeHandle).getNodeObject().addInputAlias(headerEl);
});

function persistPosition(): void {
  const nodeObject = (nodeRef as NodeHandle | null)?.getNodeObject();
  if (nodeObject) moveNode(nodeId, nodeObject.worldTransform.x, nodeObject.worldTransform.y);
}
</script>

<Node bind:this={nodeRef} className="graph-node node" LineSvelteComponent={TypedLine} {x} {y}>
  <header
    bind:this={headerEl}
    class="graph-node-header"
    data-node-id={nodeId}
    onpointerup={persistPosition}
  >
    <h3>{title}</h3>
  </header>
  <!-- Widgets must not fall through to the canvas (camera pan / rect select). -->
  <div class="graph-node-body" onpointerdown={(event) => event.stopPropagation()}>
    {@render children()}
  </div>
</Node>

<style>
  :global(.graph-node) {
    display: flex;
    flex-direction: column;
    width: 220px;
    border: 1px solid #3c4737;
    border-radius: 7px;
    background: #171b16;
    box-shadow: 0 4px 14px rgb(0 0 0 / 45%);
    color: #dce3d2;
  }
  :global(.graph-node[data-selected='true']) {
    border-color: #8fb573;
  }
  .graph-node-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 10px;
    border-bottom: 1px solid #30392c;
    background: #1e241c;
    border-radius: 7px 7px 0 0;
    cursor: grab;
  }
  .graph-node-header h3 {
    margin: 0;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }
  .graph-node-body {
    padding: 8px 10px;
    font-size: 11px;
    color: #aebaa2;
  }
</style>
