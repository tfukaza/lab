<script lang="ts">
import { Node } from '@snap-engine/snapline-svelte';
import { onMount, setContext, tick, type Snippet } from 'svelte';
import { moveNode, removeNode } from '../graph/store.js';
import TypedLine from './TypedLine.svelte';

let {
  nodeId,
  title,
  x = 0,
  y = 0,
  deletable = true,
  children,
}: {
  nodeId: string;
  title: string;
  x?: number;
  y?: number;
  deletable?: boolean;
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
  // Wait a tick so this wins regardless of onMount ordering — the stock Node
  // registers its root element in its own onMount and would clobber the alias.
  void tick().then(() => {
    if (nodeRef && headerEl) (nodeRef as NodeHandle).getNodeObject().addInputAlias(headerEl);
  });
});

function persistPosition(): void {
  const nodeObject = (nodeRef as NodeHandle | null)?.getNodeObject();
  if (nodeObject) moveNode(nodeId, nodeObject.worldTransform.x, nodeObject.worldTransform.y);
}

// Svelte 5 delegates onpointerdown to the app root, which runs AFTER the
// snapline engine's container listener — stopPropagation there is too late.
// This capture-phase listener runs first; it shields form widgets from the
// engine (no node drag, no camera pan-with-preventDefault breaking the
// widget's native drag) while ports and the header pass through untouched.
function shieldWidgetPointer(event: PointerEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest('input, select, textarea, button, summary')) event.stopPropagation();
}
</script>

<Node bind:this={nodeRef} className="graph-node node" LineSvelteComponent={TypedLine} {x} {y}>
  <header
    bind:this={headerEl}
    class="graph-node-header"
    data-node-id={nodeId}
    onpointerup={persistPosition}
    onpointerdowncapture={shieldWidgetPointer}
  >
    <h3>{title}</h3>
    {#if deletable}
      <button class="delete-node" aria-label={`Delete ${title}`} onclick={() => removeNode(nodeId)}>✕</button>
    {/if}
  </header>
  <div class="graph-node-body" onpointerdowncapture={shieldWidgetPointer}>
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
  .delete-node {
    padding: 1px 6px;
    color: #98a48f;
    font-size: 10px;
    line-height: 1.4;
  }
  .delete-node:hover {
    color: #ffb4a4;
  }
  .graph-node-body {
    padding: 8px 10px;
    font-size: 11px;
    color: #aebaa2;
  }
</style>
