import { GRAPH_DOC_VERSION, type GraphNode, type MeadowGraphDoc } from './types.js';
import {
  clearStoredValues,
  finishStorageMigration,
  readStoredValue,
} from '../storage-migration.js';

export const GRAPH_STORAGE_KEY = 'painterly-shader:nodes:v2';
export const LEGACY_GRAPH_STORAGE_KEY = 'terrain-lab:nodes:v2';

function isValidNode(node: unknown): node is GraphNode {
  if (typeof node !== 'object' || node === null) return false;
  const candidate = node as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.kind === 'string' &&
    typeof candidate.x === 'number' &&
    typeof candidate.y === 'number' &&
    typeof candidate.params === 'object' &&
    candidate.params !== null
  );
}

export function validateGraph(candidate: unknown): MeadowGraphDoc | null {
  if (typeof candidate !== 'object' || candidate === null) return null;
  const doc = candidate as Partial<MeadowGraphDoc>;
  if (doc.version !== GRAPH_DOC_VERSION) return null;
  if (typeof doc.nextId !== 'number') return null;
  if (!Array.isArray(doc.nodes) || !doc.nodes.every(isValidNode)) return null;
  if (!Array.isArray(doc.edges)) return null;
  if (typeof doc.globals !== 'object' || doc.globals === null) return null;
  const ids = new Set(doc.nodes.map((node) => node.id));
  if (ids.size !== doc.nodes.length) return null;
  if (doc.nodes.filter((node) => node.kind === 'output').length !== 1) return null;
  const kinds = new Set([
    'output', 'grass-layer', 'foliage', 'shrub', 'noise-texture', 'math', 'random-field', 'clump-field',
    'blade-model', 'blade-material', 'foliage-model', 'shrub-shape', 'shrub-clump', 'uv-map', 'color-ramp', 'color-adjust', 'color-mix', 'group',
  ]);
  if (doc.nodes.some((node) => !kinds.has(node.kind))) return null;
  for (const edge of doc.edges) {
    if (typeof edge !== 'object' || edge === null) return null;
    if (!ids.has(edge.from?.node) || !ids.has(edge.to?.node)) return null;
  }
  return doc as MeadowGraphDoc;
}

export function loadStoredGraph(): MeadowGraphDoc | null {
  if (typeof localStorage === 'undefined') return null;
  let sourceKey = GRAPH_STORAGE_KEY;
  try {
    const stored = readStoredValue(GRAPH_STORAGE_KEY, LEGACY_GRAPH_STORAGE_KEY);
    if (!stored) return null;
    sourceKey = stored.sourceKey;
    const graph = validateGraph(JSON.parse(stored.raw));
    if (!graph) localStorage.removeItem(stored.sourceKey);
    else
      finishStorageMigration(
        stored,
        GRAPH_STORAGE_KEY,
        LEGACY_GRAPH_STORAGE_KEY,
      );
    return graph;
  } catch {
    localStorage.removeItem(sourceKey);
    return null;
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveGraphDebounced(doc: MeadowGraphDoc): void {
  if (typeof localStorage === 'undefined') return;
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(GRAPH_STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // Storage may be full or unavailable; the graph still lives in memory.
    }
  }, 300);
}

export function clearStoredGraph(): void {
  if (typeof localStorage === 'undefined') return;
  clearStoredValues(GRAPH_STORAGE_KEY, LEGACY_GRAPH_STORAGE_KEY);
}
