import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { BladeBendProfile } from './blade-geometry.js';

const MAX_BLADE_SEGMENTS = 12;

// Plugin custom-code keys starting with "!" are regular expressions applied to
// the FINAL shader code, after all #include<> statements have been expanded
// (see materialPluginManager._injectCustomCode + effect.functions
// _ProcessShaderCode: processFinalCode runs on the fully assembled code). Patterns
// against "#include<...>" lines therefore never match; the patches below
// target the expanded statements themselves.
// These declarations are consumed inside the (include-expanded) lighting
// functions near the top of the fragment shader — before the spot where
// CUSTOM_FRAGMENT_DEFINITIONS gets injected — so they are anchored to the
// preLightingInfo struct declaration instead.
const BLADE_FRAGMENT_DECLARATIONS = `
uniform float bladeDiffuseDirectionality;
uniform float bladeDiffuseEnabled;
uniform float bladeSpecularEnabled;
uniform float bladeTranslucencyEnabled;
uniform float bladeTranslucencyStrength;
uniform float bladeDarkSideAmbientBoost;
uniform float bladeAmbientIntensity;
uniform vec3 bladeAmbientColor;
uniform vec3 bladeSunLightDirection;
uniform float bladeGlintSpread;
uniform vec3 bladeGlintColor;
uniform vec3 bladeCameraPosition;
varying vec3 vBladeSpecW;
varying float vBladeGlintWeight;
varying vec3 vBladeRootOverrideColor;
varying float vBladeRootOverrideWeight;
float bladeDiffuseFacing(vec3 N, vec3 L) {
  float facing = clamp(dot(normalize(N), normalize(L)), -1.0, 1.0);
  float frontDiffuse = max(facing, 0.0) * bladeDiffuseEnabled;
  float backTransmission = max(-facing, 0.0);
  float grazingWrap = 0.5 * (1.0 - abs(facing));
  float transmission =
    (backTransmission + grazingWrap)
    * bladeTranslucencyEnabled
    * bladeTranslucencyStrength;
  float bladeLightingActive = max(
    bladeDiffuseEnabled,
    bladeTranslucencyEnabled * min(bladeTranslucencyStrength, 1.0)
  );
  return max(
    0.0,
    mix(
      0.5 * bladeLightingActive,
      frontDiffuse + transmission,
      bladeDiffuseDirectionality
    )
  );
}
float bladeSpecNdotL(vec3 L) {
  return saturateEps(abs(dot(normalize(vBladeSpecW), L)));
}
float bladeSpecNdotV() {
  vec3 viewDirection = normalize(bladeCameraPosition - vPositionW);
  return saturateEps(abs(dot(normalize(vBladeSpecW), viewDirection)));
}
struct preLightingInfo`;

const BLADE_VERTEX_DEFINITIONS = `
uniform float bladeViewFacing;
uniform float bladeGlintTipBias;
uniform vec3 bladeCameraPosition;
uniform float bladeWindSeed;
uniform vec2 bladeWindOffset;
uniform float bladeWindPatchSize;
uniform float bladeWindTiltRadians;
uniform float bladeWindTiltInfluence;
uniform float bladeWindBendInfluence;
uniform float bladeWindAzimuthRadians;
uniform float bladeWindDirectionBias;
uniform float bladeWindBendExponent;
uniform vec2 bladeInteractionCenter;
uniform float bladeInteractionRadius;
uniform float bladeInteractionPushStrength;
uniform float bladeInteractionSquashStrength;
uniform float bladeInteractionMaxTiltRadians;
uniform float bladeInteractionGroundClearance;
uniform sampler2D bladeInteractionTrail;
uniform float bladeInteractionWorldSize;
uniform float bladeStemMode;
uniform float bladeRootOcclusion;
uniform float bladeAuthoredHeight;
uniform float bladeSmoothDeformation;
uniform float bladeRootOverrideEnabled;
uniform float bladeSegmentLengths[12];
uniform float bladeSegmentAngleWeights[12];
attribute vec3 bladeSpecNormal;
attribute vec3 bladeRootOverrideColor;
attribute vec3 bladeRootColor;
attribute vec3 bladeTipColor;
// One attribute slot carries both the static bend angle and the per-instance
// wind multiplier; the production shader already reaches WebGL's attribute
// limit on lower-capability devices.
attribute vec2 bladeBend;
attribute float bladeFoldWeight;
attribute float bladeRowIndex;
varying vec3 vBladeSpecW;
varying float vBladeGlintWeight;
varying vec3 vBladeRootOverrideColor;
varying float vBladeRootOverrideWeight;

vec3 bladeWindHash(vec2 lattice) {
  vec3 projections = vec3(
    dot(lattice, vec2(127.1, 311.7)),
    dot(lattice, vec2(269.5, 183.3)),
    dot(lattice, vec2(419.2, 371.9))
  );
  vec3 seedOffset = bladeWindSeed * vec3(0.1031, 0.11369, 0.13787);
  return fract(sin(projections + seedOffset) * 43758.5453);
}

vec3 bladeWindRgbNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 local = fract(point);
  vec2 smoothLocal = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
  vec3 lower = mix(bladeWindHash(cell), bladeWindHash(cell + vec2(1.0, 0.0)), smoothLocal.x);
  vec3 upper = mix(bladeWindHash(cell + vec2(0.0, 1.0)), bladeWindHash(cell + vec2(1.0)), smoothLocal.x);
  return mix(lower, upper, smoothLocal.y);
}

vec3 bladeRotateAroundAxis(vec3 value, vec3 axis, float angle) {
  float cosine = cos(angle);
  float sine = sin(angle);
  return value * cosine + cross(axis, value) * sine + axis * dot(axis, value) * (1.0 - cosine);
}

vec3 bladeTransformInstanceNormal(vec3 value) {
#ifdef INSTANCES
  float scaleX = max(length(world0.xyz), 0.00001);
  float scaleY = max(length(world1.xyz), 0.00001);
  float scaleZ = max(length(world2.xyz), 0.00001);
  // Matrix.Compose produces orthogonal scaled axes. Dividing each local
  // component by its axis scale is the inverse-transpose normal transform;
  // multiplying by the raw instance matrix bends normals toward the widest
  // axis and is visibly wrong for tall, thin foliage instances.
  return normalize(
    normalize(world0.xyz) * (value.x / scaleX)
    + normalize(world1.xyz) * (value.y / scaleY)
    + normalize(world2.xyz) * (value.z / scaleZ)
  );
#else
  return normalize(value);
#endif
}

`;

