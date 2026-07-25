import {
  defaultBladeMaterialParams,
  defaultBladeModelParams,
  defaultIllustrationGroundSettings,
  normalizeBladeSegments,
  type BladeMaterialParams,
  type ColorExpr,
  type ColorStop,
  type CompiledBladeMaterial,
  type CompiledFoliageLayer,
  type CompiledMeadow,
  type FieldExpr,
  type FoliageModelSpec,
  type ModelSpec,
  type VectorExpr,
} from '../../generator/config.js';
import {
  FOLIAGE_CATALOG,
  type FoliageCatalogEntry,
  type FoliageModelId,
} from '../../generator/foliage-catalog.js';
import type { BladeNoiseType } from '../../generator/blade-patch-noise.js';
import type { GraphEdge, GraphNode, MeadowGraphDoc } from './types.js';
import type { MeadowEnvironmentConfig } from '../environment/types.js';

export interface CompileResult {
  compiled: CompiledMeadow;
  issues: string[];
}

/**
 * Pure translation from the graph document to the compiled meadow. Field
 * inputs resolve recursively into expression trees (math nodes compose;
 * cycles degrade to a constant with an issue). Unconnected inputs are
 * NEUTRAL — a constant, never hidden noise: all spatial structure comes from
 * visibly wired texture nodes. Layer ids are the graph node ids, so the
 * engine reuses cover instances (and their buildKey caches) across
 * recompiles as long as the node survives.
 */
