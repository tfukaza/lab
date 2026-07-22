import { NOISE_FIELD_SEED_SALT, NOISE_NODE_SEED_MIX, TINT_SEED_SALT } from '../../generator/blade-patch-noise.js';
import { tintToRampStops } from '../../generator/field-expr.js';

// Stored-document migrations. Each step is a pure function over the loosely
// typed previous shape; validation happens after the chain in persist.ts, and
// any failure falls back to the default graph.

interface LooseNode {
  kind?: string;
  params?: Record<string, unknown>;
}

interface LooseDoc {
  version?: number;
  nodes?: LooseNode[];
  globals?: Record<string, unknown>;
}

/**
 * v1 -> v2: the global seed moves onto the nodes that consume it. Layer and
 * ground nodes inherit the old output seed verbatim; noise nodes get the
 * EFFECTIVE seed the v1 compiler derived from (globalSeed, seedOffset), so
 * every existing noise field keeps its exact appearance. The remaining
 * globals.seed drives only terrain bombing and the wind phase.
 */
export function migrateGraphV1toV2(doc: LooseDoc): LooseDoc {
  const nodes = doc.nodes ?? [];
  const output = nodes.find((node) => node.kind === 'output');
  const oldSeed = typeof output?.params?.seed === 'number' ? (output.params.seed as number) : 1337;
  for (const node of nodes) {
    if (!node.params) continue;
    if (node.kind === 'grass-layer' || node.kind === 'flower-layer' || node.kind === 'leaf-layer') {
      node.params.seed = oldSeed;
    } else if (node.kind === 'ground-texture') {
      node.params.seed = oldSeed;
    } else if (node.kind === 'noise-texture') {
      const seedOffset = typeof node.params.seedOffset === 'number' ? (node.params.seedOffset as number) : 0;
      node.params.seed = (oldSeed ^ NOISE_FIELD_SEED_SALT ^ Math.imul(seedOffset | 0, NOISE_NODE_SEED_MIX)) >>> 0;
      delete node.params.seedOffset;
    } else if (node.kind === 'output') {
      delete node.params.seed;
    }
  }
  if (doc.globals && typeof doc.globals === 'object') doc.globals.seed = oldSeed;
  doc.version = 2;
  return doc;
}

const MODEL_KEYS = ['width', 'topWidth', 'height', 'tipDropRatio', 'normalCurveDegrees', 'normalFlatten'] as const;
const MATERIAL_KEYS = [
  'rootColor',
  'tipColor',
  'glintColor',
  'roughness',
  'specularIntensity',
  'glintSpread',
  'glintTipBias',
  'sideLightEvenness',
  'diffuseDirectionality',
  'rootOcclusion',
  'viewFacing',
  'tintNoiseColor',
  'tintNoiseStrength',
  'tintNoisePatchSize',
  'tintNoiseType',
  'groundBlend',
  'rootGroundBlend',
] as const;

interface LooseEdge {
  id?: string;
  from?: { node?: string; port?: string };
  to?: { node?: string; port?: string };
}

/**
 * v2 -> v3: the monolithic grass node splits by pipeline role. Each grass
 * layer spawns a Blade Model node (geometry params) and a Blade Material node
 * (appearance params), moved verbatim and wired in; the grass node keeps only
 * placement. Tint and ground-color edges follow their ports to the material.
 */