// Billboard the ribbon width toward the camera without rotating its bent
// centerline. The old four-vertex card could flip its whole mesh by 180deg to
// choose the nearest face; a curved ribbon makes that flip visible as a bend
// reversal. Blending unit direction vectors keeps the facing correction
// continuous, while moving only the row width preserves every subdivision's
// authored droop.
const BLADE_VERTEX_UPDATE_POSITION = `
float bladeStaticBendAngle = 0.0;
if (bladeSmoothDeformation > 0.5) {
  vec2 bladeBentCenter = vec2(0.0);
  for (int bladeSegment = 0; bladeSegment < 12; bladeSegment++) {
    float bladeSegmentActive = step(float(bladeSegment) + 0.5, bladeRowIndex);
    float bladeSegmentAngle = bladeBend.x * bladeSegmentAngleWeights[bladeSegment];
    float bladeSegmentLength = bladeSegmentLengths[bladeSegment] * bladeSegmentActive;
    bladeBentCenter += vec2(cos(bladeSegmentAngle), sin(bladeSegmentAngle)) * bladeSegmentLength;
    bladeStaticBendAngle = mix(bladeStaticBendAngle, bladeSegmentAngle, bladeSegmentActive);
  }
  positionUpdated.y = bladeBentCenter.x;
  positionUpdated.z = bladeBentCenter.y;
}
float bladeFacingCos = 1.0;
float bladeFacingSin = 0.0;
#ifdef INSTANCES
if (bladeViewFacing > 0.0) {
  vec3 bladeToCamera = bladeCameraPosition - world3.xyz;
  float bladeLocalX = dot(world0.xyz, bladeToCamera);
  float bladeLocalZ = dot(world2.xyz, bladeToCamera);
  float bladeCameraHorizontalLength = length(vec2(bladeLocalX, bladeLocalZ));
  if (bladeCameraHorizontalLength > 0.0001) {
    vec2 bladeTargetFacing = vec2(bladeLocalZ, bladeLocalX) / bladeCameraHorizontalLength;
    // Width is an undirected line: choose the equivalent orientation nearest
    // the authored width so partial view-facing never interpolates through a
    // zero-length vector when the camera is directly behind the blade.
    if (bladeTargetFacing.x < 0.0) bladeTargetFacing *= -1.0;
    vec2 bladeBlendedFacing = mix(vec2(1.0, 0.0), bladeTargetFacing, bladeViewFacing);
    float bladeBlendedFacingLength = length(bladeBlendedFacing);
    if (bladeBlendedFacingLength < 0.0001) bladeBlendedFacing = bladeTargetFacing;
    else bladeBlendedFacing /= bladeBlendedFacingLength;
    bladeFacingCos = bladeBlendedFacing.x;
    bladeFacingSin = bladeBlendedFacing.y;
    float bladeWidthOffset = positionUpdated.x;
    positionUpdated.x = bladeFacingCos * bladeWidthOffset;
    positionUpdated.z -= bladeFacingSin * bladeWidthOffset;
  }
}
#endif
`;

