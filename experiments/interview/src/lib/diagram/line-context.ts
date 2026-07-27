import type { DiagramEdge } from '$lib/interview';
import type { Writable } from 'svelte/store';

export const DIAGRAM_LINE_CONTEXT = Symbol('interview-diagram-line-context');

export type DiagramLineView = {
  edges: DiagramEdge[];
  markerPrefix: string;
  selectedEdgeId: string | null;
};

export type DiagramLineContext = {
  view: Writable<DiagramLineView>;
  editEdge: (edgeId: string) => void;
  openEdgeMenu: (event: MouseEvent, edgeId: string) => void;
  selectEdge: (event: PointerEvent, edgeId: string) => void;
};
