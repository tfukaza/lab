import { writable, get, type Readable } from 'svelte/store';
import {
  createDefaultCompiledMeadow,
  TERRAIN_STAGE_KEYS,
  type TerrainStageKey,
} from '../../generator/config.js';
import { createDefaultGraph } from './default-graph.js';
import { clearStoredGraph, loadStoredGraph, saveGraphDebounced } from './persist.js';
import type { GraphEdge, GraphNode, MeadowGraphDoc, NodeKind } from './types.js';

// The graph store is the single authority on the document. Snapline objects
// mirror it (edges are reported back through connector callbacks), and every
// mutation is classified so the app can schedule cheap uniform pushes on rAF
// and expensive instance rebuilds behind a debounce.
export type GraphChangeClass = 'live' | 'rebuild' | 'layout';

type ChangeListener = (changeClass: GraphChangeClass) => void;

const graphWritable = writable<MeadowGraphDoc>(loadStoredGraph() ?? createDefaultGraph());
export const graph: Readable<MeadowGraphDoc> = { subscribe: graphWritable.subscribe };

const listeners = new Set<ChangeListener>();

export function onGraphChange(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function currentGraph(): MeadowGraphDoc {
  return get(graphWritable);
}

function mutate(changeClass: GraphChangeClass, edit: (doc: MeadowGraphDoc) => void): void {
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
  });
}

export function removeEdgeAt(toNode: string, toPort: string): void {
  if (!currentGraph().edges.some((edge) => edge.to.node === toNode && edge.to.port === toPort)) return;
  mutate('rebuild', (doc) => {
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === toNode && edge.to.port === toPort));
  });
}

// Output inputs are managed explicitly (+ / ✕ on the node); input names are
// monotonic and never reused (snapline keys connectors by name).
export function addOutputInput(): void {
  mutate('layout', (doc) => {
    const output = doc.nodes.find((node) => node.kind === 'output');
    if (!output || output.kind !== 'output') return;
    output.params.inputs.push({ id: `in-${doc.nextId++}` });
  });
}

export function removeOutputInput(inputId: string): void {
  mutate('rebuild', (doc) => {
    const output = doc.nodes.find((node) => node.kind === 'output');
    if (!output || output.kind !== 'output') return;
    if (output.params.inputs.length <= 1) return; // the output keeps at least one input
    if (!output.params.inputs.some((input) => input.id === inputId)) return;
    output.params.inputs = output.params.inputs.filter((input) => input.id !== inputId);
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === output.id && edge.to.port === inputId));
  });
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

/** Ramp gradients are structured params; these keep edits store-driven. */
export function setRampStop(id: string, index: number, stop: { t: number; color: string }): void {
  mutate('rebuild', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (!node || node.kind !== 'color-ramp') return;
    if (index < 0 || index >= node.params.stops.length) return;
    node.params.stops[index] = { t: Math.max(0, Math.min(1, stop.t)), color: stop.color };
  });
}

export function addRampStop(id: string): void {
  mutate('rebuild', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (!node || node.kind !== 'color-ramp') return;
    const stops = [...node.params.stops].sort((left, right) => left.t - right.t);
    const last = stops[stops.length - 1];
    node.params.stops.push({ t: Math.min(1, (last?.t ?? 0.5) + 0.25), color: last?.color ?? '#ffffff' });
  });
}

export function removeRampStop(id: string, index: number): void {
  mutate('rebuild', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (!node || node.kind !== 'color-ramp') return;
    if (node.params.stops.length <= 2) return; // a ramp keeps at least two stops
    node.params.stops.splice(index, 1);
  });
}

export function setNodeParam(
  id: string,
  key: string,
  value: number | string | boolean,
  changeClass: GraphChangeClass,
): void {
  mutate(changeClass, (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (!node || node.kind === 'output') return;
    (node.params as Record<string, number | string | boolean>)[key] = value;
  });
}

