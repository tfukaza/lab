import { writable, get, type Readable } from 'svelte/store';
import {
  defaultBladeMaterialParams,
  defaultBladeModelParams,
  defaultFoliagePlacementParams,
  defaultGrassPlacementParams,
  defaultShrubClumpParams,
  defaultShrubPlacementParams,
  defaultShrubShapeParams,
  TERRAIN_STAGE_KEYS,
  type TerrainStageKey,
} from '../../generator/config.js';
import { defaultUvMapColors, FOLIAGE_CATALOG } from '../../generator/foliage-catalog.js';
import { createDefaultGraph } from './default-graph.js';
import { clearStoredGraph, loadStoredGraph, saveGraphDebounced } from './persist.js';
import { loadNodePreset } from './presets.js';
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

/**
 * Batch-persist positions after a group drag: snapline moves every selected
 * node, but only the grabbed node fires a header pointerup, so the rest must
 * be written here. One mutation → one clone/save/listener.
 */
export function moveNodes(updates: readonly { id: string; x: number; y: number }[]): void {
  if (updates.length === 0) return;
  mutate('layout', (doc) => {
    for (const update of updates) {
      const node = doc.nodes.find((candidate) => candidate.id === update.id);
      if (node) {
        node.x = update.x;
        node.y = update.y;
      }
    }
  });
}

/** Group boxes persist only position (via moveNodes) and size; both are 'layout'. */
export function setGroupSize(id: string, width: number, height: number): void {
  mutate('layout', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (node && node.kind === 'group') {
      node.params.width = width;
      node.params.height = height;
    }
  });
}

/** Persists the complete box after a north/west resize shifts its origin. */
export function setGroupBounds(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  mutate('layout', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (node && node.kind === 'group') {
      node.x = x;
      node.y = y;
      node.params.width = width;
      node.params.height = height;
    }
  });
}

