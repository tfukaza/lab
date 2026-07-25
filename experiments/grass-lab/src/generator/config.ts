import type { BladeNoiseType } from './blade-patch-noise.js';
import type { ColorExpr, ColorStop, FieldExpr, VectorExpr } from './field-expr.js';
import type { FoliageModelId } from './foliage-catalog.js';

export { BLADE_NOISE_TYPES, type BladeNoiseType } from './blade-patch-noise.js';
export {
  compileColorExpr,
  compileFieldExpr,
  compileVectorExpr,
  hexToLinearColor,
  linearColorToHex,
  type ColorExpr,
  type ColorBlendMode,
  type ColorStop,
  type FieldExpr,
  type FieldMathOp,
  type LinearColor,
  type Vec3,
  type VectorExpr,
} from './field-expr.js';

export const TERRAIN_STAGE_KEYS = [
  'randomization',
  'fbm',
  'warp',
  'surfaceBlend',
  'detailPbr',
  'groundCover',
  'bladeCover',
  'flowerCover',
  'leafCover',
  'shrubCover',
] as const;
export type TerrainStageKey = (typeof TERRAIN_STAGE_KEYS)[number];

export const GROUND_SHADING_MODES = ['pbr', 'illustration'] as const;
export type GroundShadingMode = (typeof GROUND_SHADING_MODES)[number];

/**
 * Authorable illustration-shading controls. Colors are WYSIWYG sRGB (the
 * illustration materials skip Babylon's light loop and image processing).
 */
export interface IllustrationGroundSettings {
  /** Shade-side paint multiplier as hex; darkens and hue-shifts the lit paint. */
  shadeColor: string;
  /** Terminator position relative to the flat-ground sun response (negative = more lit area). */
  bandOffset: number;
  /** Lit/shade transition width in screen-pixel multiples; 1 is a crisp antialiased edge. */
  bandSoftness: number;
  /** World units per jag lobe along the terminator. */
  jagScale: number;
  /** Signed threshold perturbation amplitude; 0 disables the jagged edge. */
  jagStrength: number;
  /** Value-space half-range of the lit->shade gradient; 0 keeps the crisp edge. */
  gradientRange: number;
  /** Blade placement: 0 keeps blanket coverage, 1 keeps only contour blades. */
  contourFocus: number;
  /** Band-value half-width of the terminator neighborhood that keeps blades. */
  contourWidth: number;
  /** Convex-crest (silhouette proxy) blade retention strength. */
  crestStrength: number;
}

export function defaultIllustrationGroundSettings(): IllustrationGroundSettings {
  return {
    shadeColor: '#7385a0',
    bandOffset: -0.18,
    bandSoftness: 1,
    jagScale: 3,
    jagStrength: 0.2,
    gradientRange: 0.15,
    contourFocus: 0.85,
    contourWidth: 0.12,
    crestStrength: 0.6,
  };
}

export const TERRAIN_DEBUG_VIEWS = [
  'final',
  'unlit',
  'fbm',
  'warpedUv',
  'weight0',
  'weight1',
  'weight2',
  'weight3',
  'detail',
  'normal',
  'roughness',
  'ao',
  'bladeGrowth',
  'bladeTilt',
  'terrainShadow',
  // Illustration-only: grayscale shade factor (black = darkest). Appended so
  // the PBR plugin's positional debug indices stay stable.
  'shadeFactor',
] as const;
export type TerrainDebugView = (typeof TERRAIN_DEBUG_VIEWS)[number];

export interface TerrainSurfaceSlot {
  textureId: string;
  tiling: number;
  tint: string;
  coverage: number;
  threshold: number;
  softness: number;
}

export interface TextureBombingSettings {
  cells: number;
  scaleMin: number;
  scaleMax: number;
  offset: number;
  rotation: number;
  mirror: number;
  cellBlend: number;
}

export interface FbmSettings {
  scale: number;
  strength: number;
  octaves: number;
  lacunarity: number;
  gain: number;
}

export interface WarpSettings {
  scale: number;
  strength: number;
  secondaryScale: number;
}

export interface SurfaceBlendSettings {
  macroTint: number;
  edgeBreakup: number;
}

export interface DetailSettings {
  tiling: number;
  diffuse: number;
  bump: number;
  roughness: number;
}

export interface PbrSettings {
  baseRoughness: number;
  ao: number;
  metallic: number;
}