/** Palette: spawn a node of the given kind with the default meadow's params. */
export function addNode(kind: Exclude<NodeKind, 'output'>): void {
  mutate('rebuild', (doc) => {
    if (kind === 'ground-texture' && doc.nodes.some((node) => node.kind === 'ground-texture')) return;
    const defaults = createDefaultCompiledMeadow();
    const id = `n${doc.nextId++}`;
    // Cascade new nodes down the free top-left corner of the canvas.
    const x = 60 + (doc.nodes.length % 4) * 24;
    const y = 40 + (doc.nodes.length % 4) * 24;
    let node: GraphNode;
    if (kind === 'grass-layer') {
      const params = defaults.layers.find((layer) => layer.kind === 'blades')!.params;
      node = { id, kind, x, y, label: `Grass ${doc.nextId}`, enabled: true, params: structuredClone(params) };
    } else if (kind === 'flower-layer') {
      const params = defaults.layers.find((layer) => layer.kind === 'flowers')!.params;
      node = { id, kind, x, y, label: `Flower ${doc.nextId}`, enabled: true, params: structuredClone(params) };
    } else if (kind === 'leaf-layer') {
      const params = defaults.layers.find((layer) => layer.kind === 'leaves')!.params;
      node = { id, kind, x, y, label: `Leaf ${doc.nextId}`, enabled: true, params: structuredClone(params) };
    } else if (kind === 'noise-texture') {
      node = { id, kind, x, y, label: `Noise ${doc.nextId}`, params: { noiseType: 'perlin', patchSize: 24, seed: 1337 } };
    } else if (kind === 'math') {
      node = { id, kind, x, y, label: `Math ${doc.nextId}`, params: { op: 'multiply', a: 1, b: 1, t: 0.5 } };
    } else if (kind === 'random-field') {
      node = { id, kind, x, y, label: `Random ${doc.nextId}`, params: { seed: 1337 } };
    } else if (kind === 'clump-field') {
      const grass = defaults.layers.find((layer) => layer.kind === 'blades')!;
      const clump = grass.fields.direction;
      node = {
        id,
        kind,
        x,
        y,
        label: `Clump ${doc.nextId}`,
        params:
          clump.kind === 'clump'
            ? {
                patchSize: clump.patchSize,
                cellJitter: clump.cellJitter,
                transitionWidth: clump.transitionWidth,
                seed: 1337,
              }
            : { patchSize: 12, cellJitter: 0.5, transitionWidth: 0.32, seed: 1337 },
      };
    } else if (kind === 'blade-model') {
      const grass = defaults.layers.find((layer) => layer.kind === 'blades')!;
      node = { id, kind, x, y, label: `Blade model ${doc.nextId}`, params: structuredClone(grass.models[0]!.params) };
    } else if (kind === 'color-ramp') {
      node = {
        id,
        kind,
        x,
        y,
        label: `Ramp ${doc.nextId}`,
        params: {
          stops: [
            { t: 0, color: '#587f49' },
            { t: 1, color: '#91b86f' },
          ],
          factor: 0.5,
        },
      };
    } else if (kind === 'blade-material') {
      const grass = defaults.layers.find((layer) => layer.kind === 'blades')!;
      const { kind: _kind, rootColorExpr, tipColorExpr, tint, groundColor, ...materialParams } = grass.material;
      void rootColorExpr;
      void tipColorExpr;
      void tint;
      void groundColor;
      node = { id, kind, x, y, label: `Blade material ${doc.nextId}`, params: structuredClone(materialParams) };
    } else {
      node = { id, kind, x, y, label: 'Ground texture', params: structuredClone(defaults.ground) };
    }
    doc.nodes.push(node);
  });
}

export function removeNode(id: string): void {
  mutate('rebuild', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (!node || node.kind === 'output') return;
    doc.nodes = doc.nodes.filter((candidate) => candidate.id !== id);
    doc.edges = doc.edges.filter((edge) => edge.from.node !== id && edge.to.node !== id);
  });
}

/** The meadow-level extent lives in globals, not on any node (canvas, not brush). */
export function setFieldSize(value: number): void {
  mutate('rebuild', (doc) => {
    doc.globals.fieldSize = Math.max(10, Math.min(256, value));
  });
}

export function resetGraph(): void {
  clearStoredGraph();
  graphWritable.set(createDefaultGraph());
  for (const listener of listeners) listener('rebuild');
}
