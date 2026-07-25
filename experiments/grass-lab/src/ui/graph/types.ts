import type {
  BladeMaterialParams,
  BladeNoiseType,
  ColorBlendMode,
  ColorStop,
  DetailSettings,
  FieldMathOp,
  FbmSettings,
  FoliagePlacementParams,
  GrassPlacementParams,
  GroundCoverSettings,
  GroundShadingMode,
  ShrubClumpParams,
  ShrubPlacementParams,
  ShrubShapeParams,
  OrigamiBladeParams,
  PbrSettings,
  SurfaceBlendSettings,
  TerrainSurfaceSlot,
  TerrainStageKey,
  TextureBombingSettings,
  WarpSettings,
} from '../../generator/config.js';
import type { FoliageModelId } from '../../generator/foliage-catalog.js';

// The graph document is the author's file: plain serializable data with
// stable ids, owned by the graph store. Snapline objects are session-only
// views of it and are never persisted.

export type PortType = 'layer' | 'field' | 'color' | 'model' | 'material' | 'vector' | 'surface';

export type LayerNodeKind = 'grass-layer' | 'foliage' | 'shrub';
export type NodeKind =
  | LayerNodeKind
  | 'output'
  | 'noise-texture'
  | 'math'
  | 'random-field'
  | 'clump-field'
  | 'blade-model'
  | 'blade-material'
  | 'foliage-model'
  | 'shrub-shape'
  | 'shrub-clump'
  | 'uv-map'
  | 'color-ramp'
  | 'color-adjust'
  | 'color-mix'
  | 'group';

/** Stable UI names for node kinds; persisted labels remain document metadata. */
export const NODE_KIND_LABELS: Readonly<Record<NodeKind, string>> = {
  output: 'Output',
  'grass-layer': 'Grass',
  foliage: 'Foliage',
  shrub: 'Shrub',
  'noise-texture': 'Noise',
  math: 'Math',
  'random-field': 'Random field',
  'clump-field': 'Vector map',
  'blade-model': 'Blade model',
  'blade-material': 'Blade material',
  'foliage-model': 'Foliage model',
  'shrub-shape': 'Shrub shape',
  'shrub-clump': 'Shrub clump',
  'uv-map': 'UV map',
  'color-ramp': 'Color ramp',
  'color-adjust': 'Color adjust',
  'color-mix': 'Mix color',
  group: 'Group',
};

export interface OutputInput {
  id: string;
}

export interface OutputNodeParams {
  inputs: OutputInput[];
  /** White in the connected field reaches this many world units above y=0. */
  displacementMaxHeight: number;
  /** When true, the visual height field also replaces the flat physics ground. */
  applyDisplacementToPhysics: boolean;
  /**
   * Optional so pre-existing documents stay valid without a version bump; the
   * compiler defaults a missing value to 'pbr'.
   */
  groundShading?: GroundShadingMode;
  // Illustration-shading knobs, same optional-with-compiler-default contract.
  illustrationShadeColor?: string;
  illustrationBandOffset?: number;
  illustrationBandSoftness?: number;
  illustrationJagScale?: number;
  illustrationJagStrength?: number;
  illustrationGradientRange?: number;
  illustrationContourFocus?: number;
  illustrationContourWidth?: number;
  illustrationCrestStrength?: number;
}

