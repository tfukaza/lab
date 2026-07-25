<script lang="ts">
import { Group } from '@snap-engine/snapline-svelte';
import type { GroupMembershipEvent, NodeDragCommitEvent, NodeResizeEvent } from '@snap-engine/snapline';
import { tick } from 'svelte';
import type { GraphNode } from '../graph/types.js';
import { moveNodes, removeNode, setGroupBounds, setGroupLabel } from '../graph/store.js';

let { node }: { node: GraphNode & { kind: 'group' } } = $props();
let editingTitle = $state(false);
let titleDraft = $state('');
let titleInput: HTMLInputElement | null = $state(null);

function persistPosition(event: NodeDragCommitEvent): void {
  moveNodes(
    event.nodes.flatMap(({ node: moved, x, y }) => {
      const id = moved.metadata.nodeId;
      return typeof id === 'string' ? [{ id, x, y }] : [];
    }),
  );
}

// Membership is live (never persisted); the framework hands us the member's
// engine object on enter/leave so we tag its DOM for a tint cue.
function onMembershipChange(event: GroupMembershipEvent): void {
  for (const member of event.added) member.element?.setAttribute('data-group-member', 'true');
  for (const member of event.removed) member.element?.removeAttribute('data-group-member');
}
function onResizeCommit(event: NodeResizeEvent): void {
  setGroupBounds(node.id, event.x, event.y, event.width, event.height);
}

function beginTitleEdit(event?: MouseEvent | KeyboardEvent): void {
  event?.preventDefault();
  event?.stopPropagation();
  titleDraft = node.label;
  editingTitle = true;
  void tick().then(() => {
    titleInput?.focus();
    titleInput?.select();
  });
}

function commitTitleEdit(): void {
  if (!editingTitle) return;
  const nextLabel = titleDraft.trim();
  editingTitle = false;
  if (nextLabel) setGroupLabel(node.id, nextLabel);
}

function cancelTitleEdit(): void {
  editingTitle = false;
  titleDraft = node.label;
}

function onTitleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter') {
    event.preventDefault();
    commitTitleEdit();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    cancelTitleEdit();
  }
}

const nodeCallbacks = {
  canStartDrag: ({ originalEvent }: { originalEvent?: PointerEvent }) =>
    !(originalEvent?.target as Element | null)?.closest('input, select, textarea, button'),
  resolveSelectionMode: ({ originalEvent }: { originalEvent: PointerEvent }) =>
    originalEvent.shiftKey ? ('toggle' as const) : ('replace' as const),
};
</script>

{#snippet editableTitle()}
  {#if editingTitle}
    <input
      bind:this={titleInput}
      bind:value={titleDraft}
      class="group-title-input"
      aria-label={`Rename ${node.label}`}
      onkeydown={onTitleKeydown}
      onblur={commitTitleEdit}
      onpointerdown={(event) => event.stopPropagation()}
      onclick={(event) => event.stopPropagation()}
    />
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span
      class="group-title"
      role="button"
      tabindex="0"
      ondblclick={beginTitleEdit}
      onkeydown={(event) => {
        if (event.key === 'Enter' || event.key === 'F2') beginTitleEdit(event);
      }}
    >{node.label}</span>
  {/if}
{/snippet}

<Group
  className="graph-group"
  x={node.x}
  y={node.y}
  width={node.params.width}
  height={node.params.height}
  title={node.label}
  headerContent={editableTitle}
  metadata={{ nodeId: node.id }}
  callbacks={nodeCallbacks}
  {onMembershipChange}
  {onResizeCommit}
  onDragCommit={persistPosition}
>
  <button class="delete-group" aria-label={`Delete ${node.label}`} onclick={() => removeNode(node.id)}>✕</button>
</Group>

<style>
  :global(.graph-group) {
    /* Behind the connector lines (z-index: 1) and nodes (z-index: 2). */
    z-index: 0;
    border: 1px solid #4a5a3c;
    border-radius: 9px;
    background: rgb(60 74 48 / 14%);
  }
  :global(.graph-group[data-selected='true']) {
    border-color: #8fb573;
    box-shadow: 0 0 0 1px #8fb573;
  }
  :global(.graph-group .snapline-group-header) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    color: #c3d1b2;
    background: rgb(60 74 48 / 40%);
    border-radius: 9px 9px 0 0;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }
  :global(.graph-group .snapline-group-resize) {
    background: transparent;
  }
  .group-title {
    min-width: 0;
    flex: 1;
    user-select: none;
  }
  .group-title:focus-visible {
    outline: 1px solid #8fb573;
    outline-offset: 2px;
  }
  .group-title-input {
    box-sizing: border-box;
    width: calc(100% - 28px);
    min-width: 0;
    padding: 1px 4px;
    color: #eef6e5;
    border: 1px solid #8fb573;
    border-radius: 3px;
    outline: none;
    background: #20291b;
    font: inherit;
    font-weight: inherit;
    letter-spacing: inherit;
    text-transform: none;
    pointer-events: auto;
  }
  .delete-group {
    position: absolute;
    top: 5px;
    right: 8px;
    padding: 0 6px;
    color: #98a48f;
    font-size: 11px;
    line-height: 1.4;
    background: none;
    border: none;
    cursor: pointer;
    /* Re-enabled over the pointer-events:none body so the ✕ stays clickable. */
    pointer-events: auto;
  }
  .delete-group:hover {
    color: #ffb4a4;
  }
</style>
