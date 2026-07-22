import type {
  BladeMaterialParams,
  ColorStop,
  FieldMathOp,
  FlowerPlacementParams,
  GrassPlacementParams,
  InteractionSettings,
  LeafPlacementParams,
  OrigamiBladeParams,
  TerrainLabConfigV26,
  TerrainStageKey,
  WindSettings,
} from '../../generator/config.js';

// The graph document is the author's file: plain serializable data with
// stable ids, owned by the graph store. Snapline objects are session-only
// views of it and are never persisted.

export type PortType = 'layer' | 'field' | 'color' | 'model' | 'material';

export type LayerNodeKind = 'grass-layer' | 'flower-layer' | 'leaf-layer';
export type NodeKind =
  | LayerNodeKind
  | 'output'
  | 'noise-texture'
  | 'ground-texture'
  | 'math'
  | 'random-field'
  | 'clump-field'
  | 'blade-model'
  | 'blade-material'
  | 'color-ramp';

export interface OutputInput {
  id: string;
}

export interface OutputNodeParams {
  inputs: OutputInput[];
}

export interface NoiseNodeParams {
  noiseType: TerrainLabConfigV26['blades']['tintNoiseType'];
  patchSize: number;
  seed: number;
}

// Math node operands fall back to these inline constants when unconnected —
// the same widget-or-wire pattern every field-capable input follows. t is the
// mix weight, used only by the 'mix' op.
export interface MathNodeParams {
  op: FieldMathOp;
  a: number;
  b: number;
  t: number;
}

export interface RandomFieldNodeParams {
  seed: number;
}

/** The cellular Voronoi clump field, exposed with angle + strength outputs. */
export interface ClumpFieldNodeParams {
  patchSize: number;
  cellJitter: number;
  transitionWidth: number;
  seed: number;
}

// The ramp degenerates to a flat color (the gradient sampled at the inline
// factor) when its factor port is unconnected.
export interface ColorRampNodeParams {
  stops: ColorStop[];
  factor: number;
}

export type GroundNodeParams = TerrainLabConfigV26['ground'] & { seed: number };

interface GraphNodeBase {
  id: string;
  x: number;
  y: number;
  label: string;
}

export type GraphNode =
  | (GraphNodeBase & { kind: 'output'; params: OutputNodeParams })
  | (GraphNodeBase & { kind: 'grass-layer'; enabled: boolean; params: GrassPlacementParams })
  | (GraphNodeBase & { kind: 'flower-layer'; enabled: boolean; params: FlowerPlacementParams })
  | (GraphNodeBase & { kind: 'leaf-layer'; enabled: boolean; params: LeafPlacementParams })
  | (GraphNodeBase & { kind: 'noise-texture'; params: NoiseNodeParams })
  | (GraphNodeBase & { kind: 'ground-texture'; params: GroundNodeParams })
  | (GraphNodeBase & { kind: 'math'; params: MathNodeParams })
  | (GraphNodeBase & { kind: 'random-field'; params: RandomFieldNodeParams })
  | (GraphNodeBase & { kind: 'clump-field'; params: ClumpFieldNodeParams })
  | (GraphNodeBase & { kind: 'blade-model'; params: OrigamiBladeParams })
  | (GraphNodeBase & { kind: 'blade-material'; params: BladeMaterialParams })
  | (GraphNodeBase & { kind: 'color-ramp'; params: ColorRampNodeParams });

export interface GraphEdge {
  id: string;
  from: { node: string; port: string };
  to: { node: string; port: string };
}

// Non-graph configuration carried along with the document: the terrain
// material pipeline, plus the wind/interaction/lighting globals that stay
// plain config (not nodes) in Phase 2. The three foliage stage flags are
// derived from the graph at compile time and ignored here.
export interface GraphGlobals {
  /** Terrain bombing + wind phase; every other seed lives on its node. */
  seed: number;
  /**
   * Side length of the square all foliage layers scatter over. Deliberately
   * NOT a node param: in the future palette-of-brushes spec an output node is
   * a paintable preset and the field extent belongs to the canvas.
   */
  fieldSize: number;
  stages: Record<TerrainStageKey, boolean>;
  slots: TerrainLabConfigV26['slots'];
  bombing: TerrainLabConfigV26['bombing'];
  fbm: TerrainLabConfigV26['fbm'];
  warp: TerrainLabConfigV26['warp'];
  blend: TerrainLabConfigV26['blend'];
  detail: TerrainLabConfigV26['detail'];
  pbr: TerrainLabConfigV26['pbr'];
  cover: TerrainLabConfigV26['cover'];
  wind: WindSettings;
  interaction: InteractionSettings;
  lighting: TerrainLabConfigV26['lighting'];
}