// Diffuse and specular start from the same true ribbon surface normal. They
// remain separate varyings because the fragment plugin substitutes the
// specular GGX dot products independently from the diffuse response.
const BLADE_VERTEX_UPDATE_NORMAL = `
normalUpdated = bladeRotateAroundAxis(normalUpdated, vec3(1.0, 0.0, 0.0), bladeStaticBendAngle);
vec3 bladeBentSpecNormal = bladeRotateAroundAxis(
  bladeSpecNormal,
  vec3(1.0, 0.0, 0.0),
  bladeStaticBendAngle
);
// View-facing is a visibility/billboard adjustment only. Keeping both
// lighting normals in the authored bend plane prevents diffuse and specular
// response from swimming with the camera.
vBladeSpecW = bladeTransformInstanceNormal(bladeBentSpecNormal);
`;

// The animated RGB field is sampled from the thin-instance root, so every
// vertex on one blade receives one coherent direction/magnitude. RG decodes
// to a signed local direction, B to bend magnitude. The deformation is
// applied after instancing in world space: this layers over the seeded static
// lean, keeps both root vertices pinned, and lets diffuse/specular normals
// follow the same height-weighted bend.
const BLADE_VERTEX_UPDATE_WORLDPOS = `
#ifdef INSTANCES
// Stem mode (flower heads): the instance origin floats at the top of an
// invisible stem, so the deformation anchors to the ground point beneath it
// and every vertex sways. Blades/leaves anchor at their own instance root and
// keep their y<=0 root vertices pinned.
vec3 bladeAnchor = mix(world3.xyz, vec3(world3.x, 0.0, world3.z), bladeStemMode);
float bladeRigidWeight = max(step(0.0001, position.y), bladeStemMode);
float bladeDeformationWeight = mix(bladeRigidWeight, bladeFoldWeight, bladeSmoothDeformation);
if (bladeWindTiltRadians > 0.0 && bladeDeformationWeight > 0.0) {
  vec2 bladeWindTravelDirection = vec2(cos(bladeWindAzimuthRadians), sin(bladeWindAzimuthRadians));
  vec2 bladeWindPoint = (world3.xz - bladeWindOffset) / max(bladeWindPatchSize, 0.0001);
  vec3 bladeWindRgb = bladeWindRgbNoise(bladeWindPoint);
  vec2 bladeWindEncodedDirection = bladeWindRgb.rg * 2.0 - 1.0;
  float bladeWindEncodedLength = length(bladeWindEncodedDirection);
  vec2 bladeWindLocalDirection = bladeWindEncodedLength > 0.0001
    ? bladeWindEncodedDirection / bladeWindEncodedLength
    : bladeWindTravelDirection;
  vec2 bladeWindMixedDirection = mix(
    bladeWindLocalDirection,
    bladeWindTravelDirection,
    bladeWindDirectionBias
  );
  float bladeWindMixedLength = length(bladeWindMixedDirection);
  vec2 bladeWindDirection = bladeWindMixedLength > 0.0001
    ? bladeWindMixedDirection / bladeWindMixedLength
    : bladeWindTravelDirection;
  // Both vertices in a ribbon row share one deformation weight, preserving
  // the cross-section while successive rows form the curved centerline.
  float bladeWindMagnitude = pow(bladeWindRgb.b, bladeWindBendExponent);
  // Tilt rotates the whole non-root ribbon uniformly; bend adds the original
  // progressive root-to-tip profile. Keeping them separate lets a layer sway
  // without curling, curl without a rigid lean, or combine both effects.
  float bladeWindProfile =
    bladeWindTiltInfluence * bladeRigidWeight
    + bladeWindBendInfluence * bladeDeformationWeight;
  float bladeWindAngle =
    bladeWindTiltRadians * bladeWindMagnitude * bladeWindProfile * bladeBend.y;
  vec3 bladeWindAxis = normalize(vec3(bladeWindDirection.y, 0.0, -bladeWindDirection.x));
  // Rotate the complete root-relative vertex offset. Translating only the
  // center stem leaves the blade width behind and shears the quad wider as
  // it bends, while rotating the full offset preserves its cross-section.
  vec3 bladeWindRoot = bladeAnchor;
  vec3 bladeWindRootOffset = worldPos.xyz - bladeWindRoot;
  vec3 bladeWindBentOffset = bladeRotateAroundAxis(bladeWindRootOffset, bladeWindAxis, bladeWindAngle);
  worldPos.xyz = bladeWindRoot + bladeWindBentOffset;
  vPositionW = worldPos.xyz;
#ifdef NORMAL
  vNormalW = normalize(bladeRotateAroundAxis(vNormalW, bladeWindAxis, bladeWindAngle));
#endif
  vBladeSpecW = normalize(bladeRotateAroundAxis(vBladeSpecW, bladeWindAxis, bladeWindAngle));
}
if (bladeInteractionRadius > 0.0) {
  // Combine persistent B-weighted trail contact and the live radial field,
  // then rotate the complete root-relative shape once so width is preserved
  // and the configured contact-angle cap applies to their total response.
  vec2 bladeInteractionTrailUv = world3.xz / bladeInteractionWorldSize + 0.5;
  vec3 bladeInteractionTrailRgb = texture2D(bladeInteractionTrail, bladeInteractionTrailUv).rgb;
  float bladeInteractionTrailInfluence = bladeInteractionTrailRgb.b;
  vec2 bladeInteractionTrailDirection = bladeInteractionTrailRgb.rg * 2.0 - 1.0;
  float bladeInteractionTrailDirectionLength = length(bladeInteractionTrailDirection);
  vec2 bladeCombinedInteraction = vec2(0.0);
  float bladeCombinedInteractionInfluence = 0.0;
  if (bladeInteractionTrailInfluence > 0.001 && bladeInteractionTrailDirectionLength > 0.001) {
    bladeInteractionTrailDirection /= bladeInteractionTrailDirectionLength;
    bladeCombinedInteraction += bladeInteractionTrailDirection * bladeInteractionTrailInfluence;
    bladeCombinedInteractionInfluence = bladeInteractionTrailInfluence;
  }
  vec2 bladeInteractionFromCenter = world3.xz - bladeInteractionCenter;
  float bladeInteractionDistance = length(bladeInteractionFromCenter);
  if (bladeInteractionDistance < bladeInteractionRadius) {
    vec2 bladeInteractionDirection = bladeInteractionDistance > 0.0001
      ? bladeInteractionFromCenter / bladeInteractionDistance
      : vec2(1.0, 0.0);
    // The physical contact footprint stays fully crushed; only the outer
    // ring feathers back into untouched grass.
    float bladeInteractionInfluence = 1.0 - smoothstep(
      bladeInteractionRadius * 0.55,
      bladeInteractionRadius,
      bladeInteractionDistance
    );
    bladeCombinedInteraction += bladeInteractionDirection * bladeInteractionInfluence;
    bladeCombinedInteractionInfluence = max(bladeCombinedInteractionInfluence, bladeInteractionInfluence);
  }
  float bladeCombinedInteractionLength = length(bladeCombinedInteraction);
  if (bladeCombinedInteractionInfluence > 0.001 && bladeCombinedInteractionLength > 0.001) {
    vec2 bladeCombinedInteractionDirection = bladeCombinedInteraction / bladeCombinedInteractionLength;
    float bladeCombinedInteractionAngle = bladeInteractionMaxTiltRadians * clamp(
      bladeInteractionPushStrength * bladeInteractionSquashStrength * bladeCombinedInteractionInfluence,
      0.0,
      1.0
    );
    vec3 bladeCombinedInteractionAxis = normalize(vec3(
      bladeCombinedInteractionDirection.y,
      0.0,
      -bladeCombinedInteractionDirection.x
    ));
    vec3 bladeInteractionOffset = worldPos.xyz - bladeAnchor;
    worldPos.xyz = bladeAnchor + bladeRotateAroundAxis(
      bladeInteractionOffset,
      bladeCombinedInteractionAxis,
      bladeCombinedInteractionAngle * bladeDeformationWeight
    );
    vPositionW = worldPos.xyz;
#ifdef NORMAL
    vNormalW = normalize(bladeRotateAroundAxis(
      vNormalW,
      bladeCombinedInteractionAxis,
      bladeCombinedInteractionAngle * bladeDeformationWeight
    ));
#endif
    vBladeSpecW = normalize(bladeRotateAroundAxis(
      vBladeSpecW,
      bladeCombinedInteractionAxis,
      bladeCombinedInteractionAngle * bladeDeformationWeight
    ));
  }
  if (bladeDeformationWeight > 0.0) {
    worldPos.y = max(worldPos.y, bladeAnchor.y + bladeInteractionGroundClearance);
    vPositionW = worldPos.xyz;
  }
}
#endif
`;

