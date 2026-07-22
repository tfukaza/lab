import { BLADE_NOISE_TYPES, CONTROL_SCHEMA } from '../../generator/config.js';
import type { LayerNodeKind } from './types.js';

export interface ParamDescriptor {
  key: string;
  label: string;
  widget: 'number' | 'color' | 'select' | 'checkbox';
  min: number;
  max: number;
  step: number;
  options?: readonly string[];
  /**
   * True when editing the value re-bakes instances (it appears in a cover
   * buildKey); false when it only pushes live uniforms. Drives the apply
   * scheduling: live -> rAF, rebuild -> trailing debounce.
   */
  rebuild: boolean;
  section: string;
}

const numeric = (
  key: string,
  label: string,
  section: string,
  min: number,
  max: number,
  step: number,
  rebuild = true,
): ParamDescriptor => ({ key, label, widget: 'number', min, max, step, rebuild, section });

const color = (key: string, label: string, section: string, rebuild = true): ParamDescriptor => ({
  key,
  label,
  widget: 'color',
  min: 0,
  max: 0,
  step: 0,
  rebuild,
  section,
});

const noiseTypeSelect = (key: string, label: string, section: string): ParamDescriptor => ({
  key,
  label,
  widget: 'select',
  min: 0,
  max: 0,
  step: 0,
  options: BLADE_NOISE_TYPES,
  rebuild: true,
  section,
});

function fromControlGroup(group: string, prefix: string, section: string, exclude: readonly string[] = []): ParamDescriptor[] {
  return CONTROL_SCHEMA.filter((control) => control.group === group)
    .map((control) => ({ control, key: control.path.replace(`${prefix}.`, '') }))
    .filter(({ key }) => !exclude.includes(key))
    .map(({ control, key }) => numeric(key, control.label, section, control.min, control.max, control.step));
}

// The grass layer keeps placement only; geometry lives on the Blade Model
// node, appearance on the Blade Material node, spatial structure on wired
// texture nodes (clump/noise/random), and the field extent in the globals.
// The remaining jitter params are amplitude knobs that compose with fields.
const GRASS_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Placement', 0, 9999, 1),
  numeric('directionDegrees', 'Direction angle', 'Placement', 0, 360, 1),
  ...fromControlGroup('Blade cover', 'blades', 'Placement', [
    'spread',
    'width',
    'topWidth',
    'height',
    'tipDropRatio',
    'normalCurveDegrees',
    'normalFlatten',
    'viewFacing',
    'rootOcclusion',
    'roughness',
    'specularIntensity',
    'glintSpread',
    'glintTipBias',
    'sideLightEvenness',
    'diffuseDirectionality',
  ]),
  numeric('windInfluence', 'Wind influence', 'Placement', 0, 1.5, 0.01, false),
  ...fromControlGroup('Blade patches', 'blades', 'Patches & growth', [
    'growthSyncToGround',
    'growthNoisePatchSize',
    'tiltNoisePatchSize',
    'tiltCellJitter',
    'tiltTransitionWidth',
    'tintNoisePatchSize',
    'tintNoiseStrength',
    'groundBlend',
    'rootGroundBlend',
  ]),
];

function fromControl(path: string, section: string, rebuild = true): ParamDescriptor {
  const control = CONTROL_SCHEMA.find((candidate) => candidate.path === path);
  if (!control) throw new Error(`unknown control path ${path}`);
  const key = path.split('.').pop()!;
  return numeric(key, control.label, section, control.min, control.max, control.step, rebuild);
}

const BLADE_MODEL_SCHEMA: readonly ParamDescriptor[] = [
  fromControl('blades.width', 'Geometry'),
  fromControl('blades.topWidth', 'Geometry'),
  fromControl('blades.height', 'Geometry'),
  fromControl('blades.tipDropRatio', 'Geometry'),
  fromControl('blades.normalCurveDegrees', 'Geometry'),
  fromControl('blades.normalFlatten', 'Geometry'),
];