export function compileGraph(doc: MeadowGraphDoc, environment: MeadowEnvironmentConfig): CompileResult {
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

  const noiseExpr = (
    type: BladeNoiseType,
    patchSize: number,
    exprSeed: number,
    contrast: number,
    offset: number,
  ): FieldExpr => ({
    kind: 'noise',
    type,
    patchSize,
    seed: exprSeed >>> 0,
    ...(contrast === 1 ? {} : { contrast }),
    ...(offset === 0 ? {} : { offset }),
  });

  /** Resolves whatever feeds a field-typed output port into an expression. */
  const resolveFieldOutput = (node: GraphNode, port: string, visited: Set<string>): FieldExpr => {
    if (visited.has(node.id)) {
      issues.push(`field cycle through ${node.id}; using a constant instead`);
      return { kind: 'constant', value: 0.5 };
    }
    if (node.kind === 'noise-texture')
      return noiseExpr(
        node.params.noiseType,
        node.params.patchSize,
        node.params.seed,
        node.params.contrast,
        node.params.offset,
      );
    if (node.kind === 'random-field') return { kind: 'random', seed: node.params.seed >>> 0 };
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
   * scale/bend distinguish an unconnected randomized channel from a wired
   * constant field, so they resolve to null rather than a neutral expression.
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
        noiseType: node.params.noiseType,
        patchSize: node.params.patchSize,
        cellJitter: node.params.cellJitter,
        transitionWidth: node.params.transitionWidth,
        directionIntensity: node.params.directionIntensity,
        directionRotationDegrees: node.params.directionRotationDegrees,
        strengthBaseline: node.params.strengthBaseline,
        strengthJitter: node.params.strengthJitter,
        strengthOffset: resolveOptionalFieldInput(node.id, 'offset'),
        seed: node.params.seed >>> 0,
      };
    }
    issues.push(`node ${node.id} (${node.kind}) cannot feed a vector input via ${port}`);
    return { kind: 'constant', r: 0.5, g: 0.5, b: 0 };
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

  const resolveColorOutput = (node: GraphNode, port: string, visited: Set<string>): ColorExpr => {
    if (visited.has(node.id)) {
      issues.push(`color cycle through ${node.id}; using white instead`);
      return { kind: 'constant', color: '#ffffff' };
    }
    const nextVisited = new Set(visited);
    nextVisited.add(node.id);
    if (node.kind === 'color-ramp') {
      return {
        kind: 'ramp',
        stops: structuredClone(node.params.stops),
        factor: resolveFieldInput(node.id, 'factor', { kind: 'constant', value: node.params.factor }),
      };
    }
    if (node.kind === 'color-adjust') {
      return {
        kind: 'adjust',
        color: resolveColorInput(node.id, 'color', node.params.color, nextVisited),
        hueDegrees: node.params.hueDegrees,
        saturation: node.params.saturation,
        intensity: resolveFieldInput(node.id, 'intensity', { kind: 'constant', value: node.params.intensity }),
        contrast: node.params.contrast,
        gamma: node.params.gamma,
        clampResult: node.params.clampResult,
      };
    }
    if (node.kind === 'color-mix') {
      return {
        kind: 'blend',
        mode: node.params.mode,
        a: resolveColorInput(node.id, 'a', node.params.a, nextVisited),
        b: resolveColorInput(node.id, 'b', node.params.b, nextVisited),
        factor: resolveFieldInput(node.id, 'factor', { kind: 'constant', value: node.params.factor }),
        clampFactor: node.params.clampFactor,
        clampResult: node.params.clampResult,
      };
    }
    issues.push(`node ${node.id} (${node.kind}) cannot feed a color input via ${port}`);
    return { kind: 'constant', color: '#ffffff' };
  };

  /** Color inputs accept recursive color programs; an unconnected input uses its inline swatch. */
  const resolveColorInput = (
    nodeId: string,
    port: string,
    fallback: string,
    visited: Set<string> = new Set(),
  ): ColorExpr => {
    const edge = edgesByTarget.get(`${nodeId}:${port}`);
    if (!edge) return { kind: 'constant', color: fallback };
    const source = nodesById.get(edge.from.node);
    if (!source) {
      issues.push(`edge ${edge.id} references missing node ${edge.from.node}`);
      return { kind: 'constant', color: fallback };
    }
    return resolveColorOutput(source, edge.from.port, visited);
  };

  /** The grass model port: one Blade Model node, or the default origami spec. */
  const resolveModel = (layerId: string): ModelSpec => {
    const edge = edgesByTarget.get(`${layerId}:model`);
    const source = edge ? nodesById.get(edge.from.node) : undefined;
    if (source?.kind === 'blade-model') {
      return {
        kind: 'origami',
        params: { ...structuredClone(source.params), segments: normalizeBladeSegments(source.params.segments) },
      };
    }
    if (edge) issues.push(`edge ${edge.id} into ${layerId}:model has an incompatible source`);
    else issues.push(`grass layer ${layerId} has no blade model connected; using the default origami blade`);
    return {
      kind: 'origami',
      params: defaultBladeModelParams(),
    };
  };

  /** The grass material port: one Blade Material node, or synthesized defaults. */
  const resolveMaterial = (layerId: string): CompiledBladeMaterial => {
    const edge = edgesByTarget.get(`${layerId}:material`);
    const source = edge ? nodesById.get(edge.from.node) : undefined;
    let params: BladeMaterialParams;
    let materialNodeId: string | null = null;
    if (source?.kind === 'blade-material') {
      // Stored documents predate newer optional params (e.g. the highlight
      // trio), so authored nodes overlay the defaults instead of replacing
      // them — a missing key must never reach the renderer as undefined.
      params = { ...defaultBladeMaterialParams(), ...structuredClone(source.params) };
      materialNodeId = source.id;
    } else {
      if (edge) issues.push(`edge ${edge.id} into ${layerId}:material has an incompatible source`);
      else issues.push(`grass layer ${layerId} has no material connected; using the default blade material`);
      params = defaultBladeMaterialParams();
    }
    return {
      kind: 'standard',
      ...params,
      rootColorExpr: materialNodeId
        ? resolveColorInput(materialNodeId, 'rootColor', params.rootColor)
        : { kind: 'constant', color: params.rootColor },
      tipColorExpr: materialNodeId
        ? resolveColorInput(materialNodeId, 'tipColor', params.tipColor)
        : { kind: 'constant', color: params.tipColor },
    };
  };

  /** The foliage model port: one Foliage Model node, or the default flower disc. */
  const resolveFoliageModel = (layerId: string): FoliageModelSpec => {
    const edge = edgesByTarget.get(`${layerId}:model`);
    const source = edge ? nodesById.get(edge.from.node) : undefined;
    if (source?.kind === 'foliage-model') {
      const entry = FOLIAGE_CATALOG[source.params.model] ?? FOLIAGE_CATALOG['flower-disc'];
      // The node stores the union of every model's geometry keys; the spec
      // carries only the selected entry's.
      const params: Record<string, number> = {};
      const stored = source.params as unknown as Record<string, number>;
      for (const key of Object.keys(entry.geometryDefaults))
        params[key] = typeof stored[key] === 'number' ? stored[key]! : entry.geometryDefaults[key]!;
      return { kind: 'catalog', model: entry.id, params };
    }
    if (edge) issues.push(`edge ${edge.id} into ${layerId}:model has an incompatible source`);
    else issues.push(`foliage layer ${layerId} has no model connected; using the default flower disc`);
    return { kind: 'catalog', model: 'flower-disc', params: { ...FOLIAGE_CATALOG['flower-disc'].geometryDefaults } };
  };

  /** The foliage map port: one UV Map node's region colors, completed against the model's regions. */
  const resolveUvMap = (layerId: string, entry: FoliageCatalogEntry): Record<string, string> => {
    const edge = edgesByTarget.get(`${layerId}:map`);
    const source = edge ? nodesById.get(edge.from.node) : undefined;
    if (edge && source?.kind !== 'uv-map')
      issues.push(`edge ${edge.id} into ${layerId}:map has no compatible UV map source (${source?.kind ?? 'missing'})`);
    else if (!edge) issues.push(`foliage layer ${layerId} has no UV map connected; using the model's default colors`);
    const stored = source?.kind === 'uv-map' ? source.params.colors : {};
    const colors: Record<string, string> = {};
    for (const region of entry.regions) colors[region.id] = stored[region.id] ?? region.defaultColor;
    return colors;
  };

  const layers: CompiledFoliageLayer[] = [];
  if (output && output.kind === 'output') {
    for (const input of output.params.inputs) {
      const edge = edgesByTarget.get(`${output.id}:${input.id}`);
      if (!edge) continue;
      const node = nodesById.get(edge.from.node);
      if (!node || (node.kind !== 'grass-layer' && node.kind !== 'foliage' && node.kind !== 'shrub')) {
        issues.push(`output input ${input.id} is fed by a non-layer node`);
        continue;
      }
      if (node.kind === 'shrub') {
        // Latest-only shrub pipeline: Shape(surface) → Clump(model) → Layer.
        // A broken chain is diagnosed and omitted; there is deliberately no
        // capsule or inline-param compatibility fallback.
        const clumpEdge = edgesByTarget.get(`${node.id}:clump`);
        const clumpSource = clumpEdge ? nodesById.get(clumpEdge.from.node) : undefined;
        if (!clumpEdge) {
          issues.push(`shrub layer ${node.id} has no Shrub Clump connected`);
          continue;
        }
        if (clumpEdge.from.port !== 'model-out' || clumpSource?.kind !== 'shrub-clump') {
          issues.push(`shrub layer ${node.id} clump input must be a Shrub Clump node`);
          continue;
        }
        const surfaceEdge = edgesByTarget.get(`${clumpSource.id}:surface`);
        const surfaceSource = surfaceEdge ? nodesById.get(surfaceEdge.from.node) : undefined;
        if (!surfaceEdge) {
          issues.push(`shrub clump ${clumpSource.id} has no Shrub Shape connected`);
          continue;
        }
        if (surfaceEdge.from.port !== 'surface-out' || surfaceSource?.kind !== 'shrub-shape') {
          issues.push(`shrub clump ${clumpSource.id} surface input must be a Shrub Shape node`);
          continue;
        }

        // The band gradient paints the discrete brightness bands. Like the
        // Output shade port, only ramp stops (or a flat color synthesized
        // into a two-stop ramp) are meaningful sources.
        let gradientStops: ColorStop[] | null = null;
        if (edgesByTarget.has(`${clumpSource.id}:gradient`)) {
          const gradientExpr = resolveColorInput(clumpSource.id, 'gradient', '#ffffff');
          if (gradientExpr.kind === 'ramp') {
            gradientStops = structuredClone(gradientExpr.stops);
          } else if (gradientExpr.kind === 'constant') {
            gradientStops = [
              { t: 0, color: clumpSource.params.darkColor },
              { t: 1, color: gradientExpr.color },
            ];
          } else {
            issues.push('shrub band gradient must be a color ramp or flat color; using the clump colors instead');
          }
        }
        layers.push({
          id: node.id,
          kind: 'shrub',
          enabled: node.enabled,
          placement: structuredClone(node.params),
          surface: structuredClone(surfaceSource.params),
          clump: structuredClone(clumpSource.params),
          fields: {
            density: resolveFieldInput(node.id, 'density', { kind: 'constant', value: 1 }),
            height: resolveFieldInput(node.id, 'height', { kind: 'constant', value: 1 }),
            cardAlpha: resolveOptionalFieldInput(clumpSource.id, 'cardAlpha'),
            cardTint: resolveOptionalFieldInput(clumpSource.id, 'cardTint'),
            leafAlpha: resolveOptionalFieldInput(clumpSource.id, 'leafAlpha'),
          },
          gradientStops,
          densityWired: edgesByTarget.has(`${node.id}:density`),
        });
      } else if (node.kind === 'grass-layer') {
        layers.push({
          id: node.id,
          kind: 'blades',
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
            // angle (RG) with no map-added lean (B = 0).
            tiltDirection: resolveVectorInput(node.id, 'tilt', constantTiltDirection(node.params.directionDegrees)),
            // Black is rigid and white preserves the existing tilt/bend
            // amplitudes. The renderer clamps connected programs to [0, 1].
            windInfluence: resolveFieldInput(node.id, 'windInfluence', {
              kind: 'constant',
              value: node.params.windInfluence,
            }),
            scale: resolveOptionalFieldInput(node.id, 'scale'),
            bend: resolveOptionalFieldInput(node.id, 'bend'),
          },
        });
      } else {
        const model = resolveFoliageModel(node.id);
        layers.push({
          id: node.id,
          kind: 'foliage',
          enabled: node.enabled,
          params: structuredClone(node.params),
          model,
          uvMap: resolveUvMap(node.id, FOLIAGE_CATALOG[model.model]),
          fields: { height: resolveFieldInput(node.id, 'height', { kind: 'constant', value: 1 }) },
          rootColorExpr: edgesByTarget.has(`${node.id}:rootColor`)
            ? resolveColorInput(node.id, 'rootColor', '#ffffff')
            : null,
        });
      }
    }
  }

  const globals = structuredClone(doc.globals);
  const groundColorExpr: ColorExpr | null =
    output && edgesByTarget.has(`${output.id}:ground`)
      ? resolveColorInput(output.id, 'ground', '#2f542b')
      : null;
  // The shade port authors the illustration tint ramp. Its factor is the
  // shader-computed shade gradient, so only ramp stops (or a flat color,
  // synthesized into a two-stop ramp) are meaningful sources.
  let shadeRampStops: ColorStop[] | null = null;
  if (output && edgesByTarget.has(`${output.id}:shade`)) {
    const shadeExpr = resolveColorInput(output.id, 'shade', '#ffffff');
    if (shadeExpr.kind === 'ramp') {
      shadeRampStops = structuredClone(shadeExpr.stops);
      const shadeEdge = edgesByTarget.get(`${output.id}:shade`)!;
      if (edgesByTarget.has(`${shadeEdge.from.node}:factor`)) {
        issues.push(
          'shade ramp factor is driven by the shade gradient; its wired factor input is ignored',
        );
      }
    } else if (shadeExpr.kind === 'constant') {
      shadeRampStops = [
        { t: 0, color: shadeExpr.color },
        { t: 1, color: '#ffffff' },
      ];
    } else {
      issues.push('shade input must be a color ramp or flat color; using the shade color instead');
    }
  }
  const shadeNoiseExpr: FieldExpr | null =
    output && edgesByTarget.has(`${output.id}:shadeNoise`)
      ? resolveFieldInput(output.id, 'shadeNoise', { kind: 'constant', value: 0.5 })
      : null;
  const groundDisplacement =
    output && edgesByTarget.has(`${output.id}:displacement`) && output.params.displacementMaxHeight > 0
      ? {
          field: resolveFieldInput(output.id, 'displacement', { kind: 'constant', value: 0 }),
          maxHeight: Math.max(0, output.params.displacementMaxHeight),
          applyToPhysics: output.params.applyDisplacementToPhysics,
        }
      : null;
  const hasEnabledModel = (model: FoliageModelId): boolean =>
    layers.some((layer) => layer.kind === 'foliage' && layer.enabled && layer.model.model === model);

  return {
    compiled: {
      seed: globals.seed,
      fieldSize: globals.fieldSize,
      stages: {
        ...globals.stages,
        // The foliage stage flags are derived from the graph itself so the
        // shader-variant key (and its e2e assertions) track connected layers;
        // flower/leaf flags follow each foliage layer's resolved model.
        bladeCover: layers.some((layer) => layer.kind === 'blades' && layer.enabled),
        flowerCover: hasEnabledModel('flower-disc'),
        leafCover: hasEnabledModel('broadleaf'),
        shrubCover: layers.some((layer) => layer.kind === 'shrub' && layer.enabled),
      },
      slots: globals.slots,
      bombing: globals.bombing,
      fbm: globals.fbm,
      warp: globals.warp,
      groundColorExpr,
      shadeRampStops,
      shadeNoiseExpr,
      groundShading: output?.params.groundShading ?? 'pbr',
      illustration: {
        ...defaultIllustrationGroundSettings(),
        ...(output?.params.illustrationShadeColor !== undefined
          ? { shadeColor: output.params.illustrationShadeColor }
          : {}),
        ...(output?.params.illustrationBandOffset !== undefined
          ? { bandOffset: output.params.illustrationBandOffset }
          : {}),
        ...(output?.params.illustrationBandSoftness !== undefined
          ? { bandSoftness: output.params.illustrationBandSoftness }
          : {}),
        ...(output?.params.illustrationJagScale !== undefined
          ? { jagScale: output.params.illustrationJagScale }
          : {}),
        ...(output?.params.illustrationJagStrength !== undefined
          ? { jagStrength: output.params.illustrationJagStrength }
          : {}),
        ...(output?.params.illustrationGradientRange !== undefined
          ? { gradientRange: output.params.illustrationGradientRange }
          : {}),
        ...(output?.params.illustrationContourFocus !== undefined
          ? { contourFocus: output.params.illustrationContourFocus }
          : {}),
        ...(output?.params.illustrationContourWidth !== undefined
          ? { contourWidth: output.params.illustrationContourWidth }
          : {}),
        ...(output?.params.illustrationCrestStrength !== undefined
          ? { crestStrength: output.params.illustrationCrestStrength }
          : {}),
      },
      groundDisplacement,
      blend: globals.blend,
      detail: globals.detail,
      pbr: globals.pbr,
      cover: globals.cover,
      wind: structuredClone(environment.wind),
      interaction: structuredClone(environment.interaction),
      lighting: structuredClone(environment.lighting),
      postProcessing: structuredClone(environment.postProcessing),
      layers,
    },
    issues,
  };
}

// The unconnected-tilt fallback: a uniform RGB map facing the inline angle
// (RG = direction encoded as channel*2-1) with no map-added lean (B=0).
function constantTiltDirection(directionDegrees: number): VectorExpr {
  const radians = (directionDegrees * Math.PI) / 180;
  return { kind: 'constant', r: Math.sin(radians) * 0.5 + 0.5, g: Math.cos(radians) * 0.5 + 0.5, b: 0 };
}