export interface GroundCoverSettings {
  count: number;
  variant: number;
  spread: number;
  offsetX: number;
  offsetZ: number;
  groundOffset: number;
  width: number;
  height: number;
  scaleVariation: number;
  colorVariation: number;
  alphaCutoff: number;
  crossedAngle: number;
  cropPadding: number;
}

export interface WindSettings {
  noisePatchSize: number;
  tiltDegrees: number;
  speed: number;
  azimuth: number;
  directionBias: number;
  bendExponent: number;
}

export interface InteractionSettings {
  sphereRadius: number;
  pushStrength: number;
  squashStrength: number;
  maxTiltDegrees: number;
  groundClearance: number;
}

export interface LightingSettings {
  ambient: number;
  ambientColor: string;
  skylight: number;
  sun: number;
  sunColor: string;
  sunAzimuth: number;
  sunElevation: number;
  /** World-space clearance required before terrain counts as an occluder. */
  terrainShadowBias: number;
  /** World-space half-width of the terrain visibility threshold. */
  terrainShadowSoftness: number;
  /** Maximum horizontal distance searched toward the sun. */
  terrainShadowDistance: number;
}

export type PostProcessingBlurQuality = 'low' | 'medium' | 'high';

export interface PostProcessingSettings {
  brightness: number;
  contrast: number;
  hueDegrees: number;
  saturation: number;
  warmth: number;
  depthOfFieldEnabled: boolean;
  focusOffset: number;
  fStop: number;
  blurQuality: PostProcessingBlurQuality;
  bloomEnabled: boolean;
  bloomWeight: number;
  bloomThreshold: number;
}

export function estimateTextureSamples(config: { stages: Record<TerrainStageKey, boolean> }): number {
  let samples = 1;
  if (config.stages.detailPbr) samples += 3;
  return samples;
}

export function shaderVariantKey(
  config: { stages: Record<TerrainStageKey, boolean>; groundColorExpr: ColorExpr | null; fbm: { octaves: number } },
  referenceMode = false,
): string {
  if (referenceMode) return 'production-reference';
  const stages = TERRAIN_STAGE_KEYS.filter((key) => config.stages[key]).join('+') || 'base';
  const ground = config.groundColorExpr ? '+procGround' : '';
  return `${stages}${ground}:o${config.stages.fbm ? config.fbm.octaves : 0}`;
}

export interface GrassPlacementParams {
  density: number;
  groundOffset: number;
  scaleVariation: number;
  tiltDegrees: number;
  bendHeightInfluence: number;
  bendJitterDegrees: number;
  tiltVariationDegrees: number;
  tiltDirectionJitterDegrees: number;
  growthHeightVariation: number;
  growthMinimumHeightScale: number;
  growthDensityVariation: number;
  growthDensityExponent: number;
  tiltWindInfluence: number;
  bendWindInfluence: number;
  /** Base wind response before the separate tilt/bend amplitudes. */
  windInfluence: number;
  /** Per-blade attenuation spread: 0 preserves the authored response. */
  windInfluenceRandomness: number;
  seed: number;
  directionDegrees: number;
  bendModifier: number;
}

// ---------------------------------------------------------------------------
// CompiledMeadow: the versionless artifact the engine renders. It is derived
// data — the graph document is the persisted authority — and every spatial
// input is a concrete FieldExpr tree (the compiler bakes all seed salting, so
// the engine never synthesizes fallbacks).
// ---------------------------------------------------------------------------

// --- Grass decomposition: model (geometry), material (appearance), and the
// --- layer itself (placement). Each is its own node in the graph.

export interface OrigamiBladeParams {
  width: number;
  /** Root-to-tip outline shape: 0 is linear; 1 is elliptical. */
  outlineCurvature: number;
  topWidth: number;
  height: number;
  /** Number of vertical ribbon segments shared by every thin instance. */
  segments: number;
  /** Interior-row placement: 0 collapses at the tip; 1 is equally spaced. */
  subdivisionDistribution: number;
  /** Final-segment kink: 0 continues straight; 90 applies the full droop. */
  tipAngleDegrees: number;
  tipDropRatio: number;
}

export const MIN_BLADE_SEGMENTS = 1;
export const MAX_BLADE_SEGMENTS = 12;
export const DEFAULT_FOLIAGE_FIELD_SIZE = 104;

