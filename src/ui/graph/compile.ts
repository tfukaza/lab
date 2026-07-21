import {
  type CompiledFoliageLayer,
  type CompiledMeadow,
  type FieldExpr,
} from '../../generator/config.js';
import {
  GROWTH_SEED_SALT,
  NOISE_FIELD_SEED_SALT,
  NOISE_NODE_SEED_MIX,
  TINT_SEED_SALT,
  type BladeNoiseType,
} from '../../generator/blade-patch-noise.js';
import type { GraphEdge, GraphNode, MeadowGraphV1 } from './types.js';

export interface CompileResult {
  compiled: CompiledMeadow;
  issues: string[];
}

const ENGINE_KIND_FOR_LAYER = {
  'grass-layer': 'blades',
  'flower-layer': 'flowers',
  'leaf-layer': 'leaves',
} as const;

/**
 * Pure translation from the graph document to the compiled meadow. Field
 * inputs resolve recursively into expression trees (math nodes compose;
 * cycles degrade to a constant with an issue); unconnected inputs synthesize
 * a concrete expr from the owner's inline fallback params, applying the same
 * seed salts the pre-expression engine used so defaults stay bit-identical.
 * Layer ids are the graph node ids, so the engine reuses cover instances
 * (and their buildKey caches) across recompiles as long as the node survives.
 */
