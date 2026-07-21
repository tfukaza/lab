import type {
  FieldSource,
  FoliageLayer,
  TerrainLayersConfigV27,
} from '../../generator/config.js';
import type { GraphEdge, GraphNode, MeadowGraphV1 } from './types.js';

export interface CompileResult {
  config: TerrainLayersConfigV27;
  issues: string[];
}

const ENGINE_KIND_FOR_LAYER = {
  'grass-layer': 'blades',
  'flower-layer': 'flowers',
  'leaf-layer': 'leaves',
} as const;

/**
 * Pure translation from the graph document to the engine config. Layer ids
 * are the graph node ids, so the engine reuses cover instances (and their
 * buildKey caches) across recompiles as long as the node survives.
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

  const ground = doc.nodes.find((node) => node.kind === 'ground-texture');
  const groundParams =
    ground && ground.kind === 'ground-texture' ? structuredClone(ground.params) : { ...structuredClone(fallbackGround), enabled: false };

  const resolveField = (nodeId: string, port: string): FieldSource => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return { kind: 'inline' };
    const source = nodesById.get(edge.from.node);
    if (!source) {
      issues.push(`edge ${edge.id} references missing node ${edge.from.node}`);
      return { kind: 'inline' };
    }
    if (source.kind === 'noise-texture') {
      return {
        kind: 'noise',
        type: source.params.noiseType,
        patchSize: source.params.patchSize,
        seedOffset: source.params.seedOffset,
      };
    }
    if (source.kind === 'ground-texture' && edge.from.port === 'patches-out') return { kind: 'ground' };
    issues.push(`edge ${edge.id} into ${nodeId}:${port} has an incompatible source (${source.kind})`);
    return { kind: 'inline' };
  };

  const hasColorEdge = (nodeId: string, port: string): boolean => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return false;
    const source = nodesById.get(edge.from.node);
    return source?.kind === 'ground-texture' && edge.from.port === 'color-out';
  };

  const layers: FoliageLayer[] = [];
  if (output && output.kind === 'output') {
    for (const input of output.params.inputs) {
      const edge = edgesByTarget.get(`output:${input.id}`) ?? edgesByTarget.get(`${output.id}:${input.id}`);
      if (!edge) continue;
      const node = nodesById.get(edge.from.node);
      if (!node || (node.kind !== 'grass-layer' && node.kind !== 'flower-layer' && node.kind !== 'leaf-layer')) {
        issues.push(`output input ${input.id} is fed by a non-layer node`);
        continue;
      }
      if (node.kind === 'grass-layer') {
        layers.push({
          id: node.id,
          kind: ENGINE_KIND_FOR_LAYER[node.kind],
          enabled: node.enabled,
          params: structuredClone(node.params),
          bindings: {
            height: resolveField(node.id, 'height'),
            density: resolveField(node.id, 'density'),
            tint: resolveField(node.id, 'tint'),
            groundColor: hasColorEdge(node.id, 'groundColor'),
          },
        });
      } else if (node.kind === 'flower-layer') {
        layers.push({
          id: node.id,
          kind: ENGINE_KIND_FOR_LAYER[node.kind],
          enabled: node.enabled,
          params: structuredClone(node.params),
          bindings: { growth: resolveField(node.id, 'growth') },
        });
      } else {
        layers.push({
          id: node.id,
          kind: ENGINE_KIND_FOR_LAYER[node.kind],
          enabled: node.enabled,
          params: structuredClone(node.params),
          bindings: {
            growth: resolveField(node.id, 'growth'),
            groundColor: hasColorEdge(node.id, 'groundColor'),
          },
        });
      }
    }
  }

  const globals = structuredClone(doc.globals);
  const hasEnabled = (kind: FoliageLayer['kind']): boolean =>
    layers.some((layer) => layer.kind === kind && layer.enabled);

  return {
    config: {
      version: 27,
      seed: output && output.kind === 'output' ? output.params.seed : 1337,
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