const BLADE_MATERIAL_SCHEMA: readonly ParamDescriptor[] = [
  color('rootColor', 'Root color', 'Colors'),
  color('tipColor', 'Tip color', 'Colors'),
  color('glintColor', 'Glint color', 'Colors', false),
  fromControl('blades.roughness', 'Shading', false),
  fromControl('blades.specularIntensity', 'Shading', false),
  fromControl('blades.glintSpread', 'Shading', false),
  fromControl('blades.glintTipBias', 'Shading', false),
  fromControl('blades.sideLightEvenness', 'Shading', false),
  fromControl('blades.diffuseDirectionality', 'Shading', false),
  fromControl('blades.rootOcclusion', 'Shading', false),
  fromControl('blades.viewFacing', 'Shading', false),
  fromControl('blades.groundBlend', 'Ground blend'),
  fromControl('blades.rootGroundBlend', 'Ground blend', false),
];

const FLOWER_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Flower cover', 0, 9999, 1),
  ...fromControlGroup('Flower cover', 'flowers', 'Flower cover', [
    'spread',
    'blueClumpFraction',
    'yellowClumpFraction',
    'pocketClumpFraction',
    'pocketGrowthThreshold',
  ]),
  color('petalColor', 'Petal color', 'Flower cover'),
  color('centerColor', 'Center color', 'Flower cover'),
  numeric('grassHeight', 'Reference grass height', 'Growth', 0.1, 5, 0.05),
  numeric('growthHeightVariation', 'Growth height variation', 'Growth', 0, 1.5, 0.01),
  numeric('growthMinimumHeightScale', 'Growth minimum height', 'Growth', 0.05, 2, 0.01),
];

const LEAF_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Broadleaf cover', 0, 9999, 1),
  ...fromControlGroup('Broadleaf cover', 'leaves', 'Broadleaf cover', ['spread', 'pocketClumpFraction', 'shortGrassThreshold']),
  color('edgeColor', 'Edge color', 'Broadleaf cover'),
  color('bodyColor', 'Body color', 'Broadleaf cover'),
  color('centerColor', 'Center color', 'Broadleaf cover'),
];

const GROUND_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Ground seed', 'Ground', 0, 9999, 1),
  {
    key: 'enabled',
    label: 'Procedural ground',
    widget: 'checkbox',
    min: 0,
    max: 0,
    step: 0,
    rebuild: true,
    section: 'Ground',
  },
  color('baseColor', 'Base color', 'Ground'),
  color('highlightColor', 'Highlight color', 'Ground'),
  color('accentColor', 'Accent color', 'Ground'),
  ...fromControlGroup('Procedural ground', 'ground', 'Ground'),
];

const NOISE_SCHEMA: readonly ParamDescriptor[] = [
  noiseTypeSelect('noiseType', 'Noise type', 'Noise'),
  numeric('patchSize', 'Patch size', 'Noise', 4, 128, 1),
  numeric('seed', 'Seed', 'Noise', 0, 4294967295, 1),
];

const MATH_SCHEMA: readonly ParamDescriptor[] = [
  {
    key: 'op',
    label: 'Operation',
    widget: 'select',
    min: 0,
    max: 0,
    step: 0,
    options: ['add', 'subtract', 'multiply', 'min', 'max', 'mix', 'invert'],
    rebuild: true,
    section: 'Math',
  },
  numeric('a', 'A', 'Math', -10, 10, 0.01),
  numeric('b', 'B', 'Math', -10, 10, 0.01),
  // The mix weight; the widget is only rendered while op === 'mix'.
  numeric('t', 'Mix weight', 'Math', 0, 1, 0.01),
];

const RANDOM_FIELD_SCHEMA: readonly ParamDescriptor[] = [numeric('seed', 'Seed', 'Random', 0, 9999, 1)];

const CLUMP_FIELD_SCHEMA: readonly ParamDescriptor[] = [
  numeric('patchSize', 'Clump width', 'Clump', 4, 128, 1),
  numeric('cellJitter', 'Boundary irregularity', 'Clump', 0, 1, 0.01),
  numeric('transitionWidth', 'Boundary softness', 'Clump', 0, 0.5, 0.01),
  numeric('seed', 'Seed', 'Clump', 0, 9999, 1),
];

// The ramp's stops render through a dedicated gradient editor; only the
// inline factor is a plain widget row.
const COLOR_RAMP_SCHEMA: readonly ParamDescriptor[] = [numeric('factor', 'Factor', 'Ramp', 0, 1, 0.01)];