export function migrateGraphV2toV3(doc: LooseDoc & { edges?: LooseEdge[]; nextId?: number }): LooseDoc {
  const nodes = doc.nodes ?? [];
  const edges = doc.edges ?? [];
  const spawned: LooseNode[] = [];
  for (const node of nodes as (LooseNode & { id?: string; x?: number; y?: number })[]) {
    if (node.kind !== 'grass-layer' || !node.params) continue;
    const grassId = node.id ?? 'grass';
    const modelId = `${grassId}-model`;
    const materialId = `${grassId}-mat`;
    const modelParams: Record<string, unknown> = {};
    const materialParams: Record<string, unknown> = {};
    for (const key of MODEL_KEYS) {
      modelParams[key] = node.params[key];
      delete node.params[key];
    }
    for (const key of MATERIAL_KEYS) {
      materialParams[key] = node.params[key];
      delete node.params[key];
    }
    spawned.push(
      { kind: 'blade-model', params: modelParams, ...{ id: modelId, x: (node.x ?? 0) - 260, y: (node.y ?? 0), label: 'Blade model' } },
      { kind: 'blade-material', params: materialParams, ...{ id: materialId, x: (node.x ?? 0) - 260, y: (node.y ?? 0) + 220, label: 'Blade material' } },
    );
    // Tint and ground-color connections follow their ports to the material.
    for (const edge of edges) {
      if (edge.to?.node === grassId && (edge.to.port === 'tint' || edge.to.port === 'groundColor')) edge.to.node = materialId;
    }
    const nextId = typeof doc.nextId === 'number' ? doc.nextId : 1;
    edges.push(
      { id: `e${nextId}`, from: { node: modelId, port: 'model-out' }, to: { node: grassId, port: 'model' } },
      { id: `e${nextId + 1}`, from: { node: materialId, port: 'material-out' }, to: { node: grassId, port: 'material' } },
    );
    doc.nextId = nextId + 2;
  }
  nodes.push(...spawned);
  doc.nodes = nodes;
  (doc as { edges?: LooseEdge[] }).edges = edges;
  doc.version = 3;
  return doc;
}

/**
 * v3 -> v4: no hidden noise, per-blade channels as fields, global field size.
 * - Each grass node spawns a Clump node (the tilt cellular field's shape
 *   params + the layer seed) wired into the new direction/tilt ports, and
 *   gains the uniform-facing fallback param directionDegrees.
 * - `spread` leaves every layer; the grass value becomes globals.fieldSize.
 * - Growth/tint fallback-shape params disappear; a material whose tint port
 *   is unconnected spawns a visible Noise node reproducing the old hidden
 *   tint noise (seeded from the first consuming layer, matching the old
 *   per-consumer phase for single-consumer materials).
 */