export function normalizeBladeSegments(value: number): number {
  if (!Number.isFinite(value)) return MIN_BLADE_SEGMENTS;
  return Math.max(MIN_BLADE_SEGMENTS, Math.min(MAX_BLADE_SEGMENTS, Math.round(value)));
}

export function defaultBladeModelParams(): OrigamiBladeParams {
  return {
    width: 0.24,
    outlineCurvature: 0.25,
    topWidth: 0.01,
    height: 3.8,
    segments: 6,
    subdivisionDistribution: 0.5,
    tipAngleDegrees: 26,
    tipDropRatio: 0.25,
  };
}

export function defaultGrassPlacementParams(): GrassPlacementParams {
  return {
    density: 14.8,
    groundOffset: 0.02,
    scaleVariation: 0.92,
    tiltDegrees: 0,
    bendHeightInfluence: 0,
    bendJitterDegrees: 0,
    tiltVariationDegrees: 7,
    tiltDirectionJitterDegrees: 90,
    growthHeightVariation: 1.2,
    growthMinimumHeightScale: 0.6,
    growthDensityVariation: 0.75,
    growthDensityExponent: 4.6,
    tiltWindInfluence: 0.94,
    bendWindInfluence: 0.58,
    windInfluence: 1,
    windInfluenceRandomness: 0,
    seed: 1337,
    directionDegrees: 0,
    bendModifier: 1,
  };
}

/** List-ready: future kinds ('imported', …) and multi-model random pick slot in here. */
export type ModelSpec = { kind: 'origami'; params: OrigamiBladeParams };

// --- Foliage decomposition: model (a catalog geometry + its UV regions),
// --- UV map (region colors baked into the model's albedo), and the layer
// --- itself (placement). Each is its own node in the graph.

/**
 * The Foliage Model node's compiled form. `params` holds only the selected
 * catalog entry's geometry keys. Future { kind: 'imported', url } slots in
 * beside 'catalog'.
 */
export type FoliageModelSpec = { kind: 'catalog'; model: FoliageModelId; params: Record<string, number> };

/** Converts an authored per-square-world-unit density into a total for a square field. */
export function countForFieldDensity(density: number, fieldSize: number): number {
  const safeDensity = Number.isFinite(density) ? Math.max(0, density) : 0;
  const safeFieldSize = Number.isFinite(fieldSize) ? Math.max(0, fieldSize) : 0;
  return Math.round(safeDensity * safeFieldSize * safeFieldSize);
}

/**
 * The foliage layer's placement params: the union of both placement styles'
 * knobs so switching the connected model never loses authored values. The
 * catalog entry's placementStyle decides which subset the renderer reads.
 */
export interface FoliagePlacementParams {
  seed: number;
  /** Whether this layer is registered with the sun shadow map. */
  castShadows: boolean;
  /** Uniform flower-head scale before per-instance variation. */
  sizeModifier: number;
  /** Clump centers per square world unit. */
  clumpDensity: number;
  clumpRadius: number;
  scaleVariation: number;
  windInfluence: number;
  roughness: number;
  /** Per-instance hue/brightness variation via the instance color buffer. */
  colorVariation: number;
  // 'heads' style (flower scatter at grass-top):
  /** Flower heads per square world unit. */
  density: number;
  tiltDegrees: number;
  /** World-space head elevation represented by a white Height field. */
  maximumHeight: number;
  // 'rosettes' style (plant/fan clumps at ground):
  minPlantsPerClump: number;
  maxPlantsPerClump: number;
  minLeavesPerPlant: number;
  maxLeavesPerPlant: number;
  plantSpacing: number;
  yawJitterDegrees: number;
  groundOffset: number;
}

export interface FoliagePlacementCounts {
  headCount: number;
  clumpCount: number;
}

/** Direct flower-height mapping: black is ground, white is maximumHeight. */
export function flowerHeadHeight(maximumHeight: number, fieldValue: number): number {
  const safeMaximum = Number.isFinite(maximumHeight) ? Math.max(0, maximumHeight) : 0;
  const field = Number.isFinite(fieldValue) ? Math.max(0, Math.min(1, fieldValue)) : 0;
  return safeMaximum * field;
}

