import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { PointerDragBehavior } from '@babylonjs/core/Behaviors/Meshes/pointerDragBehavior.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import '@babylonjs/core/Engines/AbstractEngine/abstractEngine.timeQuery.js';
import '@babylonjs/core/Engines/Extensions/engine.query.js';
import { PointerEventTypes, PointerInfo } from '@babylonjs/core/Events/pointerEvents.js';
import { EngineInstrumentation } from '@babylonjs/core/Instrumentation/engineInstrumentation.js';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import { GizmoManager } from '@babylonjs/core/Gizmos/gizmoManager.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import type { Light } from '@babylonjs/core/Lights/light.js';
import { HighlightLayer } from '@babylonjs/core/Layers/highlightLayer.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { EquiRectangularCubeTexture } from '@babylonjs/core/Materials/Textures/equiRectangularCubeTexture.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Frustum } from '@babylonjs/core/Maths/math.frustum.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateScreenshotAsync } from '@babylonjs/core/Misc/screenshotTools.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo.js';
import '@babylonjs/core/Culling/ray.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import '@babylonjs/loaders/glTF/index.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/core/Rendering/edgesRenderer.js';
import { UtilityLayerRenderer } from '@babylonjs/core/Rendering/utilityLayerRenderer.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import { DepthOfFieldEffectBlurLevel } from '@babylonjs/core/PostProcesses/depthOfFieldEffect.js';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess.js';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js';
import { experimentAssetUrl } from '../asset-url.js';
import { bladeDebugFieldForView, generateBladeDebugTextureData } from './blade-debug-texture.js';
import {
  bladeDarkSideAmbientWeight,
  bladeDiffuseLightResponse,
  transformBladeInstanceNormal,
} from './blade-lighting-math.js';
import {
  buildBentBladeRows,
  buildBladeBendProfile,
  buildBladeVertexData,
  type BladeBendProfile,
  type BladeVertexData,
} from './blade-geometry.js';
import {
  BladeLightingPlugin,
  type BladeAmbientBoostSettings,
} from './blade-lighting-plugin.js';
import {
  bladeDensityProbability,
  bladeTiltRadians,
  bladeWindInfluenceMultiplier,
} from './blade-patch-noise.js';
import { compileColorExpr, compileFieldExpr, compileVectorExpr } from './field-expr.js';
import {
  FOLIAGE_CATALOG,
  type FoliageAlbedo,
  type FoliageCatalogEntry,
  type FoliageModelId,
} from './foliage-catalog.js';
import {
  generateFieldTextureData,
  generateGroundTextureData,
  generateShadeRampTextureData,
  SHADE_RAMP_TEXTURE_RESOLUTION,
} from './ground-color.js';
import {
  IllustrationBladeMaterial,
  IllustrationGroundMaterial,
  ShrubCoreMaterial,
  ShrubDepthMaterial,
  ShrubIllustrationMaterial,
  ShrubLeafMaterial,
  type ShrubWindConfig,
} from './illustration-material.js';
import { ShadowDepthWrapper } from '@babylonjs/core/Materials/shadowDepthWrapper.js';
import {
  buildShrubSurface,
  buildShrubCapsule,
  buildShrubClusterCore,
  buildShrubLeafTemplate,
  buildShrubStack,
  buildShrubTemplate,
  displaceShrubSurface,
  subsetShrubTemplate,
  transformShrubSurface,
  type ShrubClusterData,
  type ShrubSurfaceMesh,
  type ShrubTemplateData,
} from './shrub-geometry.js';
import {
  ShrubAssetGeometryCache,
  type ShrubAssetLoadState,
} from './shrub-asset.js';
import {
  MAX_SHRUB_SCALE_BUCKETS,
  MAX_SHRUB_TEMPLATE_QUADS,
  shrubScaleBucketIndex,
  shrubScaleBucketRepresentative,
} from './shrub-scale-buckets.js';
import {
  classifyShrubLod,
  projectedSphereDiameterPixels,
  SHRUB_LOD_CARD_RATIO,
  SHRUB_LOD_LEAF_RATIO,
  type ShrubLodLevel,
} from './shrub-lod.js';
import {
  BranchCrowdIndex,
  collectSkeletonBalls,
  detectShrubPatches,
  growBranchSkeleton,
  mergeTipsIntoClumps,
  plantPatchSeeds,
  type BranchTip,
  type ShrubPatch,
  type SkeletonBallSource,
} from './shrub-canopy.js';
import { buildCanopyHull, type CanopyHullBall } from './shrub-hull.js';
import {
  contourPlacementWeight,
  illustrationBandThreshold,
  terrainSunDirection,
} from './illustration-shading-math.js';
import {
  createGroundNormalField,
  generateGroundNormalTextureData,
  TERRAIN_NORMAL_TEXTURE_RESOLUTION,
  TERRAIN_WORLD_SIZE,
  type GroundNormalField,
} from './terrain-normal.js';
import { cameraRelativeGroundDirection, encodeCrushDirection } from './interaction-motion.js';
import { TERRAIN_REFERENCE_ASSETS } from './catalog.js';
import {
  estimateTextureSamples,
  countForFieldDensity,
  flowerHeadHeight,
  foliagePlacementCounts,
  shaderVariantKey,
  type CompiledGrassLayer,
  type CompiledMeadow,
  type CompiledPlantLayer,
  type CompiledShrubLayer,
  type GroundShadingMode,
  type IllustrationGroundSettings,
  type InteractionSettings,
  type LightingSettings,
  type PostProcessingSettings,
  type TerrainDebugView,
  type WindSettings,
} from './config.js';
import { PainterlyShaderMaterialPlugin } from './terrain-plugin.js';
import { FrameCadenceTracker, passesSixtyHertzCadence } from './frame-cadence.js';
import { FrameUniforms } from './frame-uniforms.js';
import {
  createDefaultWorldEditorState,
  groundEditorCube,
  normalizeWorldEditorState,
  type EditorCubeTool,
  type WorldEditorState,
} from './world-editor.js';
import { CAMERA_PRESETS, type CameraPreset } from './camera-presets.js';
import {
  SHOWCASE_CYLINDER_DIAMETER,
  SHOWCASE_CYLINDER_HEIGHT,
  SHOWCASE_OBJECT_IDS,
  createDefaultShowcaseMaterialState,
  normalizeShowcaseMaterialState,
  type ShowcaseMaterialState,
  type ShowcaseObjectId,
  type ShowcasePreviewMode,
} from './showcase-material.js';
import {
  ShowcasePbrBevelNormalPlugin,
  showcaseBevelNormalProfile,
} from './showcase-bevel-normal.js';
import {
  DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
  ShowcaseEffectsPipeline,
  type ShowcaseEffectsDebugView,
} from './showcase-effects-pipeline.js';
import {
  ShowcaseProbeScheduler,
  type ShowcaseProbeCaptureRequest,
} from './showcase-probe-scheduler.js';
import { encodeShowcaseObjectId } from './showcase-object-id.js';
import {
  applyPainterlyBevelNormal,
  applyPainterlyParams,
  createPainterlyReflectionMaterial,
} from '../reflection/painterly-material.js';
import {
  applyScreenSpaceOutlineParams,
  createScreenSpaceOutlineMaterial,
} from '../reflection/screen-space-outline.js';
import { createTestObjects } from '../reflection/test-objects.js';
import {
  MEADOW_SKYBOX_CATALOG,
  type MeadowSkyboxId,
} from './skybox.js';

const STOP_SIGN_PROP = {
  x: -34,
  z: -18,
  height: 21.45,
} as const;

export { CAMERA_PRESETS };
export type { CameraPreset };

interface PresentationBounds {
  minimumX: number;
  maximumX: number;
  minimumZ: number;
  maximumZ: number;
}

const GLOBAL_COLOR_GRADE_SHADER = 'terrainGlobalColorGrade';
ShaderStore.ShadersStore[`${GLOBAL_COLOR_GRADE_SHADER}PixelShader`] = `
  precision highp float;
  varying vec2 vUV;
  uniform sampler2D textureSampler;
  uniform float brightness;
  uniform float contrast;
  uniform float hueRadians;
  uniform float saturation;
  uniform float warmth;

  vec3 rotateHue(vec3 color, float angle) {
    float y = dot(color, vec3(0.299, 0.587, 0.114));
    float i = dot(color, vec3(0.596, -0.274, -0.322));
    float q = dot(color, vec3(0.211, -0.523, 0.312));
    float cosine = cos(angle);
    float sine = sin(angle);
    float rotatedI = i * cosine - q * sine;
    float rotatedQ = i * sine + q * cosine;
    return vec3(
      y + 0.956 * rotatedI + 0.621 * rotatedQ,
      y - 0.272 * rotatedI - 0.647 * rotatedQ,
      y - 1.106 * rotatedI + 1.703 * rotatedQ
    );
  }

  void main(void) {
    vec4 source = texture2D(textureSampler, vUV);
    vec3 color = max(source.rgb, vec3(0.0));
    color *= brightness;
    color = (color - vec3(0.5)) * contrast + vec3(0.5);
    color = rotateHue(color, hueRadians);
    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luminance), color, saturation);
    vec3 warmed = color * vec3(1.0 + warmth * 0.18, 1.0 + warmth * 0.04, 1.0 - warmth * 0.18);
    float warmedLuminance = max(dot(warmed, vec3(0.2126, 0.7152, 0.0722)), 0.0001);
    color = warmed * (max(luminance, 0.0001) / warmedLuminance);
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), source.a);
  }
`;

interface GroundedProp {
  name: string;
  root: TransformNode;
  meshes: AbstractMesh[];
  x: number;
  z: number;
  flatY: number;
  visible: boolean;
}

export interface PainterlyShaderDiagnostics {
  fps: number;
  frameMs: number;
  frameP95Ms: number;
  frameP99Ms: number;
  frameMaxMs: number;
  framesOver25Ms: number;
  framesOver33Ms: number;
  gpuFrameMs: number;
  drawCalls: number;
  activeMeshes: number;
  textures: number;
  showcaseEffectsActive: boolean;
  showcaseSourceAttachments: number;
  showcaseProbeDirty: number;
  showcaseProbeQueued: number;
  showcaseProbeInFlight: boolean;
  shaderVariant: string;
  textureSamples: number;
  groundCoverInstances: number;
  bladeCoverInstances: number;
  flowerCoverInstances: number;
  leafCoverInstances: number;
  shrubCoverInstances: number;
  shrubVisibleInstances: number;
  shrubCulledInstances: number;
  shrubNearInstances: number;
  shrubMidInstances: number;
  shrubFarInstances: number;
  shrubCardCount: number;
  shrubLeafCardCount: number;
  shrubVisibleCardCount: number;
  shrubVisibleLeafCardCount: number;
  shrubVisibleCoreTriangles: number;
  shrubActiveVariants: number;
  shrubShadowCasters: number;
  shrubScaleBuckets: number;
  shrubSurfaceArea: number;
  shrubBuildMs: number;
  shrubLoadState: ShrubAssetLoadState;
  shrubSurfaceWarning: string | null;
  shrubDensityBudgetScale: number;
  shaderCompileMs: number;
  groundNormalStrength: number;
  groundVertices: number;
  ready: boolean;
  bladeRebuilds: number;
  shrubRebuilds: number;
}

export interface TourPresentationStage {
  visibleLayerIds: readonly string[];
  shrubParts: {
    core: boolean;
    cards: boolean;
    leaves: boolean;
  };
}

export interface PainterlyShaderProfileScenario {
  name:
    | 'baseline'
    | 'camera-orbit'
    | 'camera-sweep'
    | 'camera-zoom'
    | 'camera-zoom-no-facing'
    | 'no-shadows'
    | 'no-view-facing'
    | 'no-wind'
    | 'no-interaction'
    | 'no-blades'
    | 'no-flowers'
    | 'no-leaves'
    | 'no-shrubs'
    | 'no-shrub-shadows'
    | 'no-shrub-leaves'
    | 'no-shrub-core'
    | 'shrub-full-detail'
    | 'baseline-repeat';
  samples: number;
  frameMedianMs: number;
  frameP95Ms: number;
  frameP99Ms: number;
  frameMaxMs: number;
  framesOver25Ms: number;
  framesOver33Ms: number;
  gpuMedianMs: number;
  gpuP95Ms: number;
  cpuMedianMs: number;
  drawCallsMedian: number;
  estimatedFps: number;
  savedFrameMedianMs: number;
  savedFrameP95Ms: number;
  savedGpuMedianMs: number;
  savedGpuP95Ms: number;
  shrubVisibleInstances: number;
  shrubCardCount: number;
  shrubLeafCardCount: number;
  shrubCoreTriangles: number;
  shrubActiveVariants: number;
  shrubShadowCasters: number;
}

export interface PainterlyShaderProfileSuite {
  capturedAt: string;
  renderer: string;
  resolution: string;
  hardwareScaling: number;
  bladeInstances: number;
  flowerInstances: number;
  leafInstances: number;
  shrubInstances: number;
  shrubVisibleInstances: number;
  shrubCardCount: number;
  shrubLeafCardCount: number;
  shrubCoreTriangles: number;
  shrubActiveVariants: number;
  bladeBuildMs: number;
  groundBuildMs: number;
  target60: boolean;
  target90: boolean;
  gpuHeadroom60: boolean;
  gpuHeadroom90: boolean;
  scenarios: PainterlyShaderProfileScenario[];
}

export interface PainterlyShaderStutterSoak {
  capturedAt: string;
  renderer: string;
  resolution: string;
  hardwareScaling: number;
  durationMs: number;
  warmupMs: number;
  bladeInstances: number;
  flowerInstances: number;
  leafInstances: number;
  shrubInstances: number;
  shrubVisibleInstances: number;
  shrubCardCount: number;
  shrubLeafCardCount: number;
  shrubCoreTriangles: number;
  samples: number;
  frameP95Ms: number;
  frameP99Ms: number;
  frameMaxMs: number;
  framesOver25Ms: number;
  framesOver33Ms: number;
  rateOver25Ms: number;
  rateOver33Ms: number;
  gpuP95Ms: number;
  longTaskCount: number;
  longTaskMaxMs: number;
  target60: boolean;
}

function percentile(values: readonly number[], fraction: number): number {
  if (values.length === 0) return 0;
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.min(ordered.length - 1, Math.floor((ordered.length - 1) * fraction))] ?? 0;
}

