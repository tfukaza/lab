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

  const layerColumn = [
    { x: 300, y: 40 },
    { x: 300, y: 330 },
    { x: 300, y: 560 },
    { x: 570, y: 40 },
    { x: 570, y: 270 },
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
      // The grass layer's model and material live in their own nodes.
      const modelId = `${layer.id}-model`;
      const materialId = `${layer.id}-mat`;
      const { kind: _kind, rootColorExpr, tipColorExpr, tint, groundColor, ...materialParams } = layer.material;
      nodes.push(
        { id: modelId, kind: 'blade-model', x: 30, y: 290, label: 'Blade model', params: layer.models[0]!.params },
        { id: materialId, kind: 'blade-material', x: 30, y: 520, label: 'Blade material', params: materialParams },
      );
      edges.push(
        { id: edgeId(), from: { node: modelId, port: 'model-out' }, to: { node: layer.id, port: 'model' } },
        { id: edgeId(), from: { node: materialId, port: 'material-out' }, to: { node: layer.id, port: 'material' } },
      );
      if (layer.fields.height.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'height' } });
      if (layer.fields.density.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'density' } });
      if (groundColor)
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'color-out' }, to: { node: materialId, port: 'groundColor' } });
      void rootColorExpr;
      void tipColorExpr;
      void tint;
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
    x: 570,
    y: 500,
    label: 'Output',
    params: { inputs },
  });

  return {
    version: 3,
    nextId: nextId + inputs.length,
    nodes,
    edges,
    globals: {
      seed: compiled.seed,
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
