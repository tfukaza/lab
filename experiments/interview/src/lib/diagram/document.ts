import {
  getDiagramCatalogEntry,
  isDiagramNodeKind,
  type DiagramNodeKind,
  type DiagramNodeRole
} from './catalog';

export type DiagramEdgeKind =
  | 'request'
  | 'event'
  | 'bidirectional'
  | 'replication'
  | 'association';

export type DiagramAnnotationKind = 'requirement' | 'estimate' | 'assumption' | 'tradeoff';

export type DiagramNode = {
  id: string;
  kind: DiagramNodeKind;
  label: string;
  notes: string;
  x: number;
  y: number;
  width: number;
  height: number;
  parentId?: string | null;
  annotationKind?: DiagramAnnotationKind;
};

export type DiagramEdge = {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: DiagramEdgeKind;
};

export type DiagramDocument = {
  version: 2;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};

export type DiagramViewport = { x: number; y: number; zoom: number };
export type DiagramSelection = { nodeIds: string[]; edgeId: string | null };

const edgeKinds = new Set<DiagramEdgeKind>([
  'request',
  'event',
  'bidirectional',
  'replication',
  'association'
]);

export function resolveNodeRole(node: Pick<DiagramNode, 'kind' | 'label' | 'notes'>): DiagramNodeRole {
  const catalogRole = getDiagramCatalogEntry(node.kind).role;
  if (catalogRole !== 'unknown') return catalogRole;
  const text = `${node.label} ${node.notes}`.toLowerCase();
  if (/\b(redis|memcache|cache|cdn)\b/.test(text)) return 'cache';
  if (/\b(postgres|mysql|dynamo|database|db|sql|nosql|store|storage|s3)\b/.test(text)) return 'database';
  if (/\b(queue|kafka|sqs|pubsub|stream|broker)\b/.test(text)) return 'queue';
  if (/\b(api gateway|gateway|load balancer|lb|nginx|alb|dns)\b/.test(text)) return 'gateway';
  if (/\b(client|browser|mobile|web app|user)\b/.test(text)) return 'client';
  if (/\b(service|worker|processor|backend|server)\b/.test(text)) return 'service';
  if (/\b(external|third party|stripe|sendgrid|vendor)\b/.test(text)) return 'external';
  return 'unknown';
}

export function createDiagramNode(
  kind: DiagramNodeKind,
  id: string,
  x: number,
  y: number,
  overrides: Partial<DiagramNode> = {}
): DiagramNode {
  const definition = getDiagramCatalogEntry(kind);
  return {
    id,
    kind,
    label: definition.label,
    notes: '',
    x,
    y,
    width: definition.width,
    height: definition.height,
    ...overrides
  };
}

export function normalizeDiagramNode(value: unknown): DiagramNode | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const legacyShape = raw.shape;
  const kind: DiagramNodeKind = isDiagramNodeKind(raw.kind)
    ? raw.kind
    : legacyShape === 'circle'
      ? 'generic-circle'
      : legacyShape === 'text'
        ? 'text'
        : 'generic-box';
  const definition = getDiagramCatalogEntry(kind);
  if (typeof raw.id !== 'string') return null;
  return {
    id: raw.id,
    kind,
    label: typeof raw.label === 'string' ? raw.label : definition.label,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    x: numberOr(raw.x, 0),
    y: numberOr(raw.y, 0),
    width: Math.max(40, numberOr(raw.width, definition.width)),
    height: Math.max(32, numberOr(raw.height, definition.height)),
    parentId: typeof raw.parentId === 'string' ? raw.parentId : null,
    annotationKind:
      raw.annotationKind === 'requirement' ||
      raw.annotationKind === 'estimate' ||
      raw.annotationKind === 'assumption' ||
      raw.annotationKind === 'tradeoff'
        ? raw.annotationKind
        : undefined
  };
}

export function normalizeDiagramEdge(value: unknown): DiagramEdge | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || typeof raw.source !== 'string' || typeof raw.target !== 'string') {
    return null;
  }
  const legacyStyle = raw.style;
  const kind: DiagramEdgeKind =
    typeof raw.kind === 'string' && edgeKinds.has(raw.kind as DiagramEdgeKind)
      ? (raw.kind as DiagramEdgeKind)
      : legacyStyle === 'double-arrow'
        ? 'bidirectional'
        : legacyStyle === 'dotted-arrow'
          ? 'event'
          : legacyStyle === 'line'
            ? 'association'
            : 'request';
  return {
    id: raw.id,
    source: raw.source,
    target: raw.target,
    label: typeof raw.label === 'string' ? raw.label : '',
    kind
  };
}

export function normalizeDiagramDocument(value: unknown): DiagramDocument {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes : []).map(normalizeDiagramNode).filter(Boolean) as DiagramNode[];
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = (Array.isArray(raw.edges) ? raw.edges : [])
    .map(normalizeDiagramEdge)
    .filter((edge): edge is DiagramEdge => Boolean(edge && nodeIds.has(edge.source) && nodeIds.has(edge.target)));
  return { version: 2, nodes, edges };
}

export function cloneDiagramDocument(document: DiagramDocument): DiagramDocument {
  return {
    version: 2,
    nodes: document.nodes.map((node) => ({ ...node })),
    edges: document.edges.map((edge) => ({ ...edge }))
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
