<script lang="ts">
import { Node } from '@snap-engine/snapline-svelte';
import type { GeometryChangeEvent, NodeMirror } from '@snap-engine/snapline';
import { onDestroy, onMount, setContext, type Snippet } from 'svelte';
import { moveNodes, removeNode } from '../graph/store.js';
import { NODE_KIND_LABELS, type NodeKind } from '../graph/types.js';
import TypedLine from './TypedLine.svelte';

let {
  nodeId,
  kind,
  x = 0,
  y = 0,
  deletable = true,
  children,
}: {
  nodeId: string;
  kind: Exclude<NodeKind, 'group'>;
  x?: number;
  y?: number;
  deletable?: boolean;
  children: Snippet;
} = $props();

setContext('graphNodeId', nodeId);

// The stock Node wrapper is shim-typed loosely; narrow the instance by hand.
let nodeRef: unknown = $state(null);
let headerEl: HTMLElement | null = $state(null);
let unregisterDragHandle: (() => void) | null = null;

onMount(() => {
  if (nodeRef && headerEl) {
    unregisterDragHandle = (nodeRef as { getNodeObject(): NodeMirror }).getNodeObject().registerDragHandle(headerEl);
  }
});

onDestroy(() => {
  unregisterDragHandle?.();
});

function persistPosition(event: GeometryChangeEvent): void {
  moveNodes(
    event.nodes.flatMap(({ node, x, y }) => {
      const id = node.metadata.nodeId;
      return typeof id === 'string' ? [{ id, x, y }] : [];
    }),
  );
}

const nodeCallbacks = {
  canStartDrag: ({ originalEvent }: { originalEvent?: PointerEvent }) =>
    !(originalEvent?.target as Element | null)?.closest('input, select, textarea, button, summary'),
  resolveSelectionMode: ({ originalEvent }: { originalEvent: PointerEvent }) =>
    originalEvent.shiftKey ? ('toggle' as const) : ('replace' as const),
};
</script>

<Node
  bind:this={nodeRef}
  className="graph-node node"
  LineSvelteComponent={TypedLine}
  id={nodeId}
  {x}
  {y}
  metadata={{ nodeId }}
  callbacks={nodeCallbacks}
  onGeometryChanged={persistPosition}
>
  <header
    bind:this={headerEl}
    class="graph-node-header"
    data-node-id={nodeId}
  >
    <h3>{NODE_KIND_LABELS[kind]}</h3>
    {#if deletable}
      <button class="delete-node" aria-label={`Delete ${NODE_KIND_LABELS[kind]}`} onclick={() => removeNode(nodeId)}>✕</button>
    {/if}
  </header>
  <div class="graph-node-body">
    {@render children()}
  </div>
</Node>

<style>
  :global(.graph-node) {
    display: flex;
    flex-direction: column;
    width: 250px;
    border: 1px solid #3c4737;
    border-radius: 7px;
    background: #171b16;
    box-shadow: 0 4px 14px rgb(0 0 0 / 45%);
    color: #dce3d2;
    /* Above the connector lines (z-index: 1), so lines never cross a node. */
    z-index: 2;
  }
  :global(.graph-node[data-selected='true']) {
    border-color: #8fb573;
    box-shadow:
      0 0 0 1px #8fb573,
      0 4px 14px rgb(0 0 0 / 45%);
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
