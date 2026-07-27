<script lang="ts">
  import type {
    ConnectorCallbacks,
    ConnectorMirror,
    ConnectorSurfaceStrategy,
    NodeCallbacks,
    NodeMirror
  } from '@snap-engine/snapline';
  import { Connector, Line as SnapLineLine, Node } from '@snap-engine/snapline-svelte';
  import type { DiagramNode } from '$lib/interview';
  import {
    Archive,
    Box,
    Circle,
    Cloud,
    Cpu,
    Database,
    DatabaseZap,
    GitFork,
    Globe2,
    LayoutPanelTop,
    ListStart,
    MemoryStick,
    Monitor,
    Network,
    PanelsTopLeft,
    Radio,
    Search,
    Smartphone,
    Square,
    StickyNote,
    Type,
    User,
    Waypoints,
    Zap
  } from '@lucide/svelte';
  import { onDestroy, onMount } from 'svelte';
  import InterviewLine from './InterviewLine.svelte';
  import { getDiagramCatalogEntry } from './catalog';

  type NodeAdapter = {
    getNodeObject: () => NodeMirror | null;
  };
  type ConnectorAdapter = {
    object: () => ConnectorMirror;
  };

  export let node: DiagramNode;
  export let selected = false;
  export let borderHover = false;
  export let editing = false;
  export let showNotes = false;
  export let nodeCallbacks: NodeCallbacks;
  export let connectorCallbacks: ConnectorCallbacks;
  export let surfaceStrategy: ConnectorSurfaceStrategy;
  export let onReady: (nodeId: string, nodeObject: NodeMirror, connector: ConnectorMirror) => void;
  export let onGone: (nodeId: string, nodeObject: NodeMirror, connector: ConnectorMirror) => void;
  export let onBeginEdit: (nodeId: string) => void;
  export let onEndEdit: () => void;
  export let onLabelInput: (nodeId: string, label: string) => void;
  export let onNotesInput: (nodeId: string, notes: string) => void;
  export let onPointerDown: (event: PointerEvent, node: DiagramNode) => void;
  export let onPointerMove: (event: PointerEvent, node: DiagramNode) => void;
  export let onPointerLeave: (node: DiagramNode) => void;
  export let onContextMenu: (event: MouseEvent, node: DiagramNode) => void;

  let nodeAdapter: NodeAdapter;
  let connectorAdapter: ConnectorAdapter;
  let registeredNode: NodeMirror | null = null;
  let registeredConnector: ConnectorMirror | null = null;
  const InterviewLineMirror = InterviewLine as unknown as typeof SnapLineLine;
  const icons: Record<string, typeof Square> = {
    archive: Archive,
    box: Box,
    circle: Circle,
    cloud: Cloud,
    cpu: Cpu,
    database: Database,
    'database-zap': DatabaseZap,
    'git-fork': GitFork,
    'globe-2': Globe2,
    'layout-panel-top': LayoutPanelTop,
    'list-start': ListStart,
    'memory-stick': MemoryStick,
    monitor: Monitor,
    network: Network,
    'panels-top-left': PanelsTopLeft,
    radio: Radio,
    search: Search,
    smartphone: Smartphone,
    square: Square,
    'sticky-note': StickyNote,
    type: Type,
    user: User,
    waypoints: Waypoints,
    zap: Zap
  };

  $: definition = getDiagramCatalogEntry(node.kind);
  $: NodeIcon = icons[definition.icon] ?? Box;
  $: className = [
    'chart-node',
    'snapline-chart-node',
    definition.geometry === 'circle' ? 'circle-shape' : '',
    definition.geometry === 'text' ? 'text-shape' : '',
    definition.geometry === 'note' ? 'note-shape' : '',
    definition.geometry === 'frame' ? 'frame-shape' : '',
    selected ? 'selected' : '',
    borderHover ? 'border-hover' : ''
  ]
    .filter(Boolean)
    .join(' ');

  function focusOnMount(element: HTMLInputElement | HTMLTextAreaElement) {
    requestAnimationFrame(() => element.focus());
  }

  onMount(() => {
    const nodeObject = nodeAdapter.getNodeObject();
    const connector = connectorAdapter.object();
    if (!nodeObject) {
      throw new Error('SnapLine node was not initialized before DiagramNodeView mounted.');
    }
    registeredNode = nodeObject;
    registeredConnector = connector;
    onReady(node.id, nodeObject, connector);
  });

  onDestroy(() => {
    if (registeredNode && registeredConnector) {
      onGone(node.id, registeredNode, registeredConnector);
    }
  });