// Tint is applied directly in linear color space after the optional whole-
// Root occlusion and the blade gradient remain vertex-color operations. The
// generic root override is carried separately to the fragment shader, where
// it replaces the fully composed texture/instance albedo before lighting.
const BLADE_VERTEX_MAIN_END = `
float bladeGlintHeightRatio = clamp(position.y / max(bladeAuthoredHeight, 0.0001), 0.0, 1.0);
vBladeGlintWeight = mix(
  1.0,
  smoothstep(0.45, 1.0, bladeGlintHeightRatio),
  bladeGlintTipBias
);
#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
{
  float bladeHeightRatio = clamp(position.y / max(bladeAuthoredHeight, 0.0001), 0.0, 1.0);
  float bladeOcclusionScale = 1.0;
  #ifdef INSTANCES
  bladeOcclusionScale = clamp(length(world1.xyz), 0.0, 1.0);
  // Per-instance root->tip gradient: mesh vertex colors are white.
  vColor.rgb *= mix(bladeRootColor, bladeTipColor, bladeHeightRatio);
  vBladeRootOverrideColor = bladeRootOverrideColor;
  vBladeRootOverrideWeight = bladeRootOverrideEnabled * (1.0 - smoothstep(0.0, 0.65, bladeHeightRatio));
  #endif
  vColor.rgb *= 1.0 - bladeRootOcclusion * bladeOcclusionScale * (1.0 - bladeHeightRatio);
}
#endif
`;