function rounded(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// FNV-1a over the layer id gives each foliage layer its own deterministic RNG
// stream, so two layers of the same kind never place instances identically.
function hashLayerId(id: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function setAllBladeViewFacing(config: CompiledMeadow, viewFacing: number): void {
  for (const layer of config.layers) if (layer.kind === 'blades') layer.material.viewFacing = viewFacing;
}

function bladeAmbientBoostSettings(
  lighting: LightingSettings,
  strength: number,
): BladeAmbientBoostSettings {
  const azimuth = (lighting.sunAzimuth * Math.PI) / 180;
  const elevation = (lighting.sunElevation * Math.PI) / 180;
  const ambientColor = Color3.FromHexString(lighting.ambientColor).toLinearSpace();
  return {
    strength,
    ambientIntensity: lighting.ambient,
    ambientColor,
    // Direction from the fragment toward the sun; DirectionalLight.direction
    // stores the opposite direction in which the incoming rays travel.
    sunLightDirection: {
      x: Math.cos(elevation) * Math.cos(azimuth),
      y: Math.sin(elevation),
      z: Math.cos(elevation) * Math.sin(azimuth),
    },
  };
}

// Per-apply bundle of the genuinely global systems every foliage layer shares.
interface FoliageGlobals {
  seed: number;
  /** Side length of the square every foliage layer scatters over. */
  fieldSize: number;
  lighting: LightingSettings;
  wind: WindSettings;
  interaction: InteractionSettings;
  terrain: FlatTerrainSurface;
  normalField: GroundNormalField;
  groundShading: GroundShadingMode;
  illustration: IllustrationGroundSettings;
}

// Alpha bounds measured from the low-resolution 4x2 ground-cover atlas. Cropping the
// transparent cell margins makes width/height controls describe visible art
// and lets the bottom of every card sit on the terrain instead of floating.
const COVER_ALPHA_BOUNDS = [
  [10, 62, 119, 101],
  [9, 61, 117, 101],
  [8, 65, 116, 102],
  [4, 51, 114, 101],
  [10, 49, 121, 94],
  [10, 10, 116, 94],
  [10, 52, 111, 94],
  [5, 51, 115, 94],
] as const;
const COVER_ATLAS_WIDTH = 512,
  COVER_ATLAS_HEIGHT = 256,
  COVER_CELL_SIZE = 128;
const INTERACTION_TRAIL_RESOLUTION = 256,
  INTERACTION_TRAIL_WORLD_SIZE = 256;
// The procedural ground texture spans the whole 256-unit field at ~2
// texels/unit — plenty for soft patches, cheap to regenerate on the CPU.
const GROUND_TEXTURE_RESOLUTION = 512;
/** Unwired shadow-texture port: 0.5 is the neutral (no-op) field value. */
const NEUTRAL_SHADE_NOISE_FIELD = { kind: 'constant', value: 0.5 } as const;

function shadeRampBakeKey(config: CompiledMeadow): string {
  return JSON.stringify([config.shadeRampStops, config.illustration.shadeColor]);
}
const BLADE_DEBUG_TEXTURE_RESOLUTION = 512;
const GROUND_WORLD_SIZE = TERRAIN_WORLD_SIZE;
interface FlatTerrainSurface {
  key: 'flat';
  sampleHeight: (x: number, z: number) => number;
}
const FLAT_TERRAIN_SURFACE: FlatTerrainSurface = {
  key: 'flat',
  sampleHeight: () => 0,
};
const FLAT_GROUND_NORMAL_FIELD = createGroundNormalField(null);

class PainterlyGroundCover {
  private meshes: Mesh[] = [];
  private materials: StandardMaterial[] = [];
  private atlas: Texture;
  private buildKey = '';
  instanceCount = 0;

  constructor(private scene: Scene) {
    this.atlas = new Texture(TERRAIN_REFERENCE_ASSETS.coverAtlas, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    this.atlas.hasAlpha = true;
  }

  update(
    config: Pick<CompiledMeadow, 'stages' | 'seed' | 'cover'>,
    terrain: FlatTerrainSurface,
  ): void {
    const key = JSON.stringify([config.stages.groundCover, config.seed, config.cover, terrain.key]);
    if (key === this.buildKey) return;
    this.buildKey = key;
    this.clear();
    if (!config.stages.groundCover || config.cover.count <= 0) return;

    const random = seeded(config.seed ^ 0x51f15e);
    const matrices: Matrix[][] = Array.from({ length: 8 }, () => []);
    let placed = 0;
    while (placed < config.cover.count) {
      const variant =
        config.cover.variant < 0
          ? Math.floor(random() * 8)
          : Math.max(0, Math.min(7, Math.round(config.cover.variant)));
      const scale = 1 + (random() * 2 - 1) * config.cover.scaleVariation;
      const x = config.cover.offsetX + (random() - 0.5) * config.cover.spread;
      const z = config.cover.offsetZ + (random() - 0.5) * config.cover.spread;
      const yaw = random() * Math.PI * 2;
      const width = config.cover.width * scale;
      const height = config.cover.height * scale;
      const matrix = Matrix.Compose(
        new Vector3(width, height, width),
        Quaternion.FromEulerAngles(0, yaw, 0),
        new Vector3(x, terrain.sampleHeight(x, z) + config.cover.groundOffset, z),
      );
      matrices[variant]!.push(matrix);
      placed++;
    }

    for (let variant = 0; variant < 8; variant++) {
      const variation = 1 + (variant / 7 - 0.5) * config.cover.colorVariation;
      const material = new StandardMaterial(`cover-material-${variant}`, this.scene);
      material.diffuseTexture = this.atlas;
      material.useAlphaFromDiffuseTexture = true;
      material.transparencyMode = Material.MATERIAL_ALPHATEST;
      material.alphaCutOff = config.cover.alphaCutoff;
      material.backFaceCulling = false;
      material.twoSidedLighting = true;
      material.specularColor = Color3.Black();
      material.diffuseColor = new Color3(0.78 * variation, 0.82 * variation, 0.68 * variation);
      material.emissiveTexture = this.atlas;
      material.emissiveColor = new Color3(0.12, 0.14, 0.1);
      this.materials.push(material);
      const mesh = this.createVariantCards(variant, config.cover.crossedAngle, config.cover.cropPadding);
      mesh.material = material;
      mesh.doNotSyncBoundingInfo = true;
      if (matrices[variant]!.length > 0) mesh.thinInstanceAdd(matrices[variant]!);
      else mesh.setEnabled(false);
      this.meshes.push(mesh);
    }
    this.instanceCount = this.meshes.reduce((total, mesh) => total + mesh.thinInstanceCount, 0);
  }

  private createVariantCards(variant: number, crossedAngle: number, cropPadding: number): Mesh {
    const positions: number[] = [],
      normals: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    const column = variant % 4,
      row = Math.floor(variant / 4);
    const bounds = COVER_ALPHA_BOUNDS[variant]!;
    const padding = Math.max(0, Math.min(32, cropPadding));
    const cellX = column * COVER_CELL_SIZE,
      cellY = row * COVER_CELL_SIZE;
    const u0 = (cellX + Math.max(0, bounds[0] - padding)) / COVER_ATLAS_WIDTH;
    const u1 = (cellX + Math.min(COVER_CELL_SIZE - 1, bounds[2] + padding) + 1) / COVER_ATLAS_WIDTH;
    const v0 = (cellY + Math.max(0, bounds[1] - padding)) / COVER_ATLAS_HEIGHT;
    const v1 = (cellY + Math.min(COVER_CELL_SIZE - 1, bounds[3] + padding) + 1) / COVER_ATLAS_HEIGHT;
    for (let plane = 0; plane < 2; plane++) {
      const angle = (plane * crossedAngle * Math.PI) / 180;
      const dx = Math.cos(angle) * 0.5,
        dz = Math.sin(angle) * 0.5;
      const nx = -Math.sin(angle),
        nz = Math.cos(angle),
        base = positions.length / 3;
      positions.push(-dx, 0, -dz, dx, 0, dz, dx, 1, dz, -dx, 1, -dz);
      normals.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz);
      uvs.push(u0, v1, u1, v1, u1, v0, u0, v0);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const mesh = new Mesh(`cover-${variant}`, this.scene);
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.uvs = uvs;
    data.indices = indices;
    data.applyToMesh(mesh);
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    return mesh;
  }

  private clear(): void {
    for (const mesh of this.meshes) mesh.dispose();
    for (const material of this.materials) material.dispose(false, false);
    this.meshes = [];
    this.materials = [];
    this.instanceCount = 0;
  }

  dispose(): void {
    this.clear();
    this.atlas.dispose();
  }
}

/**
 * The unified flower/shrub cover: one catalog model, one mesh, one albedo
 * texture baked from the layer's UV-map region colors. The model's placement
 * style dispatches between the head and rosette placement programs.
 */
class PainterlyFoliageCover {
  private mesh: Mesh | null = null;
  private material: PBRMaterial | null = null;
  private albedoTexture: RawTexture | null = null;
  private lightingPlugin: BladeLightingPlugin | null = null;
  private profileKey = '';
  private buildKey = '';
  private castsShadows = false;
  private lastInteractionX = 12;
  private lastInteractionZ = 0;
  instanceCount = 0;
  plantCount = 0;
  modelId: FoliageModelId = 'flower-disc';

  constructor(
    private scene: Scene,
    private shadowGenerator: ShadowGenerator,
    private interactionTrail: Texture,
    private layerId: string,
  ) {}

  update(
    layer: CompiledPlantLayer,
    enabled: boolean,
    globals: FoliageGlobals,
    specimen = false,
    windEnabled = true,
    viewFacingEnabled = true,
  ): void {
    const entry = FOLIAGE_CATALOG[layer.model.model] ?? FOLIAGE_CATALOG['flower-disc'];
    this.modelId = entry.id;
    const params = layer.params;
    const { material, plugin } = this.ensureMaterial(entry);
    material.roughness = params.roughness;
    const lighting = entry.lightingUpdate(layer.model.params, layer.uvMap);
    plugin.update(
      entry.lighting.diffuseDirectionality,
      viewFacingEnabled ? entry.lighting.viewFacing : 0,
      entry.lighting.glintSpread,
      lighting.glintColor,
      0,
      {
        diffuseEnabled: true,
        specularEnabled: true,
        translucencyEnabled: true,
        translucencyStrength: 1,
      },
      bladeAmbientBoostSettings(globals.lighting, 0),
      lighting.rootOcclusion,
      lighting.authoredHeight,
      layer.rootColorExpr !== null,
      {
        noisePatchSize: globals.wind.noisePatchSize,
        tiltDegrees: windEnabled ? globals.wind.tiltDegrees * params.windInfluence : 0,
        tiltInfluence: 1,
        bendInfluence: 0,
        speed: globals.wind.speed,
        azimuth: globals.wind.azimuth,
        directionBias: globals.wind.directionBias,
        bendExponent: globals.wind.bendExponent,
      },
      {
        radius: globals.interaction.sphereRadius,
        pushStrength: globals.interaction.pushStrength,
        squashStrength: globals.interaction.squashStrength,
        maxTiltDegrees: globals.interaction.maxTiltDegrees,
        groundClearance: globals.interaction.groundClearance,
      },
      globals.seed,
      null,
    );

    const { castShadows, ...buildParams } = params;
    const key = JSON.stringify([
      enabled,
      specimen,
      buildParams,
      layer.model,
      layer.uvMap,
      layer.fields,
      layer.rootColorExpr,
      globals.fieldSize,
      globals.terrain.key,
    ]);
    if (key === this.buildKey) {
      this.setShadowCasting(castShadows);
      return;
    }
    this.buildKey = key;
    this.clear();
    this.applyAlbedo(entry.bakeAlbedo(layer.uvMap));
    const placementCounts = foliagePlacementCounts(params, entry.placementStyle, globals.fieldSize);
    const styleCount = entry.placementStyle === 'heads' ? placementCounts.headCount : placementCounts.clumpCount;
    if (!enabled || (!specimen && styleCount <= 0)) return;

    this.mesh = this.createMesh(entry, layer.model.params);
    this.mesh.material = material;
    if (specimen) this.placeSpecimen(layer, entry);
    else if (entry.placementStyle === 'heads') this.placeHeads(layer, globals, placementCounts);
    else this.placeRosettes(layer, globals, placementCounts.clumpCount);
    // The visible pass is forced active, but the shadow render target still
    // frustum-tests its explicit render list; refresh the aggregate bounds
    // before registering the caster so off-origin plants cast correctly.
    this.mesh.thinInstanceRefreshBoundingInfo(true);
    this.setShadowCasting(castShadows);
  }

  /** A stable authored specimen at the origin, bypassing scatter and density rejection. */
  private placeSpecimen(layer: CompiledPlantLayer, entry: FoliageCatalogEntry): void {
    const params = layer.params;
    const sampleHeight = compileFieldExpr(layer.fields.height);
    const sampleRootColor = layer.rootColorExpr ? compileColorExpr(layer.rootColorExpr) : null;
    const rootColor = sampleRootColor?.(0, 0);
    if (entry.placementStyle === 'heads') {
      const matrix = Matrix.Compose(
        new Vector3(params.sizeModifier, params.sizeModifier, params.sizeModifier),
        Quaternion.Identity(),
        new Vector3(0, flowerHeadHeight(params.maximumHeight, sampleHeight(0, 0)), 0),
      );
      this.bindInstanceBuffers(
        Float32Array.from(matrix.asArray()),
        new Float32Array([1, 1, 1, 1]),
        new Float32Array(rootColor ? [rootColor.r, rootColor.g, rootColor.b] : [0, 0, 0]),
        1,
      );
      this.instanceCount = 1;
      this.plantCount = 1;
      return;
    }

    const minLeaves = Math.max(1, Math.min(5, Math.round(params.minLeavesPerPlant)));
    const maxLeaves = Math.max(minLeaves, Math.min(5, Math.round(params.maxLeavesPerPlant)));
    const leafCount = Math.round((minLeaves + maxLeaves) * 0.5);
    const matrices = new Float32Array(leafCount * 16);
    const colors = new Float32Array(leafCount * 4).fill(1);
    const roots = new Float32Array(leafCount * 3);
    const matrix = Matrix.Identity();
    for (let index = 0; index < leafCount; index++) {
      Matrix.ComposeToRef(
        Vector3.One(),
        Quaternion.FromEulerAngles(0, (index / leafCount) * Math.PI * 2, 0),
        new Vector3(0, params.groundOffset, 0),
        matrix,
      );
      matrix.copyToArray(matrices, index * 16);
      if (rootColor) roots.set([rootColor.r, rootColor.g, rootColor.b], index * 3);
    }
    this.bindInstanceBuffers(matrices, colors, roots, leafCount);
    this.instanceCount = leafCount;
    this.plantCount = 1;
  }

  private setShadowCasting(enabled: boolean): void {
    if (!this.mesh || enabled === this.castsShadows) return;
    if (enabled) this.shadowGenerator.addShadowCaster(this.mesh);
    else this.shadowGenerator.removeShadowCaster(this.mesh);
    this.castsShadows = enabled;
  }

  /** Material, plugin, and albedo texture follow the catalog entry's profile; a model swap recreates them. */
  private ensureMaterial(entry: FoliageCatalogEntry): { material: PBRMaterial; plugin: BladeLightingPlugin } {
    if (this.material && this.lightingPlugin && this.profileKey === entry.id)
      return { material: this.material, plugin: this.lightingPlugin };
    this.clear();
    this.albedoTexture?.dispose();
    this.albedoTexture = null;
    this.material?.dispose(false, false);
    this.profileKey = entry.id;
    this.buildKey = '';
    const material = new PBRMaterial(`foliage-cover-material:${this.layerId}`, this.scene);
    material.albedoColor = Color3.White();
    material.metallic = 0;
    material.roughness = 0.68;
    material.environmentIntensity = entry.lighting.environmentIntensity;
    material.backFaceCulling = entry.lighting.backFaceCulling;
    material.twoSidedLighting = entry.lighting.twoSidedLighting;
    this.material = material;
    this.lightingPlugin = new BladeLightingPlugin(
      material,
      entry.lighting.diffuseDirectionality,
      entry.lighting.viewFacing,
      entry.lighting.glintSpread,
      this.interactionTrail,
      entry.lighting.stemMode,
    );
    this.lightingPlugin.setInteractionCenter(this.lastInteractionX, this.lastInteractionZ);
    return { material, plugin: this.lightingPlugin };
  }

  private applyAlbedo(albedo: FoliageAlbedo): void {
    if (
      this.albedoTexture &&
      this.albedoTexture.getSize().width === albedo.width &&
      this.albedoTexture.getSize().height === albedo.height
    ) {
      this.albedoTexture.update(albedo.data);
      return;
    }
    this.albedoTexture?.dispose();
    this.albedoTexture = new RawTexture(
      albedo.data,
      albedo.width,
      albedo.height,
      Engine.TEXTUREFORMAT_RGBA,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.albedoTexture.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.albedoTexture.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.albedoTexture.gammaSpace = true;
    if (this.material) this.material.albedoTexture = this.albedoTexture;
  }

  private createMesh(entry: FoliageCatalogEntry, geometryParams: Record<string, number>): Mesh {
    const geometry = entry.buildGeometry(geometryParams);
    const mesh = new Mesh(`foliage-cover:${this.layerId}`, this.scene);
    const data = new VertexData();
    data.positions = geometry.positions;
    data.normals = geometry.normals;
    data.colors = geometry.colors;
    data.uvs = geometry.uvs;
    data.indices = geometry.indices;
    data.applyToMesh(mesh);
    mesh.setVerticesData('bladeSpecNormal', geometry.specNormals, false, 3);
    mesh.setVerticesData('bladeFoldWeight', geometry.foldWeights, false, 1);
    mesh.setVerticesData('bladeRowIndex', new Array(geometry.positions.length / 3).fill(0), false, 1);
    mesh.useVertexColors = true;
    mesh.hasVertexAlpha = false;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = true;
    return mesh;
  }

  /** Clamped hue/brightness variation shared by both placement styles. */
  private static variationColor(hue: number, brightness: number): readonly [number, number, number] {
    return [
      Math.max(0.55, Math.min(1.45, brightness * (1 + hue * 0.35))),
      Math.max(0.55, Math.min(1.45, brightness * (1 + hue * 0.08))),
      Math.max(0.55, Math.min(1.45, brightness * (1 - hue * 0.3))),
    ];
  }

  /** Flower heads distributed across uniformly scattered clumps. */
  private placeHeads(
    layer: CompiledPlantLayer,
    globals: FoliageGlobals,
    counts: { headCount: number; clumpCount: number },
  ): void {
    const params = layer.params;
    const layerSalt = hashLayerId(this.layerId);
    // Color variation uses a dedicated stream so enabling it never disturbs
    // placement.
    const random = seeded(params.seed ^ 0xf10e3 ^ layerSalt);
    const centerRandom = seeded(params.seed ^ 0xf10e32 ^ layerSalt);
    const colorRandom = seeded(params.seed ^ 0xc01eaf ^ layerSalt);
    const count = counts.headCount;
    const clumpCount = counts.clumpCount;
    const fieldRadius = Math.max(0, globals.fieldSize * 0.5 - params.clumpRadius);
    const clumpCenters: Vector3[] = [];
    const sampleHeight = compileFieldExpr(layer.fields.height);
    for (let index = 0; index < clumpCount; index++) {
      const distance = Math.sqrt(centerRandom()) * fieldRadius;
      const angle = centerRandom() * Math.PI * 2;
      clumpCenters.push(new Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance));
    }
    const clumpHues = new Float32Array(clumpCount);
    const clumpBrightnesses = new Float32Array(clumpCount);
    for (let index = 0; index < clumpCount; index++) {
      clumpHues[index] = (colorRandom() * 2 - 1) * params.colorVariation;
      clumpBrightnesses[index] = 1 + (colorRandom() * 2 - 1) * params.colorVariation * 0.18;
    }

    const matrices = new Float32Array(count * 16);
    const instanceColors = new Float32Array(count * 4);
    const rootOverrideColors = new Float32Array(count * 3);
    const sampleRootColor = layer.rootColorExpr ? compileColorExpr(layer.rootColorExpr) : null;
    const matrix = Matrix.Identity();
    const scaleVector = new Vector3();
    const position = new Vector3();
    const maximumTilt = (params.tiltDegrees * Math.PI) / 180;
    for (let index = 0; index < count; index++) {
      const clumpIndex = index % clumpCount;
      const center = clumpCenters[clumpIndex]!;
      const distance = Math.sqrt(random()) * params.clumpRadius;
      const angle = random() * Math.PI * 2;
      const scale = params.sizeModifier * Math.max(0.1, 1 + (random() * 2 - 1) * params.scaleVariation);
      const x = center.x + Math.cos(angle) * distance;
      const z = center.z + Math.sin(angle) * distance;
      const headY =
        globals.terrain.sampleHeight(x, z)
        + flowerHeadHeight(params.maximumHeight, sampleHeight(x, z));
      const rotation = Quaternion.FromEulerAngles(
        (random() * 2 - 1) * maximumTilt,
        random() * Math.PI * 2,
        (random() * 2 - 1) * maximumTilt,
      );
      scaleVector.setAll(scale);
      position.set(x, headY, z);
      Matrix.ComposeToRef(scaleVector, rotation, position, matrix);
      matrix.copyToArray(matrices, index * 16);
      const hue = clumpHues[clumpIndex]! + (colorRandom() * 2 - 1) * params.colorVariation * 0.25;
      const brightness = clumpBrightnesses[clumpIndex]! * (1 + (colorRandom() * 2 - 1) * params.colorVariation * 0.08);
      const [colorR, colorG, colorB] = PainterlyFoliageCover.variationColor(hue, brightness);
      const colorOffset = index * 4;
      instanceColors[colorOffset] = colorR;
      instanceColors[colorOffset + 1] = colorG;
      instanceColors[colorOffset + 2] = colorB;
      instanceColors[colorOffset + 3] = 1;
      if (sampleRootColor) {
        const root = sampleRootColor(x, z);
        const rootOffset = index * 3;
        rootOverrideColors[rootOffset] = root.r;
        rootOverrideColors[rootOffset + 1] = root.g;
        rootOverrideColors[rootOffset + 2] = root.b;
      }
    }
    this.bindInstanceBuffers(matrices, instanceColors, rootOverrideColors, count);
    this.instanceCount = count;
    this.plantCount = count;
  }

  /** Separated clumps of plants fanning leaves at ground level. */
  private placeRosettes(layer: CompiledPlantLayer, globals: FoliageGlobals, clumpCount: number): void {
    const params = layer.params;
    const layerSalt = hashLayerId(this.layerId);
    const random = seeded(params.seed ^ 0x1eaf25 ^ layerSalt);
    const colorRandom = seeded(params.seed ^ 0xc01eaf ^ layerSalt);
    const centerRandom = seeded(params.seed ^ 0x1eaf252 ^ layerSalt);
    const minPlants = Math.max(1, Math.min(8, Math.round(params.minPlantsPerClump)));
    const maxPlants = Math.max(minPlants, Math.min(8, Math.round(params.maxPlantsPerClump)));
    const minLeaves = Math.max(1, Math.min(5, Math.round(params.minLeavesPerPlant)));
    const maxLeaves = Math.max(minLeaves, Math.min(5, Math.round(params.maxLeavesPerPlant)));
    const maximumLeaves = clumpCount * maxPlants * maxLeaves;
    const matrices = new Float32Array(maximumLeaves * 16);
    const instanceColors = new Float32Array(maximumLeaves * 4);
    const rootOverrideColors = new Float32Array(maximumLeaves * 3);
    const sampleRootColor = layer.rootColorExpr ? compileColorExpr(layer.rootColorExpr) : null;
    const fieldRadius = Math.max(0, globals.fieldSize * 0.5 - params.clumpRadius);
    const clumpCenters: Vector3[] = [];
    // Clumps scatter uniformly with the mutual-separation preference so they
    // don't pile up.
    for (let clumpIndex = 0; clumpIndex < clumpCount; clumpIndex++) {
      let selectedX = 0;
      let selectedZ = 0;
      let accepted = false;
      for (let attempt = 0; attempt < 32; attempt++) {
        const distance = Math.sqrt(centerRandom()) * fieldRadius;
        const angle = centerRandom() * Math.PI * 2;
        selectedX = Math.cos(angle) * distance;
        selectedZ = Math.sin(angle) * distance;
        const separated = clumpCenters.every(
          (center) => Math.hypot(center.x - selectedX, center.z - selectedZ) >= params.clumpRadius * 2,
        );
        if (separated) {
          accepted = true;
          break;
        }
      }
      if (!accepted) {
        const angle = centerRandom() * Math.PI * 2;
        selectedX = Math.cos(angle) * fieldRadius;
        selectedZ = Math.sin(angle) * fieldRadius;
      }
      clumpCenters.push(
        new Vector3(
          selectedX,
          globals.terrain.sampleHeight(selectedX, selectedZ) + params.groundOffset,
          selectedZ,
        ),
      );
    }

    const matrix = Matrix.Identity();
    const scaleVector = new Vector3();
    const position = new Vector3();
    const rotation = Quaternion.Identity();
    const yawJitter = (params.yawJitterDegrees * Math.PI) / 180;
    let writtenLeaves = 0;
    let writtenPlants = 0;
    for (const clumpCenter of clumpCenters) {
      const clumpHue = (colorRandom() * 2 - 1) * params.colorVariation;
      const clumpBrightness = 1 + (colorRandom() * 2 - 1) * params.colorVariation * 0.18;
      const plantTarget = minPlants + Math.floor(random() * (maxPlants - minPlants + 1));
      const plants: Vector3[] = [];
      for (let plantIndex = 0; plantIndex < plantTarget; plantIndex++) {
        let bestX = clumpCenter.x;
        let bestZ = clumpCenter.z;
        let bestSeparation = -1;
        for (let attempt = 0; attempt < 32; attempt++) {
          const distance = Math.sqrt(random()) * params.clumpRadius;
          const angle = random() * Math.PI * 2;
          const x = clumpCenter.x + Math.cos(angle) * distance;
          const z = clumpCenter.z + Math.sin(angle) * distance;
          const separation = plants.length
            ? Math.min(...plants.map((plant) => Math.hypot(plant.x - x, plant.z - z)))
            : Number.POSITIVE_INFINITY;
          if (separation > bestSeparation) {
            bestSeparation = separation;
            bestX = x;
            bestZ = z;
          }
          if (separation >= params.plantSpacing) break;
        }
        const plant = new Vector3(
          bestX,
          globals.terrain.sampleHeight(bestX, bestZ) + params.groundOffset,
          bestZ,
        );
        plants.push(plant);
        writtenPlants++;
        const plantHue = clumpHue + (colorRandom() * 2 - 1) * params.colorVariation * 0.25;
        const plantBrightness = clumpBrightness * (1 + (colorRandom() * 2 - 1) * params.colorVariation * 0.08);
        const [colorR, colorG, colorB] = PainterlyFoliageCover.variationColor(plantHue, plantBrightness);
        const leafCount = minLeaves + Math.floor(random() * (maxLeaves - minLeaves + 1));
        const phase = random() * Math.PI * 2;
        for (let leafIndex = 0; leafIndex < leafCount; leafIndex++) {
          const yaw = phase + (leafIndex / leafCount) * Math.PI * 2 + (random() * 2 - 1) * yawJitter;
          const scale = Math.max(0.1, 1 + (random() * 2 - 1) * params.scaleVariation);
          Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, rotation);
          scaleVector.setAll(scale);
          position.copyFrom(plant);
          Matrix.ComposeToRef(scaleVector, rotation, position, matrix);
          matrix.copyToArray(matrices, writtenLeaves * 16);
          if (sampleRootColor) {
            const root = sampleRootColor(plant.x, plant.z);
            const rootOffset = writtenLeaves * 3;
            rootOverrideColors[rootOffset] = root.r;
            rootOverrideColors[rootOffset + 1] = root.g;
            rootOverrideColors[rootOffset + 2] = root.b;
          }
          const colorOffset = writtenLeaves * 4;
          instanceColors[colorOffset] = colorR;
          instanceColors[colorOffset + 1] = colorG;
          instanceColors[colorOffset + 2] = colorB;
          instanceColors[colorOffset + 3] = 1;
          writtenLeaves++;
        }
      }
    }
    this.bindInstanceBuffers(
      matrices.subarray(0, writtenLeaves * 16),
      instanceColors.subarray(0, writtenLeaves * 4),
      rootOverrideColors.subarray(0, writtenLeaves * 3),
      writtenLeaves,
    );
    this.instanceCount = writtenLeaves;
    this.plantCount = writtenPlants;
  }

  private bindInstanceBuffers(
    matrices: Float32Array,
    instanceColors: Float32Array,
    rootOverrideColors: Float32Array,
    count: number,
  ): void {
    if (!this.mesh) return;
    this.mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    this.mesh.thinInstanceSetBuffer('color', instanceColors, 4, true);
    this.mesh.thinInstanceSetBuffer('bladeRootOverrideColor', rootOverrideColors, 3, true);
    // Multiplicative gradient attributes: ONE-filled (zeros would blacken).
    this.mesh.thinInstanceSetBuffer('bladeRootColor', new Float32Array(count * 3).fill(1), 3, true);
    this.mesh.thinInstanceSetBuffer('bladeTipColor', new Float32Array(count * 3).fill(1), 3, true);
    const bendAndWind = new Float32Array(count * 2);
    for (let index = 0; index < count; index++) bendAndWind[index * 2 + 1] = 1;
    this.mesh.thinInstanceSetBuffer('bladeBend', bendAndWind, 2, true);
  }

  advanceWind(deltaSeconds: number): void {
    this.lightingPlugin?.advanceWind(deltaSeconds);
  }

  setInteractionCenter(x: number, z: number): void {
    this.lastInteractionX = x;
    this.lastInteractionZ = z;
    this.lightingPlugin?.setInteractionCenter(x, z);
  }

  setPresentationEnabled(enabled: boolean): void {
    this.mesh?.setEnabled(enabled);
  }

  private clear(): void {
    if (this.mesh) {
      if (this.castsShadows) this.shadowGenerator.removeShadowCaster(this.mesh);
      this.mesh.dispose(false, false);
    }
    this.mesh = null;
    this.castsShadows = false;
    this.instanceCount = 0;
    this.plantCount = 0;
  }

  dispose(): void {
    this.clear();
    this.material?.dispose(false, false);
    this.albedoTexture?.dispose();
    this.material = null;
    this.albedoTexture = null;
  }
}

class PainterlyBladeCover {
  private mesh: Mesh | null = null;
  private normalDebugMesh: LinesMesh | null = null;
  private normalResponseMesh: Mesh | null = null;
  private normalResponseMaterial: StandardMaterial | null = null;
  private normalDebugMode: BladeNormalDebugMode = 'off';
  private bladeGeometry: BladeVertexData | null = null;
  private bendProfile: BladeBendProfile | null = null;
  private specimenMatrix: Matrix | null = null;
  private specimenBendRadians = 0;
  private specimenViewFacing = 0;
  private diffuseDirectionality = 1;
  private diffuseEnabled = true;
  private translucencyEnabled = true;
  private translucencyStrength = 1;
  private darkSideAmbientBoost = 0;
  private ambientIntensity = 0;
  private ambientLuminance = 0;
  private material: PBRMaterial;
  private illustrationMaterial: IllustrationBladeMaterial;
  private lightingPlugin: BladeLightingPlugin;
  private buildKey = '';
  instanceCount = 0;
  lastBuildMs = 0;
  rebuildCount = 0;

  constructor(
    private scene: Scene,
    interactionTrail: Texture,
    private layerId: string,
    groundTexture: RawTexture,
    terrainNormalTexture: RawTexture,
    shadeRampTexture: RawTexture,
    shadeNoiseTexture: RawTexture,
    shadowGenerator: ShadowGenerator,
  ) {
    this.illustrationMaterial = new IllustrationBladeMaterial(
      scene,
      layerId,
      groundTexture,
      terrainNormalTexture,
      shadeRampTexture,
      shadeNoiseTexture,
      GROUND_WORLD_SIZE,
    );
    this.illustrationMaterial.enablePropShadow(shadowGenerator);
    this.material = new PBRMaterial(`blade-cover-material:${layerId}`, scene);
    // Vertex colors carry the adjustable root-to-tip gradient; white albedo
    // keeps the material from tinting that authored gradient a second time.
    this.material.albedoColor = Color3.White();
    this.material.emissiveColor = Color3.FromHexString('#52663a');
    this.material.emissiveIntensity = 0.08;
    this.material.metallic = 0;
    this.material.roughness = 0.72;
    this.material.specularIntensity = 0.35;
    this.material.environmentIntensity = 0;
    // The mesh duplicates vertices and normals for the reverse face, so keep
    // culling enabled and let each visible side use its natural face normal.
    this.material.backFaceCulling = true;
    this.lightingPlugin = new BladeLightingPlugin(this.material, 0.08, 0.6, 0.25, interactionTrail, false, true);
  }

  update(
    layer: CompiledGrassLayer,
    enabled: boolean,
    globals: FoliageGlobals,
    specimen = false,
    windEnabled = true,
    viewFacingEnabled = true,
  ): void {
    const blade = layer.params;
    const material = layer.material;
    const model = layer.models[0]!.params;
    this.material.roughness = material.roughness;
    this.material.specularIntensity = material.specularIntensity;
    this.material.environmentIntensity = 0;
    this.diffuseDirectionality = material.diffuseDirectionality;
    this.diffuseEnabled = material.diffuseEnabled;
    this.translucencyEnabled = material.translucencyEnabled;
    this.translucencyStrength = material.translucencyStrength;
    this.darkSideAmbientBoost = material.darkSideAmbientBoost;
    this.ambientIntensity = globals.lighting.ambient;
    const ambientColor = Color3.FromHexString(globals.lighting.ambientColor).toLinearSpace();
    this.ambientLuminance =
      ambientColor.r * 0.2126 + ambientColor.g * 0.7152 + ambientColor.b * 0.0722;
    // This affects the CPU normal diagnostic even when no mesh rebuild is
    // needed, so update it before the build-key early return below.
    this.specimenViewFacing = specimen && viewFacingEnabled ? material.viewFacing : 0;
    this.lightingPlugin.update(
      material.diffuseDirectionality,
      viewFacingEnabled ? material.viewFacing : 0,
      material.glintSpread,
      Color3.FromHexString(material.glintColor).toLinearSpace(),
      material.glintTipBias,
      {
        diffuseEnabled: material.diffuseEnabled,
        specularEnabled: material.specularEnabled,
        translucencyEnabled: material.translucencyEnabled,
        translucencyStrength: material.translucencyStrength,
      },
      bladeAmbientBoostSettings(globals.lighting, material.darkSideAmbientBoost),
      material.rootOcclusion,
      model.height,
      false,
      {
        noisePatchSize: globals.wind.noisePatchSize,
        tiltDegrees: windEnabled ? globals.wind.tiltDegrees : 0,
        tiltInfluence: blade.tiltWindInfluence,
        bendInfluence: blade.bendWindInfluence,
        speed: globals.wind.speed,
        azimuth: globals.wind.azimuth,
        directionBias: globals.wind.directionBias,
        bendExponent: globals.wind.bendExponent,
      },
      {
        radius: globals.interaction.sphereRadius,
        pushStrength: globals.interaction.pushStrength,
        squashStrength: globals.interaction.squashStrength,
        maxTiltDegrees: globals.interaction.maxTiltDegrees,
        groundClearance: globals.interaction.groundClearance,
      },
      globals.seed,
      buildBladeBendProfile(
        model.height,
        model.segments,
        model.tipDropRatio,
        model.subdivisionDistribution,
      ),
    );
    // Placement style follows the SCENE's shading (contour concentration is
    // part of the illustration look), while the layer's material node may
    // override which PIPELINE shades its blades — e.g. PBR highlight blades
    // still clustered along the illustration contours.
    const sceneIllustration = !specimen && globals.groundShading === 'illustration';
    const layerShadingMode = material.shadingMode ?? 'inherit';
    const illustrationShaded =
      !specimen
      && (layerShadingMode === 'illustration'
        || (layerShadingMode === 'inherit' && globals.groundShading === 'illustration'));
    this.illustrationMaterial.updateFromConfig(globals);
    this.illustrationMaterial.setAuthoredHeight(model.height);
    this.illustrationMaterial.setHighlight(
      material.highlightBlend,
      material.highlightFadeStart,
      material.highlightFadeEnd,
    );
    this.illustrationMaterial.setWind(
      globals.seed,
      globals.wind.noisePatchSize,
      windEnabled ? globals.wind.tiltDegrees : 0,
      blade.tiltWindInfluence,
      globals.wind.azimuth,
      globals.wind.directionBias,
      globals.wind.bendExponent,
      globals.wind.speed,
    );
    this.illustrationMaterial.setBendProfile(
      buildBladeBendProfile(
        model.height,
        model.segments,
        model.tipDropRatio,
        model.subdivisionDistribution,
      ),
    );
    if (this.mesh) {
      this.mesh.material = illustrationShaded ? this.illustrationMaterial : this.material;
    }
    // Shader-only material settings update uniforms above without paying to
    // regenerate the static geometry, placement matrices, or patch colors.
    // The key lists only rebuild-class inputs so glint,
    // roughness, view facing, and the wind/interaction globals stay live.
    const key = JSON.stringify([
      enabled,
      specimen,
      blade.seed,
      blade.density,
      globals.fieldSize,
      blade.groundOffset,
      blade.scaleVariation,
      blade.tiltDegrees,
      blade.bendModifier,
      blade.bendHeightInfluence,
      blade.bendJitterDegrees,
      blade.tiltVariationDegrees,
      blade.tiltDirectionJitterDegrees,
      blade.windInfluenceRandomness,
      layer.models,
      material.rootColorExpr,
      material.tipColorExpr,
      layer.fields,
      globals.terrain.key,
      // Contour placement inputs only bind in illustration scenes, so PBR
      // scenes keep their no-rebuild-on-lighting behavior.
      sceneIllustration
        ? [
            globals.lighting.sunAzimuth,
            globals.lighting.sunElevation,
            globals.illustration.bandOffset,
            globals.illustration.jagScale,
            globals.illustration.jagStrength,
            globals.illustration.contourFocus,
            globals.illustration.contourWidth,
            globals.illustration.crestStrength,
          ]
        : null,
    ]);
    if (key === this.buildKey) return;
    const buildStartedAt = performance.now();
    this.rebuildCount++;
    this.buildKey = key;
    this.clear();
    if (!enabled || (!specimen && blade.density <= 0)) {
      this.lastBuildMs = performance.now() - buildStartedAt;
      return;
    }

    const { groundOffset, scaleVariation, tiltDegrees } = blade;
    const spread = globals.fieldSize;
    // Density (blades per square world unit) sets the candidate count; patch
    // noise thinning below may reject candidates, so the accepted count can
    // land under density * area.
    const count = specimen ? 1 : countForFieldDensity(blade.density, spread);
    // Mesh vertex colors are white: the root->tip gradient is a per-instance
    // attribute pair so ramp-driven colors can vary blade by blade.
    this.mesh = this.createBladeMesh(
      model.width,
      model.outlineCurvature,
      model.topWidth,
      model.height,
      model.segments,
      model.subdivisionDistribution,
      '#ffffff',
      '#ffffff',
      model.tipDropRatio,
    );
    this.mesh.material = illustrationShaded ? this.illustrationMaterial : this.material;
    this.mesh.receiveShadows = true;
    this.mesh.doNotSyncBoundingInfo = true;
    this.mesh.alwaysSelectAsActiveMesh = true;
    const layerSalt = hashLayerId(this.layerId);
    const positionRandom = seeded(blade.seed ^ 0xb1ade ^ layerSalt);
    const densityRandom = seeded(blade.seed ^ 0xd31517 ^ layerSalt);
    const scaleRandom = seeded(blade.seed ^ 0x5ca1e ^ layerSalt);
    const directionRandom = seeded(blade.seed ^ 0xd1cec7 ^ layerSalt);
    const tiltRandom = seeded(blade.seed ^ 0x7117 ^ layerSalt);
    const bendRandom = seeded(blade.seed ^ 0xb3ed ^ layerSalt);
    const windInfluenceRandom = seeded(blade.seed ^ 0x71d5e7 ^ layerSalt);
    const side = Math.ceil(Math.sqrt(count));
    const cell = spread / side;
    const matrices = new Float32Array(count * 16);
    const instanceColors = new Float32Array(count * 4);
    const rootOverrideColors = new Float32Array(count * 3);
    const rootColors = new Float32Array(count * 3);
    const tipColors = new Float32Array(count * 3);
    const bendAndWind = new Float32Array(count * 2);
    const matrix = Matrix.Identity();
    const scaleVector = new Vector3();
    const position = new Vector3();
    const rotation = Quaternion.Identity();
    const baseTilt = (tiltDegrees * Math.PI) / 180;
    const tiltVariation = (blade.tiltVariationDegrees * Math.PI) / 180;
    const directionJitter = (blade.tiltDirectionJitterDegrees * Math.PI) / 180;
    const baseBend = (model.tipAngleDegrees * Math.PI) / 180;
    const bendJitter = (blade.bendJitterDegrees * Math.PI) / 180;
    // Field and color expressions compile to closures once, outside the
    // candidate loop. Height and density often share one tree, so the
    // duplicate sample is skipped via canonical-key equality.
    const sampleHeight = compileFieldExpr(layer.fields.height);
    const densityMatchesHeight = JSON.stringify(layer.fields.density) === JSON.stringify(layer.fields.height);
    const sampleDensity = densityMatchesHeight ? null : compileFieldExpr(layer.fields.density);
    // Orientation is one RGB map: RG pack the facing direction
    // (dir = channel*2-1 → yaw), while B adds 0-90 degrees of lean.
    const sampleTilt = compileVectorExpr(layer.fields.tiltDirection);
    const sampleWindInfluence = compileFieldExpr(layer.fields.windInfluence);
    const sampleScale = layer.fields.scale ? compileFieldExpr(layer.fields.scale) : null;
    const sampleBend = layer.fields.bend ? compileFieldExpr(layer.fields.bend) : null;
    const sampleRootColor = compileColorExpr(material.rootColorExpr);
    const sampleTipColor = compileColorExpr(material.tipColorExpr);
    // Illustration mode concentrates blades along the band terminator (both
    // sides) and on convex crests — the world-space contour rule. Thinning
    // only rejects, so authored density is the candidate budget.
    const contourSun = sceneIllustration ? terrainSunDirection(globals.lighting) : null;
    const contourThreshold = sceneIllustration
      ? illustrationBandThreshold(globals.lighting, globals.illustration.bandOffset)
      : 0;
    let accepted = 0;
    for (let index = 0; index < count; index++) {
      const column = index % side,
        row = Math.floor(index / side);
      // Independent streams keep wiring one channel from reshuffling the
      // unrelated placement, orientation, scale, and bend channels.
      const jitterX = specimen ? 0 : (positionRandom() - 0.5) * cell * 0.78;
      const jitterZ = specimen ? 0 : (positionRandom() - 0.5) * cell * 0.78;
      const densityRoll = densityRandom();
      const scaleRoll = scaleRandom();
      const bladeDirectionJitter = (directionRandom() * 2 - 1) * directionJitter;
      const bladeTiltJitter = (tiltRandom() * 2 - 1) * tiltVariation;
      const bendRoll = bendRandom();
      const windInfluenceRoll = specimen ? 1 : windInfluenceRandom();
      const x = specimen ? 0 : -spread / 2 + (column + 0.5) * cell + jitterX;
      const z = specimen ? 0 : -spread / 2 + (row + 0.5) * cell + jitterZ;
      // Connected fields spatially modulate their authored amplitude. The
      // bend field uses black as straight and white as the full modifier.
      const scale = specimen
        ? 1
        : 1 + ((sampleScale ? sampleScale(x, z) : scaleRoll) * 2 - 1) * scaleVariation;
      const bladeBendJitter = specimen ? 0 : (bendRoll * 2 - 1) * bendJitter;
      const bendField = sampleBend ? Math.max(0, Math.min(1, sampleBend(x, z))) : 1;
      const bendModifier = blade.bendModifier * bendField;
      const heightGrowth = sampleHeight(x, z);
      const densityGrowth = sampleDensity ? sampleDensity(x, z) : heightGrowth;
      const windInfluence = bladeWindInfluenceMultiplier(
        sampleWindInfluence(x, z),
        blade.windInfluenceRandomness,
        windInfluenceRoll,
      );
      const heightFactor = specimen
        ? 1
        : Math.max(0.12, 1 + blade.growthHeightVariation * (heightGrowth * 2 - 1));
      const densityProbability = bladeDensityProbability(
        densityGrowth,
        blade.growthDensityVariation,
        blade.growthDensityExponent,
      );
      const placementWeight = contourSun
          ? contourPlacementWeight(
            x,
            z,
            globals.normalField.sampleElevation,
            contourSun,
            contourThreshold,
            globals.illustration,
          )
        : 1;
      if (!specimen && densityRoll > densityProbability * placementWeight) continue;
      // The tilt map's RG decode to the facing/wilt direction. Blue adds a
      // direct 0-90 degree tilt on top of the authored blade tilt, with the
      // total capped at 90 degrees. Small independent direction/tilt jitters soften cell
      // interiors without turning irregular clump boundaries back into one
      // continuously flowing vector field.
      const tiltMap = sampleTilt(x, z);
      // Specimen mode isolates the authored model and shader. Field placement
      // tilt, random jitter, and height/scale variation belong to the meadow,
      // and obscure the blade's actual bend and surface normals here.
      const yaw = specimen
        ? 0
        : Math.atan2(tiltMap.r * 2 - 1, tiltMap.g * 2 - 1) + bladeDirectionJitter;
      const lean = specimen ? 0 : bladeTiltRadians(baseTilt, tiltMap.b, bladeTiltJitter);
      Quaternion.RotationYawPitchRollToRef(yaw, lean, 0, rotation);
      const retainedHeightScale = Math.max(blade.growthMinimumHeightScale, scale * heightFactor);
      scaleVector.set(scale, retainedHeightScale, scale);
      position.set(x, (specimen ? 0 : globals.terrain.sampleHeight(x, z)) + groundOffset, z);
      Matrix.ComposeToRef(scaleVector, rotation, position, matrix);
      matrix.copyToArray(matrices, accepted * 16);
      const relativeHeight = Math.max(0, Math.min(2, retainedHeightScale));
      const heightBendMultiplier = 1 + (relativeHeight - 1) * blade.bendHeightInfluence;
      // The specimen is a model/shader inspection view: show the model's
      // authored curve directly. Layer bend maps and modifiers remain
      // production placement controls and can legitimately make field blades
      // straight, but must not erase the blade-model shape in this view.
      const bendAndWindOffset = accepted * 2;
      bendAndWind[bendAndWindOffset] = specimen
        ? Math.max(0, Math.min(Math.PI / 2, baseBend))
        : Math.max(
            0,
            Math.min(Math.PI / 3, (baseBend * heightBendMultiplier + bladeBendJitter) * bendModifier),
          );
      bendAndWind[bendAndWindOffset + 1] = windInfluence;
      const colorOffset = accepted * 4;
      const rootColor = sampleRootColor(x, z);
      const tipColor = sampleTipColor(x, z);
      const colorTriplet = accepted * 3;
      rootColors[colorTriplet] = rootColor.r;
      rootColors[colorTriplet + 1] = rootColor.g;
      rootColors[colorTriplet + 2] = rootColor.b;
      tipColors[colorTriplet] = tipColor.r;
      tipColors[colorTriplet + 1] = tipColor.g;
      tipColors[colorTriplet + 2] = tipColor.b;
      instanceColors[colorOffset] = 1;
      instanceColors[colorOffset + 1] = 1;
      instanceColors[colorOffset + 2] = 1;
      instanceColors[colorOffset + 3] = 1;
      accepted++;
    }
    this.mesh.thinInstanceSetBuffer('matrix', matrices.subarray(0, accepted * 16), 16, true);
    this.mesh.thinInstanceSetBuffer('instanceColor', instanceColors.subarray(0, accepted * 4), 4, true);
    this.mesh.thinInstanceSetBuffer('bladeRootOverrideColor', rootOverrideColors.subarray(0, accepted * 3), 3, true);
    this.mesh.thinInstanceSetBuffer('bladeRootColor', rootColors.subarray(0, accepted * 3), 3, true);
    this.mesh.thinInstanceSetBuffer('bladeTipColor', tipColors.subarray(0, accepted * 3), 3, true);
    this.mesh.thinInstanceSetBuffer('bladeBend', bendAndWind.subarray(0, accepted * 2), 2, true);
    if (specimen && accepted > 0) {
      this.specimenMatrix = Matrix.FromArray(matrices, 0);
      this.specimenBendRadians = bendAndWind[0]!;
    } else {
      this.specimenMatrix = null;
      this.specimenBendRadians = 0;
    }
    this.instanceCount = accepted;
    this.lastBuildMs = performance.now() - buildStartedAt;
  }

  setPresentationEnabled(enabled: boolean): void {
    this.mesh?.setEnabled(enabled);
  }

  advanceWind(deltaSeconds: number): void {
    this.lightingPlugin.advanceWind(deltaSeconds);
    this.illustrationMaterial.advanceWind(deltaSeconds);
  }

  setInteractionCenter(x: number, z: number): void {
    this.lightingPlugin.setInteractionCenter(x, z);
  }

  private createBladeMesh(
    width: number,
    outlineCurvature: number,
    topWidth: number,
    height: number,
    segments: number,
    subdivisionDistribution: number,
    rootColor: string,
    tipColor: string,
    tipDropRatio: number,
  ): Mesh {
    const blade = buildBladeVertexData({
      width,
      outlineCurvature,
      topWidth,
      height,
      segments,
      subdivisionDistribution,
      rootColor,
      tipColor,
      tipDropRatio,
    });
    this.bladeGeometry = blade;
    this.bendProfile = buildBladeBendProfile(height, segments, tipDropRatio, subdivisionDistribution);
    const mesh = new Mesh(`blade-cover-origami:${this.layerId}`, this.scene);
    const data = new VertexData();
    data.positions = blade.positions;
    data.normals = blade.normals;
    data.colors = blade.colors;
    data.indices = blade.indices;
    data.applyToMesh(mesh);
    mesh.setVerticesData('bladeSpecNormal', blade.specNormals, false, 3);
    mesh.setVerticesData('bladeFoldWeight', blade.foldWeights, false, 1);
    mesh.setVerticesData('bladeRowIndex', blade.rowIndices, false, 1);
    mesh.useVertexColors = true;
    mesh.hasVertexAlpha = false;
    mesh.isPickable = false;
    return mesh;
  }

  setNormalDebugMode(mode: BladeNormalDebugMode): void {
    if (mode === this.normalDebugMode) return;
    this.normalDebugMode = mode;
    this.normalDebugMesh?.dispose(false, true);
    this.normalDebugMesh = null;
    this.normalResponseMesh?.dispose(false, false);
    this.normalResponseMesh = null;
  }

  updateNormalDebug(camera: ArcRotateCamera, sunDirection: Vector3): void {
    const geometry = this.bladeGeometry;
    const profile = this.bendProfile;
    const matrix = this.specimenMatrix;
    if (this.normalDebugMode === 'off' || !geometry || !profile || !matrix) {
      this.normalDebugMesh?.dispose(false, true);
      this.normalDebugMesh = null;
      this.normalResponseMesh?.dispose(false, false);
      this.normalResponseMesh = null;
      return;
    }

    const rows = buildBentBladeRows(profile, this.specimenBendRadians);
    const rootWorld = Vector3.TransformCoordinates(Vector3.Zero(), matrix);
    const instanceX = Vector3.TransformNormal(Vector3.Right(), matrix);
    const instanceY = Vector3.TransformNormal(Vector3.Up(), matrix);
    const instanceZ = Vector3.TransformNormal(Vector3.Forward(), matrix);
    const toCamera = camera.globalPosition.subtract(rootWorld);
    const localX = Vector3.Dot(instanceX, toCamera);
    const localZ = Vector3.Dot(instanceZ, toCamera);
    let facingCos = 1;
    let facingSin = 0;
    const horizontalLength = Math.hypot(localX, localZ);
    if (this.specimenViewFacing > 0 && horizontalLength > 0.0001) {
      let targetCos = localZ / horizontalLength;
      let targetSin = localX / horizontalLength;
      if (targetCos < 0) {
        targetCos *= -1;
        targetSin *= -1;
      }
      const blendedCos = 1 + (targetCos - 1) * this.specimenViewFacing;
      const blendedSin = targetSin * this.specimenViewFacing;
      const blendedLength = Math.hypot(blendedCos, blendedSin);
      if (blendedLength > 0.0001) {
        facingCos = blendedCos / blendedLength;
        facingSin = blendedSin / blendedLength;
      } else {
        facingCos = targetCos;
        facingSin = targetSin;
      }
    }

    const positions: Vector3[] = [];
    const diffuseNormals: Vector3[] = [];
    const specularNormals: Vector3[] = [];
    const transformAuthoredNormal = (source: readonly number[], vertex: number): Vector3 => {
      const row = rows[geometry.rowIndices[vertex]!]!;
      const offset = vertex * 3;
      const x = source[offset]!;
      const y = source[offset + 1]!;
      const z = source[offset + 2]!;
      const cosine = Math.cos(row.tangentRadians);
      const sine = Math.sin(row.tangentRadians);
      const bentY = y * cosine - z * sine;
      const bentZ = z * cosine + y * sine;
      // Match the shader contract: view-facing moves ribbon width but does
      // not rotate lighting normals. Only the authored segment bend changes
      // diffuse/specular direction.
      const bent = new Vector3(x, bentY, bentZ);
      const transformed = transformBladeInstanceNormal(bent, instanceX, instanceY, instanceZ);
      return new Vector3(transformed.x, transformed.y, transformed.z);
    };
    for (let vertex = 0; vertex < geometry.rowIndices.length; vertex++) {
      const row = rows[geometry.rowIndices[vertex]!]!;
      const offset = vertex * 3;
      const widthOffset = geometry.positions[offset]!;
      const local = new Vector3(
        facingCos * widthOffset,
        row.y,
        row.z - facingSin * widthOffset,
      );
      positions.push(Vector3.TransformCoordinates(local, matrix));
      diffuseNormals.push(transformAuthoredNormal(geometry.normals, vertex));
      specularNormals.push(transformAuthoredNormal(geometry.specNormals, vertex));
    }

    const arrowLength = Math.max(0.1, profile.segmentLengths.reduce((sum, length) => sum + length, 0) * 0.1);
    const lines: Vector3[][] = [];
    const colors: Color4[][] = [];
    const responsePositions: number[] = [];
    const responseColors: number[] = [];
    const responseIndices: number[] = [];
    const frontTriangleCount = profile.segmentLengths.length * 2;
    const frontColor = new Color4(0.25, 1, 0.4, 1);
    const backColor = new Color4(1, 0.25, 0.85, 1);
    const addArrow = (origin: Vector3, normal: Vector3, color: Color4): void => {
      const end = origin.add(normal.scale(arrowLength));
      let side = Vector3.Cross(normal, camera.globalPosition.subtract(end)).normalize();
      if (side.lengthSquared() < 0.001) side = Vector3.Cross(normal, Vector3.Up()).normalize();
      const headBase = end.subtract(normal.scale(arrowLength * 0.24));
      const headOffset = side.scale(arrowLength * 0.12);
      lines.push([origin, end], [end, headBase.add(headOffset)], [end, headBase.subtract(headOffset)]);
      colors.push([color, color], [color, color], [color, color]);
    };
    for (let offset = 0, triangle = 0; offset < geometry.indices.length; offset += 3, triangle++) {
      const aIndex = geometry.indices[offset]!;
      const bIndex = geometry.indices[offset + 1]!;
      const cIndex = geometry.indices[offset + 2]!;
      const a = positions[aIndex]!;
      const b = positions[bIndex]!;
      const c = positions[cIndex]!;
      const centroid = a.add(b).addInPlace(c).scaleInPlace(1 / 3);
      const normal =
        this.normalDebugMode === 'geometry'
          ? Vector3.Cross(b.subtract(a), c.subtract(a)).normalize()
          : (this.normalDebugMode === 'specular' ? specularNormals : diffuseNormals)[aIndex]!
              .add((this.normalDebugMode === 'specular' ? specularNormals : diffuseNormals)[bIndex]!)
              .addInPlace((this.normalDebugMode === 'specular' ? specularNormals : diffuseNormals)[cIndex]!)
              .normalize();
      addArrow(centroid, normal, triangle < frontTriangleCount ? frontColor : backColor);

      if (this.normalDebugMode === 'sun-response') {
        const lightDirection = sunDirection.scale(-1).normalize();
        const directResponse = bladeDiffuseLightResponse(
          normal,
          lightDirection,
          {
            diffuseEnabled: this.diffuseEnabled,
            translucencyEnabled: this.translucencyEnabled,
            translucencyStrength: this.translucencyStrength,
            diffuseDirectionality: this.diffuseDirectionality,
          },
        );
        const ambientResponse =
          bladeDarkSideAmbientWeight(normal, lightDirection)
          * this.darkSideAmbientBoost
          * this.ambientIntensity
          * this.ambientLuminance;
        const response = directResponse + ambientResponse;
        const low = new Color4(0.07, 0.025, 0.16, 0.82);
        const middle = new Color4(0.95, 0.16, 0.035, 0.82);
        const high = new Color4(1, 0.95, 0.18, 0.82);
        const responseColor =
          response < 0.5
            ? Color4.Lerp(low, middle, response * 2)
            : Color4.Lerp(middle, high, (response - 0.5) * 2);
        const surfaceNormal = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
        const overlayOffset = surfaceNormal.scale(0.004);
        const baseVertex = responsePositions.length / 3;
        for (const point of [a, b, c]) {
          const overlayPoint = point.add(overlayOffset);
          responsePositions.push(overlayPoint.x, overlayPoint.y, overlayPoint.z);
          responseColors.push(responseColor.r, responseColor.g, responseColor.b, responseColor.a);
        }
        responseIndices.push(baseVertex, baseVertex + 1, baseVertex + 2);
      }
    }
    if (this.normalDebugMode === 'sun-response' && positions.length > 0) {
      const bladeCenter = positions
        .reduce((sum, point) => sum.addInPlace(point), Vector3.Zero())
        .scaleInPlace(1 / positions.length);
      // DirectionalLight.direction is the direction incoming rays travel.
      // Draw that direction, while the response calculation above correctly
      // uses its inverse as the surface-to-light vector.
      const incomingDirection = sunDirection.normalize();
      addArrow(
        bladeCenter.subtract(incomingDirection.scale(arrowLength)),
        incomingDirection,
        new Color4(0.25, 0.8, 1, 1),
      );
    }

    this.normalDebugMesh = MeshBuilder.CreateLineSystem(
      `blade-normal-debug:${this.layerId}`,
      { lines, colors, updatable: true, instance: this.normalDebugMesh },
      this.scene,
    );
    this.normalDebugMesh.isPickable = false;
    this.normalDebugMesh.alwaysSelectAsActiveMesh = true;
    this.normalDebugMesh.renderingGroupId = 3;

    if (this.normalDebugMode === 'sun-response') {
      if (!this.normalResponseMaterial) {
        this.normalResponseMaterial = new StandardMaterial(
          `blade-normal-response-material:${this.layerId}`,
          this.scene,
        );
        this.normalResponseMaterial.disableLighting = true;
        this.normalResponseMaterial.diffuseColor = Color3.White();
        this.normalResponseMaterial.emissiveColor = Color3.White();
        this.normalResponseMaterial.backFaceCulling = false;
        this.normalResponseMaterial.alpha = 0.82;
      }
      if (!this.normalResponseMesh) {
        this.normalResponseMesh = new Mesh(`blade-normal-response:${this.layerId}`, this.scene);
        this.normalResponseMesh.setVerticesData(VertexBuffer.PositionKind, responsePositions, true, 3);
        this.normalResponseMesh.setVerticesData(VertexBuffer.ColorKind, responseColors, true, 4);
        this.normalResponseMesh.setIndices(responseIndices);
        this.normalResponseMesh.material = this.normalResponseMaterial;
        this.normalResponseMesh.useVertexColors = true;
        this.normalResponseMesh.hasVertexAlpha = true;
        this.normalResponseMesh.isPickable = false;
        this.normalResponseMesh.alwaysSelectAsActiveMesh = true;
        this.normalResponseMesh.renderingGroupId = 2;
      } else {
        this.normalResponseMesh.updateVerticesData(VertexBuffer.PositionKind, responsePositions);
        this.normalResponseMesh.updateVerticesData(VertexBuffer.ColorKind, responseColors);
      }
    } else {
      this.normalResponseMesh?.dispose(false, false);
      this.normalResponseMesh = null;
    }
  }

  private clear(): void {
    this.normalDebugMesh?.dispose(false, true);
    this.normalDebugMesh = null;
    this.normalResponseMesh?.dispose(false, false);
    this.normalResponseMesh = null;
    this.bladeGeometry = null;
    this.bendProfile = null;
    this.specimenMatrix = null;
    this.mesh?.dispose(false, false);
    this.mesh = null;
    this.instanceCount = 0;
  }

  dispose(): void {
    this.clear();
    this.normalResponseMaterial?.dispose();
    this.normalResponseMaterial = null;
    this.material.dispose();
    this.illustrationMaterial.dispose();
  }
}

const SHRUB_MASK_RESOLUTION = 256;
const MAX_SHRUB_BLOB_PATCHES = 1024;
/** Card-texture fields sample this square world span as one texture tile, so
 *  card noise nodes want SMALL patch sizes (2-4). */
const SHRUB_MASK_DOMAIN = 8;

/** The illustration shrub cover: generic surface-populated clump clusters. */
interface ShrubVariantSet {
  cluster: ShrubClusterData;
  group: ShrubBuildGroup;
  mesh: Mesh;
  midMesh: Mesh | null;
  leafMesh: Mesh | null;
  midLeafMesh: Mesh | null;
  coreMesh: Mesh | null;
  material: ShrubIllustrationMaterial;
  leafMaterial: ShrubLeafMaterial;
  coreMaterial: ShrubCoreMaterial;
  depthMaterial: ShrubDepthMaterial;
  depthWrapper: ShadowDepthWrapper;
  cardBuffers: ShrubGpuInstanceBuffers;
  midCardBuffers: ShrubGpuInstanceBuffers | null;
  leafBuffers: ShrubGpuInstanceBuffers | null;
  midLeafBuffers: ShrubGpuInstanceBuffers | null;
  coreBuffers: ShrubGpuInstanceBuffers | null;
  cardTemplateCount: number;
  midCardTemplateCount: number;
  leafTemplateCount: number;
  midLeafTemplateCount: number;
  coreTriangleCount: number;
  castsShadow: boolean;
}

type ShrubArchetype = 'base' | 'oval';

interface ShrubPlacementRecord {
  archetype: ShrubArchetype;
  tier: number;
  scale: number;
  matrix: number[];
  patch: [number, number, number, number];
  bucketIndex?: number;
  lod?: ShrubLodLevel;
  /** True when an otherwise culled record is retained in the coarse shadow proxy. */
  shadowProxy?: boolean;
}

interface ShrubGpuInstanceBuffers {
  matrices: Float32Array;
  patches: Float32Array;
  densityRatios: Float32Array | null;
  capacity: number;
  count: number;
}

interface ShrubBuildGroup {
  key: string;
  archetype: ShrubArchetype;
  tier: number;
  bucketIndex: number;
  representativeScale: number;
  surface: ShrubSurfaceMesh;
  cluster: ShrubClusterData;
  shadingCluster: ShrubClusterData;
  /** Blob hulls shrink their core about the hull center, not the origin. */
  coreCluster?: ShrubClusterData;
  /** World-unit normal inset for the core (blob mode: hides thin hull fins). */
  coreInset?: number;
  placements: ShrubPlacementRecord[];
}

interface ShrubPreviewBounds {
  center: readonly [number, number, number];
  radius: number;
}

interface ShrubUpdateRequest {
  layer: CompiledShrubLayer;
  enabled: boolean;
  globals: FoliageGlobals;
  specimen: boolean;
  windEnabled: boolean;
}

function shrubShadingCluster(
  surface: ShrubSurfaceMesh,
  cluster: ShrubClusterData,
): ShrubClusterData {
  const [centerX, centerY, centerZ] = surface.bounds.center;
  const lobes = cluster.lobes.map((lobe) => ({
    center: [
      lobe.center[0] + centerX * lobe.scale,
      lobe.center[1] + centerY * lobe.scale,
      lobe.center[2] + centerZ * lobe.scale,
    ] as [number, number, number],
    scale: lobe.scale,
  }));
  const mid: [number, number, number] = [0, 0, 0];
  for (const lobe of lobes) {
    mid[0] += lobe.center[0] / lobes.length;
    mid[1] += lobe.center[1] / lobes.length;
    mid[2] += lobe.center[2] / lobes.length;
  }
  let extent = 0;
  for (const lobe of lobes) {
    extent = Math.max(
      extent,
      Math.hypot(
        lobe.center[0] - mid[0],
        lobe.center[1] - mid[1],
        lobe.center[2] - mid[2],
      ) + surface.bounds.radius * lobe.scale,
    );
  }
  return { lobes, mid, extent };
}

class PainterlyShrubCover {
  private variantSets: ShrubVariantSet[] = [];
  private coreSurfaceCache = new Map<ShrubArchetype, ShrubSurfaceMesh>();
  private coreGeometrySources = new Map<string, { mesh: Mesh; triangles: number }>();
  private farProxyMesh: Mesh | null = null;
  private farProxyMaterial: ShrubCoreMaterial | null = null;
  private farProxyBuffers: ShrubGpuInstanceBuffers | null = null;
  private editorShadowStrength = 1;
  private maskTexture: RawTexture;
  private maskKey = '';
  private tintTexture: RawTexture;
  private tintKey = '';
  private leafMaskTexture: RawTexture;
  private leafMaskKey = '';
  private gradientTexture: RawTexture;
  private gradientKey = '';
  private buildKey = '';
  private activeSurfaceKey = '';
  private requestedSurfaceKey = '';
  private resolvedSurfaceKey = '';
  private resolvedSurface: ShrubSurfaceMesh | null = null;
  private surfaceRevision = 0;
  private surfacedWarnings = new Set<string>();
  private pendingRequest: ShrubUpdateRequest | null = null;
  private disposed = false;
  private previewBoundsValue: ShrubPreviewBounds | null = null;
  private lastLodRefreshAt = -Infinity;
  private lastLodCameraMatrix: Float32Array | null = null;
  private lastLodRenderWidth = -1;
  private lastLodRenderHeight = -1;
  private lastPerformanceKey = '';
  private windOffsetX = 0;
  private windOffsetZ = 0;
  private windTime = 0;
  private windSpeed = 0;
  private windAzimuthRadians = 0;
  private windLeanRadians = 0;
  private windFlutterPhaseGain = 0;
  private windFlutterMax = 0;
  private specimenMode = false;
  instanceCount = 0;
  visibleInstanceCount = 0;
  culledInstanceCount = 0;
  nearInstanceCount = 0;
  midInstanceCount = 0;
  farInstanceCount = 0;
  visibleCardCount = 0;
  visibleLeafCardCount = 0;
  visibleCoreTriangleCount = 0;
  visibleShadowCasterCount = 0;
  variantCount = 0;
  lastBuildMs = 0;
  rebuildCount = 0;
  private presentationParts = { core: true, cards: true, leaves: true };
  cardCount = 0;
  leafCardCount = 0;
  scaleBucketCount = 0;
  surfaceArea = 0;
  surfaceWarning: string | null = null;
  loadState: ShrubAssetLoadState = 'idle';
  densityBudgetScale = 1;

  constructor(
    private scene: Scene,
    private layerId: string,
    private shadeNoiseTexture: RawTexture,
    private shadowGenerator: ShadowGenerator,
    private editorCubeShadowGenerator: ShadowGenerator,
    private assetCache: ShrubAssetGeometryCache,
    private reportError: (message: string) => void,
    private onSurfaceReady: () => void,
  ) {
    // The shared band gradient LUT: cards and core sample the same discrete
    // levels so the shrub reads as one painted volume.
    this.gradientTexture = new RawTexture(
      generateShadeRampTextureData(SHADE_RAMP_TEXTURE_RESOLUTION, null, '#1f5c33'),
      SHADE_RAMP_TEXTURE_RESOLUTION,
      1,
      Engine.TEXTUREFORMAT_RGBA,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.gradientTexture.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.gradientTexture.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.maskTexture = new RawTexture(
      generateFieldTextureData(SHRUB_MASK_RESOLUTION, SHRUB_MASK_DOMAIN, { kind: 'constant', value: 1 }),
      SHRUB_MASK_RESOLUTION,
      SHRUB_MASK_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.tintTexture = new RawTexture(
      generateFieldTextureData(SHRUB_MASK_RESOLUTION, SHRUB_MASK_DOMAIN, { kind: 'constant', value: 0 }),
      SHRUB_MASK_RESOLUTION,
      SHRUB_MASK_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.leafMaskTexture = new RawTexture(
      generateFieldTextureData(SHRUB_MASK_RESOLUTION, SHRUB_MASK_DOMAIN, { kind: 'constant', value: 1 }),
      SHRUB_MASK_RESOLUTION,
      SHRUB_MASK_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
  }

  private createGpuInstanceBuffers(
    capacity: number,
    includeDensity: boolean,
  ): ShrubGpuInstanceBuffers {
    const safeCapacity = Math.max(1, capacity);
    return {
      matrices: new Float32Array(safeCapacity * 16),
      patches: new Float32Array(safeCapacity * 4),
      densityRatios: includeDensity ? new Float32Array(safeCapacity) : null,
      capacity: safeCapacity,
      count: 0,
    };
  }

  /**
   * One material quartet per stack tier. Cards cast cutout-shaped shadows
   * through a standalone depth wrapper: the shadow pass renders the cutout
   * material (which never samples the shadow map), while the visible shrub
   * materials sample only the cube-only generator so editor objects shade
   * the shell without self-shadow noise. Textures are shared across tiers.
   */
  private createVariantSet(group: ShrubBuildGroup): ShrubVariantSet {
    const { shadingCluster: cluster, key } = group;
    const variantId = `${this.layerId}:${key}`;
    const material = new ShrubIllustrationMaterial(
      this.scene,
      variantId,
      this.maskTexture,
      this.tintTexture,
      this.gradientTexture,
    );
    material.enablePropShadow(this.editorCubeShadowGenerator);
    const depthMaterial = new ShrubDepthMaterial(this.scene, variantId, this.maskTexture);
    const depthWrapper = new ShadowDepthWrapper(depthMaterial, this.scene, { standalone: true });
    material.shadowDepthWrapper = depthWrapper;
    const coreMaterial = new ShrubCoreMaterial(
      this.scene,
      variantId,
      this.gradientTexture,
      this.shadeNoiseTexture,
      GROUND_WORLD_SIZE,
    );
    coreMaterial.enablePropShadow(this.editorCubeShadowGenerator);
    const leafMaterial = new ShrubLeafMaterial(this.scene, variantId, this.leafMaskTexture);
    leafMaterial.enablePropShadow(this.editorCubeShadowGenerator);
    const mesh = new Mesh(`shrub-cover:${variantId}`, this.scene);
    return {
      cluster,
      group,
      mesh,
      midMesh: null,
      leafMesh: null,
      midLeafMesh: null,
      coreMesh: null,
      material,
      leafMaterial,
      coreMaterial,
      depthMaterial,
      depthWrapper,
      cardBuffers: this.createGpuInstanceBuffers(group.placements.length, true),
      midCardBuffers: null,
      leafBuffers: null,
      midLeafBuffers: null,
      coreBuffers: null,
      cardTemplateCount: 0,
      midCardTemplateCount: 0,
      leafTemplateCount: 0,
      midLeafTemplateCount: 0,
      coreTriangleCount: 0,
      castsShadow: false,
    };
  }

  private geometrySettingsKey(layer: CompiledShrubLayer): unknown {
    const { placement, clump } = layer;
    return {
      placement: {
        seed: placement.seed,
        density: placement.density,
        centerHeight: placement.centerHeight,
        scaleVariation: placement.scaleVariation,
        clusterLobes: placement.clusterLobes,
        clusterSpread: placement.clusterSpread,
        clusterLift: placement.clusterLift,
        clusterDecay: placement.clusterDecay,
        canopyStyle: placement.canopyStyle,
        canopyHeight: placement.canopyHeight,
        seedSpacing: placement.seedSpacing,
        branchIterations: placement.branchIterations,
        branchSpread: placement.branchSpread,
        branchLift: placement.branchLift,
        branchSettle: placement.branchSettle,
        blobSmoothness: placement.blobSmoothness,
        blobResolution: placement.blobResolution,
        branchCrowding: placement.branchCrowding,
        ovalTendency: placement.ovalTendency,
        clumpMerge: placement.clumpMerge,
      },
      clump: {
        surfaceSeed: clump.surfaceSeed,
        distributionJitter: clump.distributionJitter,
        surfaceJitter: clump.surfaceJitter,
        surfaceJitterScale: clump.surfaceJitterScale,
        tuftDensity: clump.tuftDensity,
        tuftSize: clump.tuftSize,
        tuftSizeJitter: clump.tuftSizeJitter,
        cardRollJitterDegrees: clump.cardRollJitterDegrees,
        coreScale: clump.coreScale,
        coreOffset: clump.coreOffset,
        leafDensity: clump.leafDensity,
        leafSize: clump.leafSize,
        leafSizeJitter: clump.leafSizeJitter,
        leafRollJitterDegrees: clump.leafRollJitterDegrees,
      },
    };
  }

  update(
    layer: CompiledShrubLayer,
    enabled: boolean,
    globals: FoliageGlobals,
    specimen = false,
    windEnabled = true,
  ): void {
    this.pendingRequest = { layer, enabled, globals, specimen, windEnabled };
    this.specimenMode = specimen;
    const { placement, clump } = layer;
    // Wind response resolves BEFORE any rebuild so freshly built bounds
    // already include the sway fringe. All wind params are live-class.
    const windActive = windEnabled && globals.wind.tiltDegrees > 0;
    this.windSpeed = windActive ? Math.max(0, globals.wind.speed) : 0;
    this.windAzimuthRadians = (globals.wind.azimuth * Math.PI) / 180;
    this.windLeanRadians = windActive
      ? ((globals.wind.tiltDegrees * Math.PI) / 180) * Math.max(0, placement.windInfluence ?? 0)
      : 0;
    this.windFlutterPhaseGain = windActive
      ? Math.max(0, clump.flutterSpeed ?? 0) * Math.PI * 2
      : 0;
    this.windFlutterMax = windActive
      ? Math.max(0, Math.max(clump.cardSway ?? 0, clump.leafSway ?? 0))
      : 0;
    const performanceKey = JSON.stringify([
      placement.lodMode,
      placement.lodBias,
      placement.fullDetailPixels,
      placement.reducedDetailPixels,
      placement.cullBelowPixels,
      placement.shadows,
      specimen,
    ]);
    const performanceChanged = performanceKey !== this.lastPerformanceKey;
    this.lastPerformanceKey = performanceKey;
    const gradientStops = layer.gradientStops ?? [
      { t: 0, color: clump.darkColor },
      { t: 1, color: clump.litColor },
    ];
    const gradientKey = JSON.stringify(gradientStops);
    if (gradientKey !== this.gradientKey) {
      this.gradientKey = gradientKey;
      this.gradientTexture.update(
        generateShadeRampTextureData(SHADE_RAMP_TEXTURE_RESOLUTION, gradientStops, '#ffffff'),
      );
    }
    const maskKey = JSON.stringify(layer.fields.cardAlpha);
    if (maskKey !== this.maskKey) {
      this.maskKey = maskKey;
      this.maskTexture.update(
        generateFieldTextureData(
          SHRUB_MASK_RESOLUTION,
          SHRUB_MASK_DOMAIN,
          layer.fields.cardAlpha ?? { kind: 'constant', value: 1 },
        ),
      );
    }
    const tintKey = JSON.stringify(layer.fields.cardTint);
    if (tintKey !== this.tintKey) {
      this.tintKey = tintKey;
      this.tintTexture.update(
        generateFieldTextureData(
          SHRUB_MASK_RESOLUTION,
          SHRUB_MASK_DOMAIN,
          layer.fields.cardTint ?? { kind: 'constant', value: 0 },
        ),
      );
    }
    const leafMaskKey = JSON.stringify(layer.fields.leafAlpha);
    if (leafMaskKey !== this.leafMaskKey) {
      this.leafMaskKey = leafMaskKey;
      this.leafMaskTexture.update(
        generateFieldTextureData(
          SHRUB_MASK_RESOLUTION,
          SHRUB_MASK_DOMAIN,
          layer.fields.leafAlpha ?? { kind: 'constant', value: 1 },
        ),
      );
    }

    const active =
      enabled && (specimen || (globals.groundShading === 'illustration' && placement.density > 0));
    if (!active) {
      if (this.variantSets.length > 0) this.clear();
      this.buildKey = JSON.stringify([false, specimen]);
      this.loadState = 'idle';
      this.activeSurfaceKey = '';
      this.surfaceRevision++;
      this.requestedSurfaceKey = '';
      this.surfaceWarning = null;
      return;
    }

    const surface = this.resolveSurface(layer);
    // A new asset keeps the last successfully rendered shrub visible until
    // its GLB has resolved and passed generic-surface validation.
    if (!surface) {
      this.applyLiveSettings(layer, globals);
      return;
    }

    const key = JSON.stringify([
      active,
      specimen,
      this.resolvedSurfaceKey,
      this.geometrySettingsKey(layer),
      layer.densityWired,
      layer.fields.density,
      layer.fields.height,
      globals.fieldSize,
      globals.terrain.key,
    ]);
    let rebuilt = false;
    if (key !== this.buildKey) {
      const buildStartedAt = performance.now();
      this.rebuildCount++;
      this.buildKey = key;
      this.clear();
      this.rebuild(layer, surface, globals, specimen);
      this.lastBuildMs = performance.now() - buildStartedAt;
      rebuilt = true;
    }

    this.applyLiveSettings(layer, globals);
    if (performanceChanged || rebuilt) this.refreshLod(true);
  }

  setPresentationParts(parts: TourPresentationStage['shrubParts']): void {
    this.presentationParts = { ...parts };
    this.refreshLod(true);
  }

  setPresentationEnabled(enabled: boolean): void {
    this.setPresentationParts({
      core: enabled,
      cards: enabled,
      leaves: enabled,
    });
  }

  private applyLiveSettings(layer: CompiledShrubLayer, globals: FoliageGlobals): void {
    const { placement, clump } = layer;
    for (const set of this.variantSets) {
      for (const cardMaterial of [set.material]) {
        cardMaterial.updateFromConfig(globals);
        cardMaterial.setMask(clump.maskTiling, clump.erosionWidth);
        cardMaterial.setCenterHeight(0);
        cardMaterial.setCardShape(clump.cardOffset, clump.cardOffsetJitter);
        cardMaterial.setCardBand(
          clump.cardBandOffset,
          clump.cardJagScale,
          clump.cardJagStrength,
        );
        cardMaterial.setBandCount(clump.bandCount);
        cardMaterial.setRim(clump.rimStrength, clump.rimWidth);
        cardMaterial.setTint(clump.tintColor, clump.tintStrength);
        cardMaterial.setCluster(set.cluster, placement.clusterShade);
        cardMaterial.setPatchShade(placement.patchShade);
        cardMaterial.setFloat(
          'propShadowStrength',
          cardMaterial === set.material ? this.editorShadowStrength : 0,
        );
      }
      set.depthMaterial.updateFromConfig(globals);
      set.depthMaterial.setMask(clump.maskTiling, clump.erosionWidth);
      set.depthMaterial.setCardShape(clump.cardOffset, clump.cardOffsetJitter);
      set.coreMaterial.updateFromConfig(globals);
      set.coreMaterial.setCore(
        clump.coreJagScale,
        clump.coreJagStrength,
        clump.coreBandOffset,
      );
      set.coreMaterial.setBandCount(clump.bandCount);
      set.coreMaterial.setRim(clump.rimStrength, clump.rimWidth);
      set.coreMaterial.setCluster(set.cluster, placement.clusterShade);
      set.coreMaterial.setPatchShade(placement.patchShade);
      set.coreMaterial.setFloat('propShadowStrength', this.editorShadowStrength);
      for (const leafMaterial of [set.leafMaterial]) {
        leafMaterial.updateFromConfig(globals);
        leafMaterial.setLeaf(clump.leafColor);
        leafMaterial.setLeafGate(clump.leafSunFocus, clump.leafContourAngle);
        leafMaterial.setLeafShape(
          clump.leafOffset,
          clump.leafOffsetJitter,
          clump.leafSize * 0.75 + 0.15,
          (clump.leafFacingJitterDegrees * Math.PI) / 180,
        );
        leafMaterial.setCenterHeight(0);
        leafMaterial.setCluster(set.cluster, placement.clusterShade);
        leafMaterial.setPatchShade(placement.patchShade);
        leafMaterial.setFloat(
          'propShadowStrength',
          leafMaterial === set.leafMaterial ? this.editorShadowStrength : 0,
        );
      }
      // Two-level wind: cards and the shadow depth pass get IDENTICAL configs
      // so cast silhouettes track the sway; leaves swap in their own flutter
      // amplitude; the solid core leans only (flutter 0).
      const windBase = this.shrubWindConfig(layer, globals);
      set.material.setWind({ ...windBase, flutterAmplitude: this.windCardSway(layer) });
      set.depthMaterial.setWind({ ...windBase, flutterAmplitude: this.windCardSway(layer) });
      set.leafMaterial.setWind({ ...windBase, flutterAmplitude: this.windLeafSway(layer) });
      set.coreMaterial.setWind(windBase);
    }
    this.applyFarProxySettings(layer, globals);
  }

  private applyFarProxySettings(layer: CompiledShrubLayer, globals: FoliageGlobals): void {
    if (!this.farProxyMaterial) return;
    const { placement, clump } = layer;
    this.farProxyMaterial.updateFromConfig(globals);
    this.farProxyMaterial.setCore(
      clump.coreJagScale,
      clump.coreJagStrength,
      clump.coreBandOffset,
    );
    this.farProxyMaterial.setBandCount(clump.bandCount);
    this.farProxyMaterial.setRim(clump.rimStrength, clump.rimWidth);
    this.farProxyMaterial.setCluster(
      {
        lobes: [{ center: [0, 0, 0], scale: 1 }],
        mid: [0, 0, 0],
        extent: 1,
      },
      placement.clusterShade,
    );
    this.farProxyMaterial.setPatchShade(placement.patchShade);
    this.farProxyMaterial.setWind(this.shrubWindConfig(layer, globals));
    this.farProxyMaterial.setFloat('propShadowStrength', this.editorShadowStrength);
  }

  private resolveSurface(layer: CompiledShrubLayer): ShrubSurfaceMesh | null {
    const shapeKey = JSON.stringify(layer.surface);
    if (shapeKey !== this.activeSurfaceKey) {
      this.activeSurfaceKey = shapeKey;
      this.surfaceRevision++;
    }
    const revision = this.surfaceRevision;
    if (shapeKey === this.resolvedSurfaceKey && this.resolvedSurface) {
      this.requestedSurfaceKey = shapeKey;
      this.loadState = 'ready';
      this.surfaceWarning = this.resolvedSurface.status.warning;
      return this.resolvedSurface;
    }
    if (shapeKey === this.requestedSurfaceKey) return null;

    this.requestedSurfaceKey = shapeKey;
    if (layer.surface.source === 'capsule') {
      try {
        const surface = buildShrubCapsule({
          radius: layer.surface.radius,
          subdivisions: layer.surface.subdivisions,
          crossSections: layer.surface.crossSections,
          sectionSpacing: layer.surface.sectionSpacing,
          scale: [layer.surface.scaleX, layer.surface.scaleY, layer.surface.scaleZ],
        });
        this.installSurface(shapeKey, surface);
        return surface;
      } catch (error) {
        this.failSurface(error);
        return null;
      }
    }

    let entry;
    try {
      entry = this.assetCache.get(layer.surface.assetRef);
    } catch (error) {
      this.failSurface(error);
      return null;
    }
    if (entry.state === 'ready' && entry.geometry) {
      try {
        const surface = this.surfaceFromAsset(layer, entry.geometry);
        this.installSurface(shapeKey, surface);
        return surface;
      } catch (error) {
        this.failSurface(error);
        return null;
      }
    }
    if (entry.state === 'error') {
      this.failSurface(entry.error ?? 'the shrub Shape asset failed to load');
      return null;
    }

    this.loadState = 'loading';
    void entry.promise.then(
      (geometry) => {
        if (
          this.disposed ||
          revision !== this.surfaceRevision ||
          shapeKey !== this.activeSurfaceKey
        )
          return;
        try {
          this.installSurface(shapeKey, this.surfaceFromAsset(layer, geometry));
          this.buildKey = '';
          const request = this.pendingRequest;
          if (request) this.update(request.layer, request.enabled, request.globals, request.specimen);
          this.onSurfaceReady();
        } catch (error) {
          this.failSurface(error);
        }
      },
      (error) => {
        if (
          this.disposed ||
          revision !== this.surfaceRevision ||
          shapeKey !== this.activeSurfaceKey
        )
          return;
        this.failSurface(error);
      },
    );
    return null;
  }

  private surfaceFromAsset(
    layer: CompiledShrubLayer,
    geometry: { positions: Float32Array; indices: Uint32Array; normals?: Float32Array; sourceUrl: string },
  ): ShrubSurfaceMesh {
    let positions = geometry.positions;
    if (layer.surface.pivotMode === 'bounds-center') {
      const minimum = [Infinity, Infinity, Infinity];
      const maximum = [-Infinity, -Infinity, -Infinity];
      for (let offset = 0; offset < positions.length; offset += 3) {
        for (let axis = 0; axis < 3; axis++) {
          minimum[axis] = Math.min(minimum[axis]!, positions[offset + axis]!);
          maximum[axis] = Math.max(maximum[axis]!, positions[offset + axis]!);
        }
      }
      const center = minimum.map((value, axis) => (value + maximum[axis]!) / 2);
      const centered = new Float32Array(positions.length);
      for (let offset = 0; offset < positions.length; offset += 3) {
        centered[offset] = positions[offset]! - center[0]!;
        centered[offset + 1] = positions[offset + 1]! - center[1]!;
        centered[offset + 2] = positions[offset + 2]! - center[2]!;
      }
      positions = centered;
    }
    return buildShrubSurface({
      positions,
      indices: geometry.indices,
      ...(geometry.normals ? { normals: geometry.normals } : {}),
      scale: [layer.surface.scaleX, layer.surface.scaleY, layer.surface.scaleZ],
      pivot: [0, 0, 0],
      source: geometry.sourceUrl,
    });
  }

  private installSurface(key: string, surface: ShrubSurfaceMesh): void {
    this.resolvedSurfaceKey = key;
    this.requestedSurfaceKey = key;
    this.resolvedSurface = surface;
    this.surfaceArea = surface.totalArea;
    this.surfaceWarning = surface.status.warning;
    this.loadState = 'ready';
    if (surface.status.warning && !this.surfacedWarnings.has(surface.status.warning)) {
      this.surfacedWarnings.add(surface.status.warning);
      console.warn(`Shrub "${this.layerId}": ${surface.status.warning}`);
    }
  }

  private failSurface(error: unknown): void {
    this.loadState = 'error';
    this.surfaceWarning = null;
    const message = error instanceof Error ? error.message : String(error);
    this.reportError(`Shrub "${this.layerId}": ${message}`);
  }

  /** Builds only the archetype/tier/scale combinations that have placements. */
  private rebuild(
    layer: CompiledShrubLayer,
    surface: ShrubSurfaceMesh,
    globals: FoliageGlobals,
    specimen: boolean,
  ): void {
    const placement = layer.placement;
    if ((placement.canopyStyle ?? 'clumps') === 'blob') {
      this.rebuildBlob(layer, surface, globals, specimen);
      return;
    }
    const tierCount = Math.max(1, Math.min(8, Math.round(placement.clusterLobes)));
    let placements: ShrubPlacementRecord[];
    if (specimen) {
      const values = new Float32Array(16);
      Matrix.Translation(0, placement.centerHeight, 0).copyToArray(values, 0);
      placements = [{
        archetype: 'base',
        tier: tierCount,
        scale: 1,
        matrix: Array.from(values),
        patch: [0, 0, 0, 0],
      }];
    } else if (layer.densityWired) {
      placements = this.collectCanopyPlacements(
        layer,
        globals,
        tierCount,
        surface.bounds.radius,
      );
    } else {
      placements = this.collectLegacyPlacements(layer, globals);
    }
    this.instanceCount = placements.length;
    this.surfaceArea = surface.totalArea;
    if (placements.length === 0) {
      this.scaleBucketCount = 0;
      this.densityBudgetScale = 1;
      this.previewBoundsValue = {
        center: [
          surface.bounds.center[0],
          surface.bounds.center[1] + placement.centerHeight,
          surface.bounds.center[2],
        ],
        radius: surface.bounds.radius,
      };
      return;
    }

    this.scaleBucketCount = this.assignScaleBuckets(placements);
    // Surface jitter roughens the silhouette; cards and core both derive
    // from the displaced surface so they stay aligned. Placement radii keep
    // using the undisplaced surface (jitter is cosmetic, not structural).
    const roughened = displaceShrubSurface(surface, {
      amplitude: layer.clump.surfaceJitter ?? 0,
      scale: layer.clump.surfaceJitterScale ?? 1,
      seed: layer.clump.surfaceSeed,
    });
    const surfaces: Partial<Record<ShrubArchetype, ShrubSurfaceMesh>> = {
      base: roughened,
    };
    if (placements.some((record) => record.archetype === 'oval')) {
      surfaces.oval = transformShrubSurface(roughened, [1.9, 0.55, 1], roughened.pivot);
    }
    const clusters = new Map<string, ShrubClusterData>();
    const groups = new Map<string, ShrubBuildGroup>();
    for (const record of placements) {
      const bucketIndex = record.bucketIndex!;
      const clusterKey = `${record.archetype}:${record.tier}`;
      let cluster = clusters.get(clusterKey);
      const archetypeSurface = surfaces[record.archetype]!;
      if (!cluster) {
        cluster = buildShrubStack({
          levels: record.tier,
          spread: placement.clusterSpread,
          lift: placement.clusterLift,
          decay: placement.clusterDecay,
          seed: placement.seed ^ (record.tier * 0x51) ^ hashLayerId(record.archetype),
          baseRadius: archetypeSurface.bounds.radius,
        });
        clusters.set(clusterKey, cluster);
      }
      const groupKey = `${clusterKey}:b${bucketIndex}`;
      let group = groups.get(groupKey);
      if (!group) {
        group = {
          key: groupKey,
          archetype: record.archetype,
          tier: record.tier,
          bucketIndex,
          representativeScale: shrubScaleBucketRepresentative(bucketIndex),
          surface: archetypeSurface,
          cluster,
          shadingCluster: shrubShadingCluster(archetypeSurface, cluster),
          placements: [],
        };
        groups.set(groupKey, group);
      }
      group.placements.push(record);
      group.representativeScale = Math.max(group.representativeScale, record.scale);
    }

    const orderedGroups = [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
    this.densityBudgetScale = this.computeDensityBudgetScale(orderedGroups, layer);
    this.cardCount = 0;
    this.leafCardCount = 0;
    for (const group of orderedGroups) this.buildVariant(layer, group);

    const previewGroup =
      orderedGroups.find((group) => group.archetype === 'base' && group.tier === tierCount) ??
      orderedGroups[0]!;
    const fringe = Math.max(
      layer.clump.tuftSize,
      layer.clump.leafSize + Math.abs(layer.clump.leafOffset) + layer.clump.leafOffsetJitter,
      Math.abs(layer.clump.cardOffset) + layer.clump.cardOffsetJitter,
    );
    this.previewBoundsValue = {
      center: [
        previewGroup.shadingCluster.mid[0],
        previewGroup.shadingCluster.mid[1] + placement.centerHeight,
        previewGroup.shadingCluster.mid[2],
      ],
      radius: previewGroup.shadingCluster.extent + fringe,
    };
  }

  private assignScaleBuckets(placements: ShrubPlacementRecord[]): number {
    const counts = new Map<number, number>();
    for (const placement of placements) {
      const index = shrubScaleBucketIndex(placement.scale);
      counts.set(index, (counts.get(index) ?? 0) + 1);
    }
    let selected = [...counts.keys()];
    if (selected.length > MAX_SHRUB_SCALE_BUCKETS) {
      selected = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .slice(0, MAX_SHRUB_SCALE_BUCKETS)
        .map(([index]) => index);
    }
    selected.sort((a, b) => a - b);
    for (const placement of placements) {
      const raw = shrubScaleBucketIndex(placement.scale);
      placement.bucketIndex = selected.reduce(
        (best, candidate) =>
          Math.abs(candidate - raw) < Math.abs(best - raw) ? candidate : best,
        selected[0]!,
      );
    }
    return selected.length;
  }

  private computeDensityBudgetScale(
    groups: readonly ShrubBuildGroup[],
    layer: CompiledShrubLayer,
  ): number {
    const upperBound = (scale: number): number => {
      let count = 0;
      for (const group of groups) {
        const areaScale = group.representativeScale * group.representativeScale;
        for (const lobe of group.cluster.lobes) {
          const lobeArea = group.surface.totalArea * lobe.scale * lobe.scale;
          count += Math.ceil(lobeArea * layer.clump.tuftDensity * areaScale * scale);
          count += Math.ceil(lobeArea * layer.clump.leafDensity * areaScale * scale);
        }
      }
      return count;
    };
    if (upperBound(1) <= MAX_SHRUB_TEMPLATE_QUADS) return 1;
    let low = 0;
    let high = 1;
    for (let pass = 0; pass < 32; pass++) {
      const middle = (low + high) / 2;
      if (upperBound(middle) <= MAX_SHRUB_TEMPLATE_QUADS) low = middle;
      else high = middle;
    }
    return low;
  }

  /**
   * Card placement still samples the authored/high-resolution surface. The
   * opaque filler is mostly hidden, so capsules use a dedicated render proxy
   * capped at roughly 1K triangles for a four-lobe clump.
   */
  private coreRenderSurface(
    layer: CompiledShrubLayer,
    group: ShrubBuildGroup,
  ): ShrubSurfaceMesh {
    if (layer.surface.source !== 'capsule' || group.surface.source === 'canopy-hull') {
      return group.surface;
    }
    const cached = this.coreSurfaceCache.get(group.archetype);
    if (cached) return cached;
    let surface = buildShrubCapsule({
      radius: layer.surface.radius,
      subdivisions: Math.min(2, layer.surface.subdivisions),
      crossSections: Math.min(2, layer.surface.crossSections),
      sectionSpacing: layer.surface.sectionSpacing,
      scale: [layer.surface.scaleX, layer.surface.scaleY, layer.surface.scaleZ],
    });
    if (group.archetype === 'oval') {
      surface = transformShrubSurface(surface, [1.9, 0.55, 1], surface.pivot);
    }
    this.coreSurfaceCache.set(group.archetype, surface);
    return surface;
  }

  private applyShrubCardTemplate(mesh: Mesh, template: ShrubTemplateData): void {
    const data = new VertexData();
    data.positions = template.positions;
    data.uvs = template.uvs;
    data.indices = template.indices;
    data.applyToMesh(mesh);
    mesh.setVerticesData('shrubCorner', template.corners, false, 2);
    mesh.setVerticesData('shrubSurfaceNormal', template.anchorNormals, false, 3);
    mesh.setVerticesData('shrubCardRandom', template.cardRandoms, false, 1);
    mesh.setVerticesData('shrubLobeIndex', template.lobeIndices, false, 1);
  }

  /** Builds one surface-populated template and its thin-instance group. */
  private buildVariant(layer: CompiledShrubLayer, group: ShrubBuildGroup): void {
    const { clump, placement } = layer;
    const minimumPlacementScale = Math.max(
      0.01,
      group.placements.reduce(
        (minimum, record) => Math.min(minimum, record.scale),
        Number.POSITIVE_INFINITY,
      ),
    );
    const densityScale =
      group.representativeScale * group.representativeScale * this.densityBudgetScale;
    const seed = clump.surfaceSeed ^ hashLayerId(group.key);
    const set = this.createVariantSet(group);
    const template = buildShrubTemplate(group.surface, group.cluster, {
      centerY: 0,
      tuftDensity: clump.tuftDensity * densityScale,
      tuftSize: clump.tuftSize,
      tuftSizeJitter: clump.tuftSizeJitter,
      cardRollJitterDegrees: clump.cardRollJitterDegrees,
      distributionJitter: clump.distributionJitter,
      seed,
    });
    set.cardTemplateCount = template.cardCount;
    this.cardCount += template.cardCount * group.placements.length;
    this.applyShrubCardTemplate(set.mesh, template);
    set.mesh.material = set.material;
    set.mesh.isPickable = false;
    // Keep the alpha-tested shell in the ground/core rendering group. Babylon
    // clears depth between rendering groups by default; putting cards in group
    // 1 made them paint over terrain that should physically occlude them.
    set.mesh.renderingGroupId = 0;
    this.configureShrubBounds(
      set.mesh,
      group.shadingCluster.mid,
      group.shadingCluster.extent +
        (Math.abs(clump.cardOffset) + clump.cardOffsetJitter + clump.tuftSize) /
          minimumPlacementScale,
    );
    const midTemplate = subsetShrubTemplate(template, SHRUB_LOD_CARD_RATIO.mid);
    set.midCardTemplateCount = midTemplate.cardCount;
    if (midTemplate.cardCount > 0) {
      const midMesh = new Mesh(`shrub-cover-mid:${this.layerId}:${group.key}`, this.scene);
      this.applyShrubCardTemplate(midMesh, midTemplate);
      midMesh.material = set.material;
      midMesh.isPickable = false;
      midMesh.renderingGroupId = 0;
      this.configureShrubBounds(
        midMesh,
        group.shadingCluster.mid,
        group.shadingCluster.extent +
          (Math.abs(clump.cardOffset) + clump.cardOffsetJitter + clump.tuftSize) /
            minimumPlacementScale,
      );
      set.midMesh = midMesh;
      set.midCardBuffers = this.createGpuInstanceBuffers(group.placements.length, true);
    }
    if (clump.leafDensity > 0) {
      const leafTemplate = buildShrubLeafTemplate(group.surface, group.cluster, {
        centerY: 0,
        leafDensity: clump.leafDensity * densityScale,
        leafSize: clump.leafSize,
        leafSizeJitter: clump.leafSizeJitter,
        leafRollJitterDegrees: clump.leafRollJitterDegrees,
        distributionJitter: clump.distributionJitter,
        seed,
      });
      set.leafTemplateCount = leafTemplate.cardCount;
      this.leafCardCount += leafTemplate.cardCount * group.placements.length;
      if (leafTemplate.cardCount > 0) {
        const leaves = new Mesh(`shrub-leaves:${this.layerId}:${group.key}`, this.scene);
        this.applyShrubCardTemplate(leaves, leafTemplate);
        leaves.material = set.leafMaterial;
        leaves.isPickable = false;
        // Leaves need the same terrain depth as the cards so low foliage can
        // sink into slopes instead of drawing on top of the ground.
        leaves.renderingGroupId = 0;
        this.configureShrubBounds(
          leaves,
          group.shadingCluster.mid,
          group.shadingCluster.extent +
            (Math.abs(clump.leafOffset) +
              clump.leafOffsetJitter +
              clump.leafSize +
              (clump.leafSize * 0.75 + 0.15)) /
              minimumPlacementScale,
        );
        set.leafMesh = leaves;
        set.leafBuffers = this.createGpuInstanceBuffers(group.placements.length, true);
        const midLeafTemplate = subsetShrubTemplate(
          leafTemplate,
          SHRUB_LOD_LEAF_RATIO.mid,
        );
        set.midLeafTemplateCount = midLeafTemplate.cardCount;
        if (midLeafTemplate.cardCount > 0) {
          const midLeaves = new Mesh(
            `shrub-leaves-mid:${this.layerId}:${group.key}`,
            this.scene,
          );
          this.applyShrubCardTemplate(midLeaves, midLeafTemplate);
          midLeaves.material = set.leafMaterial;
          midLeaves.isPickable = false;
          midLeaves.renderingGroupId = 0;
          this.configureShrubBounds(
            midLeaves,
            group.shadingCluster.mid,
            group.shadingCluster.extent +
              (Math.abs(clump.leafOffset) +
                clump.leafOffsetJitter +
                clump.leafSize +
                (clump.leafSize * 0.75 + 0.15)) /
                minimumPlacementScale,
          );
          set.midLeafMesh = midLeaves;
          set.midLeafBuffers = this.createGpuInstanceBuffers(
            group.placements.length,
            true,
          );
        }
      }
    }
    if (clump.coreScale > 0) {
      // Blob hulls ignore the scale-shrink: scaling about the hull's global
      // bounds center translates off-center lobes sideways, poking their core
      // copies out through necks (user-observed). The world-space normal
      // inset is the correct local tuck; coreScale only gates existence.
      const coreScale =
        group.surface.source === 'canopy-hull' ? 1 : Math.min(1, clump.coreScale);
      const coreGeometryKey =
        group.surface.source === 'canopy-hull'
          ? group.key
          : `${group.archetype}:${group.tier}:${coreScale}:${group.coreInset ?? 0}`;
      let coreSource = this.coreGeometrySources.get(coreGeometryKey);
      if (!coreSource) {
        const coreTemplate = buildShrubClusterCore(
          this.coreRenderSurface(layer, group),
          group.coreCluster ?? group.cluster,
          coreScale,
          0,
          group.coreInset ?? 0,
        );
        const sourceMesh = new Mesh(
          `shrub-core-source:${this.layerId}:${coreGeometryKey}`,
          this.scene,
        );
        const coreData = new VertexData();
        coreData.positions = coreTemplate.positions;
        coreData.normals = coreTemplate.normals;
        coreData.indices = coreTemplate.indices;
        coreData.applyToMesh(sourceMesh);
        sourceMesh.setVerticesData('shrubLobeIndex', coreTemplate.lobeIndices, false, 1);
        sourceMesh.isPickable = false;
        sourceMesh.setEnabled(false);
        coreSource = {
          mesh: sourceMesh,
          triangles: coreTemplate.indices.length / 3,
        };
        this.coreGeometrySources.set(coreGeometryKey, coreSource);
      }
      const core = coreSource.mesh.clone(
        `shrub-core:${this.layerId}:${group.key}`,
        null,
        true,
        false,
      )!;
      set.coreMaterial.setCenterHeight(0);
      core.material = set.coreMaterial;
      core.isPickable = false;
      core.renderingGroupId = 0;
      this.configureShrubBounds(
        core,
        group.shadingCluster.mid,
        // coreOffset is applied to each instance matrix's translation.
        group.shadingCluster.extent,
      );
      set.coreMesh = core;
      set.coreBuffers = this.createGpuInstanceBuffers(group.placements.length, false);
      set.coreTriangleCount = coreSource.triangles;
    }
    this.variantSets.push(set);
    this.initializeMeshInstanceBuffers(set.mesh, set.cardBuffers);
    if (set.midMesh && set.midCardBuffers) {
      this.initializeMeshInstanceBuffers(set.midMesh, set.midCardBuffers);
    }
    if (set.leafMesh && set.leafBuffers) {
      this.initializeMeshInstanceBuffers(set.leafMesh, set.leafBuffers);
    }
    if (set.midLeafMesh && set.midLeafBuffers) {
      this.initializeMeshInstanceBuffers(set.midLeafMesh, set.midLeafBuffers);
    }
    if (set.coreMesh && set.coreBuffers) {
      this.initializeMeshInstanceBuffers(set.coreMesh, set.coreBuffers);
    }
  }

  /** Zero when the wind is off; the flutter amplitudes gate level 2. */
  private windCardSway(layer: CompiledShrubLayer): number {
    return this.windLeanRadians > 0 || this.windFlutterPhaseGain > 0
      ? Math.max(0, layer.clump.cardSway ?? 0)
      : 0;
  }

  private windLeafSway(layer: CompiledShrubLayer): number {
    return this.windLeanRadians > 0 || this.windFlutterPhaseGain > 0
      ? Math.max(0, layer.clump.leafSway ?? 0)
      : 0;
  }

  /** Static wind response shared by all shrub materials (flutter 0 = core). */
  private shrubWindConfig(layer: CompiledShrubLayer, globals: FoliageGlobals): ShrubWindConfig {
    return {
      seed: globals.seed,
      patchSize: globals.wind.noisePatchSize,
      tiltRadians: this.windLeanRadians,
      azimuthRadians: this.windAzimuthRadians,
      directionBias: globals.wind.directionBias,
      bendExponent: globals.wind.bendExponent,
      influenceRandomness: Math.max(0, Math.min(1, layer.placement.windInfluenceRandomness ?? 0)),
      flutterAmplitude: 0,
      swayJitter: Math.max(0, Math.min(1, layer.clump.swayJitter ?? 0)),
    };
  }

  private configureShrubBounds(
    mesh: Mesh,
    center: readonly [number, number, number],
    radius: number,
  ): void {
    // Wind sway happens in world space in the vertex shaders; pad the
    // conservative box so a leaning canopy never pops at the screen edge.
    // Lean displacement = angle x height (dimensionless angle keeps local
    // units consistent); the x3 flutter slop covers world->local conversion
    // for small placement scales.
    const windFringe =
      this.windLeanRadians * Math.max(0, center[1] + radius) + this.windFlutterMax * 3;
    const extent = Math.max(0.01, radius + windFringe);
    const minimum = new Vector3(
      center[0] - extent,
      center[1] - extent,
      center[2] - extent,
    );
    const maximum = new Vector3(
      center[0] + extent,
      center[1] + extent,
      center[2] + extent,
    );
    // Thin-instance setup caches `rawBoundingInfo` as the parent geometry's
    // local bounds. The card vertices are collapsed anchors and expand only
    // in the shader, so preserve an explicit conservative raw box or Babylon
    // will cull the visible billboard fringe.
    mesh.rawBoundingInfo = new BoundingInfo(minimum.clone(), maximum.clone());
    mesh.setBoundingInfo(new BoundingInfo(minimum, maximum));
    mesh.doNotSyncBoundingInfo = false;
    mesh.alwaysSelectAsActiveMesh = false;
  }

  private initializeMeshInstanceBuffers(
    mesh: Mesh,
    buffers: ShrubGpuInstanceBuffers,
  ): void {
    // Buffer allocation starts with zero-filled capacity, not live instances.
    // Suppress Babylon's automatic O(capacity) bounds walk until the first
    // populated flush, where our explicit shader-aware raw bounds are ready.
    mesh.doNotSyncBoundingInfo = true;
    mesh.thinInstanceSetBuffer('matrix', buffers.matrices, 16, false);
    mesh.thinInstanceSetBuffer('shrubPatch', buffers.patches, 4, false);
    if (buffers.densityRatios) {
      mesh.thinInstanceSetBuffer('shrubDensityRatio', buffers.densityRatios, 1, false);
    }
    mesh.thinInstanceCount = 0;
    mesh.doNotSyncBoundingInfo = false;
    mesh.setEnabled(false);
  }

  private writeInstance(
    buffers: ShrubGpuInstanceBuffers,
    index: number,
    record: ShrubPlacementRecord,
    densityRatio: number,
    verticalOffset = 0,
  ): void {
    if (index >= buffers.capacity) return;
    const matrixOffset = index * 16;
    buffers.matrices.set(record.matrix, matrixOffset);
    buffers.matrices[matrixOffset + 13] =
      buffers.matrices[matrixOffset + 13]! + verticalOffset;
    buffers.patches.set(record.patch, index * 4);
    if (buffers.densityRatios) buffers.densityRatios[index] = densityRatio;
  }

  private flushInstanceBuffers(
    mesh: Mesh | null,
    buffers: ShrubGpuInstanceBuffers | null,
    count: number,
    upload = true,
  ): void {
    if (!mesh || !buffers) return;
    buffers.count = Math.min(count, buffers.capacity);
    mesh.thinInstanceCount = buffers.count;
    mesh.setEnabled(buffers.count > 0);
    if (buffers.count === 0 || !upload) return;
    mesh.thinInstanceBufferUpdated('matrix');
    mesh.thinInstancePartialBufferUpdate('shrubPatch', buffers.count, 0);
    if (buffers.densityRatios) {
      mesh.thinInstancePartialBufferUpdate('shrubDensityRatio', buffers.count, 0);
    }
    mesh.thinInstanceRefreshBoundingInfo(false);
  }

  private ensureFarProxy(capacity: number): void {
    const safeCapacity = Math.max(1, capacity);
    if (!this.farProxyMesh) {
      const mesh = MeshBuilder.CreateSphere(
        `shrub-far-proxy:${this.layerId}`,
        { diameter: 2, segments: 6 },
        this.scene,
      );
      mesh.setVerticesData('shrubLobeIndex', new Float32Array(mesh.getTotalVertices()), false, 1);
      mesh.isPickable = false;
      mesh.renderingGroupId = 0;
      this.configureShrubBounds(mesh, [0, 0, 0], 1);
      const material = new ShrubCoreMaterial(
        this.scene,
        `${this.layerId}:far-proxy`,
        this.gradientTexture,
        this.shadeNoiseTexture,
        GROUND_WORLD_SIZE,
      );
      material.enablePropShadow(this.editorCubeShadowGenerator);
      material.setCenterHeight(0);
      material.setCluster(
        {
          lobes: [{ center: [0, 0, 0], scale: 1 }],
          mid: [0, 0, 0],
          extent: 1,
        },
        1,
      );
      mesh.material = material;
      this.farProxyMesh = mesh;
      this.farProxyMaterial = material;
    }
    if (!this.farProxyBuffers || this.farProxyBuffers.capacity < safeCapacity) {
      this.farProxyBuffers = this.createGpuInstanceBuffers(safeCapacity, false);
      this.initializeMeshInstanceBuffers(this.farProxyMesh, this.farProxyBuffers);
    }
  }

  private writeFarProxy(
    index: number,
    record: ShrubPlacementRecord,
    set: ShrubVariantSet,
    verticalOffset: number,
  ): void {
    const buffers = this.farProxyBuffers;
    if (!buffers || index >= buffers.capacity) return;
    const source = record.matrix;
    const targetOffset = index * 16;
    const radius = Math.max(0.01, set.group.shadingCluster.extent);
    for (let offset = 0; offset < 16; offset++) buffers.matrices[targetOffset + offset] = 0;
    for (const offset of [0, 1, 2, 4, 5, 6, 8, 9, 10]) {
      buffers.matrices[targetOffset + offset] = source[offset]! * radius;
    }
    buffers.matrices[targetOffset + 15] = 1;
    const [x, y, z] = set.group.shadingCluster.mid;
    buffers.matrices[targetOffset + 12] =
      x * source[0]! + y * source[4]! + z * source[8]! + source[12]!;
    buffers.matrices[targetOffset + 13] =
      x * source[1]! + y * source[5]! + z * source[9]! + source[13]! + verticalOffset;
    buffers.matrices[targetOffset + 14] =
      x * source[2]! + y * source[6]! + z * source[10]! + source[14]!;
    buffers.patches.set(record.patch, index * 4);
  }

  private setVariantShadowRegistration(set: ShrubVariantSet, enabled: boolean): void {
    if (enabled === set.castsShadow) return;
    if (enabled) {
      if (set.cardTemplateCount > 0) this.shadowGenerator.addShadowCaster(set.mesh);
      if (set.midMesh && set.midCardTemplateCount > 0) {
        this.shadowGenerator.addShadowCaster(set.midMesh);
      }
      if (set.coreMesh) this.shadowGenerator.addShadowCaster(set.coreMesh);
    } else {
      this.shadowGenerator.removeShadowCaster(set.mesh);
      if (set.midMesh) this.shadowGenerator.removeShadowCaster(set.midMesh);
      if (set.coreMesh) this.shadowGenerator.removeShadowCaster(set.coreMesh);
    }
    set.castsShadow = enabled;
  }

  private placementSphere(
    set: ShrubVariantSet,
    record: ShrubPlacementRecord,
  ): { x: number; y: number; z: number; radius: number } {
    const matrix = record.matrix;
    const [localX, localY, localZ] = set.group.shadingCluster.mid;
    const clump = this.pendingRequest?.layer.clump;
    const cardFringe = clump
      ? Math.abs(clump.cardOffset) + clump.cardOffsetJitter + clump.tuftSize
      : 0;
    const leafFringe = clump
      ? Math.abs(clump.leafOffset) +
        clump.leafOffsetJitter +
        clump.leafSize +
        (clump.leafSize * 0.75 + 0.15)
      : 0;
    const coreFringe = clump ? Math.abs(clump.coreOffset) : 0;
    return {
      x:
        localX * matrix[0]! +
        localY * matrix[4]! +
        localZ * matrix[8]! +
        matrix[12]!,
      y:
        localX * matrix[1]! +
        localY * matrix[5]! +
        localZ * matrix[9]! +
        matrix[13]!,
      z:
        localX * matrix[2]! +
        localY * matrix[6]! +
        localZ * matrix[10]! +
        matrix[14]!,
      radius:
        set.group.shadingCluster.extent * record.scale +
        Math.max(cardFringe, leafFringe, coreFringe) +
        this.windLeanRadians *
          (set.group.shadingCluster.mid[1] + set.group.shadingCluster.extent) *
          record.scale +
        this.windFlutterMax,
    };
  }

  private refreshLod(force = false): void {
    const request = this.pendingRequest;
    const camera = this.scene.activeCamera;
    if (!request || !camera || this.variantSets.length === 0) return;
    const now = performance.now();
    const engine = this.scene.getEngine();
    const cameraTransform = camera.getTransformationMatrix();
    const transformValues = cameraTransform.m;
    const renderWidth = engine.getRenderWidth();
    const renderHeight = engine.getRenderHeight();
    let cameraChanged =
      force ||
      renderWidth !== this.lastLodRenderWidth ||
      renderHeight !== this.lastLodRenderHeight ||
      !this.lastLodCameraMatrix;
    if (!cameraChanged && this.lastLodCameraMatrix) {
      for (let index = 0; index < 16; index++) {
        if (Math.abs(transformValues[index]! - this.lastLodCameraMatrix[index]!) > 1e-4) {
          cameraChanged = true;
          break;
        }
      }
    }
    if (!cameraChanged) return;
    if (!force && now - this.lastLodRefreshAt < 100) return;
    if (!this.lastLodCameraMatrix) this.lastLodCameraMatrix = new Float32Array(16);
    this.lastLodCameraMatrix.set(transformValues);
    this.lastLodRenderWidth = renderWidth;
    this.lastLodRenderHeight = renderHeight;
    this.lastLodRefreshAt = now;

    const cameraPosition = camera.globalPosition;
    const { placement, clump } = request.layer;
    const frustumPlanes = Frustum.GetPlanes(cameraTransform);
    this.ensureFarProxy(this.instanceCount);
    this.applyFarProxySettings(request.layer, request.globals);
    let farProxyCount = 0;
    let visibleFarProxyCount = 0;
    let farProxyChanged = force;
    this.visibleInstanceCount = 0;
    this.culledInstanceCount = 0;
    this.nearInstanceCount = 0;
    this.midInstanceCount = 0;
    this.farInstanceCount = 0;
    this.visibleCardCount = 0;
    this.visibleLeafCardCount = 0;
    this.visibleCoreTriangleCount = 0;
    this.visibleShadowCasterCount = 0;
    this.variantCount = 0;

    for (const set of this.variantSets) {
      let nearCardCount = 0;
      let midCardCount = 0;
      let nearLeafCount = 0;
      let midLeafCount = 0;
      let coreCount = 0;
      let setChanged = force;
      for (const record of set.group.placements) {
        const sphere = this.placementSphere(set, record);
        const inFrustum =
          this.specimenMode ||
          frustumPlanes.every(
            (plane) =>
              plane.normal.x * sphere.x +
                plane.normal.y * sphere.y +
                plane.normal.z * sphere.z +
                plane.d >=
              -sphere.radius,
          );
        let level: ShrubLodLevel = 'culled';
        if (inFrustum) {
          const distance = Math.hypot(
            sphere.x - cameraPosition.x,
            sphere.y - cameraPosition.y,
            sphere.z - cameraPosition.z,
          );
          const pixels = projectedSphereDiameterPixels(
            sphere.radius,
            distance,
            camera.fov,
            renderHeight,
          );
          level = this.specimenMode
            ? 'near'
            : classifyShrubLod(pixels, placement, record.lod);
        }
        const previousLevel = record.lod;
        const shadowProxy =
          this.presentationParts.core &&
          placement.shadows === 'always' &&
          level === 'culled';
        if (previousLevel !== level) {
          setChanged = true;
          if (previousLevel === 'far' || level === 'far') farProxyChanged = true;
        }
        if (record.shadowProxy !== shadowProxy) farProxyChanged = true;
        record.lod = level;
        record.shadowProxy = shadowProxy;
        if (level === 'culled') {
          this.culledInstanceCount++;
          if (shadowProxy) {
            this.writeFarProxy(farProxyCount++, record, set, clump.coreOffset);
          }
          continue;
        }
        this.visibleInstanceCount++;
        const baseDensityRatio = Math.max(
          0,
          Math.min(
            1,
            (record.scale * record.scale) /
              (set.group.representativeScale * set.group.representativeScale),
          ),
        );
        if (level === 'far') {
          this.farInstanceCount++;
          if (this.presentationParts.core) {
            visibleFarProxyCount++;
            this.writeFarProxy(farProxyCount++, record, set, clump.coreOffset);
          }
          continue;
        }
        if (level === 'near') {
          if (this.presentationParts.cards) {
            this.writeInstance(
              set.cardBuffers,
              nearCardCount++,
              record,
              baseDensityRatio,
            );
          }
          if (this.presentationParts.leaves && set.leafBuffers) {
            this.writeInstance(set.leafBuffers, nearLeafCount++, record, baseDensityRatio);
          }
          if (this.presentationParts.cards)
            this.visibleCardCount += Math.round(set.cardTemplateCount * baseDensityRatio);
          if (this.presentationParts.leaves)
            this.visibleLeafCardCount += Math.round(set.leafTemplateCount * baseDensityRatio);
          this.nearInstanceCount++;
        } else {
          if (this.presentationParts.cards && set.midCardBuffers) {
            this.writeInstance(
              set.midCardBuffers,
              midCardCount++,
              record,
              baseDensityRatio * SHRUB_LOD_CARD_RATIO.mid,
            );
          }
          if (this.presentationParts.leaves && set.midLeafBuffers) {
            this.writeInstance(
              set.midLeafBuffers,
              midLeafCount++,
              record,
              baseDensityRatio * SHRUB_LOD_LEAF_RATIO.mid,
            );
          }
          if (this.presentationParts.cards)
            this.visibleCardCount += Math.round(set.midCardTemplateCount * baseDensityRatio);
          if (this.presentationParts.leaves)
            this.visibleLeafCardCount += Math.round(set.midLeafTemplateCount * baseDensityRatio);
          this.midInstanceCount++;
        }
        if (this.presentationParts.core && set.coreBuffers) {
          this.writeInstance(set.coreBuffers, coreCount++, record, 1, clump.coreOffset);
        }
        if (this.presentationParts.core)
          this.visibleCoreTriangleCount += set.coreTriangleCount;
      }
      this.flushInstanceBuffers(
        set.mesh,
        set.cardBuffers,
        nearCardCount,
        setChanged,
      );
      this.flushInstanceBuffers(
        set.midMesh,
        set.midCardBuffers,
        midCardCount,
        setChanged,
      );
      this.flushInstanceBuffers(
        set.leafMesh,
        set.leafBuffers,
        nearLeafCount,
        setChanged,
      );
      this.flushInstanceBuffers(
        set.midLeafMesh,
        set.midLeafBuffers,
        midLeafCount,
        setChanged,
      );
      this.flushInstanceBuffers(set.coreMesh, set.coreBuffers, coreCount, setChanged);
      const castsShadow =
        placement.shadows !== 'off' &&
        ((this.presentationParts.cards && (nearCardCount > 0 || midCardCount > 0)) ||
          (this.presentationParts.core && coreCount > 0));
      this.setVariantShadowRegistration(set, castsShadow);
      if (castsShadow) {
        this.visibleShadowCasterCount +=
          Number(set.cardTemplateCount > 0 && nearCardCount > 0) +
          Number(set.midCardTemplateCount > 0 && midCardCount > 0) +
          Number(Boolean(set.coreMesh && coreCount > 0));
      }
      this.variantCount +=
        Number(nearCardCount > 0) +
        Number(midCardCount > 0) +
        Number(nearLeafCount > 0) +
        Number(midLeafCount > 0) +
        Number(coreCount > 0);
    }

    this.flushInstanceBuffers(
      this.farProxyMesh,
      this.farProxyBuffers,
      farProxyCount,
      farProxyChanged,
    );
    if (this.farProxyMesh) {
      this.shadowGenerator.removeShadowCaster(this.farProxyMesh);
      if (placement.shadows === 'always' && farProxyCount > 0) {
        this.shadowGenerator.addShadowCaster(this.farProxyMesh);
        this.visibleShadowCasterCount++;
      }
    }
    if (visibleFarProxyCount > 0) {
      this.visibleCoreTriangleCount +=
        (this.farProxyMesh?.getTotalIndices() ?? 0) / 3 * visibleFarProxyCount;
    }
    if (farProxyCount > 0) {
      this.variantCount++;
    }
  }

  /**
   * Canopy composition for a WIRED density field: bright patches are packed
   * with hemispheres whose independent Height field caps growth; small domes place one
   * round shrub, big domes the spiral Christmas-tree of flat ovals with a
   * round cap. Every instance carries its patch midpoint/extent so the
   * whole patch shades as one lit volume.
   */
  private collectCanopyPlacements(
    layer: CompiledShrubLayer,
    globals: FoliageGlobals,
    tierCount: number,
    baseRadius: number,
  ): ShrubPlacementRecord[] {
    const placement = layer.placement;
    const layerSalt = hashLayerId(this.layerId);
    const scaleRandom = seeded(placement.seed ^ 0x5ca1e ^ layerSalt);
    const records: ShrubPlacementRecord[] = [];
    const matrix = Matrix.Identity();
    const matrixValues = new Float32Array(16);
    const scaleVector = new Vector3();
    const position = new Vector3();
    const rotation = Quaternion.Identity();
    for (const { patch, patchIndex, patchGroundY, tips } of this.collectPatchTips(
      layer,
      globals,
      baseRadius,
    )) {
      const specs = mergeTipsIntoClumps(tips, {
        mergeRadius: placement.clumpMerge,
        ovalTendency: placement.ovalTendency,
        baseRadius,
        clusterLobes: tierCount,
        canopyHeight: placement.canopyHeight,
        rng: seeded(placement.seed ^ layerSalt ^ (patchIndex * 0x51f)),
      });
      for (const spec of specs) {
        const jitter = 1 + (scaleRandom() * 2 - 1) * placement.scaleVariation;
        const scale = Math.max(0.2, spec.scale * jitter);
        Quaternion.RotationYawPitchRollToRef(spec.yaw, 0, spec.tilt, rotation);
        scaleVector.set(scale, scale, scale);
        // Each clump grounds at its own footprint's terrain height, lifted
        // by the growth's vertical reach.
        const groundY = globals.terrain.sampleHeight(spec.position[0], spec.position[2]);
        position.set(
          spec.position[0],
          groundY + spec.position[1] + placement.centerHeight,
          spec.position[2],
        );
        Matrix.ComposeToRef(scaleVector, rotation, position, matrix);
        matrix.copyToArray(matrixValues, 0);
        records.push({
          archetype: spec.shape === 'oval' ? 'oval' : 'base',
          tier:
            spec.shape === 'oval'
              ? 1
              : Math.min(tierCount, Math.max(1, Math.round(spec.tier))),
          scale,
          matrix: Array.from(matrixValues),
          patch: [
            patch.mid[0],
            patchGroundY,
            patch.mid[2],
            1 / Math.max(0.001, patch.extent),
          ],
        });
      }
    }
    return records;
  }

  /**
   * Shared growth stage for both canopy styles: seeds plant across every
   * bright patch and virtual branches grow toward the light. With crowding
   * on, one shared index per patch makes branches from every seed compete
   * for space instead of piling into the same spot.
   */
  private collectPatchTips(
    layer: CompiledShrubLayer,
    globals: FoliageGlobals,
    baseRadius: number,
  ): {
    patch: ShrubPatch;
    patchIndex: number;
    patchGroundY: number;
    tips: BranchTip[];
    ballSources: SkeletonBallSource[];
  }[] {
    const placement = layer.placement;
    const layerSalt = hashLayerId(this.layerId);
    const sampleDensity = compileFieldExpr(layer.fields.density);
    const sampleHeight = compileFieldExpr(layer.fields.height);
    const { patches, grid } = detectShrubPatches(sampleDensity, globals.fieldSize);
    const crowdRadius = Math.max(0, placement.branchCrowding ?? 0) * baseRadius;
    const results: {
      patch: ShrubPatch;
      patchIndex: number;
      patchGroundY: number;
      tips: BranchTip[];
      ballSources: SkeletonBallSource[];
    }[] = [];
    for (let patchIndex = 0; patchIndex < patches.length; patchIndex++) {
      const patch = patches[patchIndex]!;
      const patchGroundY = globals.terrain.sampleHeight(patch.mid[0], patch.mid[2]);
      const seeds = plantPatchSeeds(patch, grid, { spacing: placement.seedSpacing });
      const crowding = crowdRadius > 0 ? new BranchCrowdIndex(crowdRadius) : undefined;
      const tips: BranchTip[] = [];
      const ballSources: SkeletonBallSource[] = [];
      seeds.forEach((seed, seedIndex) => {
        const heightFactor = Math.max(
          0,
          Math.min(1, sampleHeight(seed.position[0], seed.position[1])),
        );
        if (heightFactor <= 1e-6) return;
        const skeleton = growBranchSkeleton(seed.position, {
          iterations: placement.branchIterations,
          spread: placement.branchSpread,
          lift: placement.branchLift,
          stepLength: baseRadius * 0.9,
          heightCap: placement.canopyHeight * heightFactor,
          settle: placement.branchSettle ?? 0,
          crowding,
          rng: seeded(placement.seed ^ layerSalt ^ (patchIndex * 0x8f1) ^ (seedIndex * 0x3d)),
        });
        tips.push(...skeleton.tips);
        ballSources.push({ seedPoint: seed.position, segments: skeleton.segments });
      });
      results.push({ patch, patchIndex, patchGroundY, tips, ballSources });
    }
    return results;
  }

  /**
   * Blob mode: branch tips become metaballs and one Surface Nets hull is
   * extracted per canopy in patch-local space (origin at the patch mid,
   * ground at y = 0). The hull feeds the exact same template samplers as a
   * shape surface, so dabs and leaves shade with its smooth union normals.
   */
  private buildBlobHull(
    balls: readonly CanopyHullBall[],
    layer: CompiledShrubLayer,
    floorHeight: (x: number, z: number) => number,
  ): ShrubSurfaceMesh | null {
    const placement = layer.placement;
    if (balls.length === 0) return null;
    const hull = buildCanopyHull(balls, {
      smoothness: placement.blobSmoothness ?? 0.6,
      maxResolution: placement.blobResolution ?? 40,
      floorHeight,
    });
    if (hull.indices.length === 0) return null;
    const surface = buildShrubSurface({
      positions: hull.positions,
      indices: hull.indices,
      normals: hull.normals,
      pivot: [0, 0, 0],
      source: 'canopy-hull',
    });
    return displaceShrubSurface(surface, {
      amplitude: layer.clump.surfaceJitter ?? 0,
      scale: layer.clump.surfaceJitterScale ?? 1,
      seed: layer.clump.surfaceSeed,
    });
  }

  /** Identity sampling lobe + shading/core clusters for one canopy hull. */
  private blobClusters(
    hullSurface: ShrubSurfaceMesh,
    clump: CompiledShrubLayer['clump'],
  ): Pick<ShrubBuildGroup, 'cluster' | 'shadingCluster' | 'coreCluster' | 'coreInset'> {
    const cluster: ShrubClusterData = {
      lobes: [{ center: [0, 0, 0], scale: 1 }],
      mid: [0, 0, 0],
      extent: hullSurface.bounds.radius,
    };
    // Hull cores render at scale 1 (buildVariant forces it — a shrink about
    // the global bounds center pushes off-center lobes sideways through
    // necks); the identity lobe keeps the core exactly on the inset surface.
    const coreCluster: ShrubClusterData = {
      lobes: [{ center: [0, 0, 0], scale: 1 }],
      mid: [...hullSurface.bounds.center] as [number, number, number],
      extent: hullSurface.bounds.radius,
    };
    // Tuck the core edge beneath the card cloud's INNER reach: cards jitter
    // along the normal over [cardOffset − jitter, cardOffset + jitter], and
    // any card deeper than the core surface is swallowed by it (wasted) while
    // the smooth core edge reads past the thinned shell — the "core
    // protruding" artifact. Clamped so small hulls keep an interior at all;
    // thin hull fins still invert and get backface-culled.
    const cardInnerReach = Math.max(
      0,
      (clump.cardOffsetJitter ?? 0) - Math.max(0, clump.cardOffset ?? 0),
    );
    const coreInset = Math.min(
      0.35 * hullSurface.bounds.radius,
      0.3 * Math.max(0, clump.tuftSize) + cardInnerReach,
    );
    return {
      cluster,
      shadingCluster: shrubShadingCluster(hullSurface, cluster),
      coreCluster,
      coreInset,
    };
  }

  /** Wired blob path: one hull group per bright patch, instanced once. */
  private collectBlobGroups(
    layer: CompiledShrubLayer,
    surface: ShrubSurfaceMesh,
    globals: FoliageGlobals,
  ): ShrubBuildGroup[] {
    const placement = layer.placement;
    const baseRadius = surface.bounds.radius;
    const groups: ShrubBuildGroup[] = [];
    const matrixValues = new Float32Array(16);
    const detected = this.collectPatchTips(layer, globals, baseRadius);
    const selected =
      detected.length <= MAX_SHRUB_BLOB_PATCHES
        ? detected
        : [...detected]
            .sort(
              (a, b) =>
                b.patch.cells.length * b.patch.peakValue -
                  a.patch.cells.length * a.patch.peakValue ||
                a.patchIndex - b.patchIndex,
            )
            .slice(0, MAX_SHRUB_BLOB_PATCHES);
    if (detected.length > selected.length) {
      const warning =
        `Shrub "${this.layerId}": retained the ${MAX_SHRUB_BLOB_PATCHES} largest ` +
        `of ${detected.length} blob patches to stay within the renderer safety budget.`;
      if (!this.surfacedWarnings.has(warning)) {
        this.surfacedWarnings.add(warning);
        console.warn(warning);
      }
      this.surfaceWarning = warning;
    }
    for (const { patch, patchIndex, patchGroundY, ballSources } of selected) {
      const centerX = patch.mid[0];
      const centerZ = patch.mid[2];
      const hullSurface = this.buildBlobHull(
        collectSkeletonBalls(ballSources, centerX, centerZ, baseRadius),
        layer,
        // Terrain-relative floor: the underside follows the slope instead of
        // hovering above dips (the hull grounds once, at the patch mid).
        (x, z) =>
          globals.terrain.sampleHeight(x + centerX, z + centerZ) -
          patchGroundY -
          0.25 * baseRadius,
      );
      if (!hullSurface) continue;
      Matrix.Translation(centerX, patchGroundY + placement.centerHeight, centerZ).copyToArray(
        matrixValues,
        0,
      );
      groups.push({
        key: `blob:p${patchIndex}`,
        archetype: 'base',
        tier: 1,
        bucketIndex: 0,
        representativeScale: 1,
        surface: hullSurface,
        ...this.blobClusters(hullSurface, layer.clump),
        placements: [
          {
            archetype: 'base',
            tier: 1,
            scale: 1,
            matrix: Array.from(matrixValues),
            patch: [centerX, patchGroundY, centerZ, 1 / Math.max(0.001, patch.extent)],
            bucketIndex: 0,
          },
        ],
      });
    }
    return groups;
  }

  /** Blob-mode rebuild: hull groups flow through the shared variant builder. */
  private rebuildBlob(
    layer: CompiledShrubLayer,
    surface: ShrubSurfaceMesh,
    globals: FoliageGlobals,
    specimen: boolean,
  ): void {
    const placement = layer.placement;
    const baseRadius = surface.bounds.radius;
    const layerSalt = hashLayerId(this.layerId);
    let groups: ShrubBuildGroup[] = [];
    if (specimen || !layer.densityWired) {
      // One synthetic canopy grown from a single full-value seed: the
      // specimen stage shows it and the unwired scatter thin-instances it.
      const crowdRadius = Math.max(0, placement.branchCrowding ?? 0) * baseRadius;
      const skeleton = growBranchSkeleton([0, 0], {
        iterations: placement.branchIterations,
        spread: placement.branchSpread,
        lift: placement.branchLift,
        stepLength: baseRadius * 0.9,
        heightCap: placement.canopyHeight,
        settle: placement.branchSettle ?? 0,
        crowding: crowdRadius > 0 ? new BranchCrowdIndex(crowdRadius) : undefined,
        rng: seeded(placement.seed ^ layerSalt),
      });
      const hullSurface = this.buildBlobHull(
        collectSkeletonBalls(
          [{ seedPoint: [0, 0], segments: skeleton.segments }],
          0,
          0,
          baseRadius,
        ),
        layer,
        () => -0.25 * baseRadius,
      );
      if (hullSurface && specimen) {
        const values = new Float32Array(16);
        Matrix.Translation(0, placement.centerHeight, 0).copyToArray(values, 0);
        groups = [
          {
            key: 'blob:specimen',
            archetype: 'base',
            tier: 1,
            bucketIndex: 0,
            representativeScale: 1,
            surface: hullSurface,
            ...this.blobClusters(hullSurface, layer.clump),
            placements: [
              {
                archetype: 'base',
                tier: 1,
                scale: 1,
                matrix: Array.from(values),
                patch: [0, 0, 0, 0],
                bucketIndex: 0,
              },
            ],
          },
        ];
      } else if (hullSurface) {
        const records = this.collectLegacyPlacements(layer, globals);
        for (const record of records) record.tier = 1;
        if (records.length > 0) {
          this.assignScaleBuckets(records);
          const clusters = this.blobClusters(hullSurface, layer.clump);
          const byBucket = new Map<number, ShrubBuildGroup>();
          for (const record of records) {
            const bucketIndex = record.bucketIndex!;
            let group = byBucket.get(bucketIndex);
            if (!group) {
              group = {
                key: `blob:b${bucketIndex}`,
                archetype: 'base',
                tier: 1,
                bucketIndex,
                representativeScale: shrubScaleBucketRepresentative(bucketIndex),
                surface: hullSurface,
                ...clusters,
                placements: [],
              };
              byBucket.set(bucketIndex, group);
            }
            group.placements.push(record);
            group.representativeScale = Math.max(group.representativeScale, record.scale);
          }
          groups = [...byBucket.values()];
        }
      }
    } else {
      groups = this.collectBlobGroups(layer, surface, globals);
    }

    this.instanceCount = groups.reduce((sum, group) => sum + group.placements.length, 0);
    if (this.instanceCount === 0) {
      this.scaleBucketCount = 0;
      this.densityBudgetScale = 1;
      this.surfaceArea = surface.totalArea;
      this.previewBoundsValue = {
        center: [0, placement.centerHeight + placement.canopyHeight * 0.5, 0],
        radius: Math.max(1, baseRadius + placement.canopyHeight * 0.5),
      };
      return;
    }
    const orderedGroups = [...groups].sort((a, b) => a.key.localeCompare(b.key));
    this.scaleBucketCount = new Set(orderedGroups.map((group) => group.bucketIndex)).size;
    this.surfaceArea = orderedGroups.reduce(
      (largest, group) => Math.max(largest, group.surface.totalArea),
      0,
    );
    this.densityBudgetScale = this.computeDensityBudgetScale(orderedGroups, layer);
    this.cardCount = 0;
    this.leafCardCount = 0;
    for (const group of orderedGroups) this.buildVariant(layer, group);

    const previewGroup = orderedGroups.reduce((best, group) =>
      group.surface.bounds.radius > best.surface.bounds.radius ? group : best,
    );
    const fringe = Math.max(
      layer.clump.tuftSize,
      layer.clump.leafSize + Math.abs(layer.clump.leafOffset) + layer.clump.leafOffsetJitter,
      Math.abs(layer.clump.cardOffset) + layer.clump.cardOffsetJitter,
    );
    this.previewBoundsValue = {
      center: [
        previewGroup.shadingCluster.mid[0],
        previewGroup.shadingCluster.mid[1] + placement.centerHeight,
        previewGroup.shadingCluster.mid[2],
      ],
      radius: previewGroup.shadingCluster.extent + fringe,
    };
  }

  /** The unwired path: uniform coverage and no patch-shared lighting. */
  private collectLegacyPlacements(
    layer: CompiledShrubLayer,
    globals: FoliageGlobals,
  ): ShrubPlacementRecord[] {
    const placement = layer.placement;
    const spread = globals.fieldSize;
    const count = countForFieldDensity(placement.density, spread);
    const layerSalt = hashLayerId(this.layerId);
    const positionRandom = seeded(placement.seed ^ 0x5b7b ^ layerSalt);
    const densityRandom = seeded(placement.seed ^ 0xd3a5 ^ layerSalt);
    const scaleRandom = seeded(placement.seed ^ 0x5ca1e ^ layerSalt);
    const yawRandom = seeded(placement.seed ^ 0x7a3 ^ layerSalt);
    const sampleDensity = compileFieldExpr(layer.fields.density);
    const sampleHeight = compileFieldExpr(layer.fields.height);
    const side = Math.ceil(Math.sqrt(Math.max(1, count)));
    const cell = spread / side;
    const records: ShrubPlacementRecord[] = [];
    const matrix = Matrix.Identity();
    const matrixValues = new Float32Array(16);
    const scaleVector = new Vector3();
    const position = new Vector3();
    const rotation = Quaternion.Identity();
    for (let index = 0; index < count; index++) {
      const column = index % side;
      const row = Math.floor(index / side);
      const x = -spread / 2 + (column + 0.5) * cell + (positionRandom() - 0.5) * cell * 0.8;
      const z = -spread / 2 + (row + 0.5) * cell + (positionRandom() - 0.5) * cell * 0.8;
      const gate = Math.max(0, Math.min(1, sampleDensity(x, z)));
      const acceptance = gate <= 0.02 ? 0 : Math.min(1, (gate - 0.02) / 0.25);
      if (densityRandom() > acceptance) continue;
      const heightFactor = Math.max(0, Math.min(1, sampleHeight(x, z)));
      if (heightFactor <= 1e-6) continue;
      const scale = Math.max(
        0.2,
        (1 + (scaleRandom() * 2 - 1) * placement.scaleVariation) * (0.7 + gate * 0.9),
      );
      Quaternion.RotationYawPitchRollToRef(yawRandom() * Math.PI * 2, 0, 0, rotation);
      // Simple scatter has no growth skeleton. Preserve its footprint and
      // surface population while using the Height field as a Y-only fallback.
      scaleVector.set(scale, scale * heightFactor, scale);
      position.set(x, globals.terrain.sampleHeight(x, z) + placement.centerHeight, z);
      Matrix.ComposeToRef(scaleVector, rotation, position, matrix);
      matrix.copyToArray(matrixValues, 0);
      records.push({
        archetype: 'base',
        tier: Math.max(1, Math.min(8, Math.round(placement.clusterLobes))),
        scale,
        matrix: Array.from(matrixValues),
        patch: [0, 0, 0, 0],
      });
    }
    return records;
  }

  advanceWind(deltaSeconds: number): void {
    // Integrate the shared gust scroll + the flutter phase (dt clamped like
    // the blade materials so tab-switch spikes never teleport the field).
    // The cover owns motion state: one source of truth across every variant
    // quartet and the far proxy; fresh materials from a rebuild pick up the
    // current offsets on the next frame's push.
    const step = Math.max(0, Math.min(0.05, Number.isFinite(deltaSeconds) ? deltaSeconds : 0));
    if (
      this.variantSets.length > 0 &&
      step > 0 &&
      (this.windSpeed > 0 || this.windFlutterPhaseGain > 0 || this.windLeanRadians > 0)
    ) {
      this.windOffsetX += Math.cos(this.windAzimuthRadians) * this.windSpeed * step;
      this.windOffsetZ += Math.sin(this.windAzimuthRadians) * this.windSpeed * step;
      this.windTime += step * this.windFlutterPhaseGain;
      for (const set of this.variantSets) {
        set.material.setWindMotion(this.windOffsetX, this.windOffsetZ, this.windTime);
        set.depthMaterial.setWindMotion(this.windOffsetX, this.windOffsetZ, this.windTime);
        set.leafMaterial.setWindMotion(this.windOffsetX, this.windOffsetZ, this.windTime);
        set.coreMaterial.setWindMotion(this.windOffsetX, this.windOffsetZ, 0);
      }
      this.farProxyMaterial?.setWindMotion(this.windOffsetX, this.windOffsetZ, 0);
    }
    // The shared frame hook also updates projected-size LOD after meaningful
    // camera changes (throttled to ten times/second).
    this.refreshLod(false);
  }

  setNormalDebugMode(_mode: BladeNormalDebugMode): void {}

  setEditorCubeShadowEnabled(enabled: boolean): void {
    this.editorShadowStrength = enabled ? 1 : 0;
    for (const set of this.variantSets) {
      set.material.setFloat('propShadowStrength', this.editorShadowStrength);
      set.coreMaterial.setFloat('propShadowStrength', this.editorShadowStrength);
      set.leafMaterial.setFloat('propShadowStrength', this.editorShadowStrength);
    }
    this.farProxyMaterial?.setFloat('propShadowStrength', this.editorShadowStrength);
  }

  setInteractionCenter(_x: number, _z: number): void {
    // Shrubs do not react to the interaction sphere (yet).
  }

  getPreviewBounds(): ShrubPreviewBounds | null {
    return this.previewBoundsValue;
  }

  private clear(): void {
    for (const set of this.variantSets) {
      this.shadowGenerator.removeShadowCaster(set.mesh);
      set.mesh.dispose(false, false);
      if (set.midMesh) {
        this.shadowGenerator.removeShadowCaster(set.midMesh);
        set.midMesh.dispose(false, false);
      }
      if (set.coreMesh) {
        this.shadowGenerator.removeShadowCaster(set.coreMesh);
        set.coreMesh.dispose(false, false);
      }
      set.leafMesh?.dispose(false, false);
      set.midLeafMesh?.dispose(false, false);
      set.depthWrapper.dispose();
      set.depthMaterial.dispose();
      set.material.dispose();
      set.coreMaterial.dispose();
      set.leafMaterial.dispose();
    }
    this.variantSets = [];
    this.coreSurfaceCache.clear();
    for (const source of this.coreGeometrySources.values()) source.mesh.dispose(false, false);
    this.coreGeometrySources.clear();
    if (this.farProxyMesh) {
      this.shadowGenerator.removeShadowCaster(this.farProxyMesh);
      this.farProxyMesh.thinInstanceCount = 0;
      this.farProxyMesh.setEnabled(false);
    }
    if (this.farProxyBuffers) this.farProxyBuffers.count = 0;
    this.instanceCount = 0;
    this.visibleInstanceCount = 0;
    this.culledInstanceCount = 0;
    this.nearInstanceCount = 0;
    this.midInstanceCount = 0;
    this.farInstanceCount = 0;
    this.visibleCardCount = 0;
    this.visibleLeafCardCount = 0;
    this.visibleCoreTriangleCount = 0;
    this.visibleShadowCasterCount = 0;
    this.variantCount = 0;
    this.cardCount = 0;
    this.leafCardCount = 0;
    this.scaleBucketCount = 0;
    this.densityBudgetScale = 1;
    this.lastBuildMs = 0;
    this.previewBoundsValue = null;
    this.lastLodCameraMatrix = null;
    this.lastLodRenderWidth = -1;
    this.lastLodRenderHeight = -1;
    this.lastLodRefreshAt = -Infinity;
  }

  dispose(): void {
    this.disposed = true;
    this.surfaceRevision++;
    this.clear();
    this.farProxyMesh?.dispose(false, false);
    this.farProxyMesh = null;
    this.farProxyMaterial?.dispose();
    this.farProxyMaterial = null;
    this.farProxyBuffers = null;
    this.maskTexture.dispose();
    this.tintTexture.dispose();
    this.leafMaskTexture.dispose();
    this.gradientTexture.dispose();
  }
}

export interface TerrainPreviewState {
  layerId: string | null;
  windEnabled: boolean;
  viewFacingEnabled: boolean;
  normalDebugMode: BladeNormalDebugMode;
}

export type BladeNormalDebugMode = 'off' | 'geometry' | 'diffuse' | 'specular' | 'sun-response';

export interface TerrainCameraState {
  alpha: number;
  beta: number;
  radius: number;
  target: [number, number, number];
}

export interface PainterlyShaderSceneOptions {
  initialWorldEditorState?: WorldEditorState;
  onWorldEditorChange?: (state: WorldEditorState, cubeSelected: boolean) => void;
  groundInitialCube?: boolean;
  initialShowcaseMaterialState?: ShowcaseMaterialState;
  onShowcaseMaterialChange?: (state: ShowcaseMaterialState) => void;
  onShowcaseSelectionChange?: (objectId: ShowcaseObjectId | null) => void;
  showcaseEnabled?: boolean;
}

export class PainterlyShaderScene {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: ArcRotateCamera;
  private terrain: Mesh;
  private terrainBaseUvs: Float32Array;
  private groundNormalField: GroundNormalField;
  private material: PBRMaterial;
  private illustrationMaterial: IllustrationGroundMaterial;
  private plugin: PainterlyShaderMaterialPlugin;
  private groundTexture: RawTexture;
  private terrainNormalTexture: RawTexture;
  private shadeRampTexture: RawTexture;
  private shadeRampKey = '';
  private shadeNoiseTexture: RawTexture;
  private shadeNoiseKey = '';
  private groundKey = '';
  private bladeDebugTexture: RawTexture;
  private bladeDebugKey = '';
  private lastGroundBuildMs = 0;
  private ambient: HemisphericLight;
  private sun: DirectionalLight;
  private shadowGenerator: ShadowGenerator;
  private editorCubeShadowLight: DirectionalLight;
  private editorCubeShadowGenerator: ShadowGenerator;
  private editorCube: Mesh;
  private editorCubeMaterial: PBRMaterial;
  private editorCubeGizmos: GizmoManager;
  private editorCubePointerAbort = new AbortController();
  private editorCubeSelected = true;
  private editorCubeInMainShadow = false;
  private editorCubeInShrubShadow = false;
  private worldEditorState: WorldEditorState;
  private onWorldEditorChange: (state: WorldEditorState, cubeSelected: boolean) => void;
  private showcaseMaterialState: ShowcaseMaterialState;
  private onShowcaseMaterialChange: (state: ShowcaseMaterialState) => void;
  private showcaseMeshes: Record<ShowcaseObjectId, Mesh> | null = null;
  private showcaseProbes: Record<ShowcaseObjectId, ReflectionProbe> | null = null;
  private showcasePainterlyMaterials: Record<ShowcaseObjectId, Material> | null = null;
  private showcaseAuxiliaryMaterials: Record<ShowcaseObjectId, Material> | null = null;
  private showcaseBloomSourceMaterials: Record<ShowcaseObjectId, Material> | null =
    null;
  private showcaseEffectsPipeline: ShowcaseEffectsPipeline | null = null;
  private showcasePbrMaterial: PBRMaterial | null = null;
  private showcasePbrBevelPlugin: ShowcasePbrBevelNormalPlugin | null = null;
  private showcaseOutlineMaterial: ReturnType<
    typeof createScreenSpaceOutlineMaterial
  > | null = null;
  private showcaseOutlineMeshes: Record<ShowcaseObjectId, Mesh> | null = null;
  private showcaseSelectionHighlight: HighlightLayer | null = null;
  private environmentTexture: EquiRectangularCubeTexture;
  private skyboxTexture: EquiRectangularCubeTexture;
  private skyboxMaterial: StandardMaterial;
  private skyboxId: MeadowSkyboxId;
  private selectedShowcaseObject: ShowcaseObjectId | null = null;
  private showcasePreviewMode: ShowcasePreviewMode = 'composite';
  private onShowcaseSelectionChange: (objectId: ShowcaseObjectId | null) => void;
  private showcaseProbeScheduler: ShowcaseProbeScheduler<ShowcaseObjectId> | null =
    null;
  private showcaseProbeCaptureCallbacks = new Map<
    number,
    (target: RenderTargetTexture) => void
  >();
  private showcaseProbeInvalidationTimer: number | null = null;
  private showcaseProbePendingInvalidations = new Set<ShowcaseObjectId>();
  private rustedCar: GroundedProp | null = null;
  private stopSign: GroundedProp | null = null;
  private relicReady = false;
  private stopSignReady = false;
  private interactionSphere: Mesh;
  private interactionTrailTexture: RawTexture;
  private interactionTrailData = new Uint8Array(INTERACTION_TRAIL_RESOLUTION * INTERACTION_TRAIL_RESOLUTION * 4);
  private lastInteractionSphereX = 46;
  private lastInteractionSphereZ = -46;
  private sceneInstrumentation: SceneInstrumentation;
  private engineInstrumentation: EngineInstrumentation;
  private groundCover: PainterlyGroundCover;
  private foliage = new Map<string, PainterlyBladeCover | PainterlyFoliageCover | PainterlyShrubCover>();
  private shrubAssetCache: ShrubAssetGeometryCache;
  private textures = new Map<string, Texture>();
  private groundedProps: GroundedProp[] = [];
  private productionAlbedo: Texture;
  private productionNormal: Texture;
  private productionOrm: Texture;
  private sharedDetail: Texture;
  private config: CompiledMeadow;
  private tourGeometryConfig: CompiledMeadow | null = null;
  private debugView: TerrainDebugView = 'final';
  private referenceMode = false;
  private postProcessingSettings: PostProcessingSettings;
  private postProcessingPipeline: DefaultRenderingPipeline;
  private colorGradePostProcess: PostProcess;
  private autoFlyby = false;
  private autoFlybyTime = 0;
  private autoFlybyTarget = new Vector3();
  private savedFlybyCamera: { alpha: number; beta: number; radius: number; target: Vector3 } | null = null;
  private cameraTransitionAbort = new AbortController();
  private cameraTransition: {
    from: TerrainCameraState;
    to: TerrainCameraState;
    startedAt: number;
    durationMs: number;
  } | null = null;
  private tourCameraLocked = false;
  private previewState: TerrainPreviewState = {
    layerId: null,
    windEnabled: false,
    viewFacingEnabled: true,
    normalDebugMode: 'off',
  };
  private savedPreviewCamera: {
    alpha: number;
    beta: number;
    radius: number;
    target: Vector3;
    lowerRadiusLimit: number | null;
  } | null = null;
  private previewMeshVisibility = new Map<AbstractMesh, boolean>();
  private previewLightVisibility = new Map<Light, boolean>();
  private specimenGroundMaterial: StandardMaterial;
  private frameCadence = new FrameCadenceTracker(512);
  private frameUniforms = new FrameUniforms();
  private previousFrameAt = performance.now();
  private stutterSoakRunning = false;
  private stutterSoakCancelRequested = false;
  private resizeObserver: ResizeObserver;
  private interactionMoveKeys = new Set<string>();
  private onInteractionKeyDown = (event: KeyboardEvent): void => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement ||
      event.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    this.interactionMoveKeys.add(event.key);
    event.preventDefault();
  };
  private onInteractionKeyUp = (event: KeyboardEvent): void => {
    this.interactionMoveKeys.delete(event.key);
  };
  private onInteractionBlur = (): void => {
    this.interactionMoveKeys.clear();
  };

  constructor(
    private canvas: HTMLCanvasElement,
    initialConfig: CompiledMeadow,
    private onError: (message: string) => void,
    options: PainterlyShaderSceneOptions = {},
  ) {
    this.onWorldEditorChange = options.onWorldEditorChange ?? (() => {});
    this.onShowcaseMaterialChange = options.onShowcaseMaterialChange ?? (() => {});
    this.onShowcaseSelectionChange = options.onShowcaseSelectionChange ?? (() => {});
    this.config = structuredClone(initialConfig);
    this.postProcessingSettings = structuredClone(initialConfig.postProcessing);
    this.worldEditorState =
      normalizeWorldEditorState(options.initialWorldEditorState) ?? createDefaultWorldEditorState();
    this.showcaseMaterialState = normalizeShowcaseMaterialState(
      options.initialShowcaseMaterialState ?? createDefaultShowcaseMaterialState(),
    );
    this.groundNormalField = createGroundNormalField(initialConfig.groundNormal);
    this.engine = new Engine(
      canvas,
      true,
      {
        preserveDrawingBuffer: false,
        stencil: true,
        // Full-screen painterly targets scale with DPR squared. Retain a
        // high-density canvas without letting Retina displays silently
        // quadruple every scene and post-process pixel.
        limitDeviceRatio: 1.25,
      },
      true,
    );
    this.scene = new Scene(this.engine);
    this.shrubAssetCache = new ShrubAssetGeometryCache(this.scene);
    this.scene.clearColor = new Color4(0.055, 0.067, 0.052, 1);
    this.skyboxId = initialConfig.lighting.skybox;
    this.environmentTexture = this.createEnvironmentTexture(this.skyboxId);
    this.scene.environmentTexture = this.environmentTexture;
    const skybox = MeshBuilder.CreateBox('painterly-shader-skybox', { size: 900 }, this.scene);
    skybox.infiniteDistance = true;
    skybox.isPickable = false;
    this.skyboxMaterial = new StandardMaterial('painterly-shader-skybox-material', this.scene);
    this.skyboxMaterial.backFaceCulling = false;
    this.skyboxMaterial.disableLighting = true;
    this.skyboxMaterial.diffuseColor = Color3.Black();
    this.skyboxMaterial.specularColor = Color3.Black();
    this.skyboxTexture = this.environmentTexture.clone();
    this.skyboxTexture.coordinatesMode = Texture.SKYBOX_MODE;
    this.skyboxMaterial.reflectionTexture = this.skyboxTexture;
    skybox.material = this.skyboxMaterial;
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;

    this.camera = new ArcRotateCamera('painterly-shader-camera', -Math.PI / 2, 0.72, 210, Vector3.Zero(), this.scene);
    this.camera.maxZ = 1200;
    this.camera.lowerRadiusLimit = 8;
    this.camera.upperRadiusLimit = 520;
    this.camera.lowerBetaLimit = 0.06;
    this.camera.upperBetaLimit = Math.PI / 2 - 0.015;
    this.camera.wheelPrecision = 1.8;
    this.camera.panningSensibility = 75;
    this.camera.attachControl(canvas, true);
    const cancelCameraTransition = (): void => this.cancelCameraTransition();
    canvas.addEventListener('pointerdown', cancelCameraTransition, {
      capture: true,
      signal: this.cameraTransitionAbort.signal,
    });
    canvas.addEventListener('wheel', cancelCameraTransition, {
      capture: true,
      passive: true,
      signal: this.cameraTransitionAbort.signal,
    });
    this.postProcessingPipeline = new DefaultRenderingPipeline(
      'terrain-post-processing',
      true,
      this.scene,
      [this.camera],
      false,
    );
    this.postProcessingPipeline.imageProcessingEnabled = false;
    this.postProcessingPipeline.depthOfFieldEnabled = false;
    this.postProcessingPipeline.bloomEnabled = false;
    this.postProcessingPipeline.bloomKernel = 64;
    this.colorGradePostProcess = new PostProcess(
      'terrain-global-color-grade',
      GLOBAL_COLOR_GRADE_SHADER,
      ['brightness', 'contrast', 'hueRadians', 'saturation', 'warmth'],
      null,
      1,
      null,
      Texture.BILINEAR_SAMPLINGMODE,
      this.engine,
      false,
    );
    this.colorGradePostProcess.onApply = (effect) => {
      effect.setFloat('brightness', this.postProcessingSettings.brightness);
      effect.setFloat('contrast', this.postProcessingSettings.contrast);
      effect.setFloat(
        'hueRadians',
        (this.postProcessingSettings.hueDegrees * Math.PI) / 180,
      );
      effect.setFloat('saturation', this.postProcessingSettings.saturation);
      effect.setFloat('warmth', this.postProcessingSettings.warmth);
    };
    this.postProcessingPipeline.onBuildObservable.add(() => {
      this.restorePostProcessOrder();
    });
    this.postProcessingPipeline.prepare();
    const cameraInputMap = this.camera.movement.input;
    cameraInputMap.inputMap = cameraInputMap.inputMap.filter(
      (entry) => entry.source !== 'pointer' && entry.source !== 'keyboard',
    );
    // Left-button drag orbits the camera so a trackpad (which has no middle
    // button) can rotate. Dragging the interaction sphere still moves it — its
    // PointerDragBehavior also claims button 0 but detaches camera controls
    // for the duration, so the two never fight.
    cameraInputMap.addEntry({ source: 'pointer', button: 0, interaction: 'rotate' });

    this.ambient = new HemisphericLight('painterly-shader-ambient', new Vector3(0, 1, 0), this.scene);
    this.ambient.groundColor = new Color3(0.12, 0.13, 0.1);
    // From-below hemisphere approximating light bounced off the grass: its
    // diffuse tracks the procedural ground palette, its intensity the ground
    // emission slider. Specular is disabled so it only adds soft color.
    this.sun = new DirectionalLight('painterly-shader-sun', new Vector3(-0.4, -0.8, -0.3), this.scene);
    this.scene.onBeforeRenderObservable.add(() => {
      this.frameUniforms.update(this.scene, {
        camera: this.camera,
        sun: this.sun,
      });
    });
    this.sun.shadowFrustumSize = 300;
    this.sun.shadowMinZ = 1;
    this.sun.shadowMaxZ = 400;
    this.shadowGenerator = new ShadowGenerator(2048, this.sun, true);
    this.shadowGenerator.filter = ShadowGenerator.FILTER_PCF;
    this.shadowGenerator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    this.shadowGenerator.bias = 0.0005;
    this.shadowGenerator.normalBias = 0.02;
    this.shadowGenerator.setDarkness(0);

    // Shrub cards intentionally do not sample the main shadow map because
    // their own crossed cards would stripe one another. This zero-intensity
    // light renders a second, cube-only map that the shrub shell/core/leaves
    // can safely sample without changing scene lighting.
    this.editorCubeShadowLight = new DirectionalLight(
      'terrain-editor-cube-shadow-light',
      this.sun.direction.clone(),
      this.scene,
    );
    this.editorCubeShadowLight.intensity = 0;
    this.editorCubeShadowLight.diffuse = Color3.Black();
    this.editorCubeShadowLight.specular = Color3.Black();
    this.editorCubeShadowLight.shadowFrustumSize = this.sun.shadowFrustumSize;
    this.editorCubeShadowLight.shadowMinZ = this.sun.shadowMinZ;
    this.editorCubeShadowLight.shadowMaxZ = this.sun.shadowMaxZ;
    this.editorCubeShadowGenerator = new ShadowGenerator(
      1024,
      this.editorCubeShadowLight,
      true,
    );
    this.editorCubeShadowGenerator.filter = ShadowGenerator.FILTER_PCF;
    this.editorCubeShadowGenerator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    this.editorCubeShadowGenerator.bias = 0.0005;
    this.editorCubeShadowGenerator.normalBias = 0.02;
    this.editorCubeShadowGenerator.setDarkness(0);

    this.sharedDetail = this.loadTexture(TERRAIN_REFERENCE_ASSETS.sharedDetail, false);
    this.productionAlbedo = this.loadTexture(TERRAIN_REFERENCE_ASSETS.productionAlbedo, true);
    this.productionNormal = this.loadTexture(TERRAIN_REFERENCE_ASSETS.productionNormal, false);
    this.productionOrm = this.loadTexture(TERRAIN_REFERENCE_ASSETS.productionOrm, false);
    this.groundKey = JSON.stringify(initialConfig.groundColorExpr);
    const groundBuildStartedAt = performance.now();
    const initialGroundData = generateGroundTextureData(
      GROUND_TEXTURE_RESOLUTION,
      GROUND_WORLD_SIZE,
      initialConfig.groundColorExpr ?? { kind: 'constant', color: '#2f542b' },
    );
    this.lastGroundBuildMs = performance.now() - groundBuildStartedAt;
    this.groundTexture = new RawTexture(
      initialGroundData,
      GROUND_TEXTURE_RESOLUTION,
      GROUND_TEXTURE_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.terrainNormalTexture = new RawTexture(
      generateGroundNormalTextureData(this.groundNormalField),
      TERRAIN_NORMAL_TEXTURE_RESOLUTION,
      TERRAIN_NORMAL_TEXTURE_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.shadeRampKey = shadeRampBakeKey(initialConfig);
    this.shadeRampTexture = new RawTexture(
      generateShadeRampTextureData(
        SHADE_RAMP_TEXTURE_RESOLUTION,
        initialConfig.shadeRampStops,
        initialConfig.illustration.shadeColor,
      ),
      SHADE_RAMP_TEXTURE_RESOLUTION,
      1,
      Engine.TEXTUREFORMAT_RGBA,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.shadeRampTexture.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.shadeRampTexture.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.shadeNoiseKey = JSON.stringify(initialConfig.shadeNoiseExpr);
    this.shadeNoiseTexture = new RawTexture(
      generateFieldTextureData(
        GROUND_TEXTURE_RESOLUTION,
        GROUND_WORLD_SIZE,
        initialConfig.shadeNoiseExpr ?? NEUTRAL_SHADE_NOISE_FIELD,
      ),
      GROUND_TEXTURE_RESOLUTION,
      GROUND_TEXTURE_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    // Stays zeroed until a blade debug view is selected; baked on demand in apply().
    this.bladeDebugTexture = new RawTexture(
      new Uint8Array(BLADE_DEBUG_TEXTURE_RESOLUTION * BLADE_DEBUG_TEXTURE_RESOLUTION * 4),
      BLADE_DEBUG_TEXTURE_RESOLUTION,
      BLADE_DEBUG_TEXTURE_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.material = new PBRMaterial('painterly-shader-material', this.scene);
    this.material.albedoColor = Color3.White();
    this.material.albedoTexture = this.groundTexture;
    this.material.metallic = 0;
    this.material.roughness = initialConfig.pbr.baseRoughness;
    this.plugin = new PainterlyShaderMaterialPlugin(
      this.material,
      this.sharedDetail,
      this.groundTexture,
      this.bladeDebugTexture,
      initialConfig,
    );
    this.terrain = MeshBuilder.CreateGround(
      'painterly-shader-field',
      {
        width: GROUND_WORLD_SIZE,
        height: GROUND_WORLD_SIZE,
        subdivisions: 1,
        updatable: true,
      },
      this.scene,
    );
    this.illustrationMaterial = new IllustrationGroundMaterial(
      this.scene,
      this.groundTexture,
      this.terrainNormalTexture,
      this.shadeRampTexture,
      this.shadeNoiseTexture,
    );
    this.illustrationMaterial.enablePropShadow(this.shadowGenerator);
    this.illustrationMaterial.updateFromConfig(initialConfig);
    this.terrain.material =
      initialConfig.groundShading === 'illustration' ? this.illustrationMaterial : this.material;
    // The old crossed-card silhouette testbed is retired: the shrub layer
    // (PainterlyShrubCover + ShrubIllustrationMaterial) is its formalized successor.
    this.terrain.receiveShadows = true;
    this.terrainBaseUvs = Float32Array.from(this.terrain.getVerticesData(VertexBuffer.UVKind) ?? []);
    this.terrain.setVerticesData(VertexBuffer.UVKind, this.terrainBaseUvs, true, 2);
    this.specimenGroundMaterial = new StandardMaterial('specimen-ground-material', this.scene);
    // Deliberately dark enough to remain a neutral gray under high-exposure
    // sunset presets while still receiving the preset's real shadows.
    this.specimenGroundMaterial.diffuseColor = Color3.FromHexString('#30332f');
    this.specimenGroundMaterial.specularColor = Color3.Black();
    this.specimenGroundMaterial.roughness = 1;

    if (options.groundInitialCube) {
      const [x, , z] = this.worldEditorState.cube.position;
      this.worldEditorState = groundEditorCube(
        this.worldEditorState,
        0,
      );
    }
    this.editorCubeMaterial = new PBRMaterial('terrain-editor-cube-material', this.scene);
    this.editorCubeMaterial.albedoColor = Color3.FromHexString('#c9894b');
    this.editorCubeMaterial.metallic = 0;
    this.editorCubeMaterial.roughness = 0.72;
    this.editorCube = MeshBuilder.CreateBox(
      'terrain-editor-cube',
      { size: 1 },
      this.scene,
    );
    this.editorCube.material = this.editorCubeMaterial;
    this.editorCube.isPickable = true;
    this.editorCube.receiveShadows = true;
    this.editorCube.enableEdgesRendering();
    this.editorCube.edgesColor = new Color4(1, 0.78, 0.35, 0.9);
    this.editorCube.edgesWidth = 1.5;
    this.applyEditorCubeTransform();

    // Use a scene-owned utility layer. The shared Babylon default can belong
    // to another canvas when the blade-model preview creates its own engine,
    // leaving visible gizmos whose pointer events are listened for elsewhere.
    // Pointer events are forwarded explicitly below. Babylon's automatic
    // utility-layer bridge was rendering correctly but never producing a hit
    // in this multi-canvas app.
    const editorCubeUtilityLayer = new UtilityLayerRenderer(this.scene, false);
    editorCubeUtilityLayer.setRenderCamera(this.camera);
    editorCubeUtilityLayer.pickUtilitySceneFirst = true;
    editorCubeUtilityLayer.onlyCheckPointerDownEvents = false;
    editorCubeUtilityLayer.processAllEvents = true;
    editorCubeUtilityLayer.utilityLayerScene.skipPointerMovePicking = false;
    this.editorCubeGizmos = new GizmoManager(
      this.scene,
      1.5,
      editorCubeUtilityLayer,
    );
    this.editorCubeGizmos.attachableMeshes = [this.editorCube];
    this.editorCubeGizmos.usePointerToAttachGizmos = true;
    // Gizmo handles live in Babylon's utility layer, so a pointer-down on an
    // arrow looks like an empty pick to the main scene. Clearing on that event
    // detaches the gizmo before its drag behavior can capture the pointer.
    // Selection is cleared explicitly (Escape/UI), so keep it attached here.
    this.editorCubeGizmos.clearGizmoOnEmptyPointerEvent = false;
    this.editorCubeGizmos.scaleRatio = 0.9;
    // Instantiate both gizmos up front so their drag observers survive tool
    // switches. Only the active one is left enabled below.
    this.editorCubeGizmos.positionGizmoEnabled = true;
    this.editorCubeGizmos.scaleGizmoEnabled = true;
    const positionGizmo = this.editorCubeGizmos.gizmos.positionGizmo;
    const scaleGizmo = this.editorCubeGizmos.gizmos.scaleGizmo;
    const makeHandleHoverObvious = (material: StandardMaterial): void => {
      // Babylon already swaps to this material when its utility-layer
      // collider is picked. Make that state deliberately unmistakable so it
      // doubles as a pointer-routing diagnostic.
      material.diffuseColor = Color3.FromHexString('#fff36a');
      material.emissiveColor = Color3.FromHexString('#fff000');
      material.specularColor = Color3.White();
      // Keep the same lighting defines as the normal axis materials so the
      // utility scene can reuse their already-compiled shader variant.
      material.disableLighting = false;
      material.alpha = 1;
    };
    const prepareHandleHover = (
      axis: {
        hoverMaterial: StandardMaterial;
      },
    ): void => {
      makeHandleHoverObvious(axis.hoverMaterial);
      const root = (
        axis as unknown as {
          _rootMesh?: Mesh;
        }
      )._rootMesh;
      if (!root) return;
      // Babylon swaps a separate StandardMaterial onto a handle when it first
      // becomes hovered. Compile that exact material/mesh combination now so
      // the first swap cannot leave the arrow shaderless for a frame.
      for (const mesh of root.getChildMeshes(false)) {
        void axis.hoverMaterial.forceCompilationAsync(mesh).catch(() => {
          // Rendering can still compile lazily if a utility-layer mesh is
          // disposed while scene setup is completing.
        });
      }
    };
    if (positionGizmo) {
      // The editor currently exposes axis arrows. Keeping the plane handles
      // hidden also makes the screen-space hit regions unambiguous.
      positionGizmo.planarGizmoEnabled = false;
      for (const axis of [
        positionGizmo.xGizmo,
        positionGizmo.yGizmo,
        positionGizmo.zGizmo,
        positionGizmo.xPlaneGizmo,
        positionGizmo.yPlaneGizmo,
        positionGizmo.zPlaneGizmo,
      ])
        prepareHandleHover(axis);
      positionGizmo.onDragStartObservable.add(() => {
        this.canvas.style.cursor = 'grabbing';
      });
      positionGizmo.onDragObservable.add(() =>
        this.captureAttachedEditorTransform(),
      );
      positionGizmo.onDragEndObservable.add(() => {
        this.captureAttachedEditorTransform(true);
        this.canvas.style.cursor = positionGizmo.isHovered ? 'grab' : '';
      });
    }
    if (scaleGizmo) {
      scaleGizmo.incrementalSnap = true;
      for (const axis of [
        scaleGizmo.xGizmo,
        scaleGizmo.yGizmo,
        scaleGizmo.zGizmo,
        scaleGizmo.uniformScaleGizmo,
      ])
        prepareHandleHover(axis);
      scaleGizmo.onDragStartObservable.add(() => {
        this.canvas.style.cursor = 'grabbing';
      });
      scaleGizmo.onDragObservable.add(() =>
        this.captureAttachedEditorTransform(),
      );
      scaleGizmo.onDragEndObservable.add(() => {
        this.captureAttachedEditorTransform(true);
        this.canvas.style.cursor = scaleGizmo.isHovered ? 'grab' : '';
      });
    }
    this.editorCubeGizmos.utilityLayer.utilityLayerScene.onPointerObservable.add(() => {
      if (positionGizmo?.isDragging || scaleGizmo?.isDragging) return;
      this.canvas.style.cursor = this.editorCubeGizmos.isHovered ? 'grab' : '';
    });
    const forwardEditorGizmoPointer = (
      type: number,
      event: PointerEvent,
    ): void => {
      const bounds = this.canvas.getBoundingClientRect();
      const pointerX = event.clientX - bounds.left;
      const pointerY = event.clientY - bounds.top;
      const utilityScene = editorCubeUtilityLayer.utilityLayerScene;
      utilityScene.pointerX = pointerX;
      utilityScene.pointerY = pointerY;
      const pick = utilityScene.pick(
        pointerX,
        pointerY,
        undefined,
        false,
        this.camera,
      );
      utilityScene.onPointerObservable.notifyObservers(
        new PointerInfo(type, event, pick),
        type,
      );
    };
    const editorPointerOptions = {
      capture: true,
      signal: this.editorCubePointerAbort.signal,
    } as const;
    this.canvas.addEventListener(
      'pointermove',
      (event) => forwardEditorGizmoPointer(PointerEventTypes.POINTERMOVE, event),
      editorPointerOptions,
    );
    this.canvas.addEventListener(
      'pointerdown',
      (event) => forwardEditorGizmoPointer(PointerEventTypes.POINTERDOWN, event),
      editorPointerOptions,
    );
    this.canvas.addEventListener(
      'pointerup',
      (event) => forwardEditorGizmoPointer(PointerEventTypes.POINTERUP, event),
      editorPointerOptions,
    );
    this.canvas.addEventListener(
      'pointercancel',
      (event) => forwardEditorGizmoPointer(PointerEventTypes.POINTERUP, event),
      editorPointerOptions,
    );
    const positionAxes = positionGizmo
      ? [positionGizmo.xGizmo, positionGizmo.yGizmo, positionGizmo.zGizmo]
      : [];
    const scaleAxes = scaleGizmo
      ? [scaleGizmo.xGizmo, scaleGizmo.yGizmo, scaleGizmo.zGizmo]
      : [];
    const worldAxes = [
      new Vector3(1, 0, 0),
      new Vector3(0, 1, 0),
      new Vector3(0, 0, 1),
    ];
    const idleEmission = Color3.Black();
    const hoverEmission = Color3.FromHexString('#fff000');
    type EditorScreenDrag = {
      pointerId: number;
      axis: number;
      directionX: number;
      directionY: number;
      pixelsPerWorldUnit: number;
      startClientX: number;
      startClientY: number;
      startPosition: [number, number, number];
      startSize: [number, number, number];
    };
    let editorScreenDrag: EditorScreenDrag | null = null;
    const editingShowcaseObject = (): ShowcaseObjectId | null =>
      this.attachedShowcaseObject();
    const editorUsesMoveTool = (): boolean =>
      editingShowcaseObject() !== null ||
      this.worldEditorState.cube.tool === 'move';
    const attachedEditorMesh = (): Mesh | null => {
      const attached = this.editorCubeGizmos.attachedMesh;
      return attached instanceof Mesh ? attached : null;
    };

    const projectedEditorAxes = (): Array<{
      axis: number;
      originX: number;
      originY: number;
      tipX: number;
      tipY: number;
      directionX: number;
      directionY: number;
      pixelsPerWorldUnit: number;
    }> => {
      const bounds = this.canvas.getBoundingClientRect();
      const viewport = this.camera.viewport.toGlobal(bounds.width, bounds.height);
      const transform = this.scene.getTransformMatrix();
      const activeAxes = editorUsesMoveTool()
        ? positionAxes
        : scaleAxes;
      return worldAxes.flatMap((worldAxis, axis) => {
        // Project the actual Babylon gizmo root and visible arrow geometry.
        // The gizmo changes its world scale with camera distance, and an axis
        // pointing toward the camera is foreshortened. A fixed screen-space
        // length therefore cannot match all three rendered handles.
        const axisRoot = (
          activeAxes[axis] as unknown as { _rootMesh?: Mesh } | undefined
        )?._rootMesh;
        if (!axisRoot) return [];
        axisRoot.computeWorldMatrix(true);
        const originWorld = axisRoot.getAbsolutePosition();
        const origin = Vector3.Project(
          originWorld,
          Matrix.IdentityReadOnly,
          transform,
          viewport,
        );
        const endpoint = Vector3.Project(
          originWorld.add(worldAxis),
          Matrix.IdentityReadOnly,
          transform,
          viewport,
        );
        const deltaX = endpoint.x - origin.x;
        const deltaY = endpoint.y - origin.y;
        const pixelsPerWorldUnit = Math.hypot(deltaX, deltaY);
        if (pixelsPerWorldUnit < 0.001) return [];
        const directionX = deltaX / pixelsPerWorldUnit;
        const directionY = deltaY / pixelsPerWorldUnit;
        let tipDistance = 0;
        for (const mesh of axisRoot.getChildMeshes(false)) {
          if (!mesh.isVisible || mesh.visibility <= 0.001) continue;
          mesh.computeWorldMatrix(true);
          for (const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld) {
            const projectedCorner = Vector3.Project(
              corner,
              Matrix.IdentityReadOnly,
              transform,
              viewport,
            );
            const alongAxis =
              (projectedCorner.x - origin.x) * directionX +
              (projectedCorner.y - origin.y) * directionY;
            tipDistance = Math.max(tipDistance, alongAxis);
          }
        }
        if (tipDistance < 0.001) return [];
        return [{
          axis,
          originX: origin.x,
          originY: origin.y,
          tipX: origin.x + directionX * tipDistance,
          tipY: origin.y + directionY * tipDistance,
          directionX,
          directionY,
          pixelsPerWorldUnit,
        }];
      });
    };
    const distanceToSegment = (
      pointX: number,
      pointY: number,
      startX: number,
      startY: number,
      endX: number,
      endY: number,
    ): number => {
      const segmentX = endX - startX;
      const segmentY = endY - startY;
      const lengthSquared = segmentX * segmentX + segmentY * segmentY;
      const t = lengthSquared > 0
        ? Math.max(0, Math.min(1, (
          (pointX - startX) * segmentX +
          (pointY - startY) * segmentY
        ) / lengthSquared))
        : 0;
      return Math.hypot(
        pointX - (startX + segmentX * t),
        pointY - (startY + segmentY * t),
      );
    };
    const hitEditorAxis = (event: PointerEvent) => {
      if (
        (!this.editorCubeSelected && editingShowcaseObject() === null) ||
        (this.editorCubeSelected && !this.worldEditorState.cube.visible) ||
        this.previewState.layerId !== null
      ) return null;
      const bounds = this.canvas.getBoundingClientRect();
      const pointerX = event.clientX - bounds.left;
      const pointerY = event.clientY - bounds.top;
      let closest: (ReturnType<typeof projectedEditorAxes>[number] & {
        distance: number;
      }) | null = null;
      for (const projected of projectedEditorAxes()) {
        const distance = distanceToSegment(
          pointerX,
          pointerY,
          projected.originX,
          projected.originY,
          projected.tipX,
          projected.tipY,
        );
        if (distance <= 15 && (!closest || distance < closest.distance))
          closest = { ...projected, distance };
      }
      return closest;
    };
    const setEditorAxisHover = (axis: number | null): void => {
      const activeAxes = editorUsesMoveTool()
        ? positionAxes
        : scaleAxes;
      for (let index = 0; index < activeAxes.length; index++)
        activeAxes[index]!.coloredMaterial.emissiveColor =
          index === axis ? hoverEmission : idleEmission;
      this.canvas.style.cursor = axis === null ? '' : 'grab';
    };
    const updateEditorScreenDrag = (event: PointerEvent): void => {
      if (!editorScreenDrag || editorScreenDrag.pointerId !== event.pointerId)
        return;
      const deltaX = event.clientX - editorScreenDrag.startClientX;
      const deltaY = event.clientY - editorScreenDrag.startClientY;
      const projectedPixels =
        deltaX * editorScreenDrag.directionX +
        deltaY * editorScreenDrag.directionY;
      const worldDelta =
        projectedPixels / editorScreenDrag.pixelsPerWorldUnit;
      const target = attachedEditorMesh();
      if (!target) return;
      if (editorUsesMoveTool()) {
        const position = [...editorScreenDrag.startPosition] as [
          number,
          number,
          number,
        ];
        position[editorScreenDrag.axis] =
          position[editorScreenDrag.axis]! + worldDelta;
        target.position.set(position[0], position[1], position[2]);
      } else {
        const size = [...editorScreenDrag.startSize] as [
          number,
          number,
          number,
        ];
        size[editorScreenDrag.axis] =
          size[editorScreenDrag.axis]! + worldDelta;
        target.scaling.set(size[0], size[1], size[2]);
      }
      target.computeWorldMatrix(true);
      this.captureAttachedEditorTransform();
      this.canvas.style.cursor = 'grabbing';
      event.preventDefault();
    };
    this.canvas.addEventListener(
      'pointermove',
      (event) => {
        if (editorScreenDrag) {
          updateEditorScreenDrag(event);
          return;
        }
        setEditorAxisHover(hitEditorAxis(event)?.axis ?? null);
      },
      editorPointerOptions,
    );
    this.canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        const hit = hitEditorAxis(event);
        if (!hit) return;
        const target = attachedEditorMesh();
        if (!target) return;
        editorScreenDrag = {
          pointerId: event.pointerId,
          axis: hit.axis,
          directionX: hit.directionX,
          directionY: hit.directionY,
          pixelsPerWorldUnit: hit.pixelsPerWorldUnit,
          startClientX: event.clientX,
          startClientY: event.clientY,
          startPosition: [
            target.position.x,
            target.position.y,
            target.position.z,
          ],
          startSize: [...this.worldEditorState.cube.size],
        };
        this.canvas.setPointerCapture(event.pointerId);
        this.camera.detachControl();
        this.canvas.style.cursor = 'grabbing';
        event.preventDefault();
      },
      editorPointerOptions,
    );
    const endEditorScreenDrag = (event: PointerEvent): void => {
      if (!editorScreenDrag || editorScreenDrag.pointerId !== event.pointerId)
        return;
      updateEditorScreenDrag(event);
      this.captureAttachedEditorTransform(true);
      editorScreenDrag = null;
      if (this.canvas.hasPointerCapture(event.pointerId))
        this.canvas.releasePointerCapture(event.pointerId);
      this.camera.attachControl(this.canvas, true);
      setEditorAxisHover(hitEditorAxis(event)?.axis ?? null);
    };
    this.canvas.addEventListener(
      'pointerup',
      endEditorScreenDrag,
      editorPointerOptions,
    );
    this.canvas.addEventListener(
      'pointercancel',
      endEditorScreenDrag,
      editorPointerOptions,
    );
    this.editorCubeGizmos.positionGizmoEnabled = this.worldEditorState.cube.tool === 'move';
    this.editorCubeGizmos.scaleGizmoEnabled = this.worldEditorState.cube.tool === 'scale';
    this.editorCubeGizmos.onAttachedToMeshObservable.add((mesh) => {
      if (this.previewState.layerId !== null) return;
      this.editorCubeSelected = mesh === this.editorCube;
      this.onWorldEditorChange(
        structuredClone(this.worldEditorState),
        this.editorCubeSelected,
      );
    });
    this.editorCubeGizmos.attachToMesh(this.editorCube);

    const probeMaterial = new PBRMaterial('terrain-probe-material', this.scene);
    probeMaterial.albedoColor = Color3.White();
    probeMaterial.metallic = 0;
    probeMaterial.roughness = 1;
    void this.loadGroundedProp(
      experimentAssetUrl('models/terrain/rusting-relic.glb'),
      'terrain-rusting-relic',
      44.1,
      'horizontal',
      0,
      0,
    )
      .then((prop) => {
        this.rustedCar = prop;
        this.relicReady = true;
        this.applyEditorObjectVisibility();
        this.invalidateShowcaseProbes();
      })
      .catch((error: unknown) =>
        this.onError(`Rusting relic failed: ${error instanceof Error ? error.message : String(error)}`),
    );
    void this.loadGroundedProp(
      experimentAssetUrl('models/terrain/rusty-stop-sign.glb'),
      'terrain-rusty-stop-sign',
      STOP_SIGN_PROP.height,
      'height',
      STOP_SIGN_PROP.x,
      STOP_SIGN_PROP.z,
    )
      .then((prop) => {
        this.stopSign = prop;
        this.stopSignReady = true;
        this.applyEditorObjectVisibility();
        this.invalidateShowcaseProbes();
      })
      .catch((error: unknown) =>
        this.onError(`Rusty stop sign failed: ${error instanceof Error ? error.message : String(error)}`),
      );

    this.interactionSphere = MeshBuilder.CreateSphere(
      'terrain-grass-interaction-sphere',
      { diameter: 2, segments: 24 },
      this.scene,
    );
    this.interactionSphere.position.set(46, initialConfig.interaction.sphereRadius, -46);
    this.interactionSphere.scaling.setAll(initialConfig.interaction.sphereRadius);
    this.interactionSphere.material = probeMaterial;
    this.interactionSphere.isPickable = true;
    this.interactionSphere.receiveShadows = true;
    this.shadowGenerator.addShadowCaster(this.interactionSphere);

    this.clearInteractionTrailData();
    this.interactionTrailTexture = new RawTexture(
      this.interactionTrailData,
      INTERACTION_TRAIL_RESOLUTION,
      INTERACTION_TRAIL_RESOLUTION,
      Engine.TEXTUREFORMAT_RGBA,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    this.interactionTrailTexture.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.interactionTrailTexture.wrapV = Texture.CLAMP_ADDRESSMODE;

    this.groundCover = new PainterlyGroundCover(this.scene);
    const sphereDrag = new PointerDragBehavior({ dragPlaneNormal: Vector3.Up() });
    sphereDrag.dragButtons = [0];
    sphereDrag.useObjectOrientationForDragging = false;
    sphereDrag.detachCameraControls = true;
    this.interactionSphere.addBehavior(sphereDrag);
    sphereDrag.onDragStartObservable.add(() => {
      this.canvas.style.cursor = 'grabbing';
    });
    sphereDrag.onDragObservable.add(() => {
      this.moveInteractionSphere(0, 0);
    });
    sphereDrag.onDragEndObservable.add(() => {
      this.canvas.style.cursor = '';
    });
    if (options.showcaseEnabled !== false) this.createShowcaseObjects();
    this.applyEditorObjectVisibility();
    this.sceneInstrumentation = new SceneInstrumentation(this.scene);
    this.sceneInstrumentation.captureFrameTime = true;
    this.engineInstrumentation = new EngineInstrumentation(this.engine);
    this.engineInstrumentation.captureGPUFrameTime = true;
    this.engineInstrumentation.captureShaderCompilationTime = true;
    window.addEventListener('keydown', this.onInteractionKeyDown);
    window.addEventListener('keyup', this.onInteractionKeyUp);
    window.addEventListener('blur', this.onInteractionBlur);

    this.apply(initialConfig, 'final', false);
    this.applyDefaultPresentationFraming();
    this.engine.runRenderLoop(() => {
      const now = performance.now();
      this.frameCadence.add(now - this.previousFrameAt);
      this.previousFrameAt = now;
      const deltaSeconds = this.engine.getDeltaTime() / 1000;
      this.advanceCameraTransition(now);
      this.advanceAutoFlyby(deltaSeconds);
      this.updateDepthOfFieldFocus();
      for (const cover of this.foliage.values()) cover.advanceWind(deltaSeconds);
      for (const cover of this.foliage.values()) {
        if (cover instanceof PainterlyBladeCover) cover.updateNormalDebug(this.camera, this.sun.direction);
      }
      this.advanceInteractionSphere(deltaSeconds);
      this.showcaseProbeScheduler?.tick();
      this.scene.render();
    });
    this.resizeObserver = new ResizeObserver(() => this.engine.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    this.onWorldEditorChange(
      structuredClone(this.worldEditorState),
      this.editorCubeSelected,
    );
  }

  private createShowcaseObjects(): void {
    const { sphere, cube } = createTestObjects(this.scene, 0);
    const verticalCylinder = MeshBuilder.CreateCylinder(
      'terrain-specular-cylinder-vertical',
      {
        diameter: SHOWCASE_CYLINDER_DIAMETER,
        height: SHOWCASE_CYLINDER_HEIGHT,
        tessellation: 64,
      },
      this.scene,
    );
    const horizontalCylinder = MeshBuilder.CreateCylinder(
      'terrain-specular-cylinder-horizontal',
      {
        diameter: SHOWCASE_CYLINDER_DIAMETER,
        height: SHOWCASE_CYLINDER_HEIGHT,
        tessellation: 64,
      },
      this.scene,
    );
    horizontalCylinder.rotation.z = Math.PI / 2;
    sphere.name = 'terrain-specular-sphere';
    cube.name = 'terrain-specular-cube';
    this.showcaseMeshes = {
      'specular-sphere': sphere,
      'specular-cube': cube,
      'specular-cylinder-vertical': verticalCylinder,
      'specular-cylinder-horizontal': horizontalCylinder,
    };
    this.applyShowcaseTransforms();
    for (const mesh of Object.values(this.showcaseMeshes)) {
      mesh.isPickable = true;
      mesh.receiveShadows = true;
      this.shadowGenerator.addShadowCaster(mesh);
    }
    this.showcaseSelectionHighlight = new HighlightLayer(
      'terrain-showcase-selection',
      this.scene,
      { blurHorizontalSize: 0.4, blurVerticalSize: 0.4 },
    );
    this.showcaseSelectionHighlight.innerGlow = false;
    this.showcaseSelectionHighlight.outerGlow = true;
    this.showcaseSelectionHighlight.numStencilBits = 7;

    this.showcaseProbes = {} as Record<ShowcaseObjectId, ReflectionProbe>;
    this.showcasePainterlyMaterials = {} as Record<ShowcaseObjectId, Material>;
    this.showcaseAuxiliaryMaterials = {} as Record<ShowcaseObjectId, Material>;
    this.showcaseBloomSourceMaterials = {} as Record<
      ShowcaseObjectId,
      Material
    >;
    for (const objectId of SHOWCASE_OBJECT_IDS) {
      const probe = new ReflectionProbe(`terrain-${objectId}-probe`, 512, this.scene);
      probe.attachToMesh(this.showcaseMeshes[objectId]);
      probe.cubeTexture.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      this.showcaseProbes[objectId] = probe;
      const beautyMaterial = createPainterlyReflectionMaterial(
        this.scene,
        probe.cubeTexture,
        {
          frameUniforms: this.frameUniforms,
        },
      );
      const auxiliaryMaterial = createPainterlyReflectionMaterial(
        this.scene,
        probe.cubeTexture,
        {
          auxiliary: true,
          objectId: encodeShowcaseObjectId(objectId),
          frameUniforms: this.frameUniforms,
        },
      );
      const bloomSourceMaterial = createPainterlyReflectionMaterial(
        this.scene,
        probe.cubeTexture,
        {
          auxiliaryMode: 'bloom-source',
          objectId: encodeShowcaseObjectId(objectId),
          frameUniforms: this.frameUniforms,
        },
      );
      this.showcasePainterlyMaterials[objectId] = beautyMaterial;
      this.showcaseAuxiliaryMaterials[objectId] = auxiliaryMaterial;
      this.showcaseBloomSourceMaterials[objectId] = bloomSourceMaterial;
    }
    this.showcaseEffectsPipeline = new ShowcaseEffectsPipeline(this.scene, {
      name: 'terrain-showcase-effects',
      camera: this.camera,
      postProcessIndex: 0,
      sourceSamples: 1,
    });
    this.restorePostProcessOrder();
    this.showcasePbrMaterial = new PBRMaterial('terrain-showcase-matte-pbr', this.scene);
    this.showcasePbrBevelPlugin = new ShowcasePbrBevelNormalPlugin(
      this.showcasePbrMaterial,
    );
    this.showcaseOutlineMaterial = createScreenSpaceOutlineMaterial(this.scene);
    this.showcaseOutlineMeshes = {} as Record<ShowcaseObjectId, Mesh>;
    for (const objectId of SHOWCASE_OBJECT_IDS) {
      const source = this.showcaseMeshes[objectId];
      const outline = source.clone(`terrain-${objectId}-screen-outline`, source, true);
      outline.position.set(0, 0, 0);
      outline.rotation.set(0, 0, 0);
      outline.rotationQuaternion = null;
      outline.scaling.setAll(1);
      outline.material = this.showcaseOutlineMaterial;
      outline.isPickable = false;
      outline.receiveShadows = false;
      outline.setEnabled(false);
      this.showcaseOutlineMeshes[objectId] = outline;
    }
    this.showcaseProbeScheduler = new ShowcaseProbeScheduler(
      SHOWCASE_OBJECT_IDS,
      {
        isReady: (objectId) => this.prepareShowcaseProbe(objectId),
        requestCapture: (request) => this.armShowcaseProbe(request),
        cancelCapture: (request) => this.cancelShowcaseProbe(request),
      },
      {
        enabled: false,
        captureIntervalTicks: 6,
        maxReadinessChecksPerTick: 1,
      },
    );
    this.applyShowcaseMaterials();

    let pointerStart: { pointerId: number; x: number; y: number } | null = null;
    const pointerOptions = {
      signal: this.editorCubePointerAbort.signal,
    } as const;
    this.canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        pointerStart = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      },
      pointerOptions,
    );
    this.canvas.addEventListener(
      'pointerup',
      (event) => {
        if (!pointerStart || pointerStart.pointerId !== event.pointerId) return;
        const moved = Math.hypot(
          event.clientX - pointerStart.x,
          event.clientY - pointerStart.y,
        );
        pointerStart = null;
        if (moved > 5) return;
        const pickedMesh = this.scene.pick(
          this.scene.pointerX,
          this.scene.pointerY,
          (mesh) => SHOWCASE_OBJECT_IDS.some((id) => this.showcaseMeshes?.[id] === mesh),
        )?.pickedMesh ?? null;
        const objectId =
          SHOWCASE_OBJECT_IDS.find((id) => this.showcaseMeshes?.[id] === pickedMesh) ?? null;
        this.setSelectedShowcaseObject(objectId);
      },
      pointerOptions,
    );
    this.canvas.addEventListener(
      'pointercancel',
      () => {
        pointerStart = null;
      },
      pointerOptions,
    );
  }

  private applyShowcaseMaterials(): void {
    if (
      !this.showcaseMeshes ||
      !this.showcasePainterlyMaterials ||
      !this.showcaseAuxiliaryMaterials ||
      !this.showcaseBloomSourceMaterials ||
      !this.showcaseEffectsPipeline ||
      !this.showcasePbrMaterial ||
      !this.showcasePbrBevelPlugin ||
      !this.showcaseOutlineMaterial ||
      !this.showcaseOutlineMeshes
    ) {
      return;
    }
    const painterly = this.showcaseMaterialState.materials['painterly-specular'];
    const visiblePainterlyObjectIds = SHOWCASE_OBJECT_IDS.filter(
      (objectId) =>
        this.showcaseMaterialState.assignments[objectId] ===
          'painterly-specular' &&
        this.isShowcaseObjectVisible(objectId),
    );
    const hasVisiblePainterlyAssignment =
      visiblePainterlyObjectIds.length > 0;
    const compositeActive =
      this.showcasePreviewMode === 'composite' &&
      hasVisiblePainterlyAssignment;
    const finalFilterActive =
      painterly.params.finalKuwaharaStrength > 0 &&
      compositeActive;
    const selectiveBloomActive =
      compositeActive &&
      (painterly.params.regularSpecularBloom > 0 ||
        painterly.params.exaggeratedSpecularBloom > 0);
    for (const objectId of SHOWCASE_OBJECT_IDS) {
      const material = this.showcasePainterlyMaterials[objectId] as ReturnType<
        typeof createPainterlyReflectionMaterial
      >;
      applyPainterlyParams(
        material,
        {
          ...painterly.params,
          viewMode:
            objectId === this.selectedShowcaseObject
              ? this.showcasePreviewMode
              : 'composite',
        },
      );
      applyPainterlyBevelNormal(
        material,
        showcaseBevelNormalProfile(objectId),
        painterly.params.bevel,
      );
      for (const auxiliaryMaterial of [
        this.showcaseAuxiliaryMaterials[objectId],
        this.showcaseBloomSourceMaterials[objectId],
      ] as ReturnType<typeof createPainterlyReflectionMaterial>[]) {
        applyPainterlyParams(auxiliaryMaterial, {
          ...painterly.params,
          viewMode: 'composite',
        });
        applyPainterlyBevelNormal(
          auxiliaryMaterial,
          showcaseBevelNormalProfile(objectId),
          painterly.params.bevel,
        );
      }
    }
    const pbr = this.showcaseMaterialState.materials['matte-pbr'].params;
    this.showcasePbrMaterial.albedoColor = Color3.FromHexString(pbr.baseColor);
    this.showcasePbrMaterial.metallic = pbr.metallic;
    this.showcasePbrMaterial.roughness = pbr.roughness;
    this.showcasePbrBevelPlugin.setAmount(pbr.bevel);
    applyScreenSpaceOutlineParams(
      this.showcaseOutlineMaterial,
      painterly.params.borderColor,
      painterly.params.borderThicknessPixels,
    );
    const needsFullSourceColor =
      finalFilterActive ||
      this.showcaseEffectsPipeline.currentDebugView === 'source-color' ||
      this.showcaseEffectsPipeline.currentDebugView === 'kuwahara';
    for (const objectId of SHOWCASE_OBJECT_IDS) {
      const mesh = this.showcaseMeshes[objectId];
      const usesPainterly =
        this.showcaseMaterialState.assignments[objectId] === 'painterly-specular';
      if (usesPainterly && this.isShowcaseObjectVisible(objectId)) {
        this.showcaseEffectsPipeline.registerMesh(
          mesh,
          needsFullSourceColor
            ? this.showcaseAuxiliaryMaterials[objectId]
            : this.showcaseBloomSourceMaterials[objectId],
        );
      } else {
        this.showcaseEffectsPipeline.unregisterMesh(mesh);
      }
      const inspectingLayer =
        objectId === this.selectedShowcaseObject &&
        this.showcasePreviewMode !== 'composite';
      mesh.material = usesPainterly
        ? this.showcasePainterlyMaterials[objectId]
        : this.showcasePbrMaterial;
      this.showcaseOutlineMeshes[objectId].setEnabled(
        usesPainterly &&
        painterly.params.borderThicknessPixels > 0 &&
        !inspectingLayer,
      );
    }
    const diagnosticsActive =
      this.showcaseEffectsPipeline.currentDebugView !==
      DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW;
    const effectsEnabled =
      compositeActive &&
      (finalFilterActive || selectiveBloomActive || diagnosticsActive);
    this.showcaseEffectsPipeline.setSettings({
      enabled: effectsEnabled,
      finalKuwaharaStrength: finalFilterActive
        ? painterly.params.finalKuwaharaStrength
        : 0,
      finalKuwaharaRadiusPixels:
        painterly.params.finalKuwaharaRadiusPixels,
      // Each auxiliary material already writes both adjustable highlight
      // strengths into emission. The compositor must not scale them twice.
      selectiveBloomIntensity: selectiveBloomActive ? 1 : 0,
      selectiveBloomRadiusPixels: painterly.params.specularBloomRadius,
    });
    this.syncShowcaseProbeEligibility();
  }

  private isShowcaseObjectVisible(objectId: ShowcaseObjectId): boolean {
    const mesh = this.showcaseMeshes?.[objectId];
    return Boolean(
      mesh &&
        this.previewState.layerId === null &&
        this.worldEditorState.showcaseObjectsVisible &&
        mesh.isEnabled() &&
        mesh.isVisible &&
        mesh.visibility > 0,
    );
  }

  private syncShowcaseProbeEligibility(): void {
    if (!this.showcaseProbeScheduler) return;
    const eligible = SHOWCASE_OBJECT_IDS.filter(
      (objectId) =>
        this.showcaseMaterialState.assignments[objectId] ===
          'painterly-specular' &&
        this.isShowcaseObjectVisible(objectId),
    );
    this.showcaseProbeScheduler.setEligibility(eligible);
    this.showcaseProbeScheduler.setEnabled(eligible.length > 0);
  }

  private showcaseProbeRenderList(): Mesh[] {
    if (!this.showcaseMeshes) return [];
    const excluded = new Set<Mesh>([
      ...Object.values(this.showcaseMeshes),
      ...Object.values(this.showcaseOutlineMeshes ?? {}),
      this.editorCube,
      this.interactionSphere,
    ]);
    return this.scene.meshes.filter(
      (mesh): mesh is Mesh =>
        mesh instanceof Mesh &&
        !excluded.has(mesh) &&
        mesh.isEnabled() &&
        mesh.isVisible &&
        mesh.visibility > 0,
    );
  }

  private prepareShowcaseProbe(objectId: ShowcaseObjectId): boolean {
    const probe = this.showcaseProbes?.[objectId];
    if (!probe || !this.isShowcaseObjectVisible(objectId)) return false;
    probe.renderList = this.showcaseProbeRenderList();
    return probe.cubeTexture.isReadyForRendering();
  }

  private armShowcaseProbe(
    request: ShowcaseProbeCaptureRequest<ShowcaseObjectId>,
  ): void {
    const probe = this.showcaseProbes?.[request.objectId];
    if (!probe) {
      throw new Error(`Missing reflection probe for ${request.objectId}`);
    }
    const target = probe.cubeTexture;
    this.detachShowcaseProbeTarget(target);
    const complete = (): void => {
      this.showcaseProbeCaptureCallbacks.delete(request.token);
      this.detachShowcaseProbeTarget(target);
      this.showcaseProbeScheduler?.completeCapture(request);
    };
    this.showcaseProbeCaptureCallbacks.set(request.token, complete);
    target.onAfterUnbindObservable.addOnce(complete);
    target.resetRefreshCounter();
    this.scene.customRenderTargets.push(target);
  }

  private cancelShowcaseProbe(
    request: ShowcaseProbeCaptureRequest<ShowcaseObjectId>,
  ): void {
    const target = this.showcaseProbes?.[request.objectId]?.cubeTexture;
    if (!target) return;
    const complete = this.showcaseProbeCaptureCallbacks.get(request.token);
    if (complete) {
      target.onAfterUnbindObservable.removeCallback(complete);
      this.showcaseProbeCaptureCallbacks.delete(request.token);
    }
    this.detachShowcaseProbeTarget(target);
  }

  private detachShowcaseProbeTarget(target: RenderTargetTexture): void {
    const sceneIndex = this.scene.customRenderTargets.indexOf(target);
    if (sceneIndex >= 0) this.scene.customRenderTargets.splice(sceneIndex, 1);
    for (const camera of this.scene.cameras) {
      const cameraIndex = camera.customRenderTargets.indexOf(target);
      if (cameraIndex >= 0) camera.customRenderTargets.splice(cameraIndex, 1);
    }
  }

  private invalidateShowcaseProbes(
    objectIds: readonly ShowcaseObjectId[] = SHOWCASE_OBJECT_IDS,
    delayMs = 120,
  ): void {
    if (!this.showcaseProbeScheduler || objectIds.length === 0) return;
    for (const objectId of objectIds) {
      this.showcaseProbePendingInvalidations.add(objectId);
    }
    if (this.showcaseProbeInvalidationTimer !== null) {
      window.clearTimeout(this.showcaseProbeInvalidationTimer);
    }
    this.showcaseProbeInvalidationTimer = window.setTimeout(() => {
      this.showcaseProbeInvalidationTimer = null;
      const pending = [...this.showcaseProbePendingInvalidations];
      this.showcaseProbePendingInvalidations.clear();
      this.showcaseProbeScheduler?.invalidateMany(pending);
    }, delayMs);
  }

  private applyShowcaseTransforms(): void {
    if (!this.showcaseMeshes) return;
    const moved: ShowcaseObjectId[] = [];
    for (const objectId of SHOWCASE_OBJECT_IDS) {
      const [x, y, z] = this.showcaseMaterialState.positions[objectId];
      const mesh = this.showcaseMeshes[objectId];
      if (
        mesh.position.x !== x ||
        mesh.position.y !== y ||
        mesh.position.z !== z
      ) {
        moved.push(objectId);
      }
      mesh.position.set(x, y, z);
      mesh.computeWorldMatrix(true);
    }
    this.invalidateShowcaseProbes(moved);
  }

  private captureShowcasePosition(
    objectId: ShowcaseObjectId,
    invalidateProbe = false,
  ): void {
    const mesh = this.showcaseMeshes?.[objectId];
    if (!mesh) return;
    const next = structuredClone(this.showcaseMaterialState);
    next.positions[objectId] = [
      mesh.position.x,
      mesh.position.y,
      mesh.position.z,
    ];
    this.showcaseMaterialState = normalizeShowcaseMaterialState(next);
    this.onShowcaseMaterialChange(structuredClone(this.showcaseMaterialState));
    if (invalidateProbe) this.invalidateShowcaseProbes([objectId], 0);
  }

  setShowcaseMaterialState(state: ShowcaseMaterialState): void {
    this.showcaseMaterialState = normalizeShowcaseMaterialState(state);
    this.applyShowcaseTransforms();
    this.applyShowcaseMaterials();
  }

  setShowcasePreviewMode(mode: ShowcasePreviewMode): void {
    if (mode === this.showcasePreviewMode) return;
    this.showcasePreviewMode = mode;
    this.applyShowcaseMaterials();
  }

  setShowcaseEffectsDebugView(view: ShowcaseEffectsDebugView): void {
    this.showcaseEffectsPipeline?.setDebugView(view);
    this.applyShowcaseMaterials();
  }

  setSelectedShowcaseObject(objectId: ShowcaseObjectId | null): void {
    const selected =
      objectId && this.showcaseMeshes?.[objectId]?.isEnabled() ? objectId : null;
    if (selected === this.selectedShowcaseObject) return;
    this.selectedShowcaseObject = selected;
    this.showcaseSelectionHighlight?.removeAllMeshes();
    if (selected && this.showcaseMeshes) {
      this.showcaseSelectionHighlight?.addMesh(
        this.showcaseMeshes[selected],
        Color3.FromHexString('#e8ff9a'),
      );
      this.editorCubeSelected = false;
      this.editorCubeGizmos.positionGizmoEnabled = true;
      this.editorCubeGizmos.scaleGizmoEnabled = false;
      this.editorCubeGizmos.attachToMesh(this.showcaseMeshes[selected]);
    } else if (this.attachedShowcaseObject()) {
      this.editorCubeGizmos.attachToMesh(null);
    }
    this.applyShowcaseMaterials();
    this.onShowcaseSelectionChange(selected);
  }

  private advanceInteractionSphere(deltaSeconds: number): void {
    const lateralInput =
      Number(this.interactionMoveKeys.has('ArrowRight')) - Number(this.interactionMoveKeys.has('ArrowLeft'));
    const forwardInput =
      Number(this.interactionMoveKeys.has('ArrowUp')) - Number(this.interactionMoveKeys.has('ArrowDown'));
    if (lateralInput === 0 && forwardInput === 0) return;
    const direction = cameraRelativeGroundDirection(
      this.camera.position.x,
      this.camera.position.z,
      this.camera.target.x,
      this.camera.target.z,
      lateralInput,
      forwardInput,
    );
    const distance = 24 * Math.max(0, Math.min(0.05, deltaSeconds));
    this.moveInteractionSphere(direction.x * distance, direction.z * distance);
  }

  private moveInteractionSphere(deltaX: number, deltaZ: number): void {
    const radius = this.config.interaction.sphereRadius;
    const previousX = this.lastInteractionSphereX;
    const previousZ = this.lastInteractionSphereZ;
    const edge = 128 - radius;
    this.interactionSphere.position.x = Math.max(-edge, Math.min(edge, this.interactionSphere.position.x + deltaX));
    this.interactionSphere.position.z = Math.max(-edge, Math.min(edge, this.interactionSphere.position.z + deltaZ));
    this.interactionSphere.position.y =
      radius;
    const movementX = this.interactionSphere.position.x - previousX;
    const movementZ = this.interactionSphere.position.z - previousZ;
    const movementDistance = Math.hypot(movementX, movementZ);
    if (movementDistance > 0.0001) {
      this.stampInteractionTrailSegment(
        previousX,
        previousZ,
        this.interactionSphere.position.x,
        this.interactionSphere.position.z,
        radius,
        movementX / movementDistance,
        movementZ / movementDistance,
      );
    }
    this.lastInteractionSphereX = this.interactionSphere.position.x;
    this.lastInteractionSphereZ = this.interactionSphere.position.z;
    for (const cover of this.foliage.values())
      cover.setInteractionCenter(this.interactionSphere.position.x, this.interactionSphere.position.z);
  }

  private clearInteractionTrailData(): void {
    for (let offset = 0; offset < this.interactionTrailData.length; offset += 4) {
      this.interactionTrailData[offset] = 128;
      this.interactionTrailData[offset + 1] = 128;
      this.interactionTrailData[offset + 2] = 0;
      this.interactionTrailData[offset + 3] = 255;
    }
  }

  private stampInteractionTrailSegment(
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    radius: number,
    directionX: number,
    directionZ: number,
  ): void {
    const distance = Math.hypot(endX - startX, endZ - startZ);
    const steps = Math.max(1, Math.ceil(distance / Math.max(radius * 0.5, 0.25)));
    for (let step = 0; step <= steps; step++) {
      const progress = step / steps;
      this.stampInteractionTrail(
        startX + (endX - startX) * progress,
        startZ + (endZ - startZ) * progress,
        radius,
        directionX,
        directionZ,
      );
    }
    this.interactionTrailTexture.update(this.interactionTrailData);
  }

  private stampInteractionTrail(
    worldX: number,
    worldZ: number,
    radius: number,
    directionX: number,
    directionZ: number,
  ): void {
    const resolution = INTERACTION_TRAIL_RESOLUTION;
    const worldSize = INTERACTION_TRAIL_WORLD_SIZE;
    const [encodedDirectionX, encodedDirectionZ] = encodeCrushDirection(directionX, directionZ);
    const centerX = (worldX / worldSize + 0.5) * resolution;
    const centerZ = (worldZ / worldSize + 0.5) * resolution;
    const radiusPixels = Math.max(1, (radius / worldSize) * resolution);
    const minimumX = Math.max(0, Math.floor(centerX - radiusPixels));
    const maximumX = Math.min(resolution - 1, Math.ceil(centerX + radiusPixels));
    const minimumZ = Math.max(0, Math.floor(centerZ - radiusPixels));
    const maximumZ = Math.min(resolution - 1, Math.ceil(centerZ + radiusPixels));
    for (let z = minimumZ; z <= maximumZ; z++) {
      for (let x = minimumX; x <= maximumX; x++) {
        const deltaX = x + 0.5 - centerX;
        const deltaZ = z + 0.5 - centerZ;
        const distance = Math.hypot(deltaX, deltaZ);
        if (distance >= radiusPixels) continue;
        const normalizedDistance = distance / radiusPixels;
        // Match the live sphere field: a fully flattened contact footprint
        // with a smooth outer ring, retained in the interaction trail.
        const feather = Math.max(0, Math.min(1, (normalizedDistance - 0.55) / 0.45));
        const smoothDistance = feather * feather * (3 - 2 * feather);
        const influence = 1 - smoothDistance;
        const offset = (z * resolution + x) * 4;
        if (influence < this.interactionTrailData[offset + 2]! / 255) continue;
        this.interactionTrailData[offset] = encodedDirectionX;
        this.interactionTrailData[offset + 1] = encodedDirectionZ;
        this.interactionTrailData[offset + 2] = Math.round(influence * 255);
      }
    }
  }

  resetInteractionTrail(): void {
    this.clearInteractionTrailData();
    this.interactionTrailTexture.update(this.interactionTrailData);
    this.lastInteractionSphereX = this.interactionSphere.position.x;
    this.lastInteractionSphereZ = this.interactionSphere.position.z;
  }

  private applyEditorCubeTransform(): void {
    const [x, y, z] = this.worldEditorState.cube.position;
    const [sizeX, sizeY, sizeZ] = this.worldEditorState.cube.size;
    this.editorCube.position.set(x, y, z);
    // The template box is one world unit, so scaling is the authored size.
    this.editorCube.scaling.set(sizeX, sizeY, sizeZ);
    this.editorCube.computeWorldMatrix(true);
  }

  private captureEditorCubeTransform(): void {
    const candidate: WorldEditorState = {
      ...structuredClone(this.worldEditorState),
      cube: {
        ...structuredClone(this.worldEditorState.cube),
        position: [
          this.editorCube.position.x,
          this.editorCube.position.y,
          this.editorCube.position.z,
        ],
        size: [
          this.editorCube.scaling.x,
          this.editorCube.scaling.y,
          this.editorCube.scaling.z,
        ],
      },
    };
    const normalized = normalizeWorldEditorState(candidate);
    if (!normalized) return;
    this.worldEditorState = normalized;
    this.applyEditorCubeTransform();
    this.onWorldEditorChange(
      structuredClone(this.worldEditorState),
      this.editorCubeSelected,
    );
  }

  private attachedShowcaseObject(): ShowcaseObjectId | null {
    const attached = this.editorCubeGizmos.attachedMesh;
    return SHOWCASE_OBJECT_IDS.find(
      (objectId) => this.showcaseMeshes?.[objectId] === attached,
    ) ?? null;
  }

  private captureAttachedEditorTransform(invalidateShowcaseProbe = false): void {
    const objectId = this.attachedShowcaseObject();
    if (objectId)
      this.captureShowcasePosition(objectId, invalidateShowcaseProbe);
    else if (this.editorCubeGizmos.attachedMesh === this.editorCube)
      this.captureEditorCubeTransform();
  }

  private setEditorCubeShadowCasting(enabled: boolean): void {
    if (enabled !== this.editorCubeInMainShadow) {
      if (enabled) this.shadowGenerator.addShadowCaster(this.editorCube);
      else this.shadowGenerator.removeShadowCaster(this.editorCube);
      this.editorCubeInMainShadow = enabled;
    }
    if (enabled !== this.editorCubeInShrubShadow) {
      if (enabled) this.editorCubeShadowGenerator.addShadowCaster(this.editorCube);
      else this.editorCubeShadowGenerator.removeShadowCaster(this.editorCube);
      this.editorCubeInShrubShadow = enabled;
    }
  }

  private applyEditorObjectVisibility(): void {
    const available = this.previewState.layerId === null;
    const cubeVisible = available && this.worldEditorState.cube.visible;
    this.editorCube.setEnabled(cubeVisible);
    this.editorCubeShadowLight.setEnabled(cubeVisible);
    this.setEditorCubeShadowCasting(cubeVisible);
    for (const cover of this.foliage.values()) {
      if (cover instanceof PainterlyShrubCover)
        cover.setEditorCubeShadowEnabled(cubeVisible);
    }
    if (!this.worldEditorState.cube.visible) this.editorCubeSelected = false;
    if (
      available &&
      this.worldEditorState.showcaseObjectsVisible &&
      this.selectedShowcaseObject &&
      this.showcaseMeshes?.[this.selectedShowcaseObject]
    ) {
      this.editorCubeGizmos.positionGizmoEnabled = true;
      this.editorCubeGizmos.scaleGizmoEnabled = false;
      this.editorCubeGizmos.attachToMesh(
        this.showcaseMeshes[this.selectedShowcaseObject],
      );
    } else if (cubeVisible && this.editorCubeSelected) {
      this.editorCubeGizmos.positionGizmoEnabled =
        this.worldEditorState.cube.tool === 'move';
      this.editorCubeGizmos.scaleGizmoEnabled =
        this.worldEditorState.cube.tool === 'scale';
      this.editorCubeGizmos.attachToMesh(this.editorCube);
    } else {
      this.editorCubeGizmos.attachToMesh(null);
    }
    this.applyWorldPropVisibility();
    if (this.showcaseMeshes) {
      const showcaseVisible =
        available && this.worldEditorState.showcaseObjectsVisible;
      for (const mesh of Object.values(this.showcaseMeshes))
        mesh.setEnabled(showcaseVisible);
      if (!showcaseVisible) this.setSelectedShowcaseObject(null);
      this.applyShowcaseMaterials();
    }
  }

  private setGroundedPropVisibility(
    prop: GroundedProp,
    visible: boolean,
  ): boolean {
    if (prop.visible === visible) return false;
    prop.visible = visible;
    prop.root.setEnabled(visible);
    for (const mesh of prop.meshes) {
      mesh.setEnabled(visible);
      if (visible) this.shadowGenerator.addShadowCaster(mesh);
      else this.shadowGenerator.removeShadowCaster(mesh);
    }
    return true;
  }

  private applyWorldPropVisibility(): void {
    const available = this.previewState.layerId === null;
    let reflectionSceneChanged = false;
    if (this.rustedCar)
      reflectionSceneChanged =
        this.setGroundedPropVisibility(
          this.rustedCar,
          available && this.worldEditorState.rustedCarVisible,
        ) || reflectionSceneChanged;
    if (this.stopSign)
      reflectionSceneChanged =
        this.setGroundedPropVisibility(
          this.stopSign,
          available && this.worldEditorState.stopSignVisible,
        ) || reflectionSceneChanged;
    this.interactionSphere.setEnabled(
      available && this.worldEditorState.interactionSphereVisible,
    );
    if (reflectionSceneChanged) this.invalidateShowcaseProbes();
  }

  setWorldEditorState(state: WorldEditorState, selectCube = this.editorCubeSelected): void {
    const normalized = normalizeWorldEditorState(state);
    if (!normalized) return;
    this.worldEditorState = normalized;
    this.editorCubeSelected = selectCube && normalized.cube.visible;
    this.applyEditorCubeTransform();
    this.editorCubeGizmos.positionGizmoEnabled = normalized.cube.tool === 'move';
    this.editorCubeGizmos.scaleGizmoEnabled = normalized.cube.tool === 'scale';
    this.applyEditorObjectVisibility();
    this.onWorldEditorChange(
      structuredClone(this.worldEditorState),
      this.editorCubeSelected,
    );
  }

  setEditorCubeTool(tool: EditorCubeTool): void {
    this.setWorldEditorState(
      {
        ...structuredClone(this.worldEditorState),
        cube: { ...structuredClone(this.worldEditorState.cube), tool },
      },
      true,
    );
  }

  setEditorCubeSelected(selected: boolean): void {
    this.editorCubeSelected =
      selected &&
      this.worldEditorState.cube.visible &&
      this.previewState.layerId === null;
    this.applyEditorObjectVisibility();
    this.onWorldEditorChange(
      structuredClone(this.worldEditorState),
      this.editorCubeSelected,
    );
  }

  placeEditorCubeOnGround(): void {
    const [x, , z] = this.worldEditorState.cube.position;
    this.setWorldEditorState(
      groundEditorCube(
        this.worldEditorState,
        0,
      ),
      true,
    );
  }

  resetEditorCube(): void {
    const defaults = createDefaultWorldEditorState();
    defaults.rustedCarVisible = this.worldEditorState.rustedCarVisible;
    defaults.stopSignVisible = this.worldEditorState.stopSignVisible;
    defaults.interactionSphereVisible =
      this.worldEditorState.interactionSphereVisible;
    const [x, , z] = defaults.cube.position;
    this.setWorldEditorState(
      groundEditorCube(defaults, 0),
      true,
    );
  }

  resetWorldEditor(): void {
    const defaults = createDefaultWorldEditorState();
    const [x, , z] = defaults.cube.position;
    this.setWorldEditorState(
      groundEditorCube(defaults, 0),
      true,
    );
  }

  private loadTexture(url: string, gammaSpace: boolean): Texture {
    const existing = this.textures.get(url);
    if (existing) return existing;
    const texture = new Texture(
      url,
      this.scene,
      false,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
      undefined,
      (message?: string, exception?: unknown) =>
        this.onError(`Texture failed: ${message || (exception instanceof Error ? exception.message : url)}`),
    );
    texture.gammaSpace = gammaSpace;
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.WRAP_ADDRESSMODE;
    this.textures.set(url, texture);
    return texture;
  }

  private applyGroundedPropHeights(): void {
    for (const prop of this.groundedProps) {
      prop.root.position.y = prop.flatY;
      prop.root.computeWorldMatrix(true);
    }
  }

  private async loadGroundedProp(
    url: string,
    name: string,
    targetSize: number,
    fit: 'horizontal' | 'height',
    worldX: number,
    worldZ: number,
  ): Promise<GroundedProp> {
    const container = await LoadAssetContainerAsync(url, this.scene);
    container.addAllToScene();
    const root = new TransformNode(`${name}-root`, this.scene);
    for (const node of container.rootNodes) node.parent = root;
    const renderMeshes = container.meshes.filter((mesh) => mesh.getTotalVertices() > 0);
    if (renderMeshes.length === 0) throw new Error('the GLB contains no renderable mesh');

    const bounds = renderMeshes.map((mesh) => mesh.getHierarchyBoundingVectors(true));
    const minimum = bounds.reduce(
      (value, bound) => Vector3.Minimize(value, bound.min),
      new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY),
    );
    const maximum = bounds.reduce(
      (value, bound) => Vector3.Maximize(value, bound.max),
      new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY),
    );
    const size = maximum.subtract(minimum);
    const measuredSize = fit === 'height' ? size.y : Math.max(size.x, size.z);
    const scale = targetSize / Math.max(0.0001, measuredSize);
    const center = minimum.add(maximum).scale(0.5);
    root.scaling.setAll(scale);
    root.position.set(worldX - center.x * scale, -minimum.y * scale + 0.03, worldZ - center.z * scale);
    const prop: GroundedProp = {
      name,
      root,
      meshes: renderMeshes,
      x: worldX,
      z: worldZ,
      flatY: root.position.y,
      visible: true,
    };
    this.groundedProps.push(prop);
    this.applyGroundedPropHeights();

    for (const mesh of renderMeshes) {
      mesh.name = `${name}:${mesh.name}`;
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      this.shadowGenerator.addShadowCaster(mesh);
    }
    root.computeWorldMatrix(true);
    for (const mesh of renderMeshes) mesh.computeWorldMatrix(true);
    return prop;
  }

  apply(
    config: CompiledMeadow,
    debugView: TerrainDebugView,
    referenceMode: boolean,
    presentation?: TourPresentationStage,
  ): void {
    this.config = structuredClone(config);
    this.debugView = debugView;
    this.referenceMode = referenceMode;
    const specimen = this.previewState.layerId !== null;
    const nextGroundNormalField = createGroundNormalField(config.groundNormal);
    if (nextGroundNormalField.key !== this.groundNormalField.key) {
      this.groundNormalField = nextGroundNormalField;
      this.terrainNormalTexture.update(generateGroundNormalTextureData(nextGroundNormalField));
    } else {
      this.groundNormalField = nextGroundNormalField;
    }
    this.applyGroundedPropHeights();
    const groundKey = JSON.stringify(config.groundColorExpr);
    if (groundKey !== this.groundKey) {
      this.groundKey = groundKey;
      const groundBuildStartedAt = performance.now();
      const groundData = generateGroundTextureData(
        GROUND_TEXTURE_RESOLUTION,
        GROUND_WORLD_SIZE,
        config.groundColorExpr ?? { kind: 'constant', color: '#2f542b' },
      );
      this.groundTexture.update(groundData);
      this.lastGroundBuildMs = performance.now() - groundBuildStartedAt;
    }
    const nextShadeRampKey = shadeRampBakeKey(config);
    if (nextShadeRampKey !== this.shadeRampKey) {
      this.shadeRampKey = nextShadeRampKey;
      this.shadeRampTexture.update(
        generateShadeRampTextureData(
          SHADE_RAMP_TEXTURE_RESOLUTION,
          config.shadeRampStops,
          config.illustration.shadeColor,
        ),
      );
    }
    const nextShadeNoiseKey = JSON.stringify(config.shadeNoiseExpr);
    if (nextShadeNoiseKey !== this.shadeNoiseKey) {
      this.shadeNoiseKey = nextShadeNoiseKey;
      this.shadeNoiseTexture.update(
        generateFieldTextureData(
          GROUND_TEXTURE_RESOLUTION,
          GROUND_WORLD_SIZE,
          config.shadeNoiseExpr ?? NEUTRAL_SHADE_NOISE_FIELD,
        ),
      );
    }
    this.illustrationMaterial.setDebugFactor(debugView === 'shadeFactor');
    const bladeDebugField = bladeDebugFieldForView(debugView);
    if (bladeDebugField) {
      // The debug overlay visualizes the first enabled grass layer's fields.
      const debugLayer = config.layers.find(
        (candidate): candidate is CompiledGrassLayer => candidate.kind === 'blades' && candidate.enabled,
      );
      const bladeDebugKey = JSON.stringify([
        bladeDebugField,
        debugLayer?.id,
        debugLayer?.params.seed,
        config.fieldSize,
        debugLayer?.fields,
      ]);
      if (bladeDebugKey !== this.bladeDebugKey) {
        this.bladeDebugKey = bladeDebugKey;
        this.bladeDebugTexture.update(
          generateBladeDebugTextureData(
            bladeDebugField,
            BLADE_DEBUG_TEXTURE_RESOLUTION,
            GROUND_WORLD_SIZE,
            debugLayer ?? null,
            config.fieldSize,
          ),
        );
      }
    }
    this.plugin.update(config, debugView, referenceMode);
    this.material.albedoTexture = referenceMode ? this.productionAlbedo : this.groundTexture;
    this.material.bumpTexture = referenceMode ? this.productionNormal : this.terrainNormalTexture;
    this.material.bumpTexture.level = referenceMode ? 0.55 : 1;
    this.material.metallicTexture = referenceMode ? this.productionOrm : null;
    this.material.useAmbientOcclusionFromMetallicTextureRed = referenceMode;
    this.material.useRoughnessFromMetallicTextureGreen = referenceMode;
    this.material.useMetallnessFromMetallicTextureBlue = referenceMode;
    this.material.metallic = config.pbr.metallic;
    this.material.roughness = config.pbr.baseRoughness;
    this.sharedDetail.uScale = config.detail.tiling;
    this.sharedDetail.vScale = config.detail.tiling;
    this.material.detailMap.texture = referenceMode || config.stages.detailPbr ? this.sharedDetail : null;
    this.material.detailMap.isEnabled = referenceMode || config.stages.detailPbr;
    this.material.detailMap.diffuseBlendLevel = config.detail.diffuse;
    this.material.detailMap.bumpLevel = config.detail.bump;
    this.material.detailMap.roughnessBlendLevel = config.detail.roughness;
    this.illustrationMaterial.updateFromConfig(config);
    if (!specimen) {
      this.terrain.material = this.activeTerrainMaterial();
    }
    this.applyLighting(config);
    this.applyPostProcessing(config.postProcessing);
    const sphereRadius = config.interaction.sphereRadius;
    this.interactionSphere.scaling.setAll(sphereRadius);
    this.interactionSphere.position.y =
      sphereRadius;
    if (presentation) {
      this.applyTourPresentation(presentation);
      this.invalidateShowcaseProbes();
      return;
    }
    this.groundCover.update(
      referenceMode || specimen
        ? { ...config, stages: { ...config.stages, groundCover: false } }
        : config,
      FLAT_TERRAIN_SURFACE,
    );

    // Reconcile the foliage-layer covers against the config's layer list:
    // covers are keyed by layer id so an unchanged layer keeps its instance
    // (and its buildKey cache), a removed layer disposes its cover, and a new
    // layer creates one.
    const globals: FoliageGlobals = {
      seed: config.seed,
      fieldSize: config.fieldSize,
      lighting: config.lighting,
      wind: config.wind,
      interaction: specimen ? { ...config.interaction, sphereRadius: 0 } : config.interaction,
      terrain: FLAT_TERRAIN_SURFACE,
      normalField: specimen ? FLAT_GROUND_NORMAL_FIELD : this.groundNormalField,
      groundShading: specimen ? 'pbr' : config.groundShading,
      illustration: config.illustration,
    };
    const liveLayerIds = new Set<string>();
    for (const layer of config.layers) {
      liveLayerIds.add(layer.id);
      let cover = this.foliage.get(layer.id);
      const kindMatches =
        (layer.kind === 'blades' && cover instanceof PainterlyBladeCover) ||
        (layer.kind === 'foliage' && cover instanceof PainterlyFoliageCover) ||
        (layer.kind === 'shrub' && cover instanceof PainterlyShrubCover);
      if (cover && !kindMatches) {
        cover.dispose();
        cover = undefined;
        this.foliage.delete(layer.id);
      }
      if (layer.kind === 'shrub') {
        const shrubCover =
          cover instanceof PainterlyShrubCover
            ? cover
            : new PainterlyShrubCover(
                this.scene,
                layer.id,
                this.shadeNoiseTexture,
                this.shadowGenerator,
                this.editorCubeShadowGenerator,
                this.shrubAssetCache,
                this.onError,
                () => {
                  if (this.previewState.layerId === layer.id)
                    this.framePreviewSpecimen(layer.id);
                  this.invalidateShowcaseProbes();
                },
              );
        this.registerFoliageCover(layer.id, shrubCover, cover === undefined);
        const shrubSelected = specimen && layer.id === this.previewState.layerId;
        shrubCover.update(
          layer,
          shrubSelected ||
            (layer.enabled &&
              config.stages.shrubCover &&
              !referenceMode &&
              !specimen),
          globals,
          shrubSelected,
        );
        shrubCover.setEditorCubeShadowEnabled(
          this.previewState.layerId === null && this.worldEditorState.cube.visible,
        );
      } else if (layer.kind === 'blades') {
        const bladeCover =
          cover instanceof PainterlyBladeCover
            ? cover
            : new PainterlyBladeCover(
                this.scene,
                this.interactionTrailTexture,
                layer.id,
                this.groundTexture,
                this.terrainNormalTexture,
                this.shadeRampTexture,
                this.shadeNoiseTexture,
                this.shadowGenerator,
              );
        this.registerFoliageCover(layer.id, bladeCover, cover === undefined);
        const selected = specimen && layer.id === this.previewState.layerId;
        bladeCover.update(
          layer,
          selected ||
            (layer.enabled &&
              config.stages.bladeCover &&
              !referenceMode &&
              !specimen),
          globals,
          selected,
          !selected || this.previewState.windEnabled,
          !selected || this.previewState.viewFacingEnabled,
        );
        bladeCover.setNormalDebugMode(selected ? this.previewState.normalDebugMode : 'off');
      } else {
        const foliageCover =
          cover instanceof PainterlyFoliageCover
            ? cover
            : new PainterlyFoliageCover(this.scene, this.shadowGenerator, this.interactionTrailTexture, layer.id);
        this.registerFoliageCover(layer.id, foliageCover, cover === undefined);
        // The stage flag tracks the layer's resolved model: flower-disc
        // layers ride flowerCover, broadleaf layers ride leafCover.
        const stage = layer.model.model === 'flower-disc' ? config.stages.flowerCover : config.stages.leafCover;
        const selected = specimen && layer.id === this.previewState.layerId;
        foliageCover.update(
          layer,
          selected ||
            (layer.enabled &&
              stage &&
              !referenceMode &&
              !specimen),
          globals,
          selected,
          !selected || this.previewState.windEnabled,
          !selected || this.previewState.viewFacingEnabled,
        );
      }
    }
    for (const [id, cover] of this.foliage) {
      if (liveLayerIds.has(id)) continue;
      cover.dispose();
      this.foliage.delete(id);
    }
    if (specimen) this.restoreTerrainFootprint();
    else this.cropTerrainToActiveCover();
    this.applyPreviewStage();
    this.invalidateShowcaseProbes();
  }

  private applyTourPresentation(stage: TourPresentationStage): void {
    const visible = new Set(stage.visibleLayerIds);
    for (const [id, cover] of this.foliage) {
      const enabled = visible.has(id);
      if (cover instanceof PainterlyShrubCover) {
        cover.setPresentationParts(
          enabled
            ? stage.shrubParts
            : { core: false, cards: false, leaves: false },
        );
      } else {
        cover.setPresentationEnabled(enabled);
      }
    }
  }

  async prepareTour(config: CompiledMeadow): Promise<void> {
    this.tourGeometryConfig = structuredClone(config);
    this.previewState = {
      layerId: null,
      windEnabled: true,
      viewFacingEnabled: true,
      normalDebugMode: 'off',
    };
    this.apply(config, 'final', false);
    await new Promise<void>((resolve, reject) => {
      const startedAt = performance.now();
      let readyFrames = 0;
      const observer = this.scene.onAfterRenderObservable.add(() => {
        const diagnostics = this.getDiagnostics();
        const ready =
          diagnostics.ready &&
          diagnostics.shrubLoadState !== 'loading';
        readyFrames = ready ? readyFrames + 1 : 0;
        if (readyFrames >= 2) {
          this.scene.onAfterRenderObservable.remove(observer);
          resolve();
        } else if (performance.now() - startedAt > 30_000) {
          this.scene.onAfterRenderObservable.remove(observer);
          reject(new Error('Timed out while preparing the tour geometry.'));
        }
      });
    });
  }

  applyTourChapter(
    config: CompiledMeadow,
    stage: TourPresentationStage,
  ): void {
    if (!this.tourGeometryConfig)
      throw new Error('Tour geometry must be prepared before applying a chapter.');
    this.apply(config, 'final', false, stage);
  }

  finishTour(): void {
    this.setTourCameraLocked(false);
    this.tourGeometryConfig = null;
    for (const cover of this.foliage.values()) {
      if (cover instanceof PainterlyShrubCover) cover.setPresentationEnabled(true);
      else cover.setPresentationEnabled(true);
    }
  }

  /**
   * Applies viewing conditions without touching graph-authored geometry,
   * placement buffers, ground textures, or the inspection camera.
   */
  applyEnvironment(
    environment: Pick<CompiledMeadow, 'lighting' | 'postProcessing' | 'wind' | 'interaction'>,
  ): void {
    this.config = {
      ...this.config,
      lighting: structuredClone(environment.lighting),
      postProcessing: structuredClone(environment.postProcessing),
      wind: structuredClone(environment.wind),
      interaction: structuredClone(environment.interaction),
    };
    this.applyLighting(this.config);
    this.applyPostProcessing(this.config.postProcessing);
    const sphereRadius = this.config.interaction.sphereRadius;
    this.interactionSphere.scaling.setAll(sphereRadius);
    this.interactionSphere.position.y = sphereRadius;

    const specimen = this.previewState.layerId !== null;
    const globals: FoliageGlobals = {
      seed: this.config.seed,
      fieldSize: this.config.fieldSize,
      lighting: this.config.lighting,
      wind: this.config.wind,
      interaction: specimen
        ? { ...this.config.interaction, sphereRadius: 0 }
        : this.config.interaction,
      terrain: FLAT_TERRAIN_SURFACE,
      normalField: specimen ? FLAT_GROUND_NORMAL_FIELD : this.groundNormalField,
      groundShading: specimen ? 'pbr' : this.config.groundShading,
      illustration: this.config.illustration,
    };
    for (const layer of this.config.layers) {
      const cover = this.foliage.get(layer.id);
      const selected = specimen && layer.id === this.previewState.layerId;
      if (layer.kind === 'blades' && cover instanceof PainterlyBladeCover) {
        cover.update(
          layer,
          selected ||
            (layer.enabled &&
              this.config.stages.bladeCover &&
              !this.referenceMode &&
              !specimen),
          globals,
          selected,
          !selected || this.previewState.windEnabled,
          !selected || this.previewState.viewFacingEnabled,
        );
        cover.setNormalDebugMode(selected ? this.previewState.normalDebugMode : 'off');
      } else if (layer.kind === 'foliage' && cover instanceof PainterlyFoliageCover) {
        const stage =
          layer.model.model === 'flower-disc'
            ? this.config.stages.flowerCover
            : this.config.stages.leafCover;
        cover.update(
          layer,
          selected ||
            (layer.enabled &&
              stage &&
              !this.referenceMode &&
              !specimen),
          globals,
          selected,
          !selected || this.previewState.windEnabled,
          !selected || this.previewState.viewFacingEnabled,
        );
      } else if (layer.kind === 'shrub' && cover instanceof PainterlyShrubCover) {
        cover.update(
          layer,
          selected ||
            (layer.enabled &&
              this.config.stages.shrubCover &&
              !this.referenceMode &&
              !specimen),
          globals,
          selected,
          !selected || this.previewState.windEnabled,
        );
      }
    }
    this.applyPreviewStage();
    this.invalidateShowcaseProbes();
  }

  setPreviewState(state: TerrainPreviewState): void {
    const layerChanged = this.previewState.layerId !== state.layerId;
    const normalDebugChanged = this.previewState.normalDebugMode !== state.normalDebugMode;
    const entering = this.previewState.layerId === null && state.layerId !== null;
    const leaving = this.previewState.layerId !== null && state.layerId === null;
    if (layerChanged) this.restorePreviewStage();
    if (entering) {
      this.savedPreviewCamera = {
        alpha: this.camera.alpha,
        beta: this.camera.beta,
        radius: this.camera.radius,
        target: this.camera.getTarget().clone(),
        lowerRadiusLimit: this.camera.lowerRadiusLimit,
      };
      this.camera.lowerRadiusLimit = 0.35;
      if (this.autoFlyby) this.setAutoFlyby(false);
    }
    this.previewState = { ...state };
    this.apply(this.config, this.debugView, this.referenceMode);
    if (state.layerId !== null && layerChanged) this.framePreviewSpecimen(state.layerId);
    if (state.layerId !== null && (normalDebugChanged || layerChanged)) {
      if (state.normalDebugMode === 'off') this.framePreviewSpecimen(state.layerId);
      else this.frameBladeNormalProfile(state.layerId);
    }
    if (leaving && this.savedPreviewCamera) {
      const saved = this.savedPreviewCamera;
      this.camera.setTarget(saved.target);
      this.camera.alpha = saved.alpha;
      this.camera.beta = saved.beta;
      this.camera.radius = saved.radius;
      this.camera.lowerRadiusLimit = saved.lowerRadiusLimit;
      this.savedPreviewCamera = null;
    }
  }

  private frameBladeNormalProfile(layerId: string): void {
    const layer = this.config.layers.find((candidate) => candidate.id === layerId);
    if (!layer || layer.kind !== 'blades') return;
    const model = layer.models[0]!.params;
    const height = model.height;
    this.camera.setTarget(new Vector3(0, layer.params.groundOffset + height * 0.5, 0));
    // The bent centerline and its surface normals both live in local YZ.
    // Looking down X puts that entire plane on screen, so the diagnostic
    // preserves their true 90-degree relationship instead of foreshortening
    // camera-facing arrows into the blade direction.
    this.camera.alpha = 0;
    this.camera.beta = 1.5;
    this.camera.radius = Math.max(height * 1.9, 1.1);
  }

  private applyPreviewStage(): void {
    const layerId = this.previewState.layerId;
    if (layerId === null) {
      this.restorePreviewStage();
      this.applyEditorObjectVisibility();
      return;
    }
    this.terrain.material = this.specimenGroundMaterial;
    const prefixes = [
      `blade-cover-origami:${layerId}`,
      `foliage-cover:${layerId}`,
      `blade-normal-debug:${layerId}`,
      `blade-normal-response:${layerId}`,
      `shrub-cover:${layerId}`,
      `shrub-core:${layerId}`,
      `shrub-leaves:${layerId}`,
    ];
    for (const mesh of this.scene.meshes) {
      if (!this.previewMeshVisibility.has(mesh)) this.previewMeshVisibility.set(mesh, mesh.isEnabled());
      mesh.setEnabled(mesh === this.terrain || prefixes.some((prefix) => mesh.name.startsWith(prefix)));
    }
    for (const light of this.scene.lights) {
      if (!this.previewLightVisibility.has(light)) this.previewLightVisibility.set(light, light.isEnabled());
      light.setEnabled(light === this.ambient || light === this.sun);
    }
    this.applyEditorObjectVisibility();
  }

  private restorePreviewStage(): void {
    for (const [mesh, enabled] of this.previewMeshVisibility) {
      if (!mesh.isDisposed()) mesh.setEnabled(enabled);
    }
    this.previewMeshVisibility.clear();
    for (const [light, enabled] of this.previewLightVisibility) {
      if (!light.isDisposed()) light.setEnabled(enabled);
    }
    this.previewLightVisibility.clear();
    this.terrain.material = this.activeTerrainMaterial();
  }

  /** Reference mode always shows the production PBR ground; the illustration
   *  material only applies to the live composed terrain. */
  private activeTerrainMaterial(): Material {
    return this.config.groundShading === 'illustration' && !this.referenceMode
      ? this.illustrationMaterial
      : this.material;
  }

  private framePreviewSpecimen(layerId: string): void {
    const layer = this.config.layers.find((candidate) => candidate.id === layerId);
    if (!layer) return;
    let target = new Vector3(0, 1, 0);
    let radius = 4;
    if (layer.kind === 'blades') {
      const model = layer.models[0]!.params;
      // Blade specimens use a neutral unit instance, so frame the authored
      // model rather than a field sample that is not applied in this mode.
      const height = model.height;
      target = new Vector3(0, layer.params.groundOffset + height * 0.5, 0);
      radius = Math.max(model.width * 6, height * 1.9, 1.1);
    } else if (layer.kind === 'shrub') {
      const cover = this.foliage.get(layer.id);
      const bounds = cover instanceof PainterlyShrubCover ? cover.getPreviewBounds() : null;
      if (bounds) {
        target = new Vector3(bounds.center[0], bounds.center[1], bounds.center[2]);
        radius = Math.max(2, bounds.radius * 2.4);
      } else {
        target = new Vector3(0, layer.placement.centerHeight, 0);
        const axisHalf =
          layer.surface.source === 'capsule'
            ? ((layer.surface.crossSections - 1) * layer.surface.sectionSpacing) / 2
            : 1;
        const maxScale = Math.max(
          Math.abs(layer.surface.scaleX),
          Math.abs(layer.surface.scaleY),
          Math.abs(layer.surface.scaleZ),
        );
        radius = Math.max(
          2,
          ((layer.surface.radius + axisHalf) * maxScale + layer.clump.tuftSize) * 2.4,
        );
      }
    } else if (layer.model.model === 'flower-disc') {
      const headHeight = flowerHeadHeight(
        layer.params.maximumHeight,
        compileFieldExpr(layer.fields.height)(0, 0),
      );
      const diameter = (layer.model.params.radius ?? 0.48) * layer.params.sizeModifier * 2;
      target = new Vector3(0, headHeight, 0);
      radius = Math.max(0.8, diameter * 2.4);
    } else {
      const length = layer.model.params.length ?? 2.4;
      const rise = layer.model.params.rise ?? 0.72;
      target = new Vector3(0, layer.params.groundOffset + rise * 0.35, 0);
      radius = Math.max(1.2, length * 1.7);
    }
    this.camera.setTarget(target);
    // An oblique view keeps the ribbon readable while exposing its Z-plane
    // droop; a face-on view hides the curve and a side-on view collapses it.
    this.camera.alpha = layer.kind === 'blades' ? -Math.PI / 4 : -Math.PI / 2.7;
    // Keep the blade inspection view near profile height. At the meadow
    // camera's steeper elevation, depth-axis normals project vertically and
    // misleadingly appear to follow the blade even though they are
    // perpendicular in 3D.
    this.camera.beta = layer.kind === 'blades' ? 1.25 : 0.82;
    this.camera.radius = radius;
  }

  private registerFoliageCover(
    id: string,
    cover: PainterlyBladeCover | PainterlyFoliageCover | PainterlyShrubCover,
    isNew: boolean,
  ): void {
    if (!isNew) return;
    this.foliage.set(id, cover);
    cover.setInteractionCenter(this.interactionSphere.position.x, this.interactionSphere.position.z);
  }

  private createEnvironmentTexture(skybox: MeadowSkyboxId): EquiRectangularCubeTexture {
    const entry = MEADOW_SKYBOX_CATALOG[skybox];
    return new EquiRectangularCubeTexture(
      entry.url,
      this.scene,
      512,
      false,
      false,
      () => this.invalidateShowcaseProbes(),
      (message) => this.onError(message ?? `Failed to load the ${entry.label} skybox`),
      false,
      64,
    );
  }

  private applySkybox(skybox: MeadowSkyboxId): void {
    if (skybox === this.skyboxId) return;
    const previousEnvironment = this.environmentTexture;
    const previousSkybox = this.skyboxTexture;
    const environmentTexture = this.createEnvironmentTexture(skybox);
    const skyboxTexture = environmentTexture.clone();
    skyboxTexture.coordinatesMode = Texture.SKYBOX_MODE;
    this.environmentTexture = environmentTexture;
    this.skyboxTexture = skyboxTexture;
    this.skyboxId = skybox;
    this.scene.environmentTexture = environmentTexture;
    this.skyboxMaterial.reflectionTexture = skyboxTexture;
    previousSkybox.dispose();
    previousEnvironment.dispose();
  }

  private applyLighting(config: Pick<CompiledMeadow, 'lighting'>): void {
    this.applySkybox(config.lighting.skybox);
    this.ambient.intensity = config.lighting.ambient;
    // Light colors arrive as sRGB hex from the color wells; convert to linear
    // so a picked tint scales the lit result the way the swatch suggests.
    this.ambient.diffuse = Color3.FromHexString(config.lighting.ambientColor).toLinearSpace();
    this.scene.environmentIntensity = config.lighting.skylight;
    this.sun.intensity = config.lighting.sun;
    this.sun.diffuse = Color3.FromHexString(config.lighting.sunColor).toLinearSpace();
    this.sun.specular = this.sun.diffuse;
    const azimuth = (config.lighting.sunAzimuth * Math.PI) / 180;
    const elevation = (config.lighting.sunElevation * Math.PI) / 180;
    this.sun.direction.set(
      -Math.cos(elevation) * Math.cos(azimuth),
      -Math.sin(elevation),
      -Math.cos(elevation) * Math.sin(azimuth),
    );
    // Directional shadow maps still need a concrete light position to place
    // their orthographic camera. Keep it opposite the current direction so
    // the camera always looks through the world center as presets change.
    this.sun.position.copyFrom(this.sun.direction.scale(-180));
    this.editorCubeShadowLight.direction.copyFrom(this.sun.direction);
    this.editorCubeShadowLight.position.copyFrom(this.sun.position);
  }

  setCameraPreset(preset: CameraPreset): void {
    if (this.autoFlyby) this.setAutoFlyby(false);
    this.cancelCameraTransition();
    this.applyCameraState(this.cameraStateForPreset(preset));
  }

  private cameraStateForPreset(preset: CameraPreset): TerrainCameraState {
    const presets: Record<CameraPreset, [number, number, number]> = {
      // Babylon clamps beta away from exactly zero, so a tiny positive value
      // gives a visually orthographic overhead read without a polar singularity.
      top: [-Math.PI / 2, 0.001, 140],
      high: [-Math.PI / 2, 0.4, 165],
      rts: [-Math.PI / 2, 0.72, 210],
      close: [-Math.PI / 2.3, 1.04, 42],
      low: [-Math.PI / 2.45, 1.18, 72],
      grazing: [-Math.PI / 2.7, 1.34, 118],
    };
    const [alpha, beta, radius] = presets[preset];
    return { alpha, beta, radius, target: [0, 0, 0] };
  }

  captureCameraState(): TerrainCameraState {
    const target = this.camera.getTarget();
    return {
      alpha: this.camera.alpha,
      beta: this.camera.beta,
      radius: this.camera.radius,
      target: [target.x, target.y, target.z],
    };
  }

  restoreCameraState(state: TerrainCameraState, durationMs = 0): void {
    this.transitionCamera(state, durationMs);
  }

  /**
   * Applies one frame of a caller-owned camera scrub. The renderer owns only
   * shortest-path interpolation; scroll position, easing, and choreography
   * remain presentation-layer policy.
   */
  scrubCamera(
    from: TerrainCameraState,
    to: TerrainCameraState,
    progress: number,
  ): void {
    this.cancelCameraTransition();
    this.applyCameraState(this.interpolateCameraState(from, to, progress));
  }

  /**
   * Vertically frames a camera state so the lowest projected corner of the
   * cropped field lands on the viewport's bottom edge. Moving an ArcRotate
   * camera's target also moves its eye, so this preserves the authored angle
   * and distance while solving only the composition's vertical placement.
   */
  frameCameraStateToFieldBottom(
    state: TerrainCameraState,
    bottomPaddingPixels = 0,
  ): TerrainCameraState {
    const original = this.captureCameraState();
    const bounds = this.activeCoverBounds();
    const canvasBounds = this.canvas.getBoundingClientRect();
    const viewport = this.camera.viewport.toGlobal(
      Math.max(1, canvasBounds.width),
      Math.max(1, canvasBounds.height),
    );
    const desiredBottom =
      viewport.y + viewport.height - Math.max(0, bottomPaddingPixels);
    const fieldCorners = [
      new Vector3(bounds.minimumX, this.terrain.position.y, bounds.minimumZ),
      new Vector3(bounds.maximumX, this.terrain.position.y, bounds.minimumZ),
      new Vector3(bounds.minimumX, this.terrain.position.y, bounds.maximumZ),
      new Vector3(bounds.maximumX, this.terrain.position.y, bounds.maximumZ),
    ];

    const projectedBottom = (targetY: number): number => {
      this.applyCameraState({
        ...state,
        target: [state.target[0], targetY, state.target[2]],
      });
      const transform = this.camera
        .getViewMatrix(true)
        .multiply(this.camera.getProjectionMatrix(true));
      return Math.max(
        ...fieldCorners.map((corner) =>
          Vector3.Project(
            corner,
            Matrix.IdentityReadOnly,
            transform,
            viewport,
          ).y,
        ),
      );
    };

    let low = state.target[1] - state.radius;
    let high = state.target[1] + state.radius;
    let lowBottom = projectedBottom(low);
    let highBottom = projectedBottom(high);
    const increasesWithTarget = highBottom > lowBottom;
    for (let iteration = 0; iteration < 28; iteration += 1) {
      const midpoint = (low + high) / 2;
      const midpointBottom = projectedBottom(midpoint);
      const shouldRaiseLowerBound = increasesWithTarget
        ? midpointBottom < desiredBottom
        : midpointBottom > desiredBottom;
      if (shouldRaiseLowerBound) {
        low = midpoint;
        lowBottom = midpointBottom;
      } else {
        high = midpoint;
        highBottom = midpointBottom;
      }
    }

    const solvedTargetY =
      Math.abs(lowBottom - desiredBottom) <= Math.abs(highBottom - desiredBottom)
        ? low
        : high;
    this.applyCameraState(original);
    return {
      ...state,
      target: [state.target[0], solvedTargetY, state.target[2]],
    };
  }

  transitionCameraToPreset(preset: CameraPreset, durationMs = 850): void {
    if (this.autoFlyby) this.setAutoFlyby(false);
    this.transitionCamera(this.cameraStateForPreset(preset), durationMs);
  }

  cancelCameraTransition(): void {
    this.cameraTransition = null;
  }

  setTourCameraLocked(locked: boolean): void {
    if (locked === this.tourCameraLocked) return;
    this.tourCameraLocked = locked;
    if (locked) this.camera.detachControl();
    else this.camera.attachControl(this.canvas, true);
  }

  private transitionCamera(state: TerrainCameraState, durationMs: number): void {
    this.cancelCameraTransition();
    if (durationMs <= 0) {
      this.applyCameraState(state);
      return;
    }
    this.cameraTransition = {
      from: this.captureCameraState(),
      to: structuredClone(state),
      startedAt: performance.now(),
      durationMs,
    };
  }

  private applyCameraState(state: TerrainCameraState): void {
    // ArcRotateCamera.setTarget() rebuilds alpha, beta, and radius from the
    // current eye position. Set the target first so the authored orbit values
    // remain authoritative instead of being silently replaced.
    this.camera.setTarget(new Vector3(state.target[0], state.target[1], state.target[2]));
    this.camera.alpha = state.alpha;
    this.camera.beta = state.beta;
    this.camera.radius = state.radius;
  }

  private interpolateCameraState(
    from: TerrainCameraState,
    to: TerrainCameraState,
    progress: number,
  ): TerrainCameraState {
    const t = Math.max(0, Math.min(1, progress));
    const alphaDelta = ((to.alpha - from.alpha + Math.PI) % (Math.PI * 2)) - Math.PI;
    return {
      alpha: from.alpha + alphaDelta * t,
      beta: from.beta + (to.beta - from.beta) * t,
      radius: from.radius + (to.radius - from.radius) * t,
      target: [
        from.target[0] + (to.target[0] - from.target[0]) * t,
        from.target[1] + (to.target[1] - from.target[1]) * t,
        from.target[2] + (to.target[2] - from.target[2]) * t,
      ],
    };
  }

  private advanceCameraTransition(now: number): void {
    const transition = this.cameraTransition;
    if (!transition) return;
    const progress = Math.min(1, Math.max(0, (now - transition.startedAt) / transition.durationMs));
    const eased = 1 - Math.pow(1 - progress, 3);
    this.applyCameraState(
      this.interpolateCameraState(transition.from, transition.to, eased),
    );
    if (progress >= 1) this.cameraTransition = null;
  }

  setAutoFlyby(enabled: boolean): void {
    if (enabled === this.autoFlyby) return;
    if (enabled) {
      this.savedFlybyCamera = {
        alpha: this.camera.alpha,
        beta: this.camera.beta,
        radius: this.camera.radius,
        target: this.camera.target.clone(),
      };
      this.autoFlybyTime = 0;
      this.autoFlyby = true;
      this.advanceAutoFlyby(0);
      return;
    }
    this.autoFlyby = false;
    if (this.savedFlybyCamera) {
      this.camera.alpha = this.savedFlybyCamera.alpha;
      this.camera.beta = this.savedFlybyCamera.beta;
      this.camera.radius = this.savedFlybyCamera.radius;
      this.camera.setTarget(this.savedFlybyCamera.target);
      this.savedFlybyCamera = null;
    }
  }

  private advanceAutoFlyby(deltaSeconds: number): void {
    if (!this.autoFlyby) return;
    this.autoFlybyTime += Math.max(0, Math.min(0.05, deltaSeconds));
    const time = this.autoFlybyTime;
    this.camera.alpha = -Math.PI / 2 + time * 0.22;
    this.camera.beta = 0.78 + Math.sin(time * 0.47) * 0.38;
    this.camera.radius = 126 + Math.sin(time * 0.31 - Math.PI / 2) * 78;
    this.autoFlybyTarget.set(Math.sin(time * 0.19) * 8, 6, Math.cos(time * 0.17) * 8);
    this.camera.setTarget(this.autoFlybyTarget);
  }

  setPostProcessingSettings(settings: PostProcessingSettings): void {
    this.applyPostProcessing(settings);
  }

  async capturePng(): Promise<void> {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const dataUrl = await CreateScreenshotAsync(
      this.engine,
      this.camera,
      { width: 1600, height: 900 },
      'image/png',
      1,
      true,
      true,
    );
    const download = document.createElement('a');
    download.href = dataUrl;
    download.download = 'painterly-shader.png';
    download.click();
  }

  private applyPostProcessing(settings: PostProcessingSettings): void {
    this.postProcessingSettings = structuredClone(settings);
    const quality = {
      low: DepthOfFieldEffectBlurLevel.Low,
      medium: DepthOfFieldEffectBlurLevel.Medium,
      high: DepthOfFieldEffectBlurLevel.High,
    }[settings.blurQuality];
    const rebuild =
      this.postProcessingPipeline.depthOfFieldBlurLevel !== quality ||
      this.postProcessingPipeline.depthOfFieldEnabled !== settings.depthOfFieldEnabled ||
      this.postProcessingPipeline.bloomEnabled !== settings.bloomEnabled;
    this.scene.imageProcessingConfiguration.exposure = 1;
    this.scene.imageProcessingConfiguration.contrast = 1;
    this.postProcessingPipeline.depthOfFieldBlurLevel = quality;
    this.postProcessingPipeline.depthOfField.fStop = settings.fStop;
    // Babylon's physical defaults assume much shorter subject distances than
    // this wide meadow (the camera commonly focuses 100–200 world units away).
    // Scale both virtual optical values so that the circle of confusion remains
    // visible across the field while the f-stop still controls its strength.
    this.postProcessingPipeline.depthOfField.focalLength = 400;
    this.postProcessingPipeline.depthOfField.lensSize = 800;
    this.postProcessingPipeline.bloomWeight = settings.bloomWeight;
    this.postProcessingPipeline.bloomThreshold = settings.bloomThreshold;
    this.postProcessingPipeline.depthOfFieldEnabled = settings.depthOfFieldEnabled;
    this.postProcessingPipeline.bloomEnabled = settings.bloomEnabled;
    if (rebuild) this.postProcessingPipeline.prepare();
    this.updateDepthOfFieldFocus();
  }

  private restorePostProcessOrder(): void {
    // The material-selective compositor must consume the untouched beauty
    // color and its exact hardware depth. Global DoF/bloom run afterwards,
    // and the color grade remains the final display transform.
    this.showcaseEffectsPipeline?.attach(this.camera, 0);
    this.camera.detachPostProcess(this.colorGradePostProcess);
    this.camera.attachPostProcess(this.colorGradePostProcess);
  }

  private updateDepthOfFieldFocus(): void {
    if (!this.postProcessingSettings.depthOfFieldEnabled) return;
    const targetDistance = Vector3.Distance(
      this.camera.globalPosition,
      this.camera.getTarget(),
    );
    this.postProcessingPipeline.depthOfField.focusDistance =
      Math.max(0.1, targetDistance + this.postProcessingSettings.focusOffset) * 1000;
  }

  private activeCoverBounds(): PresentationBounds {
    const bounds: PresentationBounds[] = [];
    if (this.config.stages.groundCover && this.config.cover.count > 0) {
      const half = this.config.cover.spread / 2;
      bounds.push({
        minimumX: this.config.cover.offsetX - half,
        maximumX: this.config.cover.offsetX + half,
        minimumZ: this.config.cover.offsetZ - half,
        maximumZ: this.config.cover.offsetZ + half,
      });
    }
    for (const layer of this.config.layers) {
      const stageKey =
        layer.kind === 'blades'
          ? 'bladeCover'
          : layer.kind === 'shrub'
            ? 'shrubCover'
            : layer.model.model === 'flower-disc'
              ? 'flowerCover'
              : 'leafCover';
      if (!layer.enabled || !this.config.stages[stageKey]) continue;
      if (layer.kind === 'blades' && layer.params.density <= 0) continue;
      if (layer.kind === 'foliage') {
        const style = FOLIAGE_CATALOG[layer.model.model].placementStyle;
        const counts = foliagePlacementCounts(layer.params, style, this.config.fieldSize);
        const styleCount = style === 'heads' ? counts.headCount : counts.clumpCount;
        if (styleCount <= 0) continue;
      }
      const half = this.config.fieldSize / 2;
      bounds.push({ minimumX: -half, maximumX: half, minimumZ: -half, maximumZ: half });
    }
    if (bounds.length === 0) return { minimumX: -128, maximumX: 128, minimumZ: -128, maximumZ: 128 };
    return bounds.reduce((combined, next) => ({
      minimumX: Math.min(combined.minimumX, next.minimumX),
      maximumX: Math.max(combined.maximumX, next.maximumX),
      minimumZ: Math.min(combined.minimumZ, next.minimumZ),
      maximumZ: Math.max(combined.maximumZ, next.maximumZ),
    }));
  }

  // Shrinks the ground plane (and re-maps its UVs) to the active field site so
  // only the set foliage footprint shows. Runs on every rebuild while presentation
  // framing is active, so the crop tracks graph edits without moving the camera.
  private cropTerrainToActiveCover(bounds: PresentationBounds = this.activeCoverBounds()): void {
    const width = Math.max(1, bounds.maximumX - bounds.minimumX);
    const depth = Math.max(1, bounds.maximumZ - bounds.minimumZ);
    this.terrain.scaling.set(width / GROUND_WORLD_SIZE, 1, depth / GROUND_WORLD_SIZE);
    this.terrain.position.set(
      (bounds.minimumX + bounds.maximumX) / 2,
      0,
      (bounds.minimumZ + bounds.maximumZ) / 2,
    );
    const minimumU = bounds.minimumX / GROUND_WORLD_SIZE + 0.5;
    const maximumU = bounds.maximumX / GROUND_WORLD_SIZE + 0.5;
    const minimumV = bounds.minimumZ / GROUND_WORLD_SIZE + 0.5;
    const maximumV = bounds.maximumZ / GROUND_WORLD_SIZE + 0.5;
    const croppedUvs = Float32Array.from(this.terrainBaseUvs, (value, index) =>
      index % 2 === 0
        ? minimumU + value * (maximumU - minimumU)
        : minimumV + value * (maximumV - minimumV),
    );
    this.terrain.updateVerticesData(VertexBuffer.UVKind, croppedUvs);
  }

  // Crops the ground to the field site and parks the camera on that composition.
  // The camera half runs once at startup, not on every rebuild.
  private applyDefaultPresentationFraming(): void {
    const bounds = this.activeCoverBounds();
    this.cropTerrainToActiveCover(bounds);

    const sphereRadius = this.config.interaction.sphereRadius;
    const compositionMinimumX = Math.min(bounds.minimumX, this.interactionSphere.position.x - sphereRadius, -6);
    const compositionMaximumX = Math.max(bounds.maximumX, this.interactionSphere.position.x + sphereRadius, 6);
    const compositionMinimumZ = Math.min(bounds.minimumZ, this.interactionSphere.position.z - sphereRadius, -6);
    const compositionMaximumZ = Math.max(bounds.maximumZ, this.interactionSphere.position.z + sphereRadius, 6);
    const compositionWidth = compositionMaximumX - compositionMinimumX;
    const compositionDepth = compositionMaximumZ - compositionMinimumZ;
    this.camera.setTarget(
      new Vector3(
        (compositionMinimumX + compositionMaximumX) / 2,
        15,
        (compositionMinimumZ + compositionMaximumZ) / 2,
      ),
    );
    this.camera.alpha = ((this.config.lighting.sunAzimuth - 90) * Math.PI) / 180;
    this.camera.beta = 1.02;
    this.camera.radius = Math.max(112, Math.max(compositionWidth, compositionDepth) * 1.35);
  }

  private restoreTerrainFootprint(): void {
    this.terrain.scaling.setAll(1);
    this.terrain.position.set(0, 0, 0);
    this.terrain.updateVerticesData(VertexBuffer.UVKind, this.terrainBaseUvs);
  }

  // Diagnostics report per-kind sums across all foliage layers, so the
  // data-* attributes keep their meaning as layers multiply.
  private foliageCounts(): {
    blades: number;
    flowers: number;
    leaves: number;
    shrubs: number;
    shrubVisible: number;
    shrubCulled: number;
    shrubNear: number;
    shrubMid: number;
    shrubFar: number;
    bladeBuildMs: number;
    shrubCards: number;
    shrubLeaves: number;
    shrubVisibleCards: number;
    shrubVisibleLeaves: number;
    shrubVisibleCoreTriangles: number;
    shrubActiveVariants: number;
    shrubShadowCasters: number;
    shrubScaleBuckets: number;
    shrubSurfaceArea: number;
    shrubBuildMs: number;
    shrubLoadState: ShrubAssetLoadState;
    shrubSurfaceWarning: string | null;
    shrubDensityBudgetScale: number;
    bladeRebuilds: number;
    shrubRebuilds: number;
  } {
    let blades = 0;
    let flowers = 0;
    let leaves = 0;
    let shrubs = 0;
    let shrubVisible = 0;
    let shrubCulled = 0;
    let shrubNear = 0;
    let shrubMid = 0;
    let shrubFar = 0;
    let bladeBuildMs = 0;
    let shrubCards = 0;
    let shrubLeaves = 0;
    let shrubVisibleCards = 0;
    let shrubVisibleLeaves = 0;
    let shrubVisibleCoreTriangles = 0;
    let shrubActiveVariants = 0;
    let shrubShadowCasters = 0;
    let shrubScaleBuckets = 0;
    let shrubSurfaceArea = 0;
    let shrubBuildMs = 0;
    let shrubLoadState: ShrubAssetLoadState = 'idle';
    let shrubSurfaceWarning: string | null = null;
    let shrubDensityBudgetScale = 1;
    let bladeRebuilds = 0;
    let shrubRebuilds = 0;
    const loadPriority: Record<ShrubAssetLoadState, number> = {
      idle: 0,
      ready: 1,
      loading: 2,
      error: 3,
    };
    for (const cover of this.foliage.values()) {
      if (cover instanceof PainterlyBladeCover) {
        blades += cover.instanceCount;
        bladeBuildMs += cover.lastBuildMs;
        bladeRebuilds += cover.rebuildCount;
      } else if (cover instanceof PainterlyShrubCover) {
        shrubs += cover.instanceCount;
        shrubVisible += cover.visibleInstanceCount;
        shrubCulled += cover.culledInstanceCount;
        shrubNear += cover.nearInstanceCount;
        shrubMid += cover.midInstanceCount;
        shrubFar += cover.farInstanceCount;
        shrubCards += cover.cardCount;
        shrubLeaves += cover.leafCardCount;
        shrubVisibleCards += cover.visibleCardCount;
        shrubVisibleLeaves += cover.visibleLeafCardCount;
        shrubVisibleCoreTriangles += cover.visibleCoreTriangleCount;
        shrubActiveVariants += cover.variantCount;
        shrubShadowCasters += cover.visibleShadowCasterCount;
        shrubScaleBuckets += cover.scaleBucketCount;
        shrubSurfaceArea += cover.surfaceArea;
        shrubBuildMs += cover.lastBuildMs;
        shrubRebuilds += cover.rebuildCount;
        shrubDensityBudgetScale = Math.min(
          shrubDensityBudgetScale,
          cover.densityBudgetScale,
        );
        if (loadPriority[cover.loadState] > loadPriority[shrubLoadState])
          shrubLoadState = cover.loadState;
        if (!shrubSurfaceWarning && cover.surfaceWarning)
          shrubSurfaceWarning = cover.surfaceWarning;
      } else if (cover.modelId === 'flower-disc') {
        // Unified covers report under their resolved model so the flower/leaf
        // data-* attributes keep their meaning.
        flowers += cover.instanceCount;
      } else {
        leaves += cover.instanceCount;
      }
    }
    return {
      blades,
      flowers,
      leaves,
      shrubs,
      shrubVisible,
      shrubCulled,
      shrubNear,
      shrubMid,
      shrubFar,
      bladeBuildMs,
      shrubCards,
      shrubLeaves,
      shrubVisibleCards,
      shrubVisibleLeaves,
      shrubVisibleCoreTriangles,
      shrubActiveVariants,
      shrubShadowCasters,
      shrubScaleBuckets,
      shrubSurfaceArea,
      shrubBuildMs,
      shrubLoadState,
      shrubSurfaceWarning,
      shrubDensityBudgetScale,
      bladeRebuilds,
      shrubRebuilds,
    };
  }

  getDiagnostics(): PainterlyShaderDiagnostics {
    const cadence = this.frameCadence.snapshot();
    const foliage = this.foliageCounts();
    const showcaseProbeSnapshot = this.showcaseProbeScheduler?.snapshot();
    return {
      fps: this.engine.getFps(),
      frameMs: this.sceneInstrumentation.frameTimeCounter.lastSecAverage,
      frameP95Ms: cadence.frameP95Ms,
      frameP99Ms: cadence.frameP99Ms,
      frameMaxMs: cadence.frameMaxMs,
      framesOver25Ms: cadence.framesOver25Ms,
      framesOver33Ms: cadence.framesOver33Ms,
      gpuFrameMs: this.engineInstrumentation.gpuFrameTimeCounter.current * 0.000001,
      drawCalls: this.sceneInstrumentation.drawCallsCounter.current,
      activeMeshes: this.scene.getActiveMeshes().length,
      textures: this.scene.textures.length,
      showcaseEffectsActive:
        this.showcaseEffectsPipeline?.isActive ?? false,
      showcaseSourceAttachments:
        this.showcaseEffectsPipeline?.sourceTextures.length ?? 0,
      showcaseProbeDirty: showcaseProbeSnapshot?.dirty.length ?? 0,
      showcaseProbeQueued: showcaseProbeSnapshot?.queued.length ?? 0,
      showcaseProbeInFlight: showcaseProbeSnapshot?.inFlight != null,
      shaderVariant: shaderVariantKey(this.config, this.referenceMode),
      textureSamples: this.referenceMode ? 4 : estimateTextureSamples(this.config),
      groundCoverInstances: this.groundCover.instanceCount,
      bladeCoverInstances: foliage.blades,
      flowerCoverInstances: foliage.flowers,
      leafCoverInstances: foliage.leaves,
      shrubCoverInstances: foliage.shrubs,
      shrubVisibleInstances: foliage.shrubVisible,
      shrubCulledInstances: foliage.shrubCulled,
      shrubNearInstances: foliage.shrubNear,
      shrubMidInstances: foliage.shrubMid,
      shrubFarInstances: foliage.shrubFar,
      shrubCardCount: foliage.shrubCards,
      shrubLeafCardCount: foliage.shrubLeaves,
      shrubVisibleCardCount: foliage.shrubVisibleCards,
      shrubVisibleLeafCardCount: foliage.shrubVisibleLeaves,
      shrubVisibleCoreTriangles: foliage.shrubVisibleCoreTriangles,
      shrubActiveVariants: foliage.shrubActiveVariants,
      shrubShadowCasters: foliage.shrubShadowCasters,
      shrubScaleBuckets: foliage.shrubScaleBuckets,
      shrubSurfaceArea: foliage.shrubSurfaceArea,
      shrubBuildMs: foliage.shrubBuildMs,
      shrubLoadState: foliage.shrubLoadState,
      shrubSurfaceWarning: foliage.shrubSurfaceWarning,
      shrubDensityBudgetScale: foliage.shrubDensityBudgetScale,
      shaderCompileMs: this.engineInstrumentation.shaderCompilationTimeCounter.current,
      groundNormalStrength: this.groundNormalField.strength,
      groundVertices: this.terrain.getTotalVertices(),
      ready:
        this.relicReady &&
        this.stopSignReady &&
        this.scene.isReady() &&
        this.material.isReady(this.terrain),
      bladeRebuilds: foliage.bladeRebuilds,
      shrubRebuilds: foliage.shrubRebuilds,
    };
  }

  private profileScenario(
    name: PainterlyShaderProfileScenario['name'],
    warmupFrames = 60,
    sampleFrames = 180,
    advance?: () => void,
  ): Promise<PainterlyShaderProfileScenario> {
    return new Promise((resolve) => {
      const frameTimes: number[] = [];
      const gpuTimes: number[] = [];
      const cpuTimes: number[] = [];
      const drawCalls: number[] = [];
      let remainingWarmup = warmupFrames;
      let previousAt = performance.now();
      const observer = this.scene.onAfterRenderObservable.add(() => {
        advance?.();
        const now = performance.now();
        const frameMs = now - previousAt;
        previousAt = now;
        if (remainingWarmup > 0) {
          remainingWarmup--;
          return;
        }
        frameTimes.push(frameMs);
        const gpuMs = this.engineInstrumentation.gpuFrameTimeCounter.current * 0.000001;
        if (gpuMs > 0) gpuTimes.push(gpuMs);
        cpuTimes.push(this.sceneInstrumentation.frameTimeCounter.current);
        drawCalls.push(this.sceneInstrumentation.drawCallsCounter.current);
        if (frameTimes.length < sampleFrames) return;
        this.scene.onAfterRenderObservable.remove(observer);
        const frameMedianMs = percentile(frameTimes, 0.5);
        const frameMaxMs = Math.max(...frameTimes);
        const framesOver25Ms = frameTimes.filter((value) => value >= 25).length;
        const framesOver33Ms = frameTimes.filter((value) => value >= 1000 / 30).length;
        const foliage = this.foliageCounts();
        resolve({
          name,
          samples: frameTimes.length,
          frameMedianMs: rounded(frameMedianMs),
          frameP95Ms: rounded(percentile(frameTimes, 0.95)),
          frameP99Ms: rounded(percentile(frameTimes, 0.99)),
          frameMaxMs: rounded(frameMaxMs),
          framesOver25Ms,
          framesOver33Ms,
          gpuMedianMs: rounded(percentile(gpuTimes, 0.5)),
          gpuP95Ms: rounded(percentile(gpuTimes, 0.95)),
          cpuMedianMs: rounded(percentile(cpuTimes, 0.5)),
          drawCallsMedian: Math.round(percentile(drawCalls, 0.5)),
          estimatedFps: rounded(frameMedianMs > 0 ? 1000 / frameMedianMs : 0),
          savedFrameMedianMs: 0,
          savedFrameP95Ms: 0,
          savedGpuMedianMs: 0,
          savedGpuP95Ms: 0,
          shrubVisibleInstances: foliage.shrubVisible,
          shrubCardCount: foliage.shrubVisibleCards,
          shrubLeafCardCount: foliage.shrubVisibleLeaves,
          shrubCoreTriangles: foliage.shrubVisibleCoreTriangles,
          shrubActiveVariants: foliage.shrubActiveVariants,
          shrubShadowCasters: foliage.shrubShadowCasters,
        });
      });
    });
  }

  cancelStutterSoak(): void {
    this.stutterSoakCancelRequested = true;
  }

  async runStutterSoak(durationMs = 600_000, warmupMs = 5_000): Promise<PainterlyShaderStutterSoak> {
    if (this.stutterSoakRunning) throw new Error('A stutter soak is already running');
    if (!Number.isFinite(durationMs) || durationMs <= 0) throw new Error('Stutter soak duration must be positive');
    if (!Number.isFinite(warmupMs) || warmupMs < 0) throw new Error('Stutter soak warmup cannot be negative');
    if (document.hidden) throw new Error('Stutter soak requires a visible browser tab');

    this.stutterSoakRunning = true;
    this.stutterSoakCancelRequested = false;
    const originalAutoFlyby = this.autoFlyby;
    if (!originalAutoFlyby) this.setAutoFlyby(true);

    const maximumSamples = Math.ceil((durationMs / 1000) * 240) + 8;
    const cadence = new FrameCadenceTracker(maximumSamples);
    const gpuCadence = new FrameCadenceTracker(maximumSamples);
    const sampleStartsAt = performance.now() + warmupMs;
    let longTaskCount = 0;
    let longTaskMaxMs = 0;
    const longTaskObserver =
      typeof PerformanceObserver === 'undefined'
        ? null
        : new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.startTime < sampleStartsAt) continue;
              longTaskCount++;
              longTaskMaxMs = Math.max(longTaskMaxMs, entry.duration);
            }
          });
    try {
      longTaskObserver?.observe({ entryTypes: ['longtask'] });
    } catch {
      longTaskObserver?.disconnect();
    }

    try {
      await new Promise<void>((resolve, reject) => {
        let previousAt = performance.now();
        const onVisibilityChange = (): void => {
          if (document.hidden) finish(new Error('Stutter soak invalidated because the browser tab became hidden'));
        };
        const observer = this.scene.onAfterRenderObservable.add(() => {
          const now = performance.now();
          if (this.stutterSoakCancelRequested) {
            finish(new Error('Stutter soak cancelled'));
            return;
          }
          if (document.hidden) {
            finish(new Error('Stutter soak invalidated because the browser tab became hidden'));
            return;
          }
          if (now < sampleStartsAt) {
            previousAt = now;
            return;
          }
          cadence.add(now - previousAt);
          previousAt = now;
          const gpuMs = this.engineInstrumentation.gpuFrameTimeCounter.current * 0.000001;
          if (gpuMs > 0) gpuCadence.add(gpuMs);
          if (now - sampleStartsAt >= durationMs) finish();
        });
        let finished = false;
        const finish = (error?: Error): void => {
          if (finished) return;
          finished = true;
          this.scene.onAfterRenderObservable.remove(observer);
          document.removeEventListener('visibilitychange', onVisibilityChange);
          if (error) reject(error);
          else resolve();
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
      });

      const snapshot = cadence.snapshot();
      const gpuSnapshot = gpuCadence.snapshot();
      const glInfo = this.engine.getGlInfo();
      const soakFoliage = this.foliageCounts();
      return {
        capturedAt: new Date().toISOString(),
        renderer: glInfo.renderer,
        resolution: `${this.engine.getRenderWidth()}x${this.engine.getRenderHeight()}`,
        hardwareScaling: this.engine.getHardwareScalingLevel(),
        durationMs: rounded(durationMs),
        warmupMs: rounded(warmupMs),
        bladeInstances: soakFoliage.blades,
        flowerInstances: soakFoliage.flowers,
        leafInstances: soakFoliage.leaves,
        shrubInstances: soakFoliage.shrubs,
        shrubVisibleInstances: soakFoliage.shrubVisible,
        shrubCardCount: soakFoliage.shrubVisibleCards,
        shrubLeafCardCount: soakFoliage.shrubVisibleLeaves,
        shrubCoreTriangles: soakFoliage.shrubVisibleCoreTriangles,
        samples: snapshot.samples,
        frameP95Ms: rounded(snapshot.frameP95Ms),
        frameP99Ms: rounded(snapshot.frameP99Ms),
        frameMaxMs: rounded(snapshot.frameMaxMs),
        framesOver25Ms: snapshot.framesOver25Ms,
        framesOver33Ms: snapshot.framesOver33Ms,
        rateOver25Ms: rounded(snapshot.rateOver25Ms),
        rateOver33Ms: rounded(snapshot.rateOver33Ms),
        gpuP95Ms: rounded(gpuSnapshot.frameP95Ms),
        longTaskCount,
        longTaskMaxMs: rounded(longTaskMaxMs),
        target60: passesSixtyHertzCadence(snapshot),
      };
    } finally {
      longTaskObserver?.disconnect();
      if (!originalAutoFlyby) this.setAutoFlyby(false);
      this.stutterSoakRunning = false;
      this.stutterSoakCancelRequested = false;
    }
  }

  async runProfileSuite(): Promise<PainterlyShaderProfileSuite> {
    const originalConfig = structuredClone(this.config);
    const originalDebugView = this.debugView;
    const originalReferenceMode = this.referenceMode;
    const originalShadowEnabled = this.sun.shadowEnabled;
    const originalCameraAlpha = this.camera.alpha;
    const originalCameraBeta = this.camera.beta;
    const originalCameraRadius = this.camera.radius;
    const originalAutoFlyby = this.autoFlyby;
    this.autoFlyby = false;
    const scenarios: PainterlyShaderProfileScenario[] = [];
    const run = async (
      name: PainterlyShaderProfileScenario['name'],
      mutate?: (config: CompiledMeadow) => void,
      shadowsEnabled = true,
      advance?: () => void,
    ): Promise<void> => {
      const scenarioConfig = structuredClone(originalConfig);
      mutate?.(scenarioConfig);
      this.sun.shadowEnabled = shadowsEnabled;
      this.apply(scenarioConfig, originalDebugView, originalReferenceMode);
      scenarios.push(await this.profileScenario(name, 60, 180, advance));
    };
    try {
      await run('baseline');
      const cameraAlpha = this.camera.alpha;
      const cameraBeta = this.camera.beta;
      const cameraRadius = this.camera.radius;
      await run('camera-orbit', undefined, true, () => (this.camera.alpha += 0.006));
      this.camera.alpha = cameraAlpha;
      let cameraSweepFrame = 0;
      await run('camera-sweep', undefined, true, () => {
        cameraSweepFrame++;
        this.camera.alpha += 0.006;
        this.camera.beta = 0.32 + (0.96 * (Math.sin(cameraSweepFrame * 0.035) + 1)) / 2;
      });
      this.camera.alpha = cameraAlpha;
      this.camera.beta = cameraBeta;
      this.camera.radius = cameraRadius;
      let cameraZoomFrame = 0;
      await run('camera-zoom', undefined, true, () => {
        cameraZoomFrame++;
        this.camera.alpha += 0.004;
        this.camera.beta = 0.92;
        this.camera.radius = 42 + (168 * (Math.sin(cameraZoomFrame * 0.035) + 1)) / 2;
      });
      this.camera.alpha = cameraAlpha;
      this.camera.beta = cameraBeta;
      this.camera.radius = cameraRadius;
      let cameraZoomNoFacingFrame = 0;
      await run(
        'camera-zoom-no-facing',
        (config) => setAllBladeViewFacing(config, 0),
        true,
        () => {
          cameraZoomNoFacingFrame++;
          this.camera.alpha += 0.004;
          this.camera.beta = 0.92;
          this.camera.radius = 42 + (168 * (Math.sin(cameraZoomNoFacingFrame * 0.035) + 1)) / 2;
        },
      );
      this.camera.alpha = cameraAlpha;
      this.camera.beta = cameraBeta;
      this.camera.radius = cameraRadius;
      await run('no-shadows', undefined, false);
      await run('no-view-facing', (config) => setAllBladeViewFacing(config, 0));
      await run('no-wind', (config) => (config.wind.tiltDegrees = 0));
      await run('no-interaction', (config) => (config.interaction.sphereRadius = 0));
      await run('no-blades', (config) => (config.stages.bladeCover = false));
      await run('no-flowers', (config) => (config.stages.flowerCover = false));
      await run('no-leaves', (config) => (config.stages.leafCover = false));
      await run('no-shrubs', (config) => (config.stages.shrubCover = false));
      await run('no-shrub-shadows', (config) => {
        for (const layer of config.layers) {
          if (layer.kind === 'shrub') layer.placement.shadows = 'off';
        }
      });
      await run('no-shrub-leaves', (config) => {
        for (const layer of config.layers) {
          if (layer.kind === 'shrub') layer.clump.leafDensity = 0;
        }
      });
      await run('no-shrub-core', (config) => {
        for (const layer of config.layers) {
          if (layer.kind === 'shrub') layer.clump.coreScale = 0;
        }
      });
      await run('shrub-full-detail', (config) => {
        for (const layer of config.layers) {
          if (layer.kind === 'shrub') layer.placement.lodMode = 'full';
        }
      });
      await run('baseline-repeat');
    } finally {
      this.sun.shadowEnabled = originalShadowEnabled;
      this.camera.alpha = originalCameraAlpha;
      this.camera.beta = originalCameraBeta;
      this.camera.radius = originalCameraRadius;
      this.autoFlyby = originalAutoFlyby;
      this.apply(originalConfig, originalDebugView, originalReferenceMode);
    }
    const baseline = scenarios[0]!;
    for (const scenario of scenarios.slice(1)) {
      scenario.savedFrameMedianMs = rounded(baseline.frameMedianMs - scenario.frameMedianMs);
      scenario.savedFrameP95Ms = rounded(baseline.frameP95Ms - scenario.frameP95Ms);
      scenario.savedGpuMedianMs = rounded(baseline.gpuMedianMs - scenario.gpuMedianMs);
      scenario.savedGpuP95Ms = rounded(baseline.gpuP95Ms - scenario.gpuP95Ms);
    }
    const glInfo = this.engine.getGlInfo();
    const suiteFoliage = this.foliageCounts();
    return {
      capturedAt: new Date().toISOString(),
      renderer: glInfo.renderer,
      resolution: `${this.engine.getRenderWidth()}x${this.engine.getRenderHeight()}`,
      hardwareScaling: this.engine.getHardwareScalingLevel(),
      bladeInstances: suiteFoliage.blades,
      flowerInstances: suiteFoliage.flowers,
      leafInstances: suiteFoliage.leaves,
      shrubInstances: suiteFoliage.shrubs,
      shrubVisibleInstances: suiteFoliage.shrubVisible,
      shrubCardCount: suiteFoliage.shrubVisibleCards,
      shrubLeafCardCount: suiteFoliage.shrubVisibleLeaves,
      shrubCoreTriangles: suiteFoliage.shrubVisibleCoreTriangles,
      shrubActiveVariants: suiteFoliage.shrubActiveVariants,
      bladeBuildMs: rounded(suiteFoliage.bladeBuildMs),
      groundBuildMs: rounded(this.lastGroundBuildMs),
      target60:
        baseline.framesOver33Ms === 0 &&
        baseline.framesOver25Ms / Math.max(1, baseline.samples) <= 0.001,
      target90: baseline.frameP95Ms <= 1000 / 90,
      gpuHeadroom60: baseline.gpuP95Ms > 0 && baseline.gpuP95Ms <= 1000 / 60,
      gpuHeadroom90: baseline.gpuP95Ms > 0 && baseline.gpuP95Ms <= 1000 / 90,
      scenarios,
    };
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.cameraTransitionAbort.abort();
    window.removeEventListener('keydown', this.onInteractionKeyDown);
    window.removeEventListener('keyup', this.onInteractionKeyUp);
    window.removeEventListener('blur', this.onInteractionBlur);
    this.engine.stopRenderLoop();
    if (this.showcaseProbeInvalidationTimer !== null) {
      window.clearTimeout(this.showcaseProbeInvalidationTimer);
      this.showcaseProbeInvalidationTimer = null;
    }
    this.showcaseProbePendingInvalidations.clear();
    this.showcaseProbeScheduler?.setEnabled(false);
    this.showcaseEffectsPipeline?.dispose();
    this.colorGradePostProcess.dispose(this.camera);
    this.postProcessingPipeline.dispose();
    this.showcaseSelectionHighlight?.dispose();
    this.editorCubePointerAbort.abort();
    this.illustrationMaterial.dispose();
    this.groundTexture.dispose();
    this.terrainNormalTexture.dispose();
    this.shadeRampTexture.dispose();
    this.shadeNoiseTexture.dispose();
    this.bladeDebugTexture.dispose();
    this.interactionTrailTexture.dispose();
    this.groundCover.dispose();
    for (const cover of this.foliage.values()) cover.dispose();
    this.foliage.clear();
    this.shrubAssetCache.dispose();
    this.editorCubeGizmos.dispose();
    this.editorCubeShadowGenerator.dispose();
    this.shadowGenerator.dispose();
    this.sceneInstrumentation.dispose();
    this.engineInstrumentation.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