export function migrateGraphV3toV4(doc: LooseDoc & { edges?: LooseEdge[]; nextId?: number }): LooseDoc {
  const nodes = (doc.nodes ?? []) as (LooseNode & { id?: string; x?: number; y?: number })[];
  const edges = doc.edges ?? [];
  const spawned: LooseNode[] = [];
  const usedIds = new Set(nodes.map((node) => node.id ?? ''));
  const freshId = (base: string): string => {
    let id = base;
    while (usedIds.has(id)) id = `${id}x`;
    usedIds.add(id);
    return id;
  };
  const nextEdgeId = (): string => {
    const nextId = typeof doc.nextId === 'number' ? doc.nextId : 1;
    doc.nextId = nextId + 1;
    return `e${nextId}`;
  };

  let fieldSize = 104;
  for (const node of nodes) {
    if (!node.params) continue;
    if (node.kind === 'grass-layer') {
      if (typeof node.params.spread === 'number') fieldSize = node.params.spread as number;
      const grassId = node.id ?? 'grass';
      const clumpId = freshId(`${grassId}-clump`);
      spawned.push({
        kind: 'clump-field',
        params: {
          patchSize: node.params.tiltNoisePatchSize ?? 12,
          cellJitter: node.params.tiltCellJitter ?? 0.5,
          transitionWidth: node.params.tiltTransitionWidth ?? 0.32,
          seed: node.params.seed ?? 1337,
        },
        ...{ id: clumpId, x: (node.x ?? 0) - 260, y: (node.y ?? 0) + 440, label: 'Clump' },
      });
      edges.push(
        { id: nextEdgeId(), from: { node: clumpId, port: 'angle-out' }, to: { node: grassId, port: 'direction' } },
        { id: nextEdgeId(), from: { node: clumpId, port: 'strength-out' }, to: { node: grassId, port: 'tilt' } },
      );
      node.params.directionDegrees = 0;
      delete node.params.tiltNoisePatchSize;
      delete node.params.tiltCellJitter;
      delete node.params.tiltTransitionWidth;
    }
    if (node.kind === 'grass-layer' || node.kind === 'flower-layer' || node.kind === 'leaf-layer') {
      delete node.params.spread;
      delete node.params.growthNoiseType;
      delete node.params.growthNoisePatchSize;
    }
  }
  // Materials with an unwired tint port get their old hidden noise as a node.
  for (const node of nodes) {
    if (node.kind !== 'blade-material' || !node.params) continue;
    const materialId = node.id ?? '';
    const tintWired = edges.some((edge) => edge.to?.node === materialId && edge.to.port === 'tint');
    const tintType = node.params.tintNoiseType ?? 'perlin';
    const tintPatchSize = node.params.tintNoisePatchSize ?? 24;
    delete node.params.tintNoiseType;
    delete node.params.tintNoisePatchSize;
    if (tintWired) continue;
    const consumerEdge = edges.find((edge) => edge.from?.node === materialId && edge.from.port === 'material-out');
    const consumer = consumerEdge ? nodes.find((candidate) => candidate.id === consumerEdge.to?.node) : undefined;
    const consumerSeed = typeof consumer?.params?.seed === 'number' ? (consumer.params.seed as number) : 1337;
    const noiseId = freshId(`${materialId}-tint`);
    spawned.push({
      kind: 'noise-texture',
      params: { noiseType: tintType, patchSize: tintPatchSize, seed: (consumerSeed ^ TINT_SEED_SALT) >>> 0 },
      ...{ id: noiseId, x: ((node as { x?: number }).x ?? 0) - 260, y: ((node as { y?: number }).y ?? 0) + 120, label: 'Tint noise' },
    });
    edges.push({ id: nextEdgeId(), from: { node: noiseId, port: 'field-out' }, to: { node: materialId, port: 'tint' } });
  }
  nodes.push(...spawned);
  doc.nodes = nodes;
  (doc as { edges?: LooseEdge[] }).edges = edges;
  if (doc.globals && typeof doc.globals === 'object') doc.globals.fieldSize = fieldSize;
  doc.version = 4;
  return doc;
}

/**
 * v4 -> v5: the tint system retires; color variation flows through the
 * material color ports. Each material's tint setup (tintNoiseColor/Strength
 * plus whatever fed the tint port) converts into Root/Tip gradient
 * (color-ramp) nodes wired into rootColor/tipColor — an exact decomposition
 * of the old shader lerp (see tintToRampStops). Already-wired color ports are
 * left alone.
 */
export function migrateGraphV4toV5(doc: LooseDoc & { edges?: LooseEdge[]; nextId?: number }): LooseDoc {
  const nodes = (doc.nodes ?? []) as (LooseNode & { id?: string; x?: number; y?: number })[];
  let edges = doc.edges ?? [];
  const spawned: LooseNode[] = [];
  const usedIds = new Set(nodes.map((node) => node.id ?? ''));
  const freshId = (base: string): string => {
    let id = base;
    while (usedIds.has(id)) id = `${id}x`;
    usedIds.add(id);
    return id;
  };
  const nextEdgeId = (): string => {
    const nextId = typeof doc.nextId === 'number' ? doc.nextId : 1;
    doc.nextId = nextId + 1;
    return `e${nextId}`;
  };

  for (const node of nodes) {
    if (node.kind !== 'blade-material' || !node.params) continue;
    const materialId = node.id ?? '';
    const tintColor = typeof node.params.tintNoiseColor === 'string' ? (node.params.tintNoiseColor as string) : '#ffde0a';
    const tintStrength = typeof node.params.tintNoiseStrength === 'number' ? (node.params.tintNoiseStrength as number) : 0;
    delete node.params.tintNoiseColor;
    delete node.params.tintNoiseStrength;
    const tintEdge = edges.find((edge) => edge.to?.node === materialId && edge.to.port === 'tint');
    const tintSource =
      tintEdge?.from && typeof tintEdge.from.node === 'string' && typeof tintEdge.from.port === 'string'
        ? { node: tintEdge.from.node, port: tintEdge.from.port }
        : null;
    edges = edges.filter((edge) => !(edge.to?.node === materialId && edge.to.port === 'tint'));
    const ports: readonly ['rootColor' | 'tipColor', string, number][] = [
      ['rootColor', 'Root gradient', 240],
      ['tipColor', 'Tip gradient', 480],
    ];
    for (const [port, label, yOffset] of ports) {
      if (edges.some((edge) => edge.to?.node === materialId && edge.to.port === port)) continue;
      const baseKey = port === 'rootColor' ? 'rootColor' : 'tipColor';
      const base = typeof node.params[baseKey] === 'string' ? (node.params[baseKey] as string) : '#587f49';
      const rampId = freshId(`${materialId}-${port === 'rootColor' ? 'root' : 'tip'}-ramp`);
      spawned.push({
        kind: 'color-ramp',
        params: { stops: tintToRampStops(base, tintColor, tintStrength), factor: 0.5 },
        ...{ id: rampId, x: (node.x ?? 0) - 260, y: (node.y ?? 0) + yOffset, label },
      });
      edges.push({ id: nextEdgeId(), from: { node: rampId, port: 'color-out' }, to: { node: materialId, port: port } });
      if (tintSource)
        edges.push({ id: nextEdgeId(), from: { node: tintSource.node, port: tintSource.port }, to: { node: rampId, port: 'factor' } });
    }
  }
  nodes.push(...spawned);
  doc.nodes = nodes;
  (doc as { edges?: LooseEdge[] }).edges = edges;
  doc.version = 5;
  return doc;
}

