<script lang="ts">
  import type {
    ConnectorCallbacks,
    ConnectorMirror,
    LineChangeRequest,
    LineRecord,
    NodeCallbacks,
    NodeMirror,
    SelectCallbacks,
    SelectionMode
  } from '@snap-engine/snapline';
  import { Camera, Engine } from '@snap-engine/asset-base-svelte';
  import type { CameraControl } from '@snap-engine/asset-base';
  import { ControlledGraph, Select } from '@snap-engine/snapline-svelte';
  import type { DiagramEdge, DiagramEdgeKind, DiagramNode, DiagramNodeKind } from '$lib/interview';
  import { makeReadableDiagramId } from '$lib/interview';
  import { setContext } from 'svelte';
  import { writable } from 'svelte/store';
  import DiagramNodeView from './DiagramNodeView.svelte';
  import { createDiagramNode } from './document';
  import { edgeLabelPosition, isNearBorder } from './geometry';
  import {
    DIAGRAM_LINE_CONTEXT,
    type DiagramLineContext,
    type DiagramLineView
  } from './line-context';
  import { createDiagramBorderSurface } from './snapline-surface';
  import type { DiagramBoardEvent } from './types';

  type ContextMenu = { x: number; y: number; type: 'node' | 'edge'; id: string };
  type Clipboard = { nodes: DiagramNode[]; edges: DiagramEdge[] };

  export let nodes: DiagramNode[] = [];
  export let edges: DiagramEdge[] = [];
  export let selectedNodeId: string | null = null;
  export let selectedNodeIds: string[] = selectedNodeId ? [selectedNodeId] : [];
  export let selectedEdgeId: string | null = null;
  export let ariaLabel = 'System design canvas';
  export let markerPrefix = 'chart';
  export let showNotes = false;
  export let shortcutsEnabled = true;
  export let onDiagramEvent: ((event: DiagramBoardEvent) => void) | undefined = undefined;

  let stage: HTMLElement;
  let cameraControl: CameraControl | null = null;
  let contextMenu: ContextMenu | null = null;
  let editingNodeId: string | null = null;
  let editingEdgeId: string | null = null;
  let borderHoverNodeId: string | null = null;
  let spacePressed = false;
  let altPressed = false;
  let clipboard: Clipboard | null = null;
  let dragBefore: Map<string, DiagramNode> | null = null;
  let activeConnectionSourceId: string | null = null;
  let activeConnectionTargetId: string | null = null;
  let edgeCountAtConnectionStart = 0;
  let historyPast: Array<{ nodes: DiagramNode[]; edges: DiagramEdge[] }> = [];
  let historyFuture: Array<{ nodes: DiagramNode[]; edges: DiagramEdge[] }> = [];

  const lineView = writable<DiagramLineView>({ edges, markerPrefix, selectedEdgeId });
  const lineContext: DiagramLineContext = {
    view: lineView,
    editEdge: (edgeId) => {
      editingEdgeId = edgeId;
      selectEdges(edgeId);
    },
    openEdgeMenu: (event, edgeId) => {
      const edge = edges.find((item) => item.id === edgeId);
      if (edge) openEdgeMenu(event, edge);
    },
    selectEdge: (event, edgeId) => {
      const edge = edges.find((item) => item.id === edgeId);
      if (edge) {
        event.stopPropagation();
        selectEdges(edge.id);
        emit({ type: 'edge_selected', edge });
      }
    }
  };
  setContext(DIAGRAM_LINE_CONTEXT, lineContext);

  $: selectedNodeId = selectedNodeIds[0] ?? null;
  $: selectedNodes = nodes.filter((node) => selectedNodeIds.includes(node.id));
  $: selectedEdge = edges.find((edge) => edge.id === selectedEdgeId) ?? null;
  $: lineView.set({ edges, markerPrefix, selectedEdgeId });
  $: lineRecords = edges.map<LineRecord>((edge) => ({
    id: edge.id,
    fromConnectorId: connectorId(edge.source),
    toConnectorId: connectorId(edge.target),
    payload: edge.id
  }));

  function emit(event: DiagramBoardEvent) {
    onDiagramEvent?.(event);
  }

  function focusOnMount(element: HTMLInputElement) {
    requestAnimationFrame(() => element.focus());
  }

  function connectorId(nodeId: string) {
    return `${nodeId}:border`;
  }

  function snapshot() {
    return {
      nodes: nodes.map((node) => ({ ...node })),
      edges: edges.map((edge) => ({ ...edge }))
    };
  }

  function pushHistory(value = snapshot()) {
    historyPast = [...historyPast.slice(-99), value];
    historyFuture = [];
  }

  function undo() {
    const previous = historyPast.at(-1);
    if (!previous) return;
    historyFuture = [snapshot(), ...historyFuture].slice(0, 100);
    historyPast = historyPast.slice(0, -1);
    nodes = previous.nodes.map((node) => ({ ...node }));
    edges = previous.edges.map((edge) => ({ ...edge }));
    syncSelection([]);
    emit({ type: 'document_replaced', nodes, edges, reason: 'undo' });
  }

  function redo() {
    const next = historyFuture[0];
    if (!next) return;
    historyPast = [...historyPast.slice(-99), snapshot()];
    historyFuture = historyFuture.slice(1);
    nodes = next.nodes.map((node) => ({ ...node }));
    edges = next.edges.map((edge) => ({ ...edge }));
    syncSelection([]);
    emit({ type: 'document_replaced', nodes, edges, reason: 'redo' });
  }

  function nodeIdFromConnectorId(id: string): string | null {
    const suffix = ':border';
    return id.endsWith(suffix) ? id.slice(0, -suffix.length) : null;
  }

  function selectionMode(event: PointerEvent): SelectionMode {
    if (event.metaKey || event.ctrlKey) return 'toggle';
    if (event.shiftKey) return 'add';
    return 'replace';
  }

  function syncSelection(nodeIds: string[], edgeId: string | null = null) {
    selectedNodeIds = [...new Set(nodeIds)];
    selectedEdgeId = edgeId;
    contextMenu = null;
    emit({
      type: 'selection_changed',
      selectedNodeIds,
      selectedNodeId: selectedNodeIds[0] ?? null,
      selectedEdgeId
    });
  }

  function selectEdges(edgeId: string | null) {
    syncSelection([], edgeId);
  }

  function updateNode(id: string, patch: Partial<DiagramNode>, field: 'label' | 'notes' | 'position' | 'size' | 'parent') {
    pushHistory();
    let updated: DiagramNode | undefined;
    nodes = nodes.map((node) => {
      if (node.id !== id) return node;
      updated = { ...node, ...patch };
      return updated;
    });
    if (updated) emit({ type: 'node_updated', node: updated, field });
  }

  function updateEdge(id: string, patch: Partial<DiagramEdge>, field: 'label' | 'kind' | 'direction') {
    pushHistory();
    let updated: DiagramEdge | undefined;
    edges = edges.map((edge) => {
      if (edge.id !== id) return edge;
      updated = { ...edge, ...patch };
      return updated;
    });
    if (updated) emit({ type: 'edge_updated', edge: updated, field });
  }

  function handleLineChangeRequest(request: LineChangeRequest) {
    pushHistory();
    const removeIds = new Set(request.remove);
    let next = edges.filter((edge) => !removeIds.has(edge.id));
    for (const update of request.update) {
      const target = nodeIdFromConnectorId(update.toConnectorId);
      if (target) next = next.map((edge) => (edge.id === update.id ? { ...edge, target } : edge));
    }
    const created: DiagramEdge[] = [];
    for (const proposed of request.add) {
      const source = nodeIdFromConnectorId(proposed.fromConnectorId);
      const target = nodeIdFromConnectorId(proposed.toConnectorId);
      if (!source || !target || source === target) continue;
      const edge: DiagramEdge = {
        id: proposed.id,
        source,
        target,
        label: '',
        kind: 'request'
      };
      next.push(edge);
      created.push(edge);
    }
    const removed = edges.filter((edge) => removeIds.has(edge.id));
    edges = next;
    for (const edge of removed) emit({ type: 'edge_deleted', edge });
    for (const edge of created) emit({ type: 'edge_created', edge });
    if (created.length) selectEdges(created.at(-1)!.id);
  }

  function createNodeCallbacks(): NodeCallbacks {
    return {
      canStartDrag: ({ originalEvent }) =>
        !spacePressed &&
        !(
          originalEvent?.target instanceof HTMLElement &&
          originalEvent.target.closest('input, textarea')
        ),
      resolveSelectionMode: ({ originalEvent }) =>
        originalEvent ? selectionMode(originalEvent) : 'replace',
      resolveDragPosition: ({ node, x, y }) => {
        if (altPressed) return { x, y };
        const moving = nodes.find((item) => item.id === node.nodeId);
        if (!moving) return { x, y };
        const threshold = 6 / (cameraControl?.camera?.zoom ?? 1);
        let snappedX = x;
        let snappedY = y;
        let bestX = threshold;
        let bestY = threshold;
        const movingXs = [x, x + moving.width / 2, x + moving.width];
        const movingYs = [y, y + moving.height / 2, y + moving.height];
        for (const other of nodes) {
          if (selectedNodeIds.includes(other.id)) continue;
          const otherXs = [other.x, other.x + other.width / 2, other.x + other.width];
          const otherYs = [other.y, other.y + other.height / 2, other.y + other.height];
          for (let index = 0; index < movingXs.length; index += 1) {
            for (const target of otherXs) {
              const distance = Math.abs(movingXs[index] - target);
              if (distance < bestX) {
                bestX = distance;
                snappedX = x + target - movingXs[index];
              }
            }
          }
          for (let index = 0; index < movingYs.length; index += 1) {
            for (const target of otherYs) {
              const distance = Math.abs(movingYs[index] - target);
              if (distance < bestY) {
                bestY = distance;
                snappedY = y + target - movingYs[index];
              }
            }
          }
        }
        return { x: snappedX, y: snappedY };
      },
      onDragStart: () => {
        dragBefore = new Map(nodes.map((node) => [node.id, { ...node }]));
      },
      onSelectionChange: ({ selection }) => {
        syncSelection(
          selection
            .map((mirror) => mirror.nodeId)
            .filter((id): id is string => typeof id === 'string')
        );
      },
      onGeometryChanged: ({ nodes: changed }) => {
        if (dragBefore) {
          historyPast = [
            ...historyPast.slice(-99),
            {
              nodes: [...dragBefore.values()].map((node) => ({ ...node })),
              edges: edges.map((edge) => ({ ...edge }))
            }
          ];
          historyFuture = [];
        }
        const changedById = new Map(
          changed.map((item) => [
            item.node.nodeId,
            { x: item.x, y: item.y, width: item.width, height: item.height }
          ])
        );
        const updatedNodes: DiagramNode[] = [];
        nodes = nodes.map((node) => {
          const geometry = changedById.get(node.id);
          if (!geometry) {
            const parentBefore = node.parentId ? dragBefore?.get(node.parentId) : null;
            const parentAfter = node.parentId ? changedById.get(node.parentId) : null;
            if (parentBefore && parentAfter) {
              return {
                ...node,
                x: node.x + parentAfter.x - parentBefore.x,
                y: node.y + parentAfter.y - parentBefore.y
              };
            }
            return node;
          }
          const updated = { ...node, ...geometry };
          updatedNodes.push(updated);
          return updated;
        });
        nodes = assignFrameParents(nodes, updatedNodes.map((node) => node.id));
        for (const node of updatedNodes) {
          const before = dragBefore?.get(node.id);
          const field =
            before && (before.width !== node.width || before.height !== node.height) ? 'size' : 'position';
          emit({ type: 'node_updated', node, field });
        }
        dragBefore = null;
      }
    };
  }

  function createConnectorCallbacks(): ConnectorCallbacks {
    return {
      onPointerDown: ({ connector }) => {
        const nodeId = connector.metadata.nodeId;
        if (typeof nodeId === 'string') syncSelection([nodeId]);
      },
      onDragStart: ({ connector }) => {
        const nodeId = connector.metadata.nodeId;
        activeConnectionSourceId = typeof nodeId === 'string' ? nodeId : null;
        activeConnectionTargetId = null;
        edgeCountAtConnectionStart = edges.length;
        borderHoverNodeId = activeConnectionSourceId;
      },
      onCandidateChange: ({ resolvedCandidate }) => {
        const nodeId = resolvedCandidate?.connector.metadata.nodeId;
        activeConnectionTargetId = typeof nodeId === 'string' ? nodeId : null;
        borderHoverNodeId = activeConnectionTargetId;
      },
      onDragEnd: ({ connected, position }) => {
        const fallbackTarget =
          activeConnectionTargetId ??
          nodes.find(
            (node) =>
              node.id !== activeConnectionSourceId &&
              isNearBorder(node, position, 20 / (cameraControl?.camera?.zoom ?? 1))
          )?.id ??
          null;
        if (
          edges.length === edgeCountAtConnectionStart &&
          activeConnectionSourceId &&
          fallbackTarget &&
          activeConnectionSourceId !== fallbackTarget
        ) {
          pushHistory();
          const edge: DiagramEdge = {
            id: makeReadableDiagramId([
              ...nodes.map((node) => node.id),
              ...edges.map((edge) => edge.id)
            ]),
            source: activeConnectionSourceId,
            target: fallbackTarget,
            label: '',
            kind: 'request'
          };
          edges = [...edges, edge];
          emit({ type: 'edge_created', edge });
          selectEdges(edge.id);
        }
        activeConnectionSourceId = null;
        activeConnectionTargetId = null;
        borderHoverNodeId = null;
      }
    };
  }

  function onNodePointerMove(event: PointerEvent, node: DiagramNode) {
    const element = event.currentTarget;
    if (!(element instanceof HTMLElement)) return;
    const rect = element.getBoundingClientRect();
    const distance = Math.min(
      Math.abs(event.clientX - rect.left),
      Math.abs(rect.right - event.clientX),
      Math.abs(event.clientY - rect.top),
      Math.abs(rect.bottom - event.clientY)
    );
    borderHoverNodeId = distance <= 16 ? node.id : null;
  }

  const selectCallbacks: SelectCallbacks = {
    canStart: ({ originalEvent }) =>
      !spacePressed &&
      originalEvent.target instanceof Element &&
      !originalEvent.target.closest(
        '[data-snapline-type="node"], .interview-diagram-line, .chart-edge-label, button, input, textarea'
      ),
    resolveSelectionMode: ({ originalEvent }) => selectionMode(originalEvent),
    onSelectionChange: ({ selection }) => {
      syncSelection(
        selection
          .map((mirror) => mirror.nodeId)
          .filter((id): id is string => typeof id === 'string')
      );
    }
  };

  function assignFrameParents(allNodes: DiagramNode[], movedIds: string[]): DiagramNode[] {
    const frames = allNodes.filter((node) => node.kind === 'frame');
    return allNodes.map((node) => {
      if (!movedIds.includes(node.id) || node.kind === 'frame') return node;
      const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
      const parent = frames
        .filter(
          (frame) =>
            frame.id !== node.id &&
            center.x >= frame.x &&
            center.x <= frame.x + frame.width &&
            center.y >= frame.y &&
            center.y <= frame.y + frame.height
        )
        .sort((a, b) => a.width * a.height - b.width * b.height)[0];
      return { ...node, parentId: parent?.id ?? null };
    });
  }

  export function insertNode(kind: DiagramNodeKind, at?: { x: number; y: number }) {
    pushHistory();
    const ids = [...nodes.map((node) => node.id), ...edges.map((edge) => edge.id)];
    const id = makeReadableDiagramId(ids);
    const center = at ?? cameraControl?.getCameraCenterPosition() ?? { x: 360, y: 240 };
    const node = createDiagramNode(kind, id, center.x - 88, center.y - 48);
    nodes = [...nodes, node];
    syncSelection([node.id]);
    editingNodeId = node.id;
    emit({ type: 'node_created', node });
    return node;
  }

  export function deleteSelection() {
    if (!selectedNodeIds.length && !selectedEdgeId) return;
    pushHistory();
    const nodeIds = new Set(selectedNodeIds);
    const removedNodes = nodes.filter((node) => nodeIds.has(node.id));
    const removedEdges = edges.filter(
      (edge) => edge.id === selectedEdgeId || nodeIds.has(edge.source) || nodeIds.has(edge.target)
    );
    nodes = nodes.filter((node) => !nodeIds.has(node.id));
    edges = edges.filter(
      (edge) => edge.id !== selectedEdgeId && !nodeIds.has(edge.source) && !nodeIds.has(edge.target)
    );
    for (const node of removedNodes) {
      emit({
        type: 'node_deleted',
        node,
        removedEdges: removedEdges.filter((edge) => edge.source === node.id || edge.target === node.id)
      });
    }
    for (const edge of removedEdges) emit({ type: 'edge_deleted', edge });
    syncSelection([]);
  }

  function copySelection() {
    const ids = new Set(selectedNodeIds);
    clipboard = {
      nodes: nodes.filter((node) => ids.has(node.id)).map((node) => ({ ...node })),
      edges: edges
        .filter((edge) => ids.has(edge.source) && ids.has(edge.target))
        .map((edge) => ({ ...edge }))
    };
  }

  function pasteSelection() {
    if (!clipboard?.nodes.length) return;
    pushHistory();
    const usedIds = [...nodes.map((node) => node.id), ...edges.map((edge) => edge.id)];
    const idMap = new Map<string, string>();
    const pastedNodes = clipboard.nodes.map((node) => {
      const id = makeReadableDiagramId(usedIds);
      usedIds.push(id);
      idMap.set(node.id, id);
      return { ...node, id, x: node.x + 24, y: node.y + 24, parentId: null };
    });
    const pastedEdges = clipboard.edges.map((edge) => {
      const id = makeReadableDiagramId(usedIds);
      usedIds.push(id);
      return {
        ...edge,
        id,
        source: idMap.get(edge.source)!,
        target: idMap.get(edge.target)!
      };
    });
    nodes = [...nodes, ...pastedNodes];
    edges = [...edges, ...pastedEdges];
    syncSelection(pastedNodes.map((node) => node.id));
    for (const node of pastedNodes) emit({ type: 'node_created', node });
    for (const edge of pastedEdges) emit({ type: 'edge_created', edge });
  }

  function duplicateSelection() {
    copySelection();
    pasteSelection();
  }

  function nudgeSelection(dx: number, dy: number) {
    if (!selectedNodeIds.length) return;
    pushHistory();
    const ids = new Set(selectedNodeIds);
    const updated: DiagramNode[] = [];
    nodes = nodes.map((node) => {
      if (!ids.has(node.id)) return node;
      const next = { ...node, x: node.x + dx, y: node.y + dy };
      updated.push(next);
      return next;
    });
    for (const node of updated) emit({ type: 'node_updated', node, field: 'position' });
  }

  function alignSelection(axis: 'left' | 'center' | 'top' | 'middle') {
    if (selectedNodes.length < 2) return;
    pushHistory();
    const value =
      axis === 'left'
        ? Math.min(...selectedNodes.map((node) => node.x))
        : axis === 'center'
          ? selectedNodes.reduce((sum, node) => sum + node.x + node.width / 2, 0) / selectedNodes.length
          : axis === 'top'
            ? Math.min(...selectedNodes.map((node) => node.y))
            : selectedNodes.reduce((sum, node) => sum + node.y + node.height / 2, 0) / selectedNodes.length;
    const ids = new Set(selectedNodeIds);
    nodes = nodes.map((node) => {
      if (!ids.has(node.id)) return node;
      if (axis === 'left') return { ...node, x: value };
      if (axis === 'center') return { ...node, x: value - node.width / 2 };
      if (axis === 'top') return { ...node, y: value };
      return { ...node, y: value - node.height / 2 };
    });
  }

  function distributeSelection(axis: 'horizontal' | 'vertical') {
    if (selectedNodes.length < 3) return;
    pushHistory();
    const sorted = [...selectedNodes].sort((a, b) =>
      axis === 'horizontal' ? a.x - b.x : a.y - b.y
    );
    const first = sorted[0];
    const last = sorted.at(-1)!;
    const start = axis === 'horizontal' ? first.x : first.y;
    const end = axis === 'horizontal' ? last.x : last.y;
    const step = (end - start) / (sorted.length - 1);
    const positions = new Map(
      sorted.map((node, index) => [
        node.id,
        axis === 'horizontal' ? { x: start + index * step } : { y: start + index * step }
      ])
    );
    nodes = nodes.map((node) => {
      const position = positions.get(node.id);
      return position ? { ...node, ...position } : node;
    });
  }

  export function fitView() {
    if (!cameraControl || !stage || !nodes.length) return;
    const minX = Math.min(...nodes.map((node) => node.x));
    const minY = Math.min(...nodes.map((node) => node.y));
    const maxX = Math.max(...nodes.map((node) => node.x + node.width));
    const maxY = Math.max(...nodes.map((node) => node.y + node.height));
    const rect = stage.getBoundingClientRect();
    const targetZoom = Math.max(0.2, Math.min(2.5, Math.min((rect.width - 96) / (maxX - minX), (rect.height - 96) / (maxY - minY))));
    const currentZoom = cameraControl.camera?.zoom ?? 1;
    cameraControl.setCameraCenterPosition((minX + maxX) / 2, (minY + maxY) / 2);
    cameraControl.zoomBy(targetZoom - currentZoom);
  }

  export function resetView() {
    if (!cameraControl) return;
    const currentZoom = cameraControl.camera?.zoom ?? 1;
    cameraControl.setCameraCenterPosition(0, 0);
    cameraControl.zoomBy(1 - currentZoom);
  }

  function openNodeMenu(event: MouseEvent, node: DiagramNode) {
    event.preventDefault();
    syncSelection([node.id]);
    contextMenu = { x: event.clientX, y: event.clientY, type: 'node', id: node.id };
  }

  function openEdgeMenu(event: MouseEvent, edge: DiagramEdge) {
    event.preventDefault();
    event.stopPropagation();
    selectEdges(edge.id);
    contextMenu = { x: event.clientX, y: event.clientY, type: 'edge', id: edge.id };
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!shortcutsEnabled) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea')) return;
    const command = event.metaKey || event.ctrlKey;
    if (event.code === 'Space') spacePressed = true;
    if (event.key === 'Alt') altPressed = true;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteSelection();
    } else if (command && event.key.toLowerCase() === 'c') copySelection();
    else if (command && event.key.toLowerCase() === 'v') pasteSelection();
    else if (command && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (command && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      duplicateSelection();
    } else if (event.key === 'Enter' || event.key === 'F2') {
      if (selectedNodeId) editingNodeId = selectedNodeId;
      if (selectedEdgeId) editingEdgeId = selectedEdgeId;
    } else if (event.key.toLowerCase() === 'f') fitView();
    else if (event.key === '0') resetView();
    else if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      const amount = event.shiftKey ? 10 : 1;
      nudgeSelection(
        event.key === 'ArrowLeft' ? -amount : event.key === 'ArrowRight' ? amount : 0,
        event.key === 'ArrowUp' ? -amount : event.key === 'ArrowDown' ? amount : 0
      );
    } else if (event.key === 'Escape') {
      editingNodeId = null;
      editingEdgeId = null;
      syncSelection([]);
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.code === 'Space') spacePressed = false;
    if (event.key === 'Alt') altPressed = false;
  }