export interface BladeWindSettings {
  noisePatchSize: number;
  tiltDegrees: number;
  tiltInfluence: number;
  bendInfluence: number;
  speed: number;
  azimuth: number;
  directionBias: number;
  bendExponent: number;
}

export interface BladeInteractionSettings {
  radius: number;
  pushStrength: number;
  squashStrength: number;
  maxTiltDegrees: number;
  groundClearance: number;
}

export interface BladeLightingModes {
  diffuseEnabled: boolean;
  specularEnabled: boolean;
  translucencyEnabled: boolean;
  translucencyStrength: number;
}

export interface BladeAmbientBoostSettings {
  strength: number;
  ambientIntensity: number;
  ambientColor: { r: number; g: number; b: number };
  sunLightDirection: { x: number; y: number; z: number };
}

/**
 * Separates front-side diffuse, back-side simulated transmission, and
 * specular glints on the true curved blade normal. View-facing only changes
 * ribbon visibility and never rotates the lighting normals.
 */
export class BladeLightingPlugin extends MaterialPluginBase {
  private diffuseDirectionality: number;
  private diffuseEnabled = 1;
  private specularEnabled = 1;
  private translucencyEnabled = 1;
  private translucencyStrength = 1;
  private darkSideAmbientBoost = 0;
  private ambientIntensity = 0;
  private ambientColor = { r: 1, g: 1, b: 1 };
  private sunLightDirection = { x: 0, y: 1, z: 0 };
  private viewFacing: number;
  private glintSpread: number;
  private glintTipBias = 0;
  private rootOcclusion = 0;
  private authoredHeight = 1;
  private rootOverrideEnabled = 0;
  private segmentLengths = new Float32Array(MAX_BLADE_SEGMENTS);
  private segmentAngleWeights = new Float32Array(MAX_BLADE_SEGMENTS);
  private glintColor = { r: 1, g: 1, b: 1 };
  private windSeed = 0;
  private windOffsetX = 0;
  private windOffsetZ = 0;
  private interactionCenterX = 12;
  private interactionCenterZ = 0;
  private interaction: BladeInteractionSettings = {
    radius: 6,
    pushStrength: 1,
    squashStrength: 1,
    maxTiltDegrees: 88,
    groundClearance: 0.04,
  };
  private wind: BladeWindSettings = {
    noisePatchSize: 14,
    tiltDegrees: 18,
    tiltInfluence: 0,
    bendInfluence: 1,
    speed: 11,
    azimuth: 99,
    directionBias: 0.75,
    bendExponent: 1.9,
  };

