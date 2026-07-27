import type { DiagramEdge, DiagramNode } from '$lib/interview';

export type DiagramBoardEvent =
  | {
      type: 'document_replaced';
      nodes: DiagramNode[];
      edges: DiagramEdge[];
      reason: 'undo' | 'redo';
    }
  | { type: 'node_created'; node: DiagramNode }
  | { type: 'node_selected'; node: DiagramNode }
  | { type: 'node_drag_sample'; node: DiagramNode }
  | {
      type: 'node_updated';
      node: DiagramNode;
      field: 'label' | 'notes' | 'position' | 'size' | 'parent';
    }
  | { type: 'node_deleted'; node: DiagramNode; removedEdges: DiagramEdge[] }
  | { type: 'edge_created'; edge: DiagramEdge }
  | { type: 'edge_updated'; edge: DiagramEdge; field: 'label' | 'kind' | 'direction' }
  | { type: 'edge_deleted'; edge: DiagramEdge }
  | { type: 'edge_selected'; edge: DiagramEdge }
  | {
      type: 'selection_changed';
      selectedNodeIds: string[];
      selectedNodeId: string | null;
      selectedEdgeId: string | null;
    };