/** Resolves the density-authored totals while retaining each placement program's invariants. */
export function foliagePlacementCounts(
  params: Pick<FoliagePlacementParams, 'density' | 'clumpDensity'>,
  style: 'heads' | 'rosettes',
  fieldSize: number,
): FoliagePlacementCounts {
  const headCount = style === 'heads' ? countForFieldDensity(params.density, fieldSize) : 0;
  const requestedClumps = countForFieldDensity(params.clumpDensity, fieldSize);
  return {
    headCount,
    clumpCount:
      style === 'heads'
        ? headCount > 0
          ? Math.max(1, Math.min(headCount, requestedClumps))
          : 0
        : requestedClumps,
  };
}

/**
 * The default placement union: shared keys take the selected plant style's
 * values while the common placement keys remain complete for every node.
 */
export function defaultFoliagePlacementParams(style: 'heads' | 'rosettes'): FoliagePlacementParams {
  const heads = {
    clumpDensity: 20 / DEFAULT_FOLIAGE_FIELD_SIZE ** 2,
    clumpRadius: 4.5,
    scaleVariation: 0.3,
    windInfluence: 1.04,
    roughness: 0.68,
    colorVariation: 0,
  };
  const rosettes = {
    clumpDensity: 16 / DEFAULT_FOLIAGE_FIELD_SIZE ** 2,
    clumpRadius: 5,
    scaleVariation: 0.22,
    windInfluence: 0.55,
    roughness: 0.66,
    colorVariation: 0.4,
  };
  return {
    seed: 1337,
    castShadows: true,
    sizeModifier: 1,
    ...(style === 'heads' ? heads : rosettes),
    density: 280 / DEFAULT_FOLIAGE_FIELD_SIZE ** 2,
    tiltDegrees: 10,
    maximumHeight: 3.04,
    minPlantsPerClump: 3,
    maxPlantsPerClump: 8,
    minLeavesPerPlant: 3,
    maxLeavesPerPlant: 5,
    plantSpacing: 1.75,
    yawJitterDegrees: 15,
    groundOffset: 0.03,
  };
}

export const BLADE_SHADING_MODES = ['inherit', 'pbr', 'illustration'] as const;
export type BladeShadingMode = (typeof BLADE_SHADING_MODES)[number];

/**
 * Inline params of the Blade Material node (appearance fallbacks + uniforms).
 * Tint spatial shape has no inline fallback — the tint port is either wired
 * to a visible texture node or neutral; only the amplitude knobs live here.
 */
export interface BladeMaterialParams {
  /**
   * Which shading pipeline this layer's blades use: 'inherit' follows the
   * scene's ground shading; 'pbr' keeps the physical light response even in
   * an illustration scene (contour PLACEMENT still follows the scene mode).
   */
  shadingMode: BladeShadingMode;
  rootColor: string;
  tipColor: string;
  glintColor: string;
  diffuseEnabled: boolean;
  specularEnabled: boolean;
  translucencyEnabled: boolean;
  translucencyStrength: number;
  darkSideAmbientBoost: number;
  roughness: number;
  specularIntensity: number;
  glintSpread: number;
  glintTipBias: number;
  diffuseDirectionality: number;
  rootOcclusion: number;
  viewFacing: number;
  /**
   * Illustration-only "fake alpha" highlight: the tip color mixes in from
   * highlightFadeStart to highlightFadeEnd (fractions of blade height) at up
   * to highlightBlend strength, masked to the lit side. The lower blade stays
   * painted as the ground beneath it, so roots melt away without alpha
   * blending. 0 disables; the PBR path ignores all three.
   */
  highlightBlend: number;
  highlightFadeStart: number;
  highlightFadeEnd: number;
}

export function defaultBladeMaterialParams(): BladeMaterialParams {
  return {
    shadingMode: 'inherit',
    rootColor: '#47832f',
    tipColor: '#a2df58',
    glintColor: '#fffca3',
    diffuseEnabled: true,
    specularEnabled: true,
    translucencyEnabled: true,
    translucencyStrength: 1.2,
    darkSideAmbientBoost: 1.5,
    roughness: 1,
    specularIntensity: 0.06,
    glintSpread: 0.37,
    glintTipBias: 0.85,
    diffuseDirectionality: 1,
    rootOcclusion: 0,
    viewFacing: 1,
    highlightBlend: 0,
    highlightFadeStart: 0.35,
    highlightFadeEnd: 0.7,
  };
}

/** The compiled appearance program: params plus resolved color/tint sources. */
export interface CompiledBladeMaterial extends BladeMaterialParams {
  kind: 'standard';
  rootColorExpr: ColorExpr;
  tipColorExpr: ColorExpr;
}