/** Group names are editor-only document metadata and never trigger a rebuild. */
export function setGroupLabel(id: string, label: string): void {
  const normalized = label.trim();
  if (!normalized) return;
  const current = currentGraph().nodes.find((candidate) => candidate.id === id);
  if (!current || current.kind !== 'group' || current.label === normalized) return;
  mutate('layout', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (node?.kind === 'group') node.label = normalized;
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

/**
 * Apply one atomic snapline LineChangeRequest to the edge document.
 * Adopting the proposed ids settles the staged lines in place.
 */
export function applyLineChange(change: {
  remove: readonly string[];
  update: readonly { id: string; to: { node: string; port: string } }[];
  add: readonly {
    id: string;
    from: { node: string; port: string };
    to: { node: string; port: string };
  }[];
}): void {
  if (change.remove.length === 0 && change.update.length === 0 && change.add.length === 0) {
    return;
  }
  mutate('rebuild', (doc) => {
    doc.edges = doc.edges.filter((edge) => !change.remove.includes(edge.id));
    for (const update of change.update) {
      const edge = doc.edges.find((candidate) => candidate.id === update.id);
      if (edge) edge.to = { ...update.to };
    }
    for (const added of change.add) {
      if (doc.edges.some((candidate) => candidate.id === added.id)) continue;
      doc.edges.push({ id: added.id, from: { ...added.from }, to: { ...added.to } });
    }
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

export function reorderOutputInput(inputId: string, toIndex: number): void {
  const output = currentGraph().nodes.find((node) => node.kind === 'output');
  if (!output || output.kind !== 'output') return;
  const fromIndex = output.params.inputs.findIndex((input) => input.id === inputId);
  const nextIndex = Math.max(
    0,
    Math.min(Math.trunc(toIndex), output.params.inputs.length - 1),
  );
  if (fromIndex < 0 || fromIndex === nextIndex) return;

  mutate('rebuild', (doc) => {
    const currentOutput = doc.nodes.find((node) => node.kind === 'output');
    if (!currentOutput || currentOutput.kind !== 'output') return;
    const currentIndex = currentOutput.params.inputs.findIndex(
      (input) => input.id === inputId,
    );
    if (currentIndex < 0) return;
    const [input] = currentOutput.params.inputs.splice(currentIndex, 1);
    if (!input) return;
    currentOutput.params.inputs.splice(
      Math.max(0, Math.min(nextIndex, currentOutput.params.inputs.length)),
      0,
      input,
    );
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
    // A foliage node's stage follows its resolved model: flower-disc layers
    // ride flowerCover, broadleaf layers leafCover (default: flower-disc).
    const foliageStage = (nodeId: string): TerrainStageKey => {
      const edge = doc.edges.find((candidate) => candidate.to.node === nodeId && candidate.to.port === 'model');
      const source = edge ? doc.nodes.find((candidate) => candidate.id === edge.from.node) : undefined;
      const model = source?.kind === 'foliage-model' ? source.params.model : 'flower-disc';
      return model === 'broadleaf' ? 'leafCover' : 'flowerCover';
    };
    for (const node of doc.nodes) {
      if (node.kind === 'grass-layer') node.enabled = stageOn('bladeCover');
      else if (node.kind === 'foliage') node.enabled = stageOn(foliageStage(node.id));
      else if (node.kind === 'shrub') node.enabled = stageOn('shrubCover');
    }
  });
}

/**
 * Replaces the whole document with a named preset. The preset persists like
 * any other edit, so a reload keeps it. Returns false for unknown/invalid
 * presets, leaving the current graph untouched.
 */
export async function applyNodePreset(id: string): Promise<boolean> {
  const preset = await loadNodePreset(id);
  if (!preset) return false;
  graphWritable.set(preset.nodeConfig);
  saveGraphDebounced(preset.nodeConfig);
  for (const listener of listeners) listener('rebuild');
  return true;
}

/** UV Map region colors are structured params; this keeps edits store-driven. */
export function setUvMapColor(id: string, regionId: string, color: string): void {
  mutate('rebuild', (doc) => {
    const node = doc.nodes.find((candidate) => candidate.id === id);
    if (!node || node.kind !== 'uv-map') return;
    node.params.colors[regionId] = color;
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
    if (!node) return;
    (node.params as unknown as Record<string, number | string | boolean>)[key] = value;
  });
}

/**
 * Palette: spawn a node of the given kind with the default meadow's params.
 * An explicit top-left position overrides the default cascade. The palette
 * uses this to center its placement preview beneath the pointer.
 */
export function addNode(kind: Exclude<NodeKind, 'output'>, position?: { x: number; y: number }): void {
  mutate('rebuild', (doc) => {
    const id = `n${doc.nextId++}`;
    // Cascade new nodes down the free top-left corner of the canvas.
    const x = position?.x ?? 60 + (doc.nodes.length % 4) * 24;
    const y = position?.y ?? 40 + (doc.nodes.length % 4) * 24;
    let node: GraphNode;
    if (kind === 'grass-layer') {
      node = { id, kind, x, y, label: `Grass ${doc.nextId}`, enabled: true, params: defaultGrassPlacementParams() };
    } else if (kind === 'foliage') {
      node = { id, kind, x, y, label: `Foliage ${doc.nextId}`, enabled: true, params: defaultFoliagePlacementParams('heads') };
    } else if (kind === 'shrub') {
      node = { id, kind, x, y, label: `Shrub ${doc.nextId}`, enabled: true, params: defaultShrubPlacementParams() };
    } else if (kind === 'foliage-model') {
      // The union of every model's geometry defaults, so switching the select
      // starts from sensible values either way.
      node = {
        id,
        kind,
        x,
        y,
        label: `Foliage model ${doc.nextId}`,
        params: {
          model: 'flower-disc',
          ...FOLIAGE_CATALOG['flower-disc'].geometryDefaults,
          ...FOLIAGE_CATALOG.broadleaf.geometryDefaults,
        } as Extract<GraphNode, { kind: 'foliage-model' }>['params'],
      };
    } else if (kind === 'uv-map') {
      node = { id, kind, x, y, label: `UV map ${doc.nextId}`, params: { colors: defaultUvMapColors() } };
    } else if (kind === 'noise-texture') {
      node = {
        id,
        kind,
        x,
        y,
        label: `Noise ${doc.nextId}`,
        params: { noiseType: 'perlin', patchSize: 24, contrast: 1, offset: 0, seed: 1337 },
      };
    } else if (kind === 'math') {
      node = { id, kind, x, y, label: `Math ${doc.nextId}`, params: { op: 'multiply', a: 1, b: 1, t: 0.5 } };
    } else if (kind === 'random-field') {
      node = { id, kind, x, y, label: `Random ${doc.nextId}`, params: { seed: 1337 } };
    } else if (kind === 'clump-field') {
      node = {
        id,
        kind,
        x,
        y,
        label: `Vector map ${doc.nextId}`,
        params: {
          noiseType: 'voronoi',
          patchSize: 25,
          cellJitter: 1,
          transitionWidth: 0.5,
          directionIntensity: 1,
          directionRotationDegrees: 1,
          strengthBaseline: 0.18,
          strengthJitter: 0.28,
          seed: 1337,
        },
      };
    } else if (kind === 'blade-model') {
      node = { id, kind, x, y, label: `Blade model ${doc.nextId}`, params: defaultBladeModelParams() };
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
    } else if (kind === 'color-adjust') {
      node = {
        id,
        kind,
        x,
        y,
        label: `Color adjust ${doc.nextId}`,
        params: {
          color: '#ffffff',
          hueDegrees: 0,
          saturation: 1,
          intensity: 1,
          contrast: 1,
          gamma: 1,
          clampResult: true,
        },
      };
    } else if (kind === 'color-mix') {
      node = {
        id,
        kind,
        x,
        y,
        label: `Mix color ${doc.nextId}`,
        params: {
          mode: 'mix',
          a: '#ffffff',
          b: '#808080',
          factor: 0.5,
          clampFactor: true,
          clampResult: true,
        },
      };
    } else if (kind === 'blade-material') {
      node = { id, kind, x, y, label: `Blade material ${doc.nextId}`, params: defaultBladeMaterialParams() };
    } else if (kind === 'shrub-shape') {
      node = { id, kind, x, y, label: `Shrub shape ${doc.nextId}`, params: defaultShrubShapeParams() };
    } else if (kind === 'shrub-clump') {
      node = { id, kind, x, y, label: `Shrub clump ${doc.nextId}`, params: defaultShrubClumpParams() };
    } else if (kind === 'group') {
      // The explicit position comes from the pointer-centered placement ghost;
      // the fallback dodges the top-left palette overlay.
      node = {
        id,
        kind,
        x: position?.x ?? 80,
        y: position?.y ?? 260 + (doc.nodes.length % 4) * 24,
        label: `Group ${doc.nextId}`,
        params: { width: 400, height: 300 },
      };
    } else {
      const unsupported: never = kind;
      return unsupported;
    }
    doc.nodes.push(node);
  });
}

export function removeNode(id: string): void {
  removeNodes([id]);
}

/** Removes a node selection in one document mutation; Output is protected. */
export function removeNodes(ids: readonly string[]): void {
  const requested = new Set(ids);
  const removable = currentGraph().nodes
    .filter((node) => requested.has(node.id) && node.kind !== 'output')
    .map((node) => node.id);
  if (removable.length === 0) return;
  const removed = new Set(removable);
  mutate('rebuild', (doc) => {
    doc.nodes = doc.nodes.filter((node) => !removed.has(node.id));
    doc.edges = doc.edges.filter(
      (edge) => !removed.has(edge.from.node) && !removed.has(edge.to.node),
    );
  });
}

/** The meadow-level extent lives in globals, not on any node (canvas, not brush). */
export function setFieldSize(value: number): void {
  mutate('rebuild', (doc) => {
    doc.globals.fieldSize = Math.max(10, Math.min(256, value));
  });
}

/** Updates one persisted meadow-wide setting from the global inspector. */
export function setGlobalParam(
  section: 'root',
  key: string,
  value: number | string | boolean,
  changeClass: GraphChangeClass = 'live',
): void {
  mutate(changeClass, (doc) => {
    if (section === 'root') {
      if (key === 'seed' && typeof value === 'number') doc.globals.seed = Math.max(0, Math.round(value));
      return;
    }
  });
}

export function resetGraph(): void {
  clearStoredGraph();
  graphWritable.set(createDefaultGraph());
  for (const listener of listeners) listener('rebuild');
}
