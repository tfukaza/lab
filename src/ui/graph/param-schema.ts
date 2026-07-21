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

// Grass params whose edits are pure uniform pushes (everything else in the
// blade buildKey re-bakes instances). Transcribed from LabBladeCover.update.
const GRASS_LIVE_KEYS = new Set([
  'viewFacing',
  'rootOcclusion',
  'roughness',
  'specularIntensity',
  'glintSpread',
  'glintTipBias',
  'sideLightEvenness',
  'diffuseDirectionality',
  'rootGroundBlend',
  'tintNoiseStrength',
  'windInfluence',
]);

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

const GRASS_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Blade cover', 0, 9999, 1),
  ...fromControlGroup('Blade cover', 'blades', 'Blade cover'),
  color('rootColor', 'Root color', 'Blade cover'),
  color('tipColor', 'Tip color', 'Blade cover'),
  color('glintColor', 'Glint color', 'Blade cover', false),
  ...fromControlGroup('Blade patches', 'blades', 'Blade patches', ['growthSyncToGround']),
  color('tintNoiseColor', 'Patch tint', 'Blade patches', false),
  noiseTypeSelect('tintNoiseType', 'Tint noise type', 'Blade patches'),
  noiseTypeSelect('growthNoiseType', 'Growth noise type', 'Blade patches'),
  numeric('windInfluence', 'Wind influence', 'Blade cover', 0, 1.5, 0.01, false),
].map((descriptor) =>
  descriptor.widget === 'number' && GRASS_LIVE_KEYS.has(descriptor.key) ? { ...descriptor, rebuild: false } : descriptor,
);

const FLOWER_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Flower cover', 0, 9999, 1),
  ...fromControlGroup('Flower cover', 'flowers', 'Flower cover', ['blueClumpFraction', 'yellowClumpFraction']),
  color('petalColor', 'Petal color', 'Flower cover'),
  color('centerColor', 'Center color', 'Flower cover'),
  numeric('grassHeight', 'Reference grass height', 'Growth', 0.1, 5, 0.05),
  numeric('growthHeightVariation', 'Growth height variation', 'Growth', 0, 1.5, 0.01),
  numeric('growthMinimumHeightScale', 'Growth minimum height', 'Growth', 0.05, 2, 0.01),
  noiseTypeSelect('growthNoiseType', 'Growth noise type', 'Growth'),
  numeric('growthNoisePatchSize', 'Growth patch size', 'Growth', 4, 128, 1),
];

const LEAF_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Broadleaf cover', 0, 9999, 1),
  ...fromControlGroup('Broadleaf cover', 'leaves', 'Broadleaf cover'),
  color('edgeColor', 'Edge color', 'Broadleaf cover'),
  color('bodyColor', 'Body color', 'Broadleaf cover'),
  color('centerColor', 'Center color', 'Broadleaf cover'),
  noiseTypeSelect('growthNoiseType', 'Growth noise type', 'Growth'),
  numeric('growthNoisePatchSize', 'Growth patch size', 'Growth', 4, 128, 1),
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
    options: ['add', 'subtract', 'multiply', 'min', 'max'],
    rebuild: true,
    section: 'Math',
  },
  numeric('a', 'A', 'Math', -10, 10, 0.01),
  numeric('b', 'B', 'Math', -10, 10, 0.01),
];

const RANDOM_FIELD_SCHEMA: readonly ParamDescriptor[] = [numeric('seed', 'Seed', 'Random', 0, 9999, 1)];

type SchemaKind = LayerNodeKind | 'ground-texture' | 'noise-texture' | 'math' | 'random-field';

const SCHEMAS: Record<SchemaKind, readonly ParamDescriptor[]> = {
  'grass-layer': GRASS_SCHEMA,
  'flower-layer': FLOWER_SCHEMA,
  'leaf-layer': LEAF_SCHEMA,
  'ground-texture': GROUND_SCHEMA,
  'noise-texture': NOISE_SCHEMA,
  math: MATH_SCHEMA,
  'random-field': RANDOM_FIELD_SCHEMA,
};

export function paramSchemaFor(kind: SchemaKind): readonly ParamDescriptor[] {
  return SCHEMAS[kind];
}

/**
 * Which param rows are inert because a field connection overrides them,
 * keyed by the input port that drives them.
 */
export const DRIVEN_KEYS_BY_PORT: Record<string, readonly string[]> = {
  height: ['growthNoiseType', 'growthNoisePatchSize'],
  density: ['growthNoiseType', 'growthNoisePatchSize'],
  tint: ['tintNoiseType', 'tintNoisePatchSize'],
  growth: ['growthNoiseType', 'growthNoisePatchSize'],
  a: ['a'],
  b: ['b'],
};