export function compileGraph(doc: MeadowGraphV1): CompileResult {
  const issues: string[] = [];
  const nodesById = new Map<string, GraphNode>(doc.nodes.map((node) => [node.id, node]));
  const edgesByTarget = new Map<string, GraphEdge>();
  for (const edge of doc.edges) {
    const key = `${edge.to.node}:${edge.to.port}`;
    if (edgesByTarget.has(key)) issues.push(`duplicate edge into ${key}`);
    edgesByTarget.set(key, edge);
  }

  const output = doc.nodes.find((node) => node.kind === 'output');
  if (!output || output.kind !== 'output') issues.push('graph has no output node; the meadow renders no layers');
  const seed = output && output.kind === 'output' ? output.params.seed : 1337;

  const ground = doc.nodes.find((node) => node.kind === 'ground-texture');
  const groundParams =
    ground && ground.kind === 'ground-texture'
      ? structuredClone(ground.params)
      : { ...structuredClone(fallbackGround), enabled: false };

  const noiseExpr = (type: BladeNoiseType, patchSize: number, exprSeed: number): FieldExpr => ({
    kind: 'noise',
    type,
    patchSize,
    seed: exprSeed >>> 0,
  });

  /** Resolves whatever feeds a field-typed output port into an expression. */
  const resolveFieldOutput = (node: GraphNode, port: string, visited: Set<string>): FieldExpr => {
    if (visited.has(node.id)) {
      issues.push(`field cycle through ${node.id}; using a constant instead`);
      return { kind: 'constant', value: 0.5 };
    }
    if (node.kind === 'noise-texture') {
      return noiseExpr(
        node.params.noiseType,
        node.params.patchSize,
        seed ^ NOISE_FIELD_SEED_SALT ^ Math.imul(node.params.seedOffset | 0, NOISE_NODE_SEED_MIX),
      );
    }
    if (node.kind === 'random-field') return { kind: 'random', seed: node.params.seed >>> 0 };
    if (node.kind === 'ground-texture' && port === 'patches-out') return { kind: 'ground' };
    if (node.kind === 'math') {
      const nextVisited = new Set(visited);
      nextVisited.add(node.id);
      return {
        kind: 'math',
        op: node.params.op,
        a: resolveFieldInput(node.id, 'a', { kind: 'constant', value: node.params.a }, nextVisited),
        b: resolveFieldInput(node.id, 'b', { kind: 'constant', value: node.params.b }, nextVisited),
      };
    }
    issues.push(`node ${node.id} (${node.kind}) cannot feed a field input via ${port}`);
    return { kind: 'constant', value: 0.5 };
  };

  /** Resolves a field-typed INPUT port: connected edge or the fallback expr. */
  const resolveFieldInput = (
    nodeId: string,
    port: string,
    fallback: FieldExpr,
    visited: Set<string> = new Set(),
  ): FieldExpr => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return fallback;
    const source = nodesById.get(edge.from.node);
    if (!source) {
      issues.push(`edge ${edge.id} references missing node ${edge.from.node}`);
      return fallback;
    }
    return resolveFieldOutput(source, edge.from.port, visited);
  };

  const hasColorEdge = (nodeId: string, port: string): boolean => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return false;
    const source = nodesById.get(edge.from.node);
    return source?.kind === 'ground-texture' && edge.from.port === 'color-out';
  };

  const layers: CompiledFoliageLayer[] = [];
  if (output && output.kind === 'output') {
    for (const input of output.params.inputs) {
      const edge = edgesByTarget.get(`${output.id}:${input.id}`);
      if (!edge) continue;
      const node = nodesById.get(edge.from.node);
      if (!node || (node.kind !== 'grass-layer' && node.kind !== 'flower-layer' && node.kind !== 'leaf-layer')) {
        issues.push(`output input ${input.id} is fed by a non-layer node`);
        continue;
      }
      if (node.kind === 'grass-layer') {
        const growthFallback = noiseExpr(
          node.params.growthNoiseType,
          node.params.growthNoisePatchSize,
          seed ^ GROWTH_SEED_SALT,
        );
        layers.push({
          id: node.id,
          kind: ENGINE_KIND_FOR_LAYER[node.kind],
          enabled: node.enabled,
          params: structuredClone(node.params),
          fields: {
            height: resolveFieldInput(node.id, 'height', growthFallback),
            density: resolveFieldInput(node.id, 'density', growthFallback),
            tint: resolveFieldInput(
              node.id,
              'tint',
              noiseExpr(node.params.tintNoiseType, node.params.tintNoisePatchSize, seed ^ TINT_SEED_SALT),
            ),
          },
          groundColor: hasColorEdge(node.id, 'groundColor'),
        });
      } else {
        const growthFallback = noiseExpr(
          node.params.growthNoiseType,
          node.params.growthNoisePatchSize,
          seed ^ GROWTH_SEED_SALT,
        );
        if (node.kind === 'flower-layer') {
          layers.push({
            id: node.id,
            kind: ENGINE_KIND_FOR_LAYER[node.kind],
            enabled: node.enabled,
            params: structuredClone(node.params),
            fields: { growth: resolveFieldInput(node.id, 'growth', growthFallback) },
          });
        } else {
          layers.push({
            id: node.id,
            kind: ENGINE_KIND_FOR_LAYER[node.kind],
            enabled: node.enabled,
            params: structuredClone(node.params),
            fields: { growth: resolveFieldInput(node.id, 'growth', growthFallback) },
            groundColor: hasColorEdge(node.id, 'groundColor'),
          });
        }
      }
    }
  }

  const globals = structuredClone(doc.globals);
  const hasEnabled = (kind: CompiledFoliageLayer['kind']): boolean =>
    layers.some((layer) => layer.kind === kind && layer.enabled);

  return {
    compiled: {
      seed,
      stages: {
        ...globals.stages,
        // The foliage stage flags are derived from the graph itself so the
        // shader-variant key (and its e2e assertions) track connected layers.
        bladeCover: hasEnabled('blades'),
        flowerCover: hasEnabled('flowers'),
        leafCover: hasEnabled('leaves'),
      },
      slots: globals.slots,
      bombing: globals.bombing,
      fbm: globals.fbm,
      warp: globals.warp,
      ground: groundParams,
      blend: globals.blend,
      detail: globals.detail,
      pbr: globals.pbr,
      cover: globals.cover,
      wind: globals.wind,
      interaction: globals.interaction,
      lighting: globals.lighting,
      layers,
    },
    issues,
  };
}

// Ground settings used when the (singleton) ground node has been deleted:
// the default palette with the procedural ground switched off.
const fallbackGround = {
  enabled: true,
  baseColor: '#2f542b',
  highlightColor: '#648d50',
  accentColor: '#7daa62',
  patchSize: 22,
  accentPatchSize: 34,
  accentStrength: 0.48,
  octaves: 2,
  detailScale: 6.2,
  detailStrength: 0.18,
  emission: 0.15,
};