export interface CompiledGrassLayer {
  id: string;
  kind: 'blades';
  enabled: boolean;
  params: GrassPlacementParams;
  models: ModelSpec[];
  material: CompiledBladeMaterial;
  /**
   * tiltDirection: an RGB map — RG pack the facing direction (dir =
   * channel*2-1 → yaw), B directly adds 0-90 degrees to the default tilt.
   * scale/bend are null when unconnected — null selects the per-blade random
   * channel, which a deliberately connected constant field does not.
   */
  fields: {
    height: FieldExpr;
    density: FieldExpr;
    tiltDirection: VectorExpr;
    windInfluence: FieldExpr;
    scale: FieldExpr | null;
    bend: FieldExpr | null;
  };
}

/**
 * The unified flower/shrub layer: which plant it is comes from the selected
 * catalog model, its coloring from the UV map's region colors (baked into the
 * model's albedo texture), and only placement stays inline.
 */
export interface CompiledPlantLayer {
  id: string;
  kind: 'foliage';
  enabled: boolean;
  params: FoliagePlacementParams;
  model: FoliageModelSpec;
  /** regionId → hex; missing regions fall back to the catalog defaults. */
  uvMap: Record<string, string>;
  fields: { height: FieldExpr };
  /** Optional positional color replacing the model albedo near each root. */
  rootColorExpr: ColorExpr | null;
}

