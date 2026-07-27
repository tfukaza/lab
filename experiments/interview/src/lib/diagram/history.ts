import { cloneDiagramDocument, type DiagramDocument } from './document';

export class DiagramHistory {
  #past: DiagramDocument[] = [];
  #future: DiagramDocument[] = [];
  #document: DiagramDocument;

  constructor(document: DiagramDocument, readonly limit = 100) {
    this.#document = cloneDiagramDocument(document);
  }

  get document(): DiagramDocument {
    return cloneDiagramDocument(this.#document);
  }

  get canUndo(): boolean {
    return this.#past.length > 0;
  }

  get canRedo(): boolean {
    return this.#future.length > 0;
  }

  replace(document: DiagramDocument): DiagramDocument {
    this.#past.push(this.#document);
    if (this.#past.length > this.limit) this.#past.shift();
    this.#future = [];
    this.#document = cloneDiagramDocument(document);
    return this.document;
  }

  reset(document: DiagramDocument): void {
    this.#past = [];
    this.#future = [];
    this.#document = cloneDiagramDocument(document);
  }

  undo(): DiagramDocument | null {
    const previous = this.#past.pop();
    if (!previous) return null;
    this.#future.push(this.#document);
    this.#document = previous;
    return this.document;
  }

  redo(): DiagramDocument | null {
    const next = this.#future.pop();
    if (!next) return null;
    this.#past.push(this.#document);
    this.#document = next;
    return this.document;
  }
}

export function moveDiagramNodes(
  document: DiagramDocument,
  positions: ReadonlyMap<string, { x: number; y: number }>
): DiagramDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      const position = positions.get(node.id);
      return position ? { ...node, ...position } : node;
    })
  };
}

export function deleteDiagramSelection(
  document: DiagramDocument,
  nodeIds: ReadonlySet<string>,
  edgeId: string | null
): DiagramDocument {
  return {
    ...document,
    nodes: document.nodes.filter((node) => !nodeIds.has(node.id)),
    edges: document.edges.filter(
      (edge) => edge.id !== edgeId && !nodeIds.has(edge.source) && !nodeIds.has(edge.target)
    )
  };
}
