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

/** Runs whatever migration steps the stored version needs. */
export function migrateStoredGraph(candidate: unknown): unknown {
  if (typeof candidate !== 'object' || candidate === null) return candidate;
  let doc = candidate as LooseDoc;
  if (doc.version === 1) doc = migrateGraphV1toV2(doc);
  return doc;
}