/** Generic geometry source consumed by the Shrub Clump node. */
export interface ShrubShapeParams {
  source: 'capsule' | 'asset';
  /** Project-relative GLB path or registered asset id. Empty for capsules. */
  assetRef: string;
  pivotMode: 'bounds-center' | 'asset-origin';
  /** Capsule radius; ignored for asset sources. */
  radius: number;
  /** Capsule silhouette smoothing passes; ignored for asset sources. */
  subdivisions: number;
  /** Capsule rings along its long axis; ignored for asset sources. */
  crossSections: number;
  /** World units between capsule rings; ignored for asset sources. */
  sectionSpacing: number;
  /** Per-axis transform baked before surface-area sampling. */
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export function defaultShrubShapeParams(): ShrubShapeParams {
  return {
    source: 'capsule',
    assetRef: '',
    pivotMode: 'bounds-center',
    radius: 1.2,
    subdivisions: 2,
    crossSections: 1,
    sectionSpacing: 0.6,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
  };
}

/**
 * How branch tips turn into a rendered canopy:
 * - 'clumps' (v11): tips condense into per-tip clump instances.
 * - 'blob' (v12): tips become metaballs; one iso-surface hull per canopy
 *   carries the foliage and lights as a single soft volume.
 */
export const SHRUB_CANOPY_STYLES = ['clumps', 'blob'] as const;
export type ShrubCanopyStyle = (typeof SHRUB_CANOPY_STYLES)[number];

/** Public shrub detail policies; `custom` uses the authored pixel thresholds. */
export const SHRUB_LOD_MODES = ['automatic', 'full', 'custom'] as const;
export type ShrubLodMode = (typeof SHRUB_LOD_MODES)[number];

/** Whether shrub shadow casters follow LOD, stay enabled, or stay disabled. */
export const SHRUB_SHADOW_MODES = ['automatic', 'always', 'off'] as const;
export type ShrubShadowMode = (typeof SHRUB_SHADOW_MODES)[number];

/** Where resolved shrub clumps are placed and how they build a canopy. */
export interface ShrubPlacementParams {
  seed: number;
  /** Shrubs per square world unit. */
  density: number;
  /** Height of the shape pivot above the ground. */
  centerHeight: number;
  /** Per-shrub uniform scale jitter (0 = identical shrubs). */
  scaleVariation: number;
  /** Maximum stack height in lobes; resolved growth height picks the tier. */
  clusterLobes: number;
  clusterSpread: number;
  clusterLift: number;
  clusterDecay: number;
  clusterShade: number;
  canopyStyle: ShrubCanopyStyle;
  /** Pure white in the density field lets growth reach this tall. */
  canopyHeight: number;
  seedSpacing: number;
  branchIterations: number;
  branchSpread: number;
  branchLift: number;
  /** Ground-hugging growth: high tips arch over and crawl outward; 0 = legacy. */
  branchSettle: number;
  /** Blob-mode metaball neck width; unused in clumps mode. */
  blobSmoothness: number;
  /** Blob-mode Surface Nets cell clamp per axis; unused in clumps mode. */
  blobResolution: number;
  /** Tip space-competition radius × shape radius; 0 = legacy growth. */
  branchCrowding: number;
  /** Clumps-mode only: blob mode gets ovals from chained metaballs. */
  ovalTendency: number;
  /** Clumps-mode only. */
  clumpMerge: number;
  patchShade: number;
  /** Bush-level lean response to the global wind tilt (0 = rigid bush). */
  windInfluence: number;
  /** Per-bush attenuation spread: 0 preserves the authored response. */
  windInfluenceRandomness: number;
  /** Automatic projected-size LOD, forced full detail, or authored thresholds. */
  lodMode: ShrubLodMode;
  /** Multiplier on projected size before the LOD thresholds are evaluated. */
  lodBias: number;
  /** Custom-mode projected diameter at or above which full detail is used. */
  fullDetailPixels: number;
  /** Custom-mode projected diameter at or above which reduced detail is used. */
  reducedDetailPixels: number;
  /** Custom-mode projected diameter below which the shrub is culled. */
  cullBelowPixels: number;
  /** Automatic follows LOD; always/off override shrub shadow casting. */
  shadows: ShrubShadowMode;
}

export function defaultShrubPlacementParams(): ShrubPlacementParams {
  return {
    seed: 1337,
    density: 0.002,
    centerHeight: 1.1,
    scaleVariation: 0.25,
    clusterLobes: 1,
    clusterSpread: 0.8,
    clusterLift: 0.55,
    clusterDecay: 0.75,
    clusterShade: 0.45,
    canopyStyle: 'clumps',
    canopyHeight: 6,
    seedSpacing: 4,
    branchIterations: 4,
    branchSpread: 0.5,
    branchLift: 0.35,
    branchSettle: 0,
    blobSmoothness: 0.6,
    blobResolution: 40,
    branchCrowding: 0,
    ovalTendency: 0.7,
    clumpMerge: 0,
    patchShade: 0.35,
    windInfluence: 0.35,
    windInfluenceRandomness: 0.5,
    lodMode: 'automatic',
    lodBias: 1,
    fullDetailPixels: 24,
    reducedDetailPixels: 8,
    cullBelowPixels: 2,
    shadows: 'automatic',
  };
}

/** Surface population, paint, core, and highlight-leaf settings for one clump. */
export interface ShrubClumpParams {
  /** Separate from layer placement so the same clump scatters identically everywhere. */
  surfaceSeed: number;
  /** 0 = low-discrepancy surface sampling, 1 = fully seeded random sampling. */
  distributionJitter: number;
  /** World-unit noise displacement of the clump/hull surface (0 = smooth). */
  surfaceJitter: number;
  /** Wavelength of the surface-jitter noise in world units. */
  surfaceJitterScale: number;
  /** Card quads per transformed square world unit. */
  tuftDensity: number;
  tuftSize: number;
  tuftSizeJitter: number;
  cardRollJitterDegrees: number;
  cardOffset: number;
  cardOffsetJitter: number;
  maskTiling: number;
  erosionWidth: number;
  tintColor: string;
  tintStrength: number;
  bandCount: number;
  litColor: string;
  darkColor: string;
  cardBandOffset: number;
  cardJagScale: number;
  cardJagStrength: number;
  rimStrength: number;
  rimWidth: number;
  coreScale: number;
  coreOffset: number;
  coreBandOffset: number;
  coreJagScale: number;
  coreJagStrength: number;
  /** Highlight-leaf quads per transformed square world unit. */
  leafDensity: number;
  leafSize: number;
  leafSizeJitter: number;
  leafRollJitterDegrees: number;
  leafFacingJitterDegrees: number;
  leafColor: string;
  leafOffset: number;
  leafOffsetJitter: number;
  leafSunFocus: number;
  leafContourAngle: number;
  /** Per-card flutter amplitude in world units (each dab = a tiny blade). */
  cardSway: number;
  /** Highlight-leaf flutter amplitude in world units. */
  leafSway: number;
  /** Per-card stiffness + frequency spread (0 = every card in lockstep). */
  swayJitter: number;
  /** Flutter oscillations per second at jitter 0. */
  flutterSpeed: number;
}

export function defaultShrubClumpParams(): ShrubClumpParams {
  return {
    surfaceSeed: 1337,
    distributionJitter: 0.5,
    surfaceJitter: 0,
    surfaceJitterScale: 1,
    tuftDensity: 5,
    tuftSize: 0.9,
    tuftSizeJitter: 0.25,
    cardRollJitterDegrees: 180,
    cardOffset: 0,
    cardOffsetJitter: 0,
    maskTiling: 1,
    erosionWidth: 0.35,
    tintColor: '#c9e06b',
    tintStrength: 0.35,
    bandCount: 2,
    litColor: '#4f9e35',
    darkColor: '#1f5c33',
    cardBandOffset: 0,
    cardJagScale: 0.6,
    cardJagStrength: 0.28,
    rimStrength: 0.3,
    rimWidth: 0.35,
    coreScale: 0.9,
    coreOffset: 0,
    coreBandOffset: 0,
    coreJagScale: 0.45,
    coreJagStrength: 0.16,
    leafDensity: 2.2,
    leafSize: 0.3,
    leafSizeJitter: 0.25,
    leafRollJitterDegrees: 180,
    leafFacingJitterDegrees: 20,
    leafColor: '#eaf7a0',
    leafOffset: 0.15,
    leafOffsetJitter: 0,
    leafSunFocus: 0.5,
    leafContourAngle: 60,
    cardSway: 0.06,
    leafSway: 0.09,
    swayJitter: 0.6,
    flutterSpeed: 1.2,
  };
}

/** The compiled shape is already strict/latest-only, so it needs no legacy normalization. */
export type ShrubSurfaceSpec = ShrubShapeParams;

export interface CompiledShrubLayer {
  id: string;
  kind: 'shrub';
  enabled: boolean;
  placement: ShrubPlacementParams;
  surface: ShrubSurfaceSpec;
  clump: ShrubClumpParams;
  fields: {
    density: FieldExpr;
    /** Normalized 0-1 ceiling multiplier sampled by shrub growth. */
    height: FieldExpr;
    cardAlpha: FieldExpr | null;
    cardTint: FieldExpr | null;
    leafAlpha: FieldExpr | null;
  };
  /** Band gradient stops (dark to lit); null falls back to clump colors. */
  gradientStops: ColorStop[] | null;
  /** True when density is wired, enabling connected-patch canopy growth. */
  densityWired: boolean;
}

export type CompiledFoliageLayer = CompiledGrassLayer | CompiledPlantLayer | CompiledShrubLayer;

export interface CompiledGroundDisplacement {
  /** Normalized authored field; the renderer clamps its result to 0-1. */
  field: FieldExpr;
  /** Upward-only world-space displacement applied to a white field value. */
  maxHeight: number;
  /** Whether physics consumers use the displaced surface instead of y=0. */
  applyToPhysics: boolean;
}

export interface CompiledMeadow {
  /** Terrain bombing + wind phase only; foliage layers carry their own seeds. */
  seed: number;
  /** Side length of the square every foliage layer scatters over (world units). */
  fieldSize: number;
  stages: Record<TerrainStageKey, boolean>;
  slots: [TerrainSurfaceSlot, TerrainSurfaceSlot, TerrainSurfaceSlot, TerrainSurfaceSlot];
  bombing: TextureBombingSettings;
  fbm: FbmSettings;
  warp: WarpSettings;
  /** Null leaves the ordinary surface-slot material active. */
  groundColorExpr: ColorExpr | null;
  /** 'illustration' swaps the terrain to the painted-band material. */
  groundShading: GroundShadingMode;
  illustration: IllustrationGroundSettings;
  /** Authored shade tint ramp stops; null falls back to the flat shade color. */
  shadeRampStops: ColorStop[] | null;
  /** Shadow-texture field (0.5 neutral) applied inside shaded areas; null is neutral. */
  shadeNoiseExpr: FieldExpr | null;
  /** Null keeps both the rendered and physical ground flat. */
  groundDisplacement: CompiledGroundDisplacement | null;
  blend: SurfaceBlendSettings;
  detail: DetailSettings;
  pbr: PbrSettings;
  cover: GroundCoverSettings;
  wind: WindSettings;
  interaction: InteractionSettings;
  lighting: LightingSettings;
  postProcessing: PostProcessingSettings;
  layers: CompiledFoliageLayer[];
}