export interface NoiseNodeParams {
  noiseType: BladeNoiseType;
  patchSize: number;
  seed: number;
  contrast: number;
  offset: number;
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

/** An RGB vector map generator, exposed with direction + strength outputs. */
export interface VectorMapNodeParams {
  noiseType: BladeNoiseType;
  patchSize: number;
  cellJitter: number;
  transitionWidth: number;
  directionIntensity: number;
  directionRotationDegrees: number;
  strengthBaseline: number;
  strengthJitter: number;
  seed: number;
}

// The ramp degenerates to a flat color (the gradient sampled at the inline
// factor) when its factor port is unconnected.
export interface ColorRampNodeParams {
  stops: ColorStop[];
  factor: number;
}

export interface ColorAdjustNodeParams {
  color: string;
  hueDegrees: number;
  saturation: number;
  intensity: number;
  contrast: number;
  gamma: number;
  clampResult: boolean;
}

export interface ColorMixNodeParams {
  mode: ColorBlendMode;
  a: string;
  b: string;
  factor: number;
  clampFactor: boolean;
  clampResult: boolean;
}

/**
 * The Foliage Model node stores the UNION of every catalog model's geometry
 * keys, so switching the select never loses authored values; the compiler
 * picks only the selected entry's keys.
 */
export interface FoliageModelNodeParams {
  model: FoliageModelId;
  // flower-disc:
  radius: number;
  coneDepth: number;
  centerRadius: number;
  centerLift: number;
  petalNormalStrength: number;
  centerNormalStrength: number;
  // broadleaf:
  length: number;
  width: number;
  rise: number;
  seamStrength: number;
  curveStrength: number;
}

/**
 * Region colors keyed by catalog region id, stored as the union across all
 * models (like the model node's geometry union) so re-targeting the map at a
 * different model keeps whatever was authored.
 */
export interface UvMapNodeParams {
  colors: Record<string, string>;
}

interface GraphNodeBase {
  id: string;
  x: number;
  y: number;
  label: string;
}

/**
 * Organizational-only "group" box (Unreal-Blueprint style). Portless, so it
 * never compiles; membership is live geometric containment in the editor, so
 * only the box's position (x/y) and size persist.
 */
export interface GroupNodeParams {
  width: number;
  height: number;
}

export type GraphNode =
  | (GraphNodeBase & { kind: 'output'; params: OutputNodeParams })
  | (GraphNodeBase & { kind: 'grass-layer'; enabled: boolean; params: GrassPlacementParams })
  | (GraphNodeBase & { kind: 'foliage'; enabled: boolean; params: FoliagePlacementParams })
  | (GraphNodeBase & { kind: 'shrub'; enabled: boolean; params: ShrubPlacementParams })
  | (GraphNodeBase & { kind: 'noise-texture'; params: NoiseNodeParams })
  | (GraphNodeBase & { kind: 'math'; params: MathNodeParams })
  | (GraphNodeBase & { kind: 'random-field'; params: RandomFieldNodeParams })
  | (GraphNodeBase & { kind: 'clump-field'; params: VectorMapNodeParams })
  | (GraphNodeBase & { kind: 'blade-model'; params: OrigamiBladeParams })
  | (GraphNodeBase & { kind: 'blade-material'; params: BladeMaterialParams })
  | (GraphNodeBase & { kind: 'shrub-shape'; params: ShrubShapeParams })
  | (GraphNodeBase & { kind: 'shrub-clump'; params: ShrubClumpParams })
  | (GraphNodeBase & { kind: 'foliage-model'; params: FoliageModelNodeParams })
  | (GraphNodeBase & { kind: 'uv-map'; params: UvMapNodeParams })
  | (GraphNodeBase & { kind: 'color-ramp'; params: ColorRampNodeParams })
  | (GraphNodeBase & { kind: 'color-adjust'; params: ColorAdjustNodeParams })
  | (GraphNodeBase & { kind: 'color-mix'; params: ColorMixNodeParams })
  | (GraphNodeBase & { kind: 'group'; params: GroupNodeParams });

export interface GraphEdge {
  id: string;
  from: { node: string; port: string };
  to: { node: string; port: string };
}

// Node-owned scene configuration. Conditions under which the authored graph
// is viewed (lighting, wind, interaction, and sound) live in the independent
// environment document.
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
  slots: [TerrainSurfaceSlot, TerrainSurfaceSlot, TerrainSurfaceSlot, TerrainSurfaceSlot];
  bombing: TextureBombingSettings;
  fbm: FbmSettings;
  warp: WarpSettings;
  blend: SurfaceBlendSettings;
  detail: DetailSettings;
  pbr: PbrSettings;
  cover: GroundCoverSettings;
}

export const GRAPH_DOC_VERSION = 38;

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
    { name: 'bend', type: 'field', direction: 'in', label: 'Bend modifier' },
    { name: 'material', type: 'material', direction: 'in', label: 'Material' },
    { name: 'height', type: 'field', direction: 'in', label: 'Height' },
    { name: 'density', type: 'field', direction: 'in', label: 'Density' },
    { name: 'tilt', type: 'vector', direction: 'in', label: 'Tilt' },
    { name: 'windInfluence', type: 'field', direction: 'in', label: 'Wind influence' },
    { name: 'scale', type: 'field', direction: 'in', label: 'Scale' },
  ],
  foliage: [
    { name: 'model', type: 'model', direction: 'in', label: 'Model' },
    { name: 'map', type: 'material', direction: 'in', label: 'UV map' },
    { name: 'height', type: 'field', direction: 'in', label: 'Height' },
    { name: 'rootColor', type: 'color', direction: 'in', label: 'Root color' },
  ],
  shrub: [
    { name: 'density', type: 'field', direction: 'in', label: 'Density' },
    { name: 'height', type: 'field', direction: 'in', label: 'Height' },
    { name: 'clump', type: 'model', direction: 'in', label: 'Clump' },
  ],
};

