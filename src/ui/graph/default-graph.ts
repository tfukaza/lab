import { createDefaultCompiledMeadow } from '../../generator/config.js';
import type { GraphEdge, GraphNode, MeadowGraphDoc } from './types.js';

const LAYER_KIND_FOR_ENGINE = { blades: 'grass-layer', flowers: 'flower-layer', leaves: 'leaf-layer' } as const;

function layerLabel(id: string): string {
  return id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * The out-of-the-box graph reproduces today's meadow: a ground-texture node
 * drives growth (patches) and ground color; the grass layer is decomposed
 * into its Blade Model (geometry) and Blade Material (appearance) nodes; the
 * output node combines the five layers. Compiling this graph must equal
 * createDefaultCompiledMeadow().
 */
export function createDefaultGraph(): MeadowGraphDoc {
  const compiled = createDefaultCompiledMeadow();
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  let nextId = 1;
  const edgeId = (): string => `e${nextId++}`;

  // Three columns, positions assuming collapsed param sections; the canvas
  // pans and zooms for anything wider.
  nodes.push({
    id: 'ground',
    kind: 'ground-texture',
    x: 30,
    y: 40,
    label: 'Ground texture',
    params: { ...compiled.ground },
  });

  // The grass node (eight ports + sections) owns its column so expanding a
  // section never runs under a neighbor; the compact layers stack right.
  const layerColumn = [
    { x: 300, y: 40 }, // grass
    { x: 570, y: 40 }, // leaf
    { x: 840, y: 40 }, // flower-white
    { x: 570, y: 620 }, // flower-yellow
    { x: 570, y: 330 }, // flower-blue
  ];
  compiled.layers.forEach((layer, index) => {
    const position = layerColumn[index] ?? { x: 570 + 270 * Math.floor(index / 3), y: 40 + 230 * (index % 3) };
    nodes.push({
      id: layer.id,
      kind: LAYER_KIND_FOR_ENGINE[layer.kind],
      x: position.x,
      y: position.y,
      label: layerLabel(layer.id),
      enabled: layer.enabled,
      params: layer.params,
    } as GraphNode);
    if (layer.kind === 'blades') {
      // The grass layer's model and material live in their own nodes, and all
      // spatial structure is visible: the clump field, the color-variation
      // noise, and the root/tip gradients are explicit nodes, never hidden.
      const modelId = `${layer.id}-model`;
      const materialId = `${layer.id}-mat`;
      const { kind: _kind, rootColorExpr, tipColorExpr, groundColor, ...materialParams } = layer.material;
      nodes.push(
        { id: modelId, kind: 'blade-model', x: 30, y: 290, label: 'Blade model', params: layer.models[0]!.params },
        { id: materialId, kind: 'blade-material', x: 30, y: 520, label: 'Blade material', params: materialParams },
      );
      edges.push(
        { id: edgeId(), from: { node: modelId, port: 'model-out' }, to: { node: layer.id, port: 'model' } },
        { id: edgeId(), from: { node: materialId, port: 'material-out' }, to: { node: layer.id, port: 'material' } },
      );
      if (layer.fields.direction.kind === 'clump') {
        const clumpId = `${layer.id}-clump`;
        const { patchSize, cellJitter, transitionWidth, seed } = layer.fields.direction;
        nodes.push({
          id: clumpId,
          kind: 'clump-field',
          x: 30,
          y: 760,
          label: 'Clump',
          params: { patchSize, cellJitter, transitionWidth, seed },
        });
        edges.push(
          { id: edgeId(), from: { node: clumpId, port: 'angle-out' }, to: { node: layer.id, port: 'direction' } },
          { id: edgeId(), from: { node: clumpId, port: 'strength-out' }, to: { node: layer.id, port: 'tilt' } },
        );
      }
      // Color variation, Substance-style: one noise texture drives the root
      // and tip gradients, which feed the material color ports.
      if (rootColorExpr.kind === 'ramp' && rootColorExpr.factor.kind === 'noise' && tipColorExpr.kind === 'ramp') {
        const tintId = `${layer.id}-tint`;
        const factor = rootColorExpr.factor;
        nodes.push(
          {
            id: tintId,
            kind: 'noise-texture',
            x: 30,
            y: 1000,
            label: 'Tint noise',
            params: { noiseType: factor.type, patchSize: factor.patchSize, seed: factor.seed },
          },
          {
            id: `${layer.id}-root-ramp`,
            kind: 'color-ramp',
            x: 30,
            y: 1240,
            label: 'Root gradient',
            params: { stops: structuredClone(rootColorExpr.stops), factor: 0.5 },
          },
          {
            id: `${layer.id}-tip-ramp`,
            kind: 'color-ramp',
            x: 30,
            y: 1480,
            label: 'Tip gradient',
            params: { stops: structuredClone(tipColorExpr.stops), factor: 0.5 },
          },
        );
        edges.push(
          { id: edgeId(), from: { node: tintId, port: 'field-out' }, to: { node: `${layer.id}-root-ramp`, port: 'factor' } },
          { id: edgeId(), from: { node: tintId, port: 'field-out' }, to: { node: `${layer.id}-tip-ramp`, port: 'factor' } },
          { id: edgeId(), from: { node: `${layer.id}-root-ramp`, port: 'color-out' }, to: { node: materialId, port: 'rootColor' } },
          { id: edgeId(), from: { node: `${layer.id}-tip-ramp`, port: 'color-out' }, to: { node: materialId, port: 'tipColor' } },
        );
      }
      if (layer.fields.height.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'height' } });
      if (layer.fields.density.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'density' } });
      if (groundColor)
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'color-out' }, to: { node: materialId, port: 'groundColor' } });
      void rootColorExpr;
      void tipColorExpr;
    } else {
      if (layer.fields.growth.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'growth' } });
      if (layer.kind === 'leaves' && layer.groundColor)
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'color-out' }, to: { node: layer.id, port: 'groundColor' } });
    }
  });

  const inputs = compiled.layers.map((layer, index) => ({ id: `in-${index + 1}` }));
  compiled.layers.forEach((layer, index) => {
    edges.push({
      id: edgeId(),
      from: { node: layer.id, port: 'layer-out' },
      to: { node: 'output', port: inputs[index]!.id },
    });
  });
  // One spare unconnected input so another layer can be plugged in directly.
  inputs.push({ id: `in-${compiled.layers.length + 1}` });
  nodes.push({
    id: 'output',
    kind: 'output',
    x: 840,
    y: 330,
    label: 'Output',
    params: { inputs },
  });

  return {
    version: 5,
    nextId: nextId + inputs.length,
    nodes,
    edges,
    globals: {
      seed: compiled.seed,
      fieldSize: compiled.fieldSize,
      stages: compiled.stages,
      slots: compiled.slots,
      bombing: compiled.bombing,
      fbm: compiled.fbm,
      warp: compiled.warp,
      blend: compiled.blend,
      detail: compiled.detail,
      pbr: compiled.pbr,
      cover: compiled.cover,
      wind: compiled.wind,
      interaction: compiled.interaction,
      lighting: compiled.lighting,
    },
  };
}