/**
 * v6: the grass direction + tilt scalar ports collapse into ONE `tilt` vector
 * (RGB map) port, and the Clump node's two scalar outputs (angle-out/
 * strength-out) become one `tilt-out` RGB output. Rewire in place: drop the
 * old angle-out→direction edge and repoint the strength-out→tilt edge to
 * tilt-out→tilt (one edge into the vector port; no ids spawned).
 */
export function migrateGraphV5toV6(doc: LooseDoc & { edges?: LooseEdge[] }): LooseDoc {
  const edges = (doc.edges ?? []) as LooseEdge[];
  const kept = edges.filter((edge) => !(edge.from?.port === 'angle-out' || edge.to?.port === 'direction'));
  for (const edge of kept) {
    if (edge.from?.port === 'strength-out') edge.from.port = 'tilt-out';
  }
  (doc as { edges?: LooseEdge[] }).edges = kept;
  doc.version = 6;
  return doc;
}

/**
 * v7: leaves lose their growth port (it only ever drove the retired pocket
 * placement). Drop any edge feeding a leaf-layer's growth port. Leaf nodes
 * are identified structurally — kind 'leaf-layer' — so any edge into one of
 * their `growth` ports is removed.
 */
export function migrateGraphV6toV7(doc: LooseDoc & { edges?: LooseEdge[] }): LooseDoc {
  const nodes = doc.nodes ?? [];
  const leafIds = new Set(
    (nodes as (LooseNode & { id?: string })[]).filter((node) => node.kind === 'leaf-layer').map((node) => node.id),
  );
  const edges = (doc.edges ?? []) as LooseEdge[];
  (doc as { edges?: LooseEdge[] }).edges = edges.filter(
    (edge) => !(edge.to?.port === 'growth' && leafIds.has(edge.to?.node)),
  );
  doc.version = 7;
  return doc;
}

/** Runs whatever migration steps the stored version needs. */
export function migrateStoredGraph(candidate: unknown): unknown {
  if (typeof candidate !== 'object' || candidate === null) return candidate;
  let doc = candidate as LooseDoc;
  if (doc.version === 1) doc = migrateGraphV1toV2(doc);
  if (doc.version === 2) doc = migrateGraphV2toV3(doc);
  if (doc.version === 3) doc = migrateGraphV3toV4(doc);
  if (doc.version === 4) doc = migrateGraphV4toV5(doc);
  if (doc.version === 5) doc = migrateGraphV5toV6(doc);
  if (doc.version === 6) doc = migrateGraphV6toV7(doc);
  return doc;
}
