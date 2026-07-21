import { writable, get, type Readable } from 'svelte/store';
import { TERRAIN_STAGE_KEYS, type TerrainStageKey } from '../../generator/config.js';
import { createDefaultGraph } from './default-graph.js';
import { clearStoredGraph, loadStoredGraph, saveGraphDebounced } from './persist.js';
import type { GraphEdge, MeadowGraphV1 } from './types.js';

// The graph store is the single authority on the document. Snapline objects
// mirror it (edges are reported back through connector callbacks), and every
// mutation is classified so the app can schedule cheap uniform pushes on rAF
// and expensive instance rebuilds behind a debounce.
export type GraphChangeClass = 'live' | 'rebuild' | 'layout';

type ChangeListener = (changeClass: GraphChangeClass) => void;

const graphWritable = writable<MeadowGraphV1>(loadStoredGraph() ?? createDefaultGraph());
export const graph: Readable<MeadowGraphV1> = { subscribe: graphWritable.subscribe };

const listeners = new Set<ChangeListener>();

export function onGraphChange(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function currentGraph(): MeadowGraphV1 {
  return get(graphWritable);
}

function mutate(changeClass: GraphChangeClass, edit: (doc: MeadowGraphV1) => void): void {
  graphWritable.update((doc) => {
    const next = structuredClone(doc);
    edit(next);
    return next;
  });
  saveGraphDebounced(get(graphWritable));
  for (const listener of listeners) listener(changeClass);
}

export function moveNode(id: string, x: number, y: number): void {
  mutate('layout', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (node) {
      node.x = x;
      node.y = y;
    }
  });
}

export function setLayerEnabled(id: string, enabled: boolean): void {
  mutate('rebuild', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (node && 'enabled' in node) node.enabled = enabled;
  });
}

/** Idempotent: reports from snapline connect callbacks and hydration both land here. */
export function addEdge(from: { node: string; port: string }, to: { node: string; port: string }): void {
  const existing = currentGraph().edges.some(
    (edge) =>
      edge.from.node === from.node && edge.from.port === from.port && edge.to.node === to.node && edge.to.port === to.port,
  );
  if (existing) return;
  mutate('rebuild', (doc) => {
    // Input ports accept a single edge; a new connection replaces any stale one.
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === to.node && edge.to.port === to.port));
    const edge: GraphEdge = { id: `e${doc.nextId++}`, from, to };
    doc.edges.push(edge);
    ensureSpareOutputInput(doc);
  });
}

export function removeEdgeAt(toNode: string, toPort: string): void {
  if (!currentGraph().edges.some((edge) => edge.to.node === toNode && edge.to.port === toPort)) return;
  mutate('rebuild', (doc) => {
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === toNode && edge.to.port === toPort));
  });
}

// The output node always offers one unconnected spare input row; input names
// are monotonic and never reused (snapline keys connectors by name).
function ensureSpareOutputInput(doc: MeadowGraphV1): void {
  const output = doc.nodes.find((node) => node.kind === 'output');
  if (!output || output.kind !== 'output') return;
  const connected = new Set(
    doc.edges.filter((edge) => edge.to.node === output.id).map((edge) => edge.to.port),
  );
  const spare = output.params.inputs.filter((input) => !connected.has(input.id));
  if (spare.length === 0) output.params.inputs.push({ id: `in-${doc.nextId++}` });
}

/**
 * Guided-stage strip: reproduces applyGuidedStage() semantics on the graph —
 * non-foliage stage flags flip cumulatively in globals, and the foliage kinds
 * flip per-layer enables (their stage flags are derived at compile time).
 */
export function setKindLadder(selected: TerrainStageKey | 'base'): void {
  mutate('rebuild', (doc) => {
    const selectedIndex = selected === 'base' ? -1 : TERRAIN_STAGE_KEYS.indexOf(selected);
    const stageOn = (key: TerrainStageKey): boolean => TERRAIN_STAGE_KEYS.indexOf(key) <= selectedIndex;
    for (const key of TERRAIN_STAGE_KEYS) doc.globals.stages[key] = stageOn(key);
    if (selected === 'bladeCover' || selected === 'flowerCover' || selected === 'leafCover')
      doc.globals.stages.groundCover = false;
    const kindStage = { 'grass-layer': 'bladeCover', 'flower-layer': 'flowerCover', 'leaf-layer': 'leafCover' } as const;
    for (const node of doc.nodes) {
      if (node.kind === 'grass-layer' || node.kind === 'flower-layer' || node.kind === 'leaf-layer')
        node.enabled = stageOn(kindStage[node.kind]);
    }
  });
}

export function resetGraph(): void {
  clearStoredGraph();
  graphWritable.set(createDefaultGraph());
  for (const listener of listeners) listener('rebuild');
}