export const SHRUB_SHAPE_OUTPUT_PORT: PortSpec = {
  name: 'surface-out',
  type: 'surface',
  direction: 'out',
  label: 'Surface',
};

/** The Clump node owns every surface-population and appearance input. */
export const SHRUB_CLUMP_INPUT_PORTS: readonly PortSpec[] = [
  { name: 'surface', type: 'surface', direction: 'in', label: 'Surface' },
  { name: 'cardAlpha', type: 'field', direction: 'in', label: 'Card mask' },
  { name: 'cardTint', type: 'field', direction: 'in', label: 'Card tint' },
  { name: 'gradient', type: 'color', direction: 'in', label: 'Band gradient' },
  { name: 'leafAlpha', type: 'field', direction: 'in', label: 'Leaf mask' },
];

export const NOISE_OUTPUT_PORT: PortSpec = { name: 'field-out', type: 'field', direction: 'out', label: 'Field' };
export const VECTOR_MAP_OUTPUT_PORTS: readonly PortSpec[] = [
  { name: 'tilt-out', type: 'vector', direction: 'out', label: 'Tilt' },
];
export const VECTOR_MAP_OFFSET_PORT: PortSpec = {
  name: 'offset',
  type: 'field',
  direction: 'in',
  label: 'Offset map',
};
export const MATH_INPUT_PORTS: readonly PortSpec[] = [
  { name: 'a', type: 'field', direction: 'in', label: 'A' },
  { name: 'b', type: 'field', direction: 'in', label: 'B' },
];
export const MODEL_OUTPUT_PORT: PortSpec = { name: 'model-out', type: 'model', direction: 'out', label: 'Model' };
export const MATERIAL_OUTPUT_PORT: PortSpec = { name: 'material-out', type: 'material', direction: 'out', label: 'Material' };
export const UV_MAP_OUTPUT_PORT: PortSpec = { name: 'map-out', type: 'material', direction: 'out', label: 'UV map' };
export const RAMP_OUTPUT_PORT: PortSpec = { name: 'color-out', type: 'color', direction: 'out', label: 'Color' };
export const RAMP_FACTOR_PORT: PortSpec = { name: 'factor', type: 'field', direction: 'in', label: 'Factor' };
export const COLOR_OUTPUT_PORT: PortSpec = { name: 'color-out', type: 'color', direction: 'out', label: 'Color' };
export const COLOR_ADJUST_INPUT_PORTS: readonly PortSpec[] = [
  { name: 'color', type: 'color', direction: 'in', label: 'Color' },
  { name: 'intensity', type: 'field', direction: 'in', label: 'Intensity' },
];
export const COLOR_MIX_INPUT_PORTS: readonly PortSpec[] = [
  { name: 'a', type: 'color', direction: 'in', label: 'A' },
  { name: 'b', type: 'color', direction: 'in', label: 'B' },
  { name: 'factor', type: 'field', direction: 'in', label: 'Factor' },
];
export const OUTPUT_GROUND_INPUT: PortSpec = { name: 'ground', type: 'color', direction: 'in', label: 'Ground' };
export const OUTPUT_SHADE_INPUT: PortSpec = { name: 'shade', type: 'color', direction: 'in', label: 'Shade ramp' };
export const OUTPUT_SHADE_NOISE_INPUT: PortSpec = {
  name: 'shadeNoise',
  type: 'field',
  direction: 'in',
  label: 'Shadow texture',
};
export const OUTPUT_DISPLACEMENT_INPUT: PortSpec = {
  name: 'displacement',
  type: 'field',
  direction: 'in',
  label: 'Displacement',
};
export const MATERIAL_INPUT_PORTS: readonly PortSpec[] = [
  { name: 'rootColor', type: 'color', direction: 'in', label: 'Root color' },
  { name: 'tipColor', type: 'color', direction: 'in', label: 'Tip color' },
];
