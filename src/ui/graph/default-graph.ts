import { createDefaultTerrainLayersConfig } from '../../generator/config.js';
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
 * drives growth (patches) and ground color for one grass layer, one leaf
 * layer, and the three per-color flower layers, all combined by the output
 * node. Compiling this graph must equal createDefaultTerrainLayersConfig().
 */
export function createDefaultGraph(): MeadowGraphDoc {
  const compiled = createDefaultTerrainLayersConfig();
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  let nextId = 1;
  const edgeId = (): string => `e${nextId++}`;

  // Positions assume collapsed param sections; the canvas pans and zooms for
  // anything wider. Layer order below is grass, leaf, then the flower colors.
  nodes.push({
    id: 'ground',
    kind: 'ground-texture',
    x: 30,
    y: 40,
    label: 'Ground texture',
    params: { ...compiled.ground, seed: compiled.seed },
  });

  const layerColumn = [
    { x: 300, y: 40 },
    { x: 300, y: 330 },
    { x: 30, y: 290 },
    { x: 30, y: 520 },
    { x: 300, y: 560 },
  ];
  compiled.layers.forEach((layer, index) => {
    const position = layerColumn[index] ?? { x: 380 + 320 * Math.floor(index / 3), y: 40 + 200 * (index % 3) };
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
      if (layer.bindings.height.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'height' } });
      if (layer.bindings.density.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'density' } });
      if (layer.bindings.groundColor)
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'color-out' }, to: { node: layer.id, port: 'groundColor' } });
    } else {
      if (layer.bindings.growth.kind === 'ground')
        edges.push({ id: edgeId(), from: { node: 'ground', port: 'patches-out' }, to: { node: layer.id, port: 'growth' } });
      if (layer.kind === 'leaves' && layer.bindings.groundColor)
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
    y: 40,
    label: 'Output',
    params: { inputs },
  });

  return {
    version: 2,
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