</script>

<svelte:window onkeydown={onKeyDown} onkeyup={onKeyUp} />

<section class="diagram-board chart-stage" bind:this={stage} role="application" aria-label={ariaLabel}>
  <Engine className="diagram-snap-engine">
    <ControlledGraph lines={lineRecords} onLineChangeRequest={handleLineChangeRequest} />
    <Camera
      className="diagram-snap-camera"
      bind:cameraControl
      wheel={{ action: 'pan', zoomModifier: 'ctrlOrMeta' }}
      pointer={{ panButton: spacePressed ? 'both' : 'middle' }}
      cameraConfig={{ zoomBounds: { min: 0.2, max: 2.5 } }}
      edgePan={{ enabled: true, edgeDistance: 42, maxSpeed: 520 }}
    >
      <Select className="diagram-marquee" callbacks={selectCallbacks} />
      {#each nodes.filter((node) => node.kind === 'frame') as node (node.id)}
        <DiagramNodeView
          {node}
          selected={selectedNodeIds.includes(node.id)}
          borderHover={borderHoverNodeId === node.id}
          editing={editingNodeId === node.id}
          {showNotes}
          nodeCallbacks={createNodeCallbacks()}
          connectorCallbacks={createConnectorCallbacks()}
          surfaceStrategy={createDiagramBorderSurface(node.kind)}
          onReady={() => {}}
          onGone={() => {}}
          onBeginEdit={(id) => (editingNodeId = id)}
          onEndEdit={() => (editingNodeId = null)}
          onLabelInput={(id, label) => updateNode(id, { label }, 'label')}
          onNotesInput={(id, notes) => updateNode(id, { notes }, 'notes')}
          onPointerDown={() => {}}
          onPointerMove={onNodePointerMove}
          onPointerLeave={(node) => {
            if (borderHoverNodeId === node.id) borderHoverNodeId = null;
          }}
          onContextMenu={openNodeMenu}
        />
      {/each}
      {#each nodes.filter((node) => node.kind !== 'frame') as node (node.id)}
        <DiagramNodeView
          {node}
          selected={selectedNodeIds.includes(node.id)}
          borderHover={borderHoverNodeId === node.id}
          editing={editingNodeId === node.id}
          {showNotes}
          nodeCallbacks={createNodeCallbacks()}
          connectorCallbacks={createConnectorCallbacks()}
          surfaceStrategy={createDiagramBorderSurface(node.kind)}
          onReady={() => {}}
          onGone={() => {}}
          onBeginEdit={(id) => (editingNodeId = id)}
          onEndEdit={() => (editingNodeId = null)}
          onLabelInput={(id, label) => updateNode(id, { label }, 'label')}
          onNotesInput={(id, notes) => updateNode(id, { notes }, 'notes')}
          onPointerDown={() => {}}
          onPointerMove={onNodePointerMove}
          onPointerLeave={(node) => {
            if (borderHoverNodeId === node.id) borderHoverNodeId = null;
          }}
          onContextMenu={openNodeMenu}
        />
      {/each}
      {#each edges as edge (edge.id)}
        {@const labelPosition = edgeLabelPosition(edge, nodes)}
        {#if labelPosition && (edge.label || editingEdgeId === edge.id)}
          <div class="chart-edge-label" style={`left:${labelPosition.x}px;top:${labelPosition.y}px`}>
            {#if editingEdgeId === edge.id}
              <input
                aria-label="Line label"
                value={edge.label}
                use:focusOnMount
                oninput={(event) => updateEdge(edge.id, { label: event.currentTarget.value }, 'label')}
                onblur={() => (editingEdgeId = null)}
                onkeydown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
              />
            {:else}
              <button ondblclick={() => (editingEdgeId = edge.id)} onclick={() => selectEdges(edge.id)}>
                {edge.label}
              </button>
            {/if}
          </div>
        {/if}
      {/each}
    </Camera>
  </Engine>

  <div class="diagram-camera-controls" role="toolbar" aria-label="Canvas view">
    <button title="Zoom out" onclick={() => cameraControl?.zoomBy(-0.1)}>−</button>
    <button title="Reset view" onclick={resetView}>100%</button>
    <button title="Zoom in" onclick={() => cameraControl?.zoomBy(0.1)}>+</button>
    <button title="Fit diagram" onclick={fitView}>Fit</button>
  </div>

  {#if selectedNodes.length > 1}
    <div class="diagram-alignment-toolbar" role="toolbar" aria-label="Align selected nodes">
      <button onclick={() => alignSelection('left')}>Left</button>
      <button onclick={() => alignSelection('center')}>Center</button>
      <button onclick={() => alignSelection('top')}>Top</button>
      <button onclick={() => alignSelection('middle')}>Middle</button>
      <button onclick={() => distributeSelection('horizontal')}>Distribute H</button>
      <button onclick={() => distributeSelection('vertical')}>Distribute V</button>
    </div>
  {/if}

  {#if selectedNodes.length || selectedEdge}
    <div class="diagram-selection-toolbar" role="toolbar" aria-label="Selected diagram item">
      {#if selectedEdge}
        <button onclick={() => (editingEdgeId = selectedEdge!.id)}>Edit label</button>
        <button
          onclick={() =>
            updateEdge(
              selectedEdge!.id,
              { source: selectedEdge!.target, target: selectedEdge!.source },
              'direction'
            )}>Flip</button
        >
      {:else if selectedNodeId}
        <button onclick={() => (editingNodeId = selectedNodeId)}>Edit label</button>
      {/if}
      <button onclick={deleteSelection}>Delete</button>
    </div>
  {/if}

  {#if contextMenu}
    <div class="chart-context-menu" style={`left:${contextMenu.x}px;top:${contextMenu.y}px`}>
      {#if contextMenu.type === 'node'}
        <button onclick={() => (editingNodeId = contextMenu!.id)}>Edit label</button>
      {:else}
        <button onclick={() => (editingEdgeId = contextMenu!.id)}>Edit label</button>
        {#each ['request', 'event', 'bidirectional', 'replication', 'association'] as kind}
          <button onclick={() => updateEdge(contextMenu!.id, { kind: kind as DiagramEdgeKind }, 'kind')}>
            {kind}
          </button>
        {/each}
        <button
          onclick={() => {
            const edge = edges.find((item) => item.id === contextMenu!.id);
            if (edge) updateEdge(edge.id, { source: edge.target, target: edge.source }, 'direction');
          }}>Flip direction</button
        >
      {/if}
      <button onclick={deleteSelection}>Delete</button>
    </div>
  {/if}
</section>

<style>
  :global(.diagram-snap-engine),
  :global(.diagram-snap-camera) {
    width: 100%;
    height: 100%;
  }

  :global(.diagram-marquee) {
    z-index: 20;
    border: 1px solid #52616b;
    background: rgba(82, 97, 107, 0.12) !important;
  }

  .diagram-camera-controls,
  .diagram-alignment-toolbar {
    position: absolute;
    z-index: 30;
    display: flex;
    gap: 4px;
    padding: 5px;
    border: 1px solid #c8d1d7;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.94);
  }

  .diagram-camera-controls {
    right: 12px;
    bottom: 12px;
  }

  .diagram-alignment-toolbar {
    left: 50%;
    top: 12px;
    transform: translateX(-50%);
  }
</style>