export const GRAPH_DOC_VERSION = 4;

export interface MeadowGraphDoc {
  version: typeof GRAPH_DOC_VERSION;
  nextId: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  globals: GraphGlobals;
}

// Port catalog per node kind. Names are unique within a node (snapline keys
// connectors by name); output-node input names come from OutputInput ids and
// are monotonic, never reused.
export interface PortSpec {
  name: string;
  type: PortType;
  direction: 'in' | 'out';
  label: string;
}

export const LAYER_OUTPUT_PORT: PortSpec = { name: 'layer-out', type: 'layer', direction: 'out', label: 'Layer' };

export const LAYER_INPUT_PORTS: Record<LayerNodeKind, readonly PortSpec[]> = {
  'grass-layer': [
    { name: 'model', type: 'model', direction: 'in', label: 'Blade model' },
    { name: 'material', type: 'material', direction: 'in', label: 'Material' },
    { name: 'height', type: 'field', direction: 'in', label: 'Height' },
    { name: 'density', type: 'field', direction: 'in', label: 'Density' },
    { name: 'direction', type: 'field', direction: 'in', label: 'Direction' },
    { name: 'tilt', type: 'field', direction: 'in', label: 'Tilt' },
    { name: 'scale', type: 'field', direction: 'in', label: 'Scale' },
    { name: 'bend', type: 'field', direction: 'in', label: 'Bend' },
  ],
  'flower-layer': [{ name: 'growth', type: 'field', direction: 'in', label: 'Growth field' }],
  'leaf-layer': [
    { name: 'growth', type: 'field', direction: 'in', label: 'Growth field' },
    { name: 'groundColor', type: 'color', direction: 'in', label: 'Ground color' },
  ],
};

export const NOISE_OUTPUT_PORT: PortSpec = { name: 'field-out', type: 'field', direction: 'out', label: 'Field' };
export const CLUMP_OUTPUT_PORTS: readonly PortSpec[] = [
  { name: 'angle-out', type: 'field', direction: 'out', label: 'Angle' },
  { name: 'strength-out', type: 'field', direction: 'out', label: 'Strength' },
];
export const MATH_INPUT_PORTS: readonly PortSpec[] = [
  { name: 'a', type: 'field', direction: 'in', label: 'A' },
  { name: 'b', type: 'field', direction: 'in', label: 'B' },
];
export const GROUND_OUTPUT_PORTS: readonly PortSpec[] = [
  { name: 'color-out', type: 'color', direction: 'out', label: 'Color' },
  { name: 'patches-out', type: 'field', direction: 'out', label: 'Patches' },
];
export const MODEL_OUTPUT_PORT: PortSpec = { name: 'model-out', type: 'model', direction: 'out', label: 'Model' };
export const MATERIAL_OUTPUT_PORT: PortSpec = { name: 'material-out', type: 'material', direction: 'out', label: 'Material' };
export const RAMP_OUTPUT_PORT: PortSpec = { name: 'color-out', type: 'color', direction: 'out', label: 'Color' };
export const RAMP_FACTOR_PORT: PortSpec = { name: 'factor', type: 'field', direction: 'in', label: 'Factor' };
export const MATERIAL_INPUT_PORTS: readonly PortSpec[] = [
  { name: 'rootColor', type: 'color', direction: 'in', label: 'Root color' },
  { name: 'tipColor', type: 'color', direction: 'in', label: 'Tip color' },
  { name: 'tint', type: 'field', direction: 'in', label: 'Tint field' },
  { name: 'groundColor', type: 'color', direction: 'in', label: 'Ground color' },
];