</script>

<Node
  bind:this={nodeAdapter}
  id={node.id}
  {className}
  LineSvelteComponent={InterviewLineMirror}
  x={node.x}
  y={node.y}
  width={node.width}
  height={node.height}
  resizable={selected && definition.geometry !== 'text'}
  minWidth={definition.geometry === 'frame' ? 220 : 72}
  minHeight={definition.geometry === 'frame' ? 140 : 48}
  metadata={{ nodeId: node.id, kind: node.kind }}
  callbacks={nodeCallbacks}
  edgePan={false}
  elementProps={{
    role: 'group',
    'aria-label': `Diagram node: ${node.label || definition.label}`,
    oncontextmenu: (event) => onContextMenu(event, node)
  }}
>
  <div
    class="chart-node-inner"
    role="presentation"
    data-diagram-node-id={node.id}
    onpointerdown={(event) => onPointerDown(event, node)}
    onpointermove={(event) => onPointerMove(event, node)}
    onpointerleave={() => onPointerLeave(node)}
  >
    {#if editing}
      <input
        aria-label="Node label"
        placeholder="Label"
        value={node.label}
        use:focusOnMount
        oninput={(event) => onLabelInput(node.id, event.currentTarget.value)}
        onpointerdown={(event) => event.stopPropagation()}
        onblur={onEndEdit}
        onkeydown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') onEndEdit();
        }}
      />
    {:else}
      {#if definition.role !== 'annotation'}
        <NodeIcon size={22} strokeWidth={1.8} aria-hidden="true" />
      {/if}
      <div
        class="chart-node-label"
        role="button"
        tabindex="0"
        aria-label={`Edit label for ${node.label || definition.label}`}
        title="Double-click to edit"
        ondblclick={(event) => {
          event.stopPropagation();
          onBeginEdit(node.id);
        }}
        onkeydown={(event) => {
          if (event.key === 'Enter' || event.key === 'F2') {
            event.preventDefault();
            onBeginEdit(node.id);
          }
        }}
      >
        {node.label || 'Label'}
      </div>
    {/if}
    {#if showNotes}
      <textarea
        aria-label="Node notes"
        placeholder="Notes"
        rows="2"
        value={node.notes}
        oninput={(event) => onNotesInput(node.id, event.currentTarget.value)}
        onpointerdown={(event) => event.stopPropagation()}
      ></textarea>
    {/if}
  </div>

  <Connector
    bind:this={connectorAdapter}
    id={`${node.id}:border`}
    name="border"
    virtual
    rules={{
      maxOutgoing: 'unlimited',
      maxIncoming: 'unlimited',
      reconnect: false,
      allowParallel: true
    }}
    surfaceStrategies={[surfaceStrategy]}
    metadata={{ nodeId: node.id, kind: node.kind }}
    callbacks={connectorCallbacks}
    edgePan={false}
  />
</Node>

<style>
  :global(.snapline-chart-node) {
    padding: 0;
  }

  .chart-node-inner {
    position: absolute;
    inset: -1px;
    display: grid;
    place-items: center;
    padding: 12px;
    gap: 7px;
    grid-template-rows: auto auto;
  }

  :global(.snapline-chart-node.frame-shape) {
    background: rgba(238, 242, 244, 0.28);
    border-style: dashed;
    z-index: 0;
  }

  :global(.snapline-chart-node.note-shape) {
    background: #fff3b0;
  }
</style>