  constructor(
    material: PBRMaterial,
    diffuseDirectionality: number,
    viewFacing: number,
    glintSpread: number,
    private interactionTrail: Texture,
    private stemMode = false,
    private smoothDeformation = false,
  ) {
    super(material, 'BladeWrappedLighting', 177, {} as MaterialDefines, true, true);
    this.diffuseDirectionality = diffuseDirectionality;
    this.viewFacing = viewFacing;
    this.glintSpread = glintSpread;
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override getClassName(): string {
    return 'BladeLightingPlugin';
  }

  update(
    diffuseDirectionality: number,
    viewFacing: number,
    glintSpread: number,
    glintColor: { r: number; g: number; b: number },
    glintTipBias: number,
    modes: BladeLightingModes,
    ambientBoost: BladeAmbientBoostSettings,
    rootOcclusion: number,
    authoredHeight: number,
    rootOverrideEnabled: boolean,
    wind: BladeWindSettings,
    interaction: BladeInteractionSettings,
    windSeed: number,
    bendProfile: BladeBendProfile | null,
  ): void {
    this.diffuseDirectionality = Math.max(0, Math.min(1, diffuseDirectionality));
    this.viewFacing = Math.max(0, Math.min(1, viewFacing));
    this.glintSpread = Math.max(0, Math.min(1, glintSpread));
    this.glintColor = { r: glintColor.r, g: glintColor.g, b: glintColor.b };
    this.glintTipBias = Math.max(0, Math.min(1, glintTipBias));
    this.diffuseEnabled = modes.diffuseEnabled ? 1 : 0;
    this.specularEnabled = modes.specularEnabled ? 1 : 0;
    this.translucencyEnabled = modes.translucencyEnabled ? 1 : 0;
    this.translucencyStrength = Math.max(0, Math.min(2, modes.translucencyStrength));
    this.darkSideAmbientBoost = Math.max(0, Math.min(4, ambientBoost.strength));
    this.ambientIntensity = Math.max(0, ambientBoost.ambientIntensity);
    this.ambientColor = {
      r: ambientBoost.ambientColor.r,
      g: ambientBoost.ambientColor.g,
      b: ambientBoost.ambientColor.b,
    };
    const sunLength =
      Math.hypot(
        ambientBoost.sunLightDirection.x,
        ambientBoost.sunLightDirection.y,
        ambientBoost.sunLightDirection.z,
      ) || 1;
    this.sunLightDirection = {
      x: ambientBoost.sunLightDirection.x / sunLength,
      y: ambientBoost.sunLightDirection.y / sunLength,
      z: ambientBoost.sunLightDirection.z / sunLength,
    };
    this.rootOcclusion = Math.max(0, Math.min(1, rootOcclusion));
    this.authoredHeight = Math.max(0.0001, authoredHeight);
    this.rootOverrideEnabled = rootOverrideEnabled ? 1 : 0;
    if (windSeed !== this.windSeed) {
      this.windOffsetX = 0;
      this.windOffsetZ = 0;
    }
    this.windSeed = windSeed;
    this.segmentLengths.fill(0);
    this.segmentAngleWeights.fill(0);
    if (bendProfile) {
      this.segmentLengths.set(bendProfile.segmentLengths.slice(0, MAX_BLADE_SEGMENTS));
      this.segmentAngleWeights.set(bendProfile.segmentAngleWeights.slice(0, MAX_BLADE_SEGMENTS));
    }
    this.wind = {
      noisePatchSize: Math.max(0.0001, wind.noisePatchSize),
      tiltDegrees: Math.max(0, Math.min(45, wind.tiltDegrees)),
      tiltInfluence: Math.max(0, Math.min(1.5, wind.tiltInfluence)),
      bendInfluence: Math.max(0, Math.min(1.5, wind.bendInfluence)),
      speed: Math.max(0, wind.speed),
      azimuth: wind.azimuth,
      directionBias: Math.max(0, Math.min(1, wind.directionBias)),
      bendExponent: Math.max(0.01, wind.bendExponent),
    };
    this.interaction = {
      radius: Math.max(0, interaction.radius),
      pushStrength: Math.max(0, interaction.pushStrength),
      squashStrength: Math.max(0, Math.min(1, interaction.squashStrength)),
      maxTiltDegrees: Math.max(0, Math.min(89, interaction.maxTiltDegrees)),
      groundClearance: Math.max(0, Math.min(0.5, interaction.groundClearance)),
    };
  }

  setInteractionCenter(x: number, z: number): void {
    this.interactionCenterX = x;
    this.interactionCenterZ = z;
  }

  advanceWind(deltaSeconds: number): void {
    const step = Math.max(0, Math.min(0.05, Number.isFinite(deltaSeconds) ? deltaSeconds : 0));
    const azimuth = (this.wind.azimuth * Math.PI) / 180;
    const distance = this.wind.speed * step;
    this.windOffsetX += Math.cos(azimuth) * distance;
    this.windOffsetZ += Math.sin(azimuth) * distance;
  }

  override getUniforms(): { externalUniforms?: string[] } {
    return {
      externalUniforms: [
        'bladeDiffuseDirectionality',
        'bladeDiffuseEnabled',
        'bladeSpecularEnabled',
        'bladeTranslucencyEnabled',
        'bladeTranslucencyStrength',
        'bladeDarkSideAmbientBoost',
        'bladeAmbientIntensity',
        'bladeAmbientColor',
        'bladeSunLightDirection',
        'bladeGlintSpread',
        'bladeGlintColor',
        'bladeGlintTipBias',
        'bladeViewFacing',
        'bladeCameraPosition',
        'bladeWindSeed',
        'bladeWindOffset',
        'bladeWindPatchSize',
        'bladeWindTiltRadians',
        'bladeWindTiltInfluence',
        'bladeWindBendInfluence',
        'bladeWindAzimuthRadians',
        'bladeWindDirectionBias',
        'bladeWindBendExponent',
        'bladeInteractionCenter',
        'bladeInteractionRadius',
        'bladeInteractionPushStrength',
        'bladeInteractionSquashStrength',
        'bladeInteractionMaxTiltRadians',
        'bladeInteractionGroundClearance',
        'bladeInteractionWorldSize',
        'bladeStemMode',
        'bladeRootOcclusion',
        'bladeAuthoredHeight',
        'bladeSmoothDeformation',
        'bladeRootOverrideEnabled',
        'bladeSegmentLengths',
        'bladeSegmentAngleWeights',
      ],
    };
  }

  override getAttributes(attributes: string[], _scene: Scene, _mesh: AbstractMesh): void {
    attributes.push(
      'bladeSpecNormal',
      'bladeRootOverrideColor',
      'bladeRootColor',
      'bladeTipColor',
      'bladeBend',
      'bladeFoldWeight',
      'bladeRowIndex',
    );
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bladeInteractionTrail');
  }

  override getActiveTextures(activeTextures: BaseTexture[]): void {
    activeTextures.push(this.interactionTrail);
  }

  override hasTexture(texture: BaseTexture): boolean {
    return texture === this.interactionTrail;
  }

  override bindForSubMesh(
    _uniformBuffer: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    const effect = subMesh.effect;
    if (!effect) return;
    effect.setFloat('bladeDiffuseDirectionality', this.diffuseDirectionality);
    effect.setFloat('bladeDiffuseEnabled', this.diffuseEnabled);
    effect.setFloat('bladeSpecularEnabled', this.specularEnabled);
    effect.setFloat('bladeTranslucencyEnabled', this.translucencyEnabled);
    effect.setFloat('bladeTranslucencyStrength', this.translucencyStrength);
    effect.setFloat('bladeDarkSideAmbientBoost', this.darkSideAmbientBoost);
    effect.setFloat('bladeAmbientIntensity', this.ambientIntensity);
    effect.setFloat3(
      'bladeAmbientColor',
      this.ambientColor.r,
      this.ambientColor.g,
      this.ambientColor.b,
    );
    effect.setFloat3(
      'bladeSunLightDirection',
      this.sunLightDirection.x,
      this.sunLightDirection.y,
      this.sunLightDirection.z,
    );
    effect.setFloat('bladeGlintSpread', this.glintSpread);
    effect.setFloat3('bladeGlintColor', this.glintColor.r, this.glintColor.g, this.glintColor.b);
    effect.setFloat('bladeGlintTipBias', this.glintTipBias);
    effect.setFloat('bladeViewFacing', this.viewFacing);
    effect.setFloat('bladeWindSeed', this.windSeed);
    effect.setFloat2('bladeWindOffset', this.windOffsetX, this.windOffsetZ);
    effect.setFloat('bladeWindPatchSize', this.wind.noisePatchSize);
    effect.setFloat('bladeWindTiltRadians', (this.wind.tiltDegrees * Math.PI) / 180);
    effect.setFloat('bladeWindTiltInfluence', this.wind.tiltInfluence);
    effect.setFloat('bladeWindBendInfluence', this.wind.bendInfluence);
    effect.setFloat('bladeWindAzimuthRadians', (this.wind.azimuth * Math.PI) / 180);
    effect.setFloat('bladeWindDirectionBias', this.wind.directionBias);
    effect.setFloat('bladeWindBendExponent', this.wind.bendExponent);
    effect.setFloat2('bladeInteractionCenter', this.interactionCenterX, this.interactionCenterZ);
    effect.setFloat('bladeInteractionRadius', this.interaction.radius);
    effect.setFloat('bladeInteractionPushStrength', this.interaction.pushStrength);
    effect.setFloat('bladeInteractionSquashStrength', this.interaction.squashStrength);
    effect.setFloat('bladeInteractionMaxTiltRadians', (this.interaction.maxTiltDegrees * Math.PI) / 180);
    effect.setFloat('bladeInteractionGroundClearance', this.interaction.groundClearance);
    effect.setTexture('bladeInteractionTrail', this.interactionTrail);
    effect.setFloat('bladeInteractionWorldSize', 256);
    effect.setFloat('bladeStemMode', this.stemMode ? 1 : 0);
    effect.setFloat('bladeRootOcclusion', this.rootOcclusion);
    effect.setFloat('bladeAuthoredHeight', this.authoredHeight);
    effect.setFloat('bladeSmoothDeformation', this.smoothDeformation ? 1 : 0);
    effect.setFloat('bladeRootOverrideEnabled', this.rootOverrideEnabled);
    effect.setFloatArray('bladeSegmentLengths', this.segmentLengths);
    effect.setFloatArray('bladeSegmentAngleWeights', this.segmentAngleWeights);
    const camera = scene.activeCamera;
    if (camera) {
      const eye = camera.globalPosition;
      effect.setFloat3('bladeCameraPosition', eye.x, eye.y, eye.z);
    }
  }

  override getCustomCode(shaderType: string, shaderLanguage = ShaderLanguage.GLSL): Record<string, string> | null {
    if (shaderLanguage !== ShaderLanguage.GLSL) return null;
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: BLADE_VERTEX_DEFINITIONS,
        CUSTOM_VERTEX_UPDATE_POSITION: BLADE_VERTEX_UPDATE_POSITION,
        CUSTOM_VERTEX_UPDATE_NORMAL: BLADE_VERTEX_UPDATE_NORMAL,
        CUSTOM_VERTEX_UPDATE_WORLDPOS: BLADE_VERTEX_UPDATE_WORLDPOS,
        CUSTOM_VERTEX_MAIN_END: BLADE_VERTEX_MAIN_END,
      };
    }
    if (shaderType === 'fragment') {
      return {
        '!struct preLightingInfo': BLADE_FRAGMENT_DECLARATIONS,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS:
          'surfaceAlbedo = mix(surfaceAlbedo, vBladeRootOverrideColor, vBladeRootOverrideWeight);',
        // Double-sided diffuse: light both faces, with directionality mixing
        // the response between flat (0.5) and full |N.L| (1.0).
        '!result\\.NdotLUnclamped=dot\\(N,result\\.L\\);':
          'result.NdotLUnclamped=bladeDiffuseFacing(N,result.L);',
        '!result\\.NdotL=saturateEps\\(result\\.NdotLUnclamped\\);':
          'result.NdotL=saturateEps(result.NdotLUnclamped);',
        '!result\\.NdotL=dot\\(N,lightData\\.xyz\\)\\*0\\.5\\+0\\.5;':
          'result.NdotL=bladeDiffuseFacing(N,lightData.xyz);',
        // Specular: all GGX dot products use the same curved foliage normal.
        // This avoids highlights popping when N.H came from the authored
        // normal but Smith visibility and energy used the flattened diffuse
        // normal. Two-sided foliage uses absolute facing for both sides.
        '!float NdotH=saturateEps\\(dot\\(N,info\\.H\\)\\);':
          'float NdotH=saturateEps(dot(normalize(vBladeSpecW),info.H));',
        '!float smithVisibility=smithVisibility_GGXCorrelated\\(info\\.NdotL,info\\.NdotV,alphaG\\);':
          'float smithVisibility=smithVisibility_GGXCorrelated(bladeSpecNdotL(info.L),bladeSpecNdotV(),alphaG);',
        '!float roughness=max\\(info\\.roughness,geometricRoughnessFactor\\);':
          'float roughness=max(max(info.roughness,geometricRoughnessFactor),bladeGlintSpread);',
        '!return specTerm\\*info\\.attenuation\\*info\\.NdotL\\*lightColor;':
          'return specTerm*info.attenuation*bladeSpecNdotL(info.L)*lightColor*bladeGlintColor*vBladeGlintWeight*bladeSpecularEnabled;',
        CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef SPECULARTERM
finalSpecularScaled *= bladeSpecularEnabled;
#endif
#ifdef REFLECTION
finalRadianceScaled *= bladeSpecularEnabled;
finalIrradiance *= max(
  bladeDiffuseEnabled,
  bladeTranslucencyEnabled * min(bladeTranslucencyStrength, 1.0)
);
#endif
finalDiffuse *= max(
  bladeDiffuseEnabled,
  bladeTranslucencyEnabled * step(0.0001, bladeTranslucencyStrength)
);
float bladeSunFacing = max(
  dot(normalize(normalW), normalize(bladeSunLightDirection)),
  0.0
);
float bladeDarkSideWeight = 1.0 - bladeSunFacing;
finalAmbient +=
  surfaceAlbedo
  * bladeAmbientColor
  * bladeAmbientIntensity
  * bladeDarkSideAmbientBoost
  * bladeDarkSideWeight;
`,
      };
    }
    return null;
  }
}
