import { NOISE_FIELD_SEED_SALT, NOISE_NODE_SEED_MIX } from '../../generator/blade-patch-noise.js';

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

/** Runs whatever migration steps the stored version needs. */
export function migrateStoredGraph(candidate: unknown): unknown {
  if (typeof candidate !== 'object' || candidate === null) return candidate;
  let doc = candidate as LooseDoc;
  if (doc.version === 1) doc = migrateGraphV1toV2(doc);
  if (doc.version === 2) doc = migrateGraphV2toV3(doc);
  return doc;
}
