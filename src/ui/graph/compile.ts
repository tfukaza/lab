import {
  createDefaultTerrainConfig,
  type BladeMaterialParams,
  type ColorExpr,
  type CompiledBladeMaterial,
  type CompiledFoliageLayer,
  type CompiledMeadow,
  type FieldExpr,
  type ModelSpec,
  type VectorExpr,
} from '../../generator/config.js';
import type { BladeNoiseType } from '../../generator/blade-patch-noise.js';
import type { GraphEdge, GraphNode, MeadowGraphDoc } from './types.js';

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
 * cycles degrade to a constant with an issue). Unconnected inputs are
 * NEUTRAL — a constant, never hidden noise: all spatial structure comes from
 * visibly wired texture nodes. Layer ids are the graph node ids, so the
 * engine reuses cover instances (and their buildKey caches) across
 * recompiles as long as the node survives.
 */
export function compileGraph(doc: MeadowGraphDoc): CompileResult {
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
    if (node.kind === 'noise-texture') return noiseExpr(node.params.noiseType, node.params.patchSize, node.params.seed);
    if (node.kind === 'random-field') return { kind: 'random', seed: node.params.seed >>> 0 };
    if (node.kind === 'ground-texture' && port === 'patches-out') return { kind: 'ground' };
    if (node.kind === 'math') {
      const nextVisited = new Set(visited);
      nextVisited.add(node.id);
      const a = resolveFieldInput(node.id, 'a', { kind: 'constant', value: node.params.a }, nextVisited);
      const b = resolveFieldInput(node.id, 'b', { kind: 'constant', value: node.params.b }, nextVisited);
      if (node.params.op === 'mix')
        return { kind: 'math', op: node.params.op, a, b, t: { kind: 'constant', value: node.params.t } };
      return { kind: 'math', op: node.params.op, a, b };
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

  /**
   * scale/bend distinguish "unconnected" (null → the legacy per-blade RNG
   * draw) from a wired constant (spatially uniform), so they resolve to null
   * rather than a neutral expr.
   */
  const resolveOptionalFieldInput = (nodeId: string, port: string): FieldExpr | null => {
    if (!edgesByTarget.has(`${nodeId}:${port}`)) return null;
    return resolveFieldInput(nodeId, port, { kind: 'constant', value: 0.5 });
  };

  /** Resolves whatever feeds a vector (RGB-map) output port. */
  const resolveVectorOutput = (node: GraphNode, port: string): VectorExpr => {
    if (node.kind === 'clump-field') {
      return {
        kind: 'clump',
        patchSize: node.params.patchSize,
        cellJitter: node.params.cellJitter,
        transitionWidth: node.params.transitionWidth,
        seed: node.params.seed >>> 0,
      };
    }
    issues.push(`node ${node.id} (${node.kind}) cannot feed a vector input via ${port}`);
    return { kind: 'constant', r: 0.5, g: 0.5, b: 0.5 };
  };

  /** A vector-typed INPUT port: connected edge or the fallback RGB. */
  const resolveVectorInput = (nodeId: string, port: string, fallback: VectorExpr): VectorExpr => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return fallback;
    const source = nodesById.get(edge.from.node);
    if (!source) {
      issues.push(`edge ${edge.id} references missing node ${edge.from.node}`);
      return fallback;
    }
    return resolveVectorOutput(source, edge.from.port);
  };

  const hasColorEdge = (nodeId: string, port: string): boolean => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return false;
    const source = nodesById.get(edge.from.node);
    return source?.kind === 'ground-texture' && edge.from.port === 'color-out';
  };

  /** Root/tip color ports on the material node; fallback = inline swatch. */
  const resolveColor = (nodeId: string, port: string, fallback: string): ColorExpr => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return { kind: 'constant', color: fallback };
    const source = nodesById.get(edge.from.node);
    if (source?.kind === 'color-ramp') {
      return {
        kind: 'ramp',
        stops: structuredClone(source.params.stops),
        factor: resolveFieldInput(source.id, 'factor', { kind: 'constant', value: source.params.factor }),
      };
    }
    issues.push(`edge ${edge.id} into ${nodeId}:${port} has no compatible color source (${source?.kind ?? 'missing'})`);
    return { kind: 'constant', color: fallback };
  };

  /** The grass model port: one Blade Model node, or the default origami spec. */
  const resolveModel = (layerId: string): ModelSpec => {
    const edge = edgesByTarget.get(`${layerId}:model`);
    const source = edge ? nodesById.get(edge.from.node) : undefined;
    if (source?.kind === 'blade-model') return { kind: 'origami', params: structuredClone(source.params) };
    if (edge) issues.push(`edge ${edge.id} into ${layerId}:model has an incompatible source`);
    else issues.push(`grass layer ${layerId} has no blade model connected; using the default origami blade`);
    const blades = createDefaultTerrainConfig().blades;
    return {
      kind: 'origami',
      params: {
        width: blades.width,
        topWidth: blades.topWidth,
        height: blades.height,
        tipDropRatio: blades.tipDropRatio,
        normalCurveDegrees: blades.normalCurveDegrees,
        normalFlatten: blades.normalFlatten,
      },
    };
  };

  /** The grass material port: one Blade Material node, or synthesized defaults. */
  const resolveMaterial = (layerId: string): CompiledBladeMaterial => {
    const edge = edgesByTarget.get(`${layerId}:material`);
    const source = edge ? nodesById.get(edge.from.node) : undefined;
    let params: BladeMaterialParams;
    let materialNodeId: string | null = null;
    if (source?.kind === 'blade-material') {
      params = structuredClone(source.params);
      materialNodeId = source.id;
    } else {
      if (edge) issues.push(`edge ${edge.id} into ${layerId}:material has an incompatible source`);
      else issues.push(`grass layer ${layerId} has no material connected; using the default blade material`);
      const blades = createDefaultTerrainConfig().blades;
      params = {
        rootColor: blades.rootColor,
        tipColor: blades.tipColor,
        glintColor: blades.glintColor,
        roughness: blades.roughness,
        specularIntensity: blades.specularIntensity,
        glintSpread: blades.glintSpread,
        glintTipBias: blades.glintTipBias,
        sideLightEvenness: blades.sideLightEvenness,
        diffuseDirectionality: blades.diffuseDirectionality,
        rootOcclusion: blades.rootOcclusion,
        viewFacing: blades.viewFacing,
        groundBlend: blades.groundBlend,
        rootGroundBlend: blades.rootGroundBlend,
      };
    }
    return {
      kind: 'standard',
      ...params,
      rootColorExpr: materialNodeId
        ? resolveColor(materialNodeId, 'rootColor', params.rootColor)
        : { kind: 'constant', color: params.rootColor },
      tipColorExpr: materialNodeId
        ? resolveColor(materialNodeId, 'tipColor', params.tipColor)
        : { kind: 'constant', color: params.tipColor },
      groundColor: materialNodeId ? hasColorEdge(materialNodeId, 'groundColor') : false,
    };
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
        layers.push({
          id: node.id,
          kind: ENGINE_KIND_FOR_LAYER[node.kind],
          enabled: node.enabled,
          params: structuredClone(node.params),
          models: [resolveModel(node.id)],
          material: resolveMaterial(node.id),
          fields: {
            // Unconnected = neutral: 0.5 leaves the height factor at 1.
            height: resolveFieldInput(node.id, 'height', { kind: 'constant', value: 0.5 }),
            // An unconnected density port means uniform coverage: the Blade
            // density slider alone sets the rate (constant 1 survives the
            // shaping curve at probability 1 for any variation/exponent).
            density: resolveFieldInput(node.id, 'density', { kind: 'constant', value: 1 }),
            // Unconnected tilt = a constant RGB: every blade faces the inline
            // angle (RG) with neutral lean strength (B = 0.5).
            tiltDirection: resolveVectorInput(node.id, 'tilt', constantTiltDirection(node.params.directionDegrees)),
            scale: resolveOptionalFieldInput(node.id, 'scale'),
            bend: resolveOptionalFieldInput(node.id, 'bend'),
          },
        });
      } else {
        if (node.kind === 'flower-layer') {
          const growthNeutral: FieldExpr = { kind: 'constant', value: 0.5 };
          layers.push({
            id: node.id,
            kind: ENGINE_KIND_FOR_LAYER[node.kind],
            enabled: node.enabled,
            params: structuredClone(node.params),
            fields: { growth: resolveFieldInput(node.id, 'growth', growthNeutral) },
          });
        } else {
          // Leaves place uniformly — no growth input, just the ground-color blend.
          layers.push({
            id: node.id,
            kind: ENGINE_KIND_FOR_LAYER[node.kind],
            enabled: node.enabled,
            params: structuredClone(node.params),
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
      seed: globals.seed,
      fieldSize: globals.fieldSize,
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

// The unconnected-tilt fallback: a uniform RGB map facing the inline angle
// (RG = direction encoded as channel*2-1) with neutral lean strength (B=0.5).
function constantTiltDirection(directionDegrees: number): VectorExpr {
  const radians = (directionDegrees * Math.PI) / 180;
  return { kind: 'constant', r: Math.sin(radians) * 0.5 + 0.5, g: Math.cos(radians) * 0.5 + 0.5, b: 0.5 };
}

// Ground settings used when the (singleton) ground node has been deleted:
// the default palette with the procedural ground switched off.
const fallbackGround = {
  seed: 1337,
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
