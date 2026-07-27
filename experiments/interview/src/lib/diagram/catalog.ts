export type DiagramNodeKind =
  | 'generic-box'
  | 'generic-circle'
  | 'text'
  | 'note'
  | 'frame'
  | 'client'
  | 'user'
  | 'browser'
  | 'mobile'
  | 'external'
  | 'dns'
  | 'cdn'
  | 'load-balancer'
  | 'api-gateway'
  | 'service'
  | 'worker'
  | 'serverless'
  | 'cache'
  | 'sql-database'
  | 'nosql-database'
  | 'object-storage'
  | 'search'
  | 'queue'
  | 'event-stream';

export type DiagramNodeRole =
  | 'client'
  | 'gateway'
  | 'service'
  | 'database'
  | 'cache'
  | 'queue'
  | 'external'
  | 'annotation'
  | 'unknown';

export type DiagramNodeCategory =
  | 'basic'
  | 'actor'
  | 'delivery'
  | 'compute'
  | 'data'
  | 'messaging';

export type DiagramCatalogEntry = {
  kind: DiagramNodeKind;
  label: string;
  category: DiagramNodeCategory;
  role: DiagramNodeRole;
  icon: string;
  width: number;
  height: number;
  geometry: 'box' | 'circle' | 'text' | 'note' | 'frame';
  aliases: string[];
};

const entry = (
  kind: DiagramNodeKind,
  label: string,
  category: DiagramNodeCategory,
  role: DiagramNodeRole,
  icon: string,
  geometry: DiagramCatalogEntry['geometry'] = 'box',
  width = 176,
  height = 96,
  aliases: string[] = []
): DiagramCatalogEntry => ({
  kind,
  label,
  category,
  role,
  icon,
  geometry,
  width,
  height,
  aliases
});

export const diagramCatalog: readonly DiagramCatalogEntry[] = [
  entry('generic-box', 'Box', 'basic', 'unknown', 'square', 'box', 176, 96),
  entry('generic-circle', 'Circle', 'basic', 'unknown', 'circle', 'circle', 112, 112),
  entry('text', 'Text', 'basic', 'annotation', 'type', 'text', 180, 56),
  entry('note', 'Note', 'basic', 'annotation', 'sticky-note', 'note', 196, 136),
  entry('frame', 'Frame', 'basic', 'annotation', 'layout-panel-top', 'frame', 420, 260),
  entry('client', 'Client', 'actor', 'client', 'monitor', 'box', 176, 96),
  entry('user', 'User', 'actor', 'client', 'user', 'circle', 112, 112),
  entry('browser', 'Browser', 'actor', 'client', 'panels-top-left'),
  entry('mobile', 'Mobile app', 'actor', 'client', 'smartphone'),
  entry('external', 'External system', 'actor', 'external', 'cloud'),
  entry('dns', 'DNS', 'delivery', 'gateway', 'globe-2'),
  entry('cdn', 'CDN', 'delivery', 'gateway', 'network'),
  entry('load-balancer', 'Load balancer', 'delivery', 'gateway', 'git-fork'),
  entry('api-gateway', 'API gateway', 'delivery', 'gateway', 'waypoints'),
  entry('service', 'Service', 'compute', 'service', 'box', 'box', 176, 96, ['api', 'backend']),
  entry('worker', 'Worker', 'compute', 'service', 'cpu'),
  entry('serverless', 'Serverless function', 'compute', 'service', 'zap'),
  entry('cache', 'Cache', 'data', 'cache', 'memory-stick'),
  entry('sql-database', 'SQL database', 'data', 'database', 'database', 'box', 176, 104, ['sql', 'postgres']),
  entry('nosql-database', 'NoSQL database', 'data', 'database', 'database-zap', 'box', 176, 104, ['nosql']),
  entry('object-storage', 'Object storage', 'data', 'database', 'archive'),
  entry('search', 'Search index', 'data', 'database', 'search'),
  entry('queue', 'Queue', 'messaging', 'queue', 'list-start'),
  entry('event-stream', 'Event stream', 'messaging', 'queue', 'radio')
] as const;

export const quickDiagramKinds: readonly DiagramNodeKind[] = [
  'client',
  'service',
  'sql-database',
  'cache',
  'queue',
  'text',
  'frame'
];

const catalogByKind = new Map(diagramCatalog.map((item) => [item.kind, item]));

export function getDiagramCatalogEntry(kind: DiagramNodeKind): DiagramCatalogEntry {
  return catalogByKind.get(kind) ?? catalogByKind.get('generic-box')!;
}

export function isDiagramNodeKind(value: unknown): value is DiagramNodeKind {
  return typeof value === 'string' && catalogByKind.has(value as DiagramNodeKind);
}

export function searchDiagramCatalog(query: string): DiagramCatalogEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...diagramCatalog];
  return diagramCatalog.filter((item) =>
    [item.label, item.kind, item.category, ...item.aliases].some((value) =>
      value.toLowerCase().includes(needle)
    )
  );
}
