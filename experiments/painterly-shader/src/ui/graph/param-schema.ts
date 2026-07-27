import {
  BLADE_NOISE_TYPES,
  BLADE_SHADING_MODES,
  SHRUB_CANOPY_STYLES,
  SHRUB_LOD_MODES,
  SHRUB_SHADOW_MODES,
} from '../../generator/config.js';
import type { LayerNodeKind } from './types.js';

export interface ParamDescriptor {
  key: string;
  label: string;
  widget: 'number' | 'color' | 'select' | 'checkbox' | 'text';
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

const checkbox = (key: string, label: string, section: string, rebuild = true): ParamDescriptor => ({
  key,
  label,
  widget: 'checkbox',
  min: 0,
  max: 0,
  step: 0,
  rebuild,
  section,
});

const text = (key: string, label: string, section: string, rebuild = true): ParamDescriptor => ({
  key,
  label,
  widget: 'text',
  min: 0,
  max: 0,
  step: 0,
  rebuild,
  section,
});

const select = (
  key: string,
  label: string,
  section: string,
  options: readonly string[],
  rebuild = true,
): ParamDescriptor => ({
  key,
  label,
  widget: 'select',
  min: 0,
  max: 0,
  step: 0,
  options,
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

// The grass layer keeps placement only; geometry lives on the Blade Model
// node, appearance on the Blade Material node, spatial structure on wired
// texture nodes (clump/noise/random), and the field extent in the globals.
// The remaining jitter params are amplitude knobs that compose with fields.
const GRASS_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Placement', 0, 9999, 1),
  numeric('directionDegrees', 'Direction angle', 'Placement', 0, 360, 1),
  numeric('density', 'Blade density', 'Placement', 0, 30, 0.1),
  numeric('groundOffset', 'Ground offset', 'Placement', -0.5, 0.5, 0.01),
  numeric('scaleVariation', 'Scale variation', 'Placement', 0, 1.5, 0.01),
  numeric('tiltDegrees', 'Default blade tilt', 'Placement', 0, 90, 1),
  numeric('bendModifier', 'Bend modifier', 'Placement', 0, 2, 0.01),
  numeric('windInfluence', 'Wind influence', 'Wind', 0, 1, 0.01),
  numeric('windInfluenceRandomness', 'Wind randomness', 'Wind', 0, 1, 0.01),
  numeric('tiltWindInfluence', 'Wind influence on tilt', 'Tilt', 0, 1.5, 0.01, false),
  numeric('bendWindInfluence', 'Wind influence on bend', 'Bend', 0, 1.5, 0.01, false),
  numeric('bendHeightInfluence', 'Height bend influence', 'Bend', 0, 1, 0.01),
  numeric('bendJitterDegrees', 'Bend jitter', 'Bend', 0, 30, 1),
  numeric('tiltVariationDegrees', 'Tilt variation', 'Tilt', 0, 45, 1),
  numeric('tiltDirectionJitterDegrees', 'Direction jitter', 'Tilt', 0, 180, 1),
  numeric('growthHeightVariation', 'Height variation', 'Height', 0, 2, 0.01),
  numeric('growthMinimumHeightScale', 'Minimum height scale', 'Height', 0, 1, 0.01),
  numeric('growthDensityVariation', 'Density variation', 'Density', 0, 1, 0.01),
  numeric('growthDensityExponent', 'Density exponent', 'Density', 0.1, 8, 0.1),
];

const BLADE_MODEL_SCHEMA: readonly ParamDescriptor[] = [
  numeric('width', 'Blade width', 'Geometry', 0.01, 2, 0.01),
  numeric('outlineCurvature', 'Shape curvature', 'Geometry', 0, 1, 0.01),
  numeric('topWidth', 'Tip width', 'Geometry', 0.001, 1, 0.01),
  numeric('height', 'Blade height', 'Geometry', 0.1, 12, 0.05),
  numeric('segments', 'Length segments', 'Geometry', 1, 12, 1),
  numeric('subdivisionDistribution', 'Subdivision distribution', 'Geometry', 0, 1, 0.01),
  numeric('tipAngleDegrees', 'Tip angle', 'Geometry', 0, 90, 1),
  numeric('tipDropRatio', 'Droop length', 'Geometry', 0, 0.8, 0.01),
];

const BLADE_MATERIAL_SCHEMA: readonly ParamDescriptor[] = [
  // 'inherit' follows the scene's ground shading; 'pbr' keeps physical light
  // response for this layer even inside an illustration scene.
  {
    key: 'shadingMode',
    label: 'Shading mode',
    widget: 'select',
    min: 0,
    max: 0,
    step: 0,
    options: BLADE_SHADING_MODES,
    rebuild: false,
    section: 'Colors',
  },
  color('rootColor', 'Root color', 'Colors'),
  color('tipColor', 'Tip color', 'Colors'),
  color('glintColor', 'Glint color', 'Colors', false),
  checkbox('diffuseEnabled', 'Diffuse', 'Shading', false),
  checkbox('specularEnabled', 'Specular', 'Shading', false),
  checkbox('translucencyEnabled', 'Simulated translucency', 'Shading', false),
  numeric('translucencyStrength', 'Translucency strength', 'Shading', 0, 2, 0.01, false),
  numeric('darkSideAmbientBoost', 'Dark-side ambient boost', 'Shading', 0, 4, 0.01, false),
  numeric('roughness', 'Roughness', 'Shading', 0, 1, 0.01, false),
  numeric('specularIntensity', 'Specular intensity', 'Shading', 0, 2, 0.01, false),
  numeric('glintSpread', 'Glint spread', 'Shading', 0, 1, 0.01, false),
  numeric('glintTipBias', 'Glint tip bias', 'Shading', 0, 1, 0.01, false),
  numeric('diffuseDirectionality', 'Diffuse directionality', 'Shading', 0, 1, 0.01, false),
  numeric('rootOcclusion', 'Root occlusion', 'Shading', 0, 1, 0.01, false),
  numeric('viewFacing', 'View facing', 'Shading', 0, 1, 0.01, false),
  // Illustration-only fake-alpha highlight: tip color mixes in over the fade
  // window, lit side only; the lower blade stays painted as the ground.
  numeric('highlightBlend', 'Highlight blend', 'Highlight', 0, 1, 0.05, false),
  numeric('highlightFadeStart', 'Fade start', 'Highlight', 0, 1, 0.05, false),
  numeric('highlightFadeEnd', 'Fade end', 'Highlight', 0, 1, 0.05, false),
];

// The foliage layer keeps placement only: geometry lives on the Foliage
// Model node, coloring on the UV Map node. The schema carries both placement
// styles' knobs; the node component filters by the connected model's style.
const FOLIAGE_SCHEMA: readonly ParamDescriptor[] = [
  numeric('seed', 'Layer seed', 'Placement', 0, 9999, 1),
  {
    key: 'castShadows',
    label: 'Cast shadows',
    widget: 'checkbox',
    min: 0,
    max: 0,
    step: 0,
    rebuild: false,
    section: 'Placement',
  },
  numeric('clumpDensity', 'Clump density', 'Placement', 0, 0.012, 0.00001),
  numeric('clumpRadius', 'Clump radius', 'Placement', 0.1, 20, 0.1),
  numeric('scaleVariation', 'Scale variation', 'Placement', 0, 1, 0.01),
  numeric('windInfluence', 'Wind influence', 'Placement', 0, 2, 0.01, false),
  numeric('roughness', 'Roughness', 'Placement', 0, 1, 0.01, false),
  numeric('colorVariation', 'Color variation', 'Placement', 0, 1, 0.01),
  numeric('density', 'Flower density', 'Flower placement', 0, 0.1, 0.0001),
  numeric('sizeModifier', 'Flower size', 'Flower placement', 0.1, 4, 0.05),
  numeric('tiltDegrees', 'Flower tilt', 'Flower placement', 0, 90, 1),
  numeric('maximumHeight', 'Maximum height', 'Height', 0, 12, 0.05),
  numeric('minPlantsPerClump', 'Minimum plants', 'Rosette placement', 1, 8, 1),
  numeric('maxPlantsPerClump', 'Maximum plants', 'Rosette placement', 1, 8, 1),
  numeric('minLeavesPerPlant', 'Minimum leaves', 'Rosette placement', 1, 5, 1),
  numeric('maxLeavesPerPlant', 'Maximum leaves', 'Rosette placement', 1, 5, 1),
  numeric('plantSpacing', 'Plant spacing', 'Rosette placement', 0, 5, 0.05),
  numeric('yawJitterDegrees', 'Yaw jitter', 'Rosette placement', 0, 180, 1),
  numeric('groundOffset', 'Ground offset', 'Rosette placement', -0.5, 0.5, 0.01),
];

/** Param keys meaningful only for one placement style; the other style's rows hide. */
export const FOLIAGE_STYLE_KEYS: Record<'heads' | 'rosettes', readonly string[]> = {
  heads: [
    'density',
    'sizeModifier',
    'tiltDegrees',
    'maximumHeight',
  ],
  rosettes: [
    'minPlantsPerClump',
    'maxPlantsPerClump',
    'minLeavesPerPlant',
    'maxLeavesPerPlant',
    'plantSpacing',
    'yawJitterDegrees',
    'groundOffset',
  ],
};

/** The Foliage Model node: the model select plus each model's geometry rows. */
export const FOLIAGE_MODEL_SELECT: ParamDescriptor = {
  key: 'model',
  label: 'Model',
  widget: 'select',
  min: 0,
  max: 0,
  step: 0,
  options: ['flower-disc', 'broadleaf'],
  rebuild: true,
  section: 'Model',
};

export const FOLIAGE_GEOMETRY_SCHEMA: Record<'flower-disc' | 'broadleaf', readonly ParamDescriptor[]> = {
  'flower-disc': [
    numeric('radius', 'Radius', 'Geometry', 0.05, 3, 0.01),
    numeric('coneDepth', 'Cone depth', 'Geometry', 0, 1.5, 0.01),
    numeric('centerRadius', 'Center radius', 'Geometry', 0.01, 1, 0.01),
    numeric('centerLift', 'Center lift', 'Geometry', -0.5, 1, 0.005),
    numeric('petalNormalStrength', 'Petal normal strength', 'Geometry', 0, 2, 0.01),
    numeric('centerNormalStrength', 'Center normal strength', 'Geometry', 0, 2, 0.01),
  ],
  broadleaf: [
    numeric('length', 'Length', 'Geometry', 0.1, 8, 0.05),
    numeric('width', 'Width', 'Geometry', 0.1, 4, 0.05),
    numeric('rise', 'Rise', 'Geometry', 0, 3, 0.01),
    numeric('seamStrength', 'Seam strength', 'Geometry', 0, 1, 0.01),
    numeric('curveStrength', 'Curve strength', 'Geometry', 0, 1, 0.01),
  ],
};

const NOISE_SCHEMA: readonly ParamDescriptor[] = [
  noiseTypeSelect('noiseType', 'Noise type', 'Noise'),
  numeric('patchSize', 'Patch size', 'Noise', 4, 128, 1),
  numeric('contrast', 'Contrast', 'Noise', 0, 32, 0.01),
  numeric('offset', 'Offset', 'Noise', -1, 1, 0.01),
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
  noiseTypeSelect('noiseType', 'Noise type', 'Pattern'),
  numeric('patchSize', 'Feature scale', 'Pattern', 4, 128, 1),
  numeric('cellJitter', 'Boundary irregularity', 'Pattern', 0, 1, 0.01),
  numeric('transitionWidth', 'Boundary softness', 'Pattern', 0, 0.5, 0.01),
  numeric('directionIntensity', 'Direction intensity', 'Direction', 0, 1, 0.01),
  numeric('directionRotationDegrees', 'Direction rotation', 'Direction', -180, 180, 1),
  numeric('strengthBaseline', 'Baseline B', 'Strength', 0, 1, 0.01),
  numeric('strengthJitter', 'Offset strength', 'Strength', 0, 1, 0.01),
  numeric('seed', 'Seed', 'Pattern', 0, 9999, 1),
];

// The ramp's stops render through a dedicated gradient editor; only the
// inline factor is a plain widget row.
const COLOR_RAMP_SCHEMA: readonly ParamDescriptor[] = [numeric('factor', 'Factor', 'Ramp', 0, 1, 0.01)];

const COLOR_ADJUST_SCHEMA: readonly ParamDescriptor[] = [
  color('color', 'Color', 'Input'),
  numeric('intensity', 'Intensity', 'Correction', 0, 2, 0.01),
  numeric('hueDegrees', 'Hue shift', 'Correction', -180, 180, 1),
  numeric('saturation', 'Saturation', 'Correction', 0, 2, 0.01),
  numeric('contrast', 'Contrast', 'Correction', 0, 2, 0.01),
  numeric('gamma', 'Gamma', 'Correction', 0.1, 4, 0.01),
  checkbox('clampResult', 'Clamp result', 'Output'),
];

const COLOR_MIX_SCHEMA: readonly ParamDescriptor[] = [
  {
    key: 'mode',
    label: 'Blend mode',
    widget: 'select',
    min: 0,
    max: 0,
    step: 0,
    options: ['mix', 'multiply', 'add', 'subtract', 'screen', 'darken', 'lighten', 'overlay'],
    rebuild: true,
    section: 'Mix',
  },
  color('a', 'A', 'Inputs'),
  color('b', 'B', 'Inputs'),
  numeric('factor', 'Factor', 'Mix', 0, 1, 0.01),
  checkbox('clampFactor', 'Clamp factor', 'Output'),
  checkbox('clampResult', 'Clamp result', 'Output'),
];

type SchemaKind =
  | LayerNodeKind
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
  | 'color-mix';

// The slim placement layer: where clumps land and how they cluster.
const SHRUB_SCHEMA: readonly ParamDescriptor[] = [
  numeric('density', 'Shrub density', 'Placement', 0, 0.05, 0.0005),
  numeric('scaleVariation', 'Scale variation', 'Placement', 0, 1, 0.01),
  numeric('centerHeight', 'Center height', 'Placement', 0, 8, 0.05),
  // Pyramid stacks: algorithmic growth height picks the tier per shrub;
  // Cluster lobes remains the authored upper bound.
  numeric('clusterLobes', 'Cluster lobes', 'Cluster', 1, 8, 1),
  numeric('clusterSpread', 'Lobe spread', 'Cluster', 0.3, 1.5, 0.05),
  numeric('clusterLift', 'Lobe lift', 'Cluster', 0, 1, 0.01),
  numeric('clusterDecay', 'Lobe decay', 'Cluster', 0.5, 0.95, 0.01),
  numeric('clusterShade', 'Cluster shade', 'Cluster', 0, 1, 0.01, false),
  // Canopy growth: seeds plant across each bright patch, virtual branches
  // grow toward the light under the Height field × maximum-height cap, and the tips
  // become either per-tip clump instances ('clumps') or metaballs unioned
  // into one soft hull per canopy ('blob'). Patch shade darkens a patch's
  // far side.
  select('canopyStyle', 'Canopy style', 'Canopy', SHRUB_CANOPY_STYLES),
  numeric('canopyHeight', 'Maximum height', 'Canopy', 1, 15, 0.1),
  numeric('seedSpacing', 'Seed spacing', 'Canopy', 1, 12, 0.5),
  numeric('branchIterations', 'Branch rounds', 'Canopy', 1, 6, 1),
  numeric('branchSpread', 'Branch spread', 'Canopy', 0, 1, 0.01),
  numeric('branchLift', 'Branch lift', 'Canopy', 0, 1, 0.01),
  // Shrub personality: high branches arch over and crawl along the ground
  // instead of stopping at the height cap; 0 = legacy sun-seeking growth.
  numeric('branchSettle', 'Branch settle', 'Canopy', 0, 1, 0.05),
  // Blob-only: metaball neck width and hull resolution.
  numeric('blobSmoothness', 'Blob smoothness', 'Canopy', 0.05, 2, 0.05),
  numeric('blobResolution', 'Blob resolution', 'Canopy', 16, 64, 4),
  // Branches stop when they grow into space another branch claimed; 0 = off.
  numeric('branchCrowding', 'Branch crowding', 'Canopy', 0, 1, 0.05),
  // Clumps-only: blob mode gets its ovals from chained metaballs instead.
  numeric('ovalTendency', 'Oval tendency', 'Canopy', 0, 1, 0.01),
  // 0 keeps every branch tip its own clump (fusion off — merged slabs read
  // unnatural); raise to fuse near-tips into bigger clumps.
  numeric('clumpMerge', 'Clump merge', 'Canopy', 0, 4, 0.05),
  numeric('patchShade', 'Patch shade', 'Canopy', 0, 1, 0.01, false),
  // Bush-level wind: the whole canopy leans with the global gust field.
  numeric('windInfluence', 'Wind influence', 'Wind', 0, 1.5, 0.01, false),
  numeric('windInfluenceRandomness', 'Wind randomness', 'Wind', 0, 1, 0.01, false),
  select('lodMode', 'LOD mode', 'Performance', SHRUB_LOD_MODES, false),
  numeric('lodBias', 'LOD bias', 'Performance', 0.5, 2, 0.05, false),
  numeric('fullDetailPixels', 'Full detail pixels', 'Performance', 1, 256, 1, false),
  numeric('reducedDetailPixels', 'Reduced detail pixels', 'Performance', 1, 128, 1, false),
  numeric('cullBelowPixels', 'Cull below pixels', 'Performance', 0, 64, 0.5, false),
  select('shadows', 'Shadows', 'Performance', SHRUB_SHADOW_MODES, false),
  numeric('seed', 'Layer seed', 'Layer', 0, 9999, 1),
];

const SHRUB_SHAPE_SCHEMA: readonly ParamDescriptor[] = [
  select('source', 'Source', 'Source', ['capsule', 'asset']),
  text('assetRef', 'GLB asset', 'Asset'),
  select('pivotMode', 'Pivot', 'Transform', ['bounds-center', 'asset-origin']),
  numeric('radius', 'Capsule radius', 'Capsule', 0.2, 4, 0.05),
  numeric('subdivisions', 'Smoothness', 'Capsule', 0, 4, 1),
  numeric('crossSections', 'Cross sections', 'Capsule', 1, 8, 1),
  numeric('sectionSpacing', 'Section spacing', 'Capsule', 0.1, 2, 0.05),
  numeric('scaleX', 'Scale X', 'Transform', 0.01, 20, 0.05),
  numeric('scaleY', 'Scale Y', 'Transform', 0.01, 20, 0.05),
  numeric('scaleZ', 'Scale Z', 'Transform', 0.01, 20, 0.05),
];

// One clump owns surface population, paint, core, and highlight leaves.
const SHRUB_CLUMP_SCHEMA: readonly ParamDescriptor[] = [
  numeric('surfaceSeed', 'Surface seed', 'Distribution', 0, 9999, 1),
  numeric('distributionJitter', 'Distribution jitter', 'Distribution', 0, 1, 0.01),
  // Noise displacement of the mesh itself: spiky silhouette, soft shading.
  numeric('surfaceJitter', 'Surface jitter', 'Distribution', 0, 2, 0.01),
  numeric('surfaceJitterScale', 'Jitter scale', 'Distribution', 0.2, 4, 0.05),
  numeric('tuftDensity', 'Card density', 'Cards', 0, 100, 0.1),
  numeric('tuftSize', 'Card size', 'Cards', 0.01, 5, 0.01),
  numeric('tuftSizeJitter', 'Size jitter', 'Cards', 0, 1, 0.01),
  numeric('cardRollJitterDegrees', 'Roll jitter', 'Cards', 0, 180, 1),
  numeric('cardOffset', 'Shell offset', 'Cards', -2, 4, 0.01),
  numeric('cardOffsetJitter', 'Offset jitter', 'Cards', 0, 4, 0.01),
  color('litColor', 'Bright color', 'Colors', false),
  color('darkColor', 'Dark color', 'Colors', false),
  // Paint: discrete bands from the wired gradient (or the bright/dark pair),
  // the fractal terminator jag, and the silhouette translucency glow.
  numeric('bandCount', 'Band count', 'Paint', 2, 8, 1, false),
  numeric('cardBandOffset', 'Dab band offset', 'Paint', -1, 1, 0.01, false),
  numeric('cardJagScale', 'Dab jag scale', 'Paint', 0.05, 4, 0.05, false),
  numeric('cardJagStrength', 'Dab jag strength', 'Paint', 0, 1, 0.01, false),
  numeric('rimStrength', 'Glow strength', 'Paint', 0, 1, 0.01, false),
  numeric('rimWidth', 'Glow width', 'Paint', 0.05, 1, 0.01, false),
  numeric('maskTiling', 'Mask tiling', 'Card texture', 0.25, 4, 0.05, false),
  numeric('erosionWidth', 'Erosion', 'Card texture', 0, 0.9, 0.01, false),
  color('tintColor', 'Tint color', 'Tint', false),
  numeric('tintStrength', 'Tint strength', 'Tint', 0, 1, 0.01, false),
  // The solid filler: the same volume scaled inward. Scale/offset re-bake
  // the mesh; the rest are live.
  numeric('coreScale', 'Core scale', 'Core', 0, 1, 0.01),
  numeric('coreOffset', 'Core offset', 'Core', -2, 4, 0.05),
  numeric('coreBandOffset', 'Core band offset', 'Core', -1, 1, 0.01, false),
  numeric('coreJagScale', 'Core jag scale', 'Core', 0.05, 4, 0.05, false),
  numeric('coreJagStrength', 'Core jag strength', 'Core', 0, 0.6, 0.01, false),
  numeric('leafDensity', 'Leaf density', 'Leaves', 0, 100, 0.1),
  numeric('leafSize', 'Leaf size', 'Leaves', 0.01, 2, 0.01),
  numeric('leafSizeJitter', 'Size jitter', 'Leaves', 0, 1, 0.01),
  numeric('leafRollJitterDegrees', 'Roll jitter', 'Leaves', 0, 180, 1),
  numeric('leafFacingJitterDegrees', 'Facing jitter', 'Leaves', 0, 180, 1),
  color('leafColor', 'Leaf color', 'Leaves', false),
  numeric('leafOffset', 'Leaf offset', 'Leaves', -1, 2, 0.01),
  numeric('leafOffsetJitter', 'Offset jitter', 'Leaves', 0, 2, 0.01),
  numeric('leafSunFocus', 'Sun focus', 'Leaves', 0, 1, 0.01, false),
  numeric('leafContourAngle', 'Contour angle', 'Leaves', 0, 180, 1, false),
  // Per-card flutter: every dab/leaf is a tiny blade with its own hashed
  // stiffness, frequency, and phase.
  numeric('cardSway', 'Card sway', 'Wind', 0, 0.5, 0.005, false),
  numeric('leafSway', 'Leaf sway', 'Wind', 0, 0.5, 0.005, false),
  numeric('swayJitter', 'Sway jitter', 'Wind', 0, 1, 0.01, false),
  numeric('flutterSpeed', 'Flutter speed', 'Wind', 0, 4, 0.05, false),
];

const SCHEMAS: Record<SchemaKind, readonly ParamDescriptor[]> = {
  'grass-layer': GRASS_SCHEMA,
  foliage: FOLIAGE_SCHEMA,
  shrub: SHRUB_SCHEMA,
  'noise-texture': NOISE_SCHEMA,
  math: MATH_SCHEMA,
  'random-field': RANDOM_FIELD_SCHEMA,
  'clump-field': CLUMP_FIELD_SCHEMA,
  'blade-model': BLADE_MODEL_SCHEMA,
  'blade-material': BLADE_MATERIAL_SCHEMA,
  // The model select + every model's geometry rows; the node component
  // renders the select and only the selected model's subset.
  'foliage-model': [FOLIAGE_MODEL_SELECT, ...FOLIAGE_GEOMETRY_SCHEMA['flower-disc'], ...FOLIAGE_GEOMETRY_SCHEMA.broadleaf],
  // Region colors render through the dedicated UV Map swatch rows.
  'uv-map': [],
  'color-ramp': COLOR_RAMP_SCHEMA,
  'color-adjust': COLOR_ADJUST_SCHEMA,
  'color-mix': COLOR_MIX_SCHEMA,
  'shrub-shape': SHRUB_SHAPE_SCHEMA,
  'shrub-clump': SHRUB_CLUMP_SCHEMA,
};

export function paramSchemaFor(kind: SchemaKind): readonly ParamDescriptor[] {
  return SCHEMAS[kind];
}

/**
 * Which param rows are inert because a field connection overrides them,
 * keyed by the input port that drives them.
 */
export const DRIVEN_KEYS_BY_PORT: Record<string, readonly string[]> = {
  // Jitter amplitudes (scaleVariation, bendJitterDegrees, etc.)
  // keep scaling a connected field, so they are deliberately NOT driven.
  // A connected tilt map supplies the facing direction, so the inline
  // directionDegrees goes inert.
  tilt: ['directionDegrees'],
  windInfluence: ['windInfluence'],
  rootColor: ['rootColor'],
  tipColor: ['tipColor'],
  factor: ['factor'],
  color: ['color'],
  intensity: ['intensity'],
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
 * material, rootColor) own no params.
 */
const PORT_CONTEXT_KEYS_BY_PORT: Record<string, readonly string[]> = {
  height: ['growthHeightVariation', 'growthMinimumHeightScale', 'maximumHeight', 'canopyHeight'],
  density: ['density', 'growthDensityVariation', 'growthDensityExponent'],
  tilt: [
    'directionDegrees',
    'tiltDegrees',
    'tiltVariationDegrees',
    'tiltDirectionJitterDegrees',
    'tiltWindInfluence',
  ],
  windInfluence: ['windInfluence', 'windInfluenceRandomness'],
  scale: ['scaleVariation'],
  bend: ['bendModifier', 'bendHeightInfluence', 'bendJitterDegrees', 'bendWindInfluence'],
  // Shrub card-texture port owns the mask shaping knobs.
  cardAlpha: ['maskTiling', 'erosionWidth'],
  // Shrub tint port owns the tint target color and amount.
  cardTint: ['tintColor', 'tintStrength'],
  // Clump band-gradient port owns the band count knob.
  gradient: ['bandCount'],
  leafAlpha: [],
  // Color/math/ramp port fallbacks (single inline value each).
  rootColor: ['rootColor'],
  tipColor: ['tipColor'],
  factor: ['factor'],
  color: ['color'],
  intensity: ['intensity'],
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