type SchemaKind =
  | LayerNodeKind
  | 'ground-texture'
  | 'noise-texture'
  | 'math'
  | 'random-field'
  | 'clump-field'
  | 'blade-model'
  | 'blade-material'
  | 'color-ramp';

const SCHEMAS: Record<SchemaKind, readonly ParamDescriptor[]> = {
  'grass-layer': GRASS_SCHEMA,
  'flower-layer': FLOWER_SCHEMA,
  'leaf-layer': LEAF_SCHEMA,
  'ground-texture': GROUND_SCHEMA,
  'noise-texture': NOISE_SCHEMA,
  math: MATH_SCHEMA,
  'random-field': RANDOM_FIELD_SCHEMA,
  'clump-field': CLUMP_FIELD_SCHEMA,
  'blade-model': BLADE_MODEL_SCHEMA,
  'blade-material': BLADE_MATERIAL_SCHEMA,
  'color-ramp': COLOR_RAMP_SCHEMA,
};

export function paramSchemaFor(kind: SchemaKind): readonly ParamDescriptor[] {
  return SCHEMAS[kind];
}

/**
 * Which param rows are inert because a field connection overrides them,
 * keyed by the input port that drives them.
 */
export const DRIVEN_KEYS_BY_PORT: Record<string, readonly string[]> = {
  // Jitter amplitudes (scaleVariation, bendJitterDegrees, tiltNoiseStrength…)
  // keep scaling a connected field, so they are deliberately NOT driven.
  // A connected tilt map supplies the facing direction, so the inline
  // directionDegrees goes inert.
  tilt: ['directionDegrees'],
  rootColor: ['rootColor'],
  tipColor: ['tipColor'],
  factor: ['factor'],
  a: ['a'],
  b: ['b'],
};

/**
 * The full cluster of inline params that render directly beneath each port —
 * every knob contextually owned by that port, in display order, not just the
 * single fallback value. A superset of DRIVEN_KEYS_BY_PORT: most of these
 * stay live (amplitudes/jitter/curves that compose with a connected field),
 * only the DRIVEN subset greys out on connect. Params owned by no port fall
 * through to the node's trailing "Layer" group. Ports absent here (model,
 * material, groundColor) own no params.
 */
const PORT_CONTEXT_KEYS_BY_PORT: Record<string, readonly string[]> = {
  height: ['growthHeightVariation', 'growthMinimumHeightScale'],
  density: ['density', 'growthDensityVariation', 'growthDensityExponent'],
  tilt: ['directionDegrees', 'tiltDegrees', 'tiltNoiseStrength', 'tiltVariationDegrees', 'tiltDirectionJitterDegrees'],
  scale: ['scaleVariation'],
  bend: ['bendDegrees', 'bendHeightInfluence', 'bendJitterDegrees'],
  // Flower/leaf growth amplitude knobs (only the ones present in each schema
  // are rendered; missing keys are skipped).
  growth: ['grassHeight', 'growthHeightVariation', 'growthMinimumHeightScale'],
  // Color/math/ramp port fallbacks (single inline value each).
  rootColor: ['rootColor'],
  tipColor: ['tipColor'],
  factor: ['factor'],
  a: ['a'],
  b: ['b'],
};

/**
 * A port's context descriptors, in the port's key-list order (so the cluster
 * layout is explicit, not schema-order dependent). Node components render
 * these directly beneath the port row and exclude them from the trailing
 * list. Whether a row is *disabled* is a separate question — see
 * DRIVEN_KEYS_BY_PORT / the `driven` prop each node computes from it.
 */
export function portDescriptorsFor(schema: readonly ParamDescriptor[], port: string): readonly ParamDescriptor[] {
  const keys = PORT_CONTEXT_KEYS_BY_PORT[port];
  if (!keys) return [];
  return keys
    .map((key) => schema.find((descriptor) => descriptor.key === key))
    .filter((descriptor): descriptor is ParamDescriptor => descriptor !== undefined);
}

/** Every schema key already surfaced next to one of the given ports. */
export function portContextKeySet(ports: readonly { name: string }[]): Set<string> {
  return new Set(ports.flatMap((port) => PORT_CONTEXT_KEYS_BY_PORT[port.name] ?? []));
}
