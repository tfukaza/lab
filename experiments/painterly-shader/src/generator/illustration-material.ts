import { Constants } from '@babylonjs/core/Engines/constants.js';
import { Effect } from '@babylonjs/core/Materials/effect.js';
// Side-effect imports registering the thin-instance shader chunks. Without
// them the blade vertex shader's #include<instancesDeclaration> misses the
// IncludesShadersStore and Babylon falls back to an HTTP fetch — which the
// dev server answers with index.html, poisoning every instanced shader.
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js';
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Vector2, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import type { BladeBendProfile } from './blade-geometry.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { CompiledMeadow } from './config.js';
import {
  MAX_SHRUB_LOBES,
  type ShrubClusterData,
} from './shrub-geometry.js';
import { terrainSunDirection } from './illustration-shading-math.js';

// ---------------------------------------------------------------------------
// Illustration materials: the "painted" look. Unlike the PBR path they bypass
// Babylon's light loop AND image processing (ACES/exposure), so authored
// colors reach the screen unmodified — the shadow side is dark because it is
// painted dark, not because less light arrives.
//
// Every border is jagged in WORLD/SURFACE space (threshold noise anchored to
// world XZ, alpha bites anchored to each card's UVs), never screen space, so
// the bite pattern stays pinned to the surface while the camera moves.
// ---------------------------------------------------------------------------

/**
 * Shared across all illustration materials via Effect.IncludesShadersStore so
 * clump, card, and future blade shading stay byte-identical — the color-match
 * tricks depend on every material evaluating the same functions.
 */
const BAND_INCLUDE = 'illustrationBandFunctions';
const EDGE_BREAK_INCLUDE = 'illustrationEdgeBreakFunctions';
const PROP_SHADOW_INCLUDE = 'illustrationPropShadowFunctions';
const BRUSH_FALLBACKS = new WeakMap<Scene, RawTexture>();
const WHITE_FALLBACKS = new WeakMap<Scene, RawTexture>();

/**
 * Shared vertex snippet: light-space position + depth metric for the PCF tap.
 * The strength branch is uniform across the draw, so a disabled prop shadow
 * skips the matrix multiply as well as the fragment shader's comparison taps.
 */
const PROP_SHADOW_VERTEX = `
  if (propShadowStrength > 0.0) {
    vPositionFromLight = propShadowLightMatrix * worldPos;
    vDepthMetric = (vPositionFromLight.z + propShadowDepthValues.x) / propShadowDepthValues.y;
  } else {
    vPositionFromLight = vec4(0.0, 0.0, 0.0, 1.0);
    vDepthMetric = -1.0;
  }
`;

/**
 * Every vertex of one collapsed card carries the same random and density
 * ratio. Clip rejected cards before the instance transform so they generate
 * neither raster work nor fragment invocations in visible and shadow passes.
 */
const SHRUB_DENSITY_REJECT_VERTEX = `
  if (shrubCardRandom > shrubDensityRatio) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
`;

/**
 * Two-level shrub wind, shared by all four shrub vertex shaders (visible
 * cards, leaves, core, and the shadow-depth pass — the depth copy keeps card
 * shadows attached through BOTH levels). The gust lattice is byte-identical
 * to ilWindHash/ilWindNoise so shrubs ride the same wind field as the grass.
 * LEVEL 1 leans everything above the instance root: displacement =
 * angle × height is the small-angle linearization of the blades' rigid root
 * rotation, and the gust is sampled at the POINT's world xz so wide blob
 * hedges ripple with traveling waves instead of rocking as one slab.
 * LEVEL 2 flutters each card anchor with hashed per-card phase, stiffness,
 * and frequency (the "every card is a tiny blade" layer; the core passes
 * cardRandom 0 and keeps its flutter amplitude at 0). Shading normals are
 * deliberately untouched — the WYSIWYG paint stays stable while the
 * geometry moves, matching the illustration blade precedent.
 */
const SHRUB_WIND_VERTEX_FUNCTIONS = `
uniform float shrubWindSeed;
uniform float shrubWindAzimuth;
uniform vec2 shrubWindOffset;
// x: tilt radians * layer influence (0 = bush lean off), y: patch size,
// z: direction bias, w: bend exponent — packed exactly like ilWindParams.
uniform vec4 shrubWindParams;
// x: flutter amplitude in world units (0 = per-card flutter off),
// y: sway jitter (per-card stiffness + frequency spread),
// z: per-instance influence randomness, w: reserved.
uniform vec4 shrubWindDetail;
// CPU-accumulated flutter PHASE (sum of dt * flutterSpeed * 2pi): live
// speed edits change the rate without ever popping the phase.
uniform float shrubWindTime;
vec3 shrubWindHash(vec2 lattice) {
  vec3 projections = vec3(
    dot(lattice, vec2(127.1, 311.7)),
    dot(lattice, vec2(269.5, 183.3)),
    dot(lattice, vec2(419.2, 371.9))
  );
  vec3 seedOffset = shrubWindSeed * vec3(0.1031, 0.11369, 0.13787);
  return fract(sin(projections + seedOffset) * 43758.5453);
}
vec3 shrubWindNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 local = fract(point);
  vec2 smoothLocal = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
  vec3 lower = mix(shrubWindHash(cell), shrubWindHash(cell + vec2(1.0, 0.0)), smoothLocal.x);
  vec3 upper = mix(shrubWindHash(cell + vec2(0.0, 1.0)), shrubWindHash(cell + vec2(1.0)), smoothLocal.x);
  return mix(lower, upper, smoothLocal.y);
}
vec3 shrubWindDisplace(vec3 point, vec3 root, float cardRandom) {
  if (shrubWindParams.x <= 0.0 && shrubWindDetail.x <= 0.0) return point;
  vec2 travel = vec2(cos(shrubWindAzimuth), sin(shrubWindAzimuth));
  vec3 gust = shrubWindNoise((point.xz - shrubWindOffset) / max(shrubWindParams.y, 0.0001));
  vec2 encoded = gust.rg * 2.0 - 1.0;
  float encodedLength = length(encoded);
  vec2 localDirection = encodedLength > 0.0001 ? encoded / encodedLength : travel;
  vec2 mixed = mix(localDirection, travel, shrubWindParams.z);
  float mixedLength = length(mixed);
  vec2 direction = mixedLength > 0.0001 ? mixed / mixedLength : travel;
  float magnitude = pow(gust.b, shrubWindParams.w);
  // Per-instance stiffness from a seeded hash of the ground root — zero new
  // attributes; randomness only attenuates (blade windInfluence semantics).
  float instanceRoll = shrubWindHash(root.xz * 16.37).x;
  float influence = 1.0 - shrubWindDetail.z * (1.0 - instanceRoll);
  point.xz += direction * (shrubWindParams.x * magnitude * influence * max(0.0, point.y - root.y));
  if (shrubWindDetail.x > 0.0) {
    float stiffness = mix(1.0, 0.25 + 0.75 * fract(cardRandom * 91.17 + 0.517), shrubWindDetail.y);
    float frequency = 1.0 + (fract(cardRandom * 47.53 + 0.293) - 0.5) * shrubWindDetail.y;
    float phase = cardRandom * 6.28318530718 + shrubWindTime * frequency;
    float amplitude = shrubWindDetail.x * magnitude * influence * stiffness;
    point.xz += direction * (cos(phase) * amplitude);
    point.y += sin(phase) * amplitude * 0.35;
  }
  return point;
}
`;

const SHRUB_WIND_UNIFORMS = [
  'shrubWindSeed',
  'shrubWindAzimuth',
  'shrubWindOffset',
  'shrubWindParams',
  'shrubWindDetail',
  'shrubWindTime',
] as const;

/**
 * Visible and shadow cards intentionally share one alpha-cutout body. Keeping
 * this byte-identical prevents fluffy silhouettes from drifting away from
 * their cast shadows as the mask controls evolve.
 */
const SHRUB_CARD_CUTOUT = `
  vec2 maskUv = fract(vUv * shrubMaskParams.x + vec2(vCardRandom * 7.31, vCardRandom * 3.17));
  float mask = texture2D(shrubMaskTexture, maskUv).r;
  float radial = 1.0 - smoothstep(0.12, 0.5, length(vUv - 0.5));
  float bite = illustrationEdgeBreak(vUv * 3.0 + vCardRandom * 5.0, edgeBrushTexture, edgeBreakParams);
  if (mask * radial + bite < shrubMaskParams.y) discard;
`;

const GROUND_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform mat4 propShadowLightMatrix;
uniform vec2 propShadowDepthValues;
uniform float propShadowStrength;
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
void main() {
  vec4 worldPos = world * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vUv = uv;
${PROP_SHADOW_VERTEX}
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

const GROUND_FRAGMENT_SHADER = `
precision highp float;
#include<${BAND_INCLUDE}>
#include<${EDGE_BREAK_INCLUDE}>
#include<${PROP_SHADOW_INCLUDE}>
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
uniform sampler2D groundTexture;
uniform sampler2D terrainNormalTexture;
uniform sampler2D edgeBrushTexture;
uniform sampler2D shadeRampTexture;
uniform sampler2D shadeNoiseTexture;
uniform highp sampler2DShadow propShadowSampler;
uniform vec2 propShadowMapSizeAndInverse;
uniform float propShadowStrength;
uniform vec3 sunDirection;
uniform vec3 bandParams;
uniform vec4 edgeBreakParams;
uniform float illustrationDebugFactor;
void main() {
  // The baked ground texture is stored in gamma space and this material skips
  // image processing, so the sampled paint is already display-ready.
  vec3 paint = texture2D(groundTexture, vUv).rgb;
  // Per-pixel normals come from the CPU bake, not the 2m vertex grid.
  vec3 tangentNormal = texture2D(terrainNormalTexture, vUv).rgb * 2.0 - 1.0;
  vec3 normal = normalize(vec3(tangentNormal.x, tangentNormal.z, tangentNormal.y));
  float jag = illustrationEdgeBreak(vWorldPos.xz, edgeBrushTexture, edgeBreakParams);
  float factor = illustrationShadeFactor(normal, sunDirection, bandParams.x + jag, bandParams.y, bandParams.z);
  // Prop cast shadows push the SAME factor toward the ramp's dark end — one
  // coherent shadow language, applied before the interior texture so cast
  // shadows pick it up too.
  float visibility = illustrationPropShadow(
    vPositionFromLight, vDepthMetric, propShadowSampler, propShadowMapSizeAndInverse,
    propShadowStrength);
  factor = min(factor, mix(1.0, visibility, propShadowStrength));
  // The authored shadow texture (0.5 neutral) breathes only inside the shade;
  // the (1 - factor) mask fades it out toward the lit side.
  float shadeNoise = texture2D(shadeNoiseTexture, vUv).r;
  factor = clamp(factor + (shadeNoise - 0.5) * (1.0 - factor), 0.0, 1.0);
  if (illustrationDebugFactor > 0.5) {
    gl_FragColor = vec4(vec3(factor), 1.0);
    return;
  }
  // The ramp holds tint multipliers: t=1 is white (lit paint unchanged).
  vec3 tint = texture2D(shadeRampTexture, vec2(factor, 0.5)).rgb;
  gl_FragColor = vec4(paint * tint, 1.0);
}
`;

const SHRUB_VERTEX_SHADER = `
precision highp float;
#include<${EDGE_BREAK_INCLUDE}>
attribute vec3 position;
attribute vec2 uv;
attribute vec2 shrubCorner;
attribute vec3 shrubSurfaceNormal;
attribute float shrubCardRandom;
attribute float shrubLobeIndex;
attribute float shrubDensityRatio;
// Per-INSTANCE patch data: xyz = world patch midpoint, w = 1/extent (<=0 off).
attribute vec4 shrubPatch;
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform float shrubSphereHeight;
uniform vec3 shrubCameraPosition;
uniform vec3 sunDirection;
// x: base shell offset, y: signed offset jitter; both in world units.
uniform vec2 shrubCardShape;
uniform vec3 bandParams;
// x: terminator band offset, y: 1 / jag scale (world), z: jag strength.
uniform vec3 shrubCardBand;
// x: rim glow strength, y: rim glow width.
uniform vec2 shrubRimParams;
// Cluster lobes: xyz = local center, w = lobe scale.
uniform vec4 shrubLobes[${MAX_SHRUB_LOBES}];
uniform float shrubLobeCount;
// xyz: cluster midpoint (local), w: 1 / cluster extent.
uniform vec4 shrubClusterMid;
uniform float shrubClusterShade;
uniform float shrubPatchShade;
uniform mat4 propShadowLightMatrix;
uniform vec2 propShadowDepthValues;
uniform float propShadowStrength;
varying vec2 vUv;
varying float vCardRandom;
varying float vCardShade;
varying float vCardGlow;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
${SHRUB_WIND_VERTEX_FUNCTIONS}
void main() {
${SHRUB_DENSITY_REJECT_VERTEX}
  #include<instancesVertex>
  // Dab quads arrive collapsed at their shell anchor; expand along the
  // camera's axes so every dab faces the viewer (fuzzy paint from any angle).
  vec4 anchor = finalWorld * vec4(position, 1.0);
  vec3 c0 = vec3(finalWorld[0][0], finalWorld[0][1], finalWorld[0][2]);
  vec3 c1 = vec3(finalWorld[1][0], finalWorld[1][1], finalWorld[1][2]);
  vec3 c2 = vec3(finalWorld[2][0], finalWorld[2][1], finalWorld[2][2]);
  float instanceScale = max(length(c0), 0.0001);
  float invScale2 = 1.0 / (instanceScale * instanceScale);
  vec3 root = vec3(finalWorld[3][0], finalWorld[3][1], finalWorld[3][2]);
  // Surface normals are authored with the generic source mesh. Thin
  // instances are restricted to uniform scale + yaw, so mat3(finalWorld)
  // gives the correct world direction after normalization.
  vec3 surfaceNormalLocal = normalize(shrubSurfaceNormal + vec3(0.0, 0.0001, 0.0));
  vec3 surfaceNormalWorld = normalize(
    c0 * surfaceNormalLocal.x + c1 * surfaceNormalLocal.y + c2 * surfaceNormalLocal.z);
  // The shell offset is WORLD-CONSTANT. Applying it after the anchor
  // transform prevents instance scale from changing the brush depth.
  float offsetRandom = fract(shrubCardRandom * 53.73 + 0.173) * 2.0 - 1.0;
  anchor.xyz += surfaceNormalWorld
    * (shrubCardShape.x + offsetRandom * shrubCardShape.y);
  anchor.xyz = shrubWindDisplace(anchor.xyz, root, shrubCardRandom);
  vec3 forward = normalize(anchor.xyz - shrubCameraPosition);
  vec3 axis = abs(forward.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(axis, forward));
  vec3 up = cross(forward, right);
  // Dab size is WORLD-CONSTANT: instance scale sizes the clump volume (the
  // anchors), never the brush strokes — mixed-scale canopies stay coherent.
  vec4 worldPos = vec4(
    anchor.xyz + right * shrubCorner.x + up * shrubCorner.y,
    1.0
  );
  vec3 sunLocal = normalize(vec3(
    dot(c0, sunDirection),
    dot(c1, sunDirection),
    dot(c2, sunDirection)
  ));
  // Patch-shared lighting: the patch midpoint rides into local space; its
  // inverse extent is rescaled so local-space distances stay world-true.
  vec3 patchOffset = shrubPatch.xyz - root;
  vec4 patchMid = vec4(
    vec3(dot(c0, patchOffset), dot(c1, patchOffset), dot(c2, patchOffset)) * invScale2,
    shrubPatch.w * instanceScale
  );
  // Template-local anchor relative to the volume center + per-shrub root:
  // the terminator jag anchors to these, so it sticks to the volume surface
  // instead of swimming with the rotating quad.
  vec3 localAnchor = position - vec3(0.0, shrubSphereHeight, 0.0);
  vec4 lobeData = shrubLobes[int(shrubLobeIndex + 0.5)];
  float sunDepth = shrubLobeCount < 1.5
    ? 0.0
    : clamp(
        0.5 - dot(lobeData.xyz - shrubClusterMid.xyz, sunLocal) * shrubClusterMid.w * 0.5,
        0.0,
        1.0
      );
  vec3 lobeCenterLocal = lobeData.xyz + vec3(0.0, shrubSphereHeight, 0.0);
  float patchDepth = patchMid.w <= 0.0
    ? 0.0
    : clamp(
        0.5 - dot(lobeCenterLocal - patchMid.xyz, sunLocal) * patchMid.w * 0.5,
        0.0,
        1.0
      );
  // Every value above is constant across the four vertices of a card. Do the
  // expensive two-projection fBM and volume composition four times per card,
  // rather than once for every covered fragment.
  float jag =
    (ilFbm(localAnchor.xy * shrubCardBand.y + root.xz)
      + ilFbm(localAnchor.zy * shrubCardBand.y + root.zx)
      - 1.0)
    * shrubCardBand.z;
  vCardShade =
    (dot(surfaceNormalWorld, normalize(sunDirection))
      - (bandParams.x + shrubCardBand.x)
      - jag)
      * 0.5
      + 0.5
      - sunDepth * shrubClusterShade
      - patchDepth * shrubPatchShade;
  vec3 viewDir = normalize(shrubCameraPosition - anchor.xyz);
  float rim = 1.0 - abs(dot(surfaceNormalWorld, viewDir));
  vCardGlow =
    smoothstep(1.0 - shrubRimParams.y, 1.0, rim)
      * shrubRimParams.x
      * mix(1.0, 1.0 - sunDepth, shrubClusterShade)
      * mix(1.0, 1.0 - patchDepth, shrubPatchShade);
  vUv = uv;
  vCardRandom = shrubCardRandom;
${PROP_SHADOW_VERTEX}
  gl_Position = viewProjection * worldPos;
}
`;

const SHRUB_FRAGMENT_SHADER = `
precision highp float;
#include<${BAND_INCLUDE}>
#include<${EDGE_BREAK_INCLUDE}>
#include<${PROP_SHADOW_INCLUDE}>
varying vec2 vUv;
varying float vCardRandom;
varying float vCardShade;
varying float vCardGlow;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
uniform sampler2D edgeBrushTexture;
uniform sampler2D shrubMaskTexture;
uniform vec3 bandParams;
uniform vec4 edgeBreakParams;
// x: mask tiling, y: erosion cutoff.
uniform vec2 shrubMaskParams;
uniform float shrubBandCount;
uniform sampler2D shrubGradientTexture;
uniform sampler2D shrubTintTexture;
uniform highp sampler2DShadow propShadowSampler;
uniform vec2 propShadowMapSizeAndInverse;
uniform float propShadowStrength;
// rgb: tint target, a: strength at tint-field white.
uniform vec4 shrubTint;
void main() {
  // Fluffy cutout: the wired card texture (1.0 neutral) times a radial
  // falloff from the dab center, bitten by the shared edge-break brush.
  // Each dab offsets the mask by its own random so no two repeat.
${SHRUB_CARD_CUTOUT}
  float t = vCardShade;
  float visibility = illustrationPropShadow(
    vPositionFromLight, vDepthMetric, propShadowSampler, propShadowMapSizeAndInverse,
    propShadowStrength);
  t = min(t, mix(1.0, visibility, propShadowStrength));
  float lutT = illustrationBandLevel(t, shrubBandCount, bandParams.y);
  vec3 color = texture2D(shrubGradientTexture, illustrationBandLutUv(lutT)).rgb;
  // Noise-driven tint variation: multiplicative toward the tint color, so the
  // painted shading structure survives underneath. Each card samples the tint
  // field at its own random offset for per-card variety.
  float tintValue = texture2D(
    shrubTintTexture,
    fract(vUv * shrubMaskParams.x + vec2(vCardRandom * 3.9, vCardRandom * 8.3))
  ).r;
  color *= mix(vec3(1.0), shrubTint.rgb, tintValue * shrubTint.a);
  // The surface/view rim term is constant per card and arrives from the
  // vertex stage; only the final LUT mix remains per fragment.
  vec3 rimColor = texture2D(shrubGradientTexture, illustrationBandLutUv(1.0)).rgb;
  color = mix(color, rimColor, vCardGlow);
  gl_FragColor = vec4(color, 1.0);
}
`;

// Highlight leaves: camera-facing leaf-shaped quads on a shell just outside
// the dabs. Anchored world positions never move; VISIBILITY is deliberately
// view-dependent (user's call): a leaf only survives where its shell anchor
// is near the current silhouette AND faces the sun, slivering in and out via
// mask erosion as the camera orbits. Painted a flat bright highlight color.
const SHRUB_LEAF_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 shrubCorner;
attribute vec3 shrubSurfaceNormal;
attribute float shrubCardRandom;
attribute float shrubLobeIndex;
attribute float shrubDensityRatio;
// Per-INSTANCE patch data: xyz = world patch midpoint, w = 1/extent (<=0 off).
attribute vec4 shrubPatch;
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform float shrubSphereHeight;
uniform vec3 shrubCameraPosition;
uniform vec3 sunDirection;
uniform float shrubPatchShade;
// x: sun-facing threshold (concentrated cap), y: contour arc half-angle (rad).
uniform vec2 shrubLeafGate;
// x: base outward offset, y: signed offset jitter, z: camera-ward pull
// (world units); w: maximum billboard-facing jitter angle (radians).
uniform vec4 shrubLeafShape;
// Cluster lobes: xyz = local center, w = lobe scale.
uniform vec4 shrubLobes[${MAX_SHRUB_LOBES}];
uniform float shrubLobeCount;
// xyz: cluster midpoint (local), w: 1 / cluster extent.
uniform vec4 shrubClusterMid;
uniform mat4 propShadowLightMatrix;
uniform vec2 propShadowDepthValues;
uniform float propShadowStrength;
varying vec2 vUv;
varying float vLeafRandom;
varying float vLeafVisibility;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
${SHRUB_WIND_VERTEX_FUNCTIONS}
void main() {
${SHRUB_DENSITY_REJECT_VERTEX}
  #include<instancesVertex>
  vec3 c0 = vec3(finalWorld[0][0], finalWorld[0][1], finalWorld[0][2]);
  vec3 c1 = vec3(finalWorld[1][0], finalWorld[1][1], finalWorld[1][2]);
  vec3 c2 = vec3(finalWorld[2][0], finalWorld[2][1], finalWorld[2][2]);
  float instanceScale = max(length(c0), 0.0001);
  float invScale2 = 1.0 / (instanceScale * instanceScale);
  vec3 root = vec3(finalWorld[3][0], finalWorld[3][1], finalWorld[3][2]);
  // The leaf's outward direction comes directly from the sampled source
  // surface. Transform it through the uniform-scale/yaw thin instance.
  vec3 anchorLocal = position;
  vec4 lobeData = shrubLobes[int(shrubLobeIndex + 0.5)];
  vec3 surfaceNormalLocal = normalize(shrubSurfaceNormal + vec3(0.0, 0.0001, 0.0));
  vec3 anchorDir = normalize(
    c0 * surfaceNormalLocal.x + c1 * surfaceNormalLocal.y + c2 * surfaceNormalLocal.z);
  vec4 anchor = finalWorld * vec4(anchorLocal, 1.0);
  float offsetRandom = fract(shrubCardRandom * 53.73 + 0.173) * 2.0 - 1.0;
  anchor.xyz += anchorDir * (shrubLeafShape.x + offsetRandom * shrubLeafShape.y);
  anchor.xyz = shrubWindDisplace(anchor.xyz, root, shrubCardRandom);
  vec3 sunWorld = normalize(sunDirection);
  vec3 viewWorld = normalize(shrubCameraPosition - anchor.xyz + vec3(0.0, 0.0001, 0.0));
  vec3 sunLocal = normalize(vec3(dot(c0, sunDirection), dot(c1, sunDirection), dot(c2, sunDirection)));
  // Cluster sun depth: rear lobes shed their highlight leaves. The PATCH
  // depth folds in the same way (when patch shading is on), so the far side
  // of a whole canopy sheds its accents too.
  float clusterDepth = shrubLobeCount < 1.5
    ? 0.0
    : clamp(0.5 - dot(lobeData.xyz - shrubClusterMid.xyz, sunLocal) * shrubClusterMid.w * 0.5, 0.0, 1.0);
  vec3 patchOffset = shrubPatch.xyz - root;
  vec3 patchMidLocal = vec3(dot(c0, patchOffset), dot(c1, patchOffset), dot(c2, patchOffset)) * invScale2;
  vec3 lobeCenterLocal = lobeData.xyz + vec3(0.0, shrubSphereHeight, 0.0);
  float patchDepth = (shrubPatch.w <= 0.0 || shrubPatchShade <= 0.001)
    ? 0.0
    : clamp(
        0.5 - dot(lobeCenterLocal - patchMidLocal, sunLocal) * shrubPatch.w * instanceScale * 0.5,
        0.0, 1.0);
  float sunDepth = max(clusterDepth, patchDepth);
  // Hybrid sun-cap + contour-arc gate. These inputs are identical at all four
  // vertices of a collapsed leaf, so calculate the expensive acos once per
  // vertex rather than once per covered fragment.
  float sunFace = dot(anchorDir, sunWorld);
  float sunGate = smoothstep(shrubLeafGate.x - 0.12, shrubLeafGate.x + 0.12, sunFace);
  float facing = dot(anchorDir, viewWorld);
  float rimBand = 1.0 - smoothstep(0.15, 0.4, abs(facing));
  vec3 anchorPerp = anchorDir - viewWorld * facing;
  vec3 sunPerp = sunWorld - viewWorld * dot(sunWorld, viewWorld);
  float clockCos = dot(
    normalize(anchorPerp + vec3(0.0001)),
    normalize(sunPerp + vec3(0.0001))
  );
  float clockAngle = acos(clamp(clockCos, -1.0, 1.0));
  float ringGate = rimBand
    * (1.0 - smoothstep(shrubLeafGate.y - 0.12, shrubLeafGate.y + 0.12, clockAngle))
    * step(0.01, shrubLeafGate.y);
  float vis = max(sunGate, ringGate);
  vis *= smoothstep(-0.2, 0.05, facing);
  vis *= 1.0 - smoothstep(0.35, 0.75, sunDepth);
  vis *= 0.7 + 0.6 * fract(shrubCardRandom * 13.73);
  // The leaf mask can only reduce visibility, so a leaf below the fragment
  // cutoff here is guaranteed to remain invisible and can skip rasterization.
  if (vis < 0.05) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // Camera-facing expansion with configurable angular jitter, then a pull
  // toward the camera so the dab fringe never depth-swallows the leaf.
  vec3 forward = normalize(anchor.xyz - shrubCameraPosition);
  vec3 axis = abs(forward.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(axis, forward));
  vec3 up = cross(forward, right);
  // True angular jitter (rather than an arbitrary direction-vector blend):
  // a seeded cone angle whose magnitude never exceeds the authored value.
  float jitterAngle = (fract(shrubCardRandom * 37.91 + 0.431) * 2.0 - 1.0) * shrubLeafShape.w;
  float jitterAzimuth = fract(shrubCardRandom * 61.17 + 0.719) * 6.28318530718;
  vec3 jitterAxis = right * cos(jitterAzimuth) + up * sin(jitterAzimuth);
  forward = normalize(forward * cos(jitterAngle) + jitterAxis * sin(jitterAngle));
  right = normalize(cross(axis, forward));
  up = cross(forward, right);
  // Leaf size and camera pull are WORLD-CONSTANT (like the dabs): instance
  // scale positions the leaf via its anchor, never resizes the accent.
  vec4 worldPos = vec4(
    anchor.xyz
      + right * shrubCorner.x + up * shrubCorner.y
      - forward * shrubLeafShape.z,
    1.0
  );
  vUv = uv;
  vLeafRandom = shrubCardRandom;
  vLeafVisibility = vis;
${PROP_SHADOW_VERTEX}
  gl_Position = viewProjection * worldPos;
}
`;

const SHRUB_LEAF_FRAGMENT_SHADER = `
precision highp float;
#include<${PROP_SHADOW_INCLUDE}>
varying vec2 vUv;
varying float vLeafRandom;
varying float vLeafVisibility;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
uniform vec3 shrubLeafColor;
uniform sampler2D shrubLeafMaskTexture;
uniform highp sampler2DShadow propShadowSampler;
uniform vec2 propShadowMapSizeAndInverse;
uniform float propShadowStrength;
void main() {
  float vis = vLeafVisibility;
  // Independent leaf alpha field. Constant white is exactly neutral; noise
  // and authored masks can erode individual accents without affecting cards.
  float leafMask = texture2D(
    shrubLeafMaskTexture,
    fract(vUv + vec2(vLeafRandom * 7.31, vLeafRandom * 3.17))
  ).r;
  vis *= leafMask;
  if (vis < 0.05) discard;
  // Procedural leaf silhouette: a pointed oval whose width scales with the
  // gate visibility, so leaves sliver in/out instead of popping.
  float widthProfile = 0.34 * pow(max(sin(3.14159265 * vUv.y), 0.0), 0.65);
  if (abs(vUv.x - 0.5) > widthProfile * min(vis, 1.0)) discard;
  vec3 color = shrubLeafColor * (0.92 + 0.16 * fract(vLeafRandom * 7.19));
  float visibility = illustrationPropShadow(
    vPositionFromLight, vDepthMetric, propShadowSampler, propShadowMapSizeAndInverse,
    propShadowStrength);
  float shadowVisibility = mix(1.0, visibility, propShadowStrength);
  color *= mix(0.42, 1.0, shadowVisibility);
  gl_FragColor = vec4(color, 1.0);
}
`;

// Shadow-map depth variant: the same instanced transform + fluffy cutout with
// NOTHING view- or shading-dependent (no edge-on dissolve — shadows must not
// pop as the viewer orbits). A standalone ShadowDepthWrapper appends the depth
// write after main's closing brace, so main must stay the last function.
const SHRUB_DEPTH_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 shrubCorner;
attribute vec3 shrubSurfaceNormal;
attribute float shrubCardRandom;
attribute float shrubDensityRatio;
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform vec3 shrubLightDirection;
// x: base shell offset, y: signed offset jitter; both in world units and
// identical to the visible card pass.
uniform vec2 shrubCardShape;
varying vec2 vUv;
varying float vCardRandom;
${SHRUB_WIND_VERTEX_FUNCTIONS}
void main() {
${SHRUB_DENSITY_REJECT_VERTEX}
  #include<instancesVertex>
  // Expand dabs along the LIGHT's axes in the shadow pass (viewProjection is
  // the light's here), so the cast silhouette is independent of the viewer
  // camera — no shadow boil while orbiting.
  vec4 anchor = finalWorld * vec4(position, 1.0);
  vec3 c0 = vec3(finalWorld[0][0], finalWorld[0][1], finalWorld[0][2]);
  vec3 c1 = vec3(finalWorld[1][0], finalWorld[1][1], finalWorld[1][2]);
  vec3 c2 = vec3(finalWorld[2][0], finalWorld[2][1], finalWorld[2][2]);
  vec3 root = vec3(finalWorld[3][0], finalWorld[3][1], finalWorld[3][2]);
  vec3 surfaceNormalLocal = normalize(shrubSurfaceNormal + vec3(0.0, 0.0001, 0.0));
  vec3 surfaceNormalWorld = normalize(
    c0 * surfaceNormalLocal.x + c1 * surfaceNormalLocal.y + c2 * surfaceNormalLocal.z);
  float offsetRandom = fract(shrubCardRandom * 53.73 + 0.173) * 2.0 - 1.0;
  anchor.xyz += surfaceNormalWorld
    * (shrubCardShape.x + offsetRandom * shrubCardShape.y);
  anchor.xyz = shrubWindDisplace(anchor.xyz, root, shrubCardRandom);
  vec3 forward = normalize(-shrubLightDirection);
  vec3 axis = abs(forward.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(axis, forward));
  vec3 up = cross(forward, right);
  // World-constant dab size, matching the visible pass.
  vec3 worldPos = anchor.xyz + right * shrubCorner.x + up * shrubCorner.y;
  vUv = uv;
  vCardRandom = shrubCardRandom;
  gl_Position = viewProjection * vec4(worldPos, 1.0);
}
`;

const SHRUB_DEPTH_FRAGMENT_SHADER = `
precision highp float;
#include<${EDGE_BREAK_INCLUDE}>
varying vec2 vUv;
varying float vCardRandom;
uniform sampler2D edgeBrushTexture;
uniform sampler2D shrubMaskTexture;
uniform vec2 shrubMaskParams;
uniform vec4 edgeBreakParams;
void main() {
${SHRUB_CARD_CUTOUT}
  gl_FragColor = vec4(1.0);
}
`;

const BLADE_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec2 bladeBend;
attribute float bladeRowIndex;
attribute vec3 bladeTipColor;
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform mat4 propShadowLightMatrix;
uniform vec2 propShadowDepthValues;
uniform float propShadowStrength;
uniform float bladeAuthoredHeight;
uniform float bladeSegmentLengths[12];
uniform float bladeSegmentAngleWeights[12];
uniform float ilWindSeed;
uniform float ilWindAzimuth;
uniform vec2 ilWindOffset;
// x: tilt radians * layer influence, y: patch size, z: direction bias, w: bend exponent.
uniform vec4 ilWindParams;
varying vec3 vRootWorld;
varying float vHeightRatio;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
varying vec3 vBladeTipColor;

// Same wind field as the PBR blade plugin (bladeWindHash/bladeWindRgbNoise),
// so mixed illustration/PBR layers sway to one coherent gust pattern.
vec3 ilWindHash(vec2 lattice) {
  vec3 projections = vec3(
    dot(lattice, vec2(127.1, 311.7)),
    dot(lattice, vec2(269.5, 183.3)),
    dot(lattice, vec2(419.2, 371.9))
  );
  vec3 seedOffset = ilWindSeed * vec3(0.1031, 0.11369, 0.13787);
  return fract(sin(projections + seedOffset) * 43758.5453);
}
vec3 ilWindNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 local = fract(point);
  vec2 smoothLocal = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
  vec3 lower = mix(ilWindHash(cell), ilWindHash(cell + vec2(1.0, 0.0)), smoothLocal.x);
  vec3 upper = mix(ilWindHash(cell + vec2(0.0, 1.0)), ilWindHash(cell + vec2(1.0)), smoothLocal.x);
  return mix(lower, upper, smoothLocal.y);
}
vec3 ilRotateAroundAxis(vec3 value, vec3 axis, float angle) {
  float cosine = cos(angle);
  float sine = sin(angle);
  return value * cosine + cross(axis, value) * sine + axis * dot(axis, value) * (1.0 - cosine);
}

void main() {
  #include<instancesVertex>
  // Static bend/droop: rebuild the centerline from the authored segment
  // profile exactly like the PBR blade plugin, so tip angle and droop read
  // identically in both pipelines. Zeroed profile (not yet pushed) keeps the
  // authored straight geometry.
  vec3 positionUpdated = position;
  if (bladeSegmentLengths[0] > 0.0) {
    vec2 bentCenter = vec2(0.0);
    for (int bladeSegment = 0; bladeSegment < 12; bladeSegment++) {
      float segmentActive = step(float(bladeSegment) + 0.5, bladeRowIndex);
      float segmentAngle = bladeBend.x * bladeSegmentAngleWeights[bladeSegment];
      bentCenter += vec2(cos(segmentAngle), sin(segmentAngle)) * (bladeSegmentLengths[bladeSegment] * segmentActive);
    }
    positionUpdated.y = bentCenter.x;
    positionUpdated.z = bentCenter.y;
  }
  vec4 worldPos = finalWorld * vec4(positionUpdated, 1.0);
  // The instance translation IS the blade root; the whole blade colors itself
  // from the ground at that one point so the root seam is invisible.
  vRootWorld = vec3(finalWorld[3][0], finalWorld[3][1], finalWorld[3][2]);
  vHeightRatio = clamp(position.y / max(bladeAuthoredHeight, 0.001), 0.0, 1.0);
  // Per-instance authored tip color (the material node's Tip color port,
  // ramp/random driven), evaluated per blade at build time. Stored linear
  // for the PBR pipeline; gamma-encoded in the fragment for WYSIWYG paint.
  vBladeTipColor = bladeTipColor;
  // Wind sway: a rigid lean of the whole non-root blade around its root
  // (the PBR plugin's tilt term; the progressive curl is not ported yet).
  if (ilWindParams.x > 0.0 && position.y > 0.0001) {
    vec2 travel = vec2(cos(ilWindAzimuth), sin(ilWindAzimuth));
    vec2 point = (vRootWorld.xz - ilWindOffset) / max(ilWindParams.y, 0.0001);
    vec3 gust = ilWindNoise(point);
    vec2 encoded = gust.rg * 2.0 - 1.0;
    float encodedLength = length(encoded);
    vec2 localDirection = encodedLength > 0.0001 ? encoded / encodedLength : travel;
    vec2 mixed = mix(localDirection, travel, ilWindParams.z);
    float mixedLength = length(mixed);
    vec2 direction = mixedLength > 0.0001 ? mixed / mixedLength : travel;
    float magnitude = pow(gust.b, ilWindParams.w);
    float angle = ilWindParams.x * magnitude * bladeBend.y;
    vec3 axis = normalize(vec3(direction.y, 0.0, -direction.x));
    worldPos.xyz = vRootWorld + ilRotateAroundAxis(worldPos.xyz - vRootWorld, axis, angle);
  }
${PROP_SHADOW_VERTEX}
  gl_Position = viewProjection * worldPos;
}
`;

const BLADE_FRAGMENT_SHADER = `
precision highp float;
#include<${BAND_INCLUDE}>
#include<${EDGE_BREAK_INCLUDE}>
#include<${PROP_SHADOW_INCLUDE}>
varying vec3 vRootWorld;
varying float vHeightRatio;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
varying vec3 vBladeTipColor;
uniform sampler2D groundTexture;
uniform sampler2D terrainNormalTexture;
uniform sampler2D edgeBrushTexture;
uniform sampler2D shadeRampTexture;
uniform sampler2D shadeNoiseTexture;
uniform highp sampler2DShadow propShadowSampler;
uniform vec2 propShadowMapSizeAndInverse;
uniform float propShadowStrength;
uniform vec3 sunDirection;
uniform vec3 bandParams;
uniform vec4 edgeBreakParams;
uniform float bladeWorldSize;
uniform float bladeTipLift;
uniform vec3 bladeHighlightParams;
void main() {
  vec2 uv = vRootWorld.xz / bladeWorldSize + 0.5;
  vec3 paint = texture2D(groundTexture, uv).rgb;
  // Shade with the GROUND's normal at the root, not the blade's own — the
  // blade must be the exact color of the terrain pixel beneath it, so the
  // only visible contrast is where the blade crosses a band boundary.
  vec3 tangentGroundNormal = texture2D(terrainNormalTexture, uv).rgb * 2.0 - 1.0;
  vec3 groundNormal = normalize(
    vec3(tangentGroundNormal.x, tangentGroundNormal.z, tangentGroundNormal.y)
  );
  float jag = illustrationEdgeBreak(vRootWorld.xz, edgeBrushTexture, edgeBreakParams);
  float factor = illustrationShadeFactor(groundNormal, sunDirection, bandParams.x + jag, bandParams.y, bandParams.z);
  float visibility = illustrationPropShadow(
    vPositionFromLight, vDepthMetric, propShadowSampler, propShadowMapSizeAndInverse,
    propShadowStrength);
  factor = min(factor, mix(1.0, visibility, propShadowStrength));
  float shadeNoise = texture2D(shadeNoiseTexture, uv).r;
  factor = clamp(factor + (shadeNoise - 0.5) * (1.0 - factor), 0.0, 1.0);
  vec3 tint = texture2D(shadeRampTexture, vec2(factor, 0.5)).rgb;
  vec3 color = paint * tint;
  color *= mix(1.0, bladeTipLift, vHeightRatio);
  // Fake-alpha highlight: the tip color fades in up the blade while the lower
  // blade stays painted as the ground beneath it, so roots melt away without
  // alpha blending. Scaled by the final shade factor: lit side only. The tip
  // color is the per-instance authored Tip color (port-driven ramps included),
  // gamma-encoded from its linear buffer form for WYSIWYG paint.
  vec3 highlightColor = pow(max(vBladeTipColor, vec3(0.0)), vec3(1.0 / 2.2));
  float highlightFade = smoothstep(bladeHighlightParams.y, bladeHighlightParams.z, vHeightRatio);
  color = mix(color, highlightColor, highlightFade * bladeHighlightParams.x * factor);
  gl_FragColor = vec4(color, 1.0);
}
`;

const SHRUB_CORE_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute float shrubLobeIndex;
// Per-INSTANCE patch data: xyz = world patch midpoint, w = 1/extent (<=0 off).
attribute vec4 shrubPatch;
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform vec3 shrubCameraPosition;
uniform vec3 sunDirection;
uniform mat4 propShadowLightMatrix;
uniform vec2 propShadowDepthValues;
uniform float propShadowStrength;
varying vec3 vLocalPos;
varying vec3 vSunLocal;
varying vec3 vSurfaceNormalWorld;
varying vec3 vViewWorld;
varying vec4 vPatchMid;
varying float vLobeIndex;
varying vec3 vShrubRoot;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
${SHRUB_WIND_VERTEX_FUNCTIONS}
void main() {
  #include<instancesVertex>
  vec4 worldPos = finalWorld * vec4(position, 1.0);
  vec3 c0 = vec3(finalWorld[0][0], finalWorld[0][1], finalWorld[0][2]);
  vec3 c1 = vec3(finalWorld[1][0], finalWorld[1][1], finalWorld[1][2]);
  vec3 c2 = vec3(finalWorld[2][0], finalWorld[2][1], finalWorld[2][2]);
  float instanceScale = max(length(c0), 0.0001);
  float invScale2 = 1.0 / (instanceScale * instanceScale);
  vec3 root = vec3(finalWorld[3][0], finalWorld[3][1], finalWorld[3][2]);
  // Bush-level lean only (cardRandom 0 + zero flutter amplitude): the solid
  // filler shears smoothly per vertex and follows the card cloud. The far
  // proxy shares this shader, so distant blobs inherit the same lean.
  worldPos.xyz = shrubWindDisplace(worldPos.xyz, root, 0.0);
  // The core uses its actual smooth mesh normals. The thin instances use
  // uniform scale + yaw, so the upper-left matrix transforms directions
  // correctly after normalization.
  vec3 localNormal = normalize(normal + vec3(0.0, 0.0001, 0.0));
  vSurfaceNormalWorld = normalize(c0 * localNormal.x + c1 * localNormal.y + c2 * localNormal.z);
  vViewWorld = normalize(shrubCameraPosition - worldPos.xyz);
  vLocalPos = position;
  vSunLocal = normalize(vec3(dot(c0, sunDirection), dot(c1, sunDirection), dot(c2, sunDirection)));
  vec3 patchOffset = shrubPatch.xyz - root;
  vPatchMid = vec4(
    vec3(dot(c0, patchOffset), dot(c1, patchOffset), dot(c2, patchOffset)) * invScale2,
    shrubPatch.w * instanceScale
  );
  vShrubRoot = root;
  vLobeIndex = shrubLobeIndex;
${PROP_SHADOW_VERTEX}
  gl_Position = viewProjection * worldPos;
}
`;

const SHRUB_CORE_FRAGMENT_SHADER = `
precision highp float;
#include<${BAND_INCLUDE}>
#include<${EDGE_BREAK_INCLUDE}>
#include<${PROP_SHADOW_INCLUDE}>
varying vec3 vLocalPos;
varying vec3 vSunLocal;
varying vec3 vSurfaceNormalWorld;
varying vec3 vViewWorld;
varying vec4 vPatchMid;
varying float vLobeIndex;
varying vec3 vShrubRoot;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
uniform sampler2D shadeNoiseTexture;
uniform sampler2D shrubGradientTexture;
uniform float shrubBandCount;
uniform float shrubSphereHeight;
uniform vec3 sunDirection;
uniform vec3 bandParams;
// x: 1 / jag scale, y: jag strength, z: terminator band offset.
uniform vec3 shrubCoreJag;
// x: rim glow strength, y: rim glow width.
uniform vec2 shrubRimParams;
// Cluster lobes: xyz = local center, w = lobe scale.
uniform vec4 shrubLobes[${MAX_SHRUB_LOBES}];
uniform float shrubLobeCount;
// xyz: cluster midpoint (local), w: 1 / cluster extent.
uniform vec4 shrubClusterMid;
uniform float shrubClusterShade;
uniform float shrubPatchShade;
uniform float shrubWorldSize;
uniform highp sampler2DShadow propShadowSampler;
uniform vec2 propShadowMapSizeAndInverse;
uniform float propShadowStrength;
void main() {
  // The smooth normal is supplied by the resolved source mesh, so arbitrary
  // imported shapes and procedural capsules follow the same lighting path.
  // Lobe metadata remains responsible only for cluster-depth composition.
  int lobe = int(vLobeIndex + 0.5);
  vec4 lobeData = shrubLobes[lobe];
  vec3 normal = normalize(vSurfaceNormalWorld);
  float sunDepth = shrubLobeCount < 1.5
    ? 0.0
    : clamp(0.5 - dot(lobeData.xyz - shrubClusterMid.xyz, vSunLocal) * shrubClusterMid.w * 0.5, 0.0, 1.0);
  // Patch-shared lighting: same rule as the dab shell.
  vec3 lobeCenterLocal = lobeData.xyz + vec3(0.0, shrubSphereHeight, 0.0);
  float patchDepth = vPatchMid.w <= 0.0
    ? 0.0
    : clamp(0.5 - dot(lobeCenterLocal - vPatchMid.xyz, vSunLocal) * vPatchMid.w * 0.5, 0.0, 1.0);
  // The terminator jag is anchored to the volume's LOCAL surface (it sticks
  // to the core under camera motion) and offset per shrub by its root, so no
  // two cores repeat. Two planar fBM samples approximate a 3D fractal field.
  float jag =
    (ilFbm(vLocalPos.xy * shrubCoreJag.x + vShrubRoot.xz)
      + ilFbm(vLocalPos.zy * shrubCoreJag.x + vShrubRoot.zx)
      - 1.0)
    * shrubCoreJag.y;
  // The same banded gradient as the cards, so the core reads as part of one
  // painted volume; the shade-noise field still perturbs the dark side.
  float t = (dot(normal, normalize(sunDirection)) - (bandParams.x + shrubCoreJag.z) - jag) * 0.5 + 0.5
    - sunDepth * shrubClusterShade
    - patchDepth * shrubPatchShade;
  float visibility = illustrationPropShadow(
    vPositionFromLight, vDepthMetric, propShadowSampler, propShadowMapSizeAndInverse,
    propShadowStrength);
  t = min(t, mix(1.0, visibility, propShadowStrength));
  float shadeNoise = texture2D(shadeNoiseTexture, vShrubRoot.xz / shrubWorldSize + 0.5).r;
  t += (shadeNoise - 0.5) * (1.0 - clamp(t, 0.0, 1.0));
  float lutT = illustrationBandLevel(t, shrubBandCount, bandParams.y);
  vec3 color = texture2D(shrubGradientTexture, illustrationBandLutUv(lutT)).rgb;
  // Same contour translucency as the dab shell.
  vec3 viewDir = normalize(vViewWorld);
  float rim = 1.0 - abs(dot(normal, viewDir));
  float glow = smoothstep(1.0 - shrubRimParams.y, 1.0, rim) * shrubRimParams.x
    * mix(1.0, 1.0 - sunDepth, shrubClusterShade)
    * mix(1.0, 1.0 - patchDepth, shrubPatchShade);
  vec3 rimColor = texture2D(shrubGradientTexture, illustrationBandLutUv(1.0)).rgb;
  gl_FragColor = vec4(mix(color, rimColor, glow), 1.0);
}
`;

let shadersRegistered = false;

function registerShaders(): void {
  if (shadersRegistered) return;
  shadersRegistered = true;
  Effect.IncludesShadersStore[BAND_INCLUDE] = `
// The lit->shade gradient: 0 is the darkest shade, 1 fully lit. Edge width is
// the wider of an authored value-space gradient range (painterly falloff) and
// a screen-pixel softness via derivatives (so a zero range stays paint-crisp
// at every camera distance instead of smearing when the underlying value
// changes slowly across the ground).
float illustrationShadeFactor(vec3 normal, vec3 toSun, float threshold, float softnessPx, float gradientRange) {
  float signedValue = dot(normal, toSun) - threshold;
  float width = max(gradientRange, max(fwidth(signedValue), 0.00001) * softnessPx);
  return smoothstep(-width, width, signedValue);
}
// Quantizes a continuous shade position t (0 darkest .. 1 lit; jag may push it
// outside that range) into bandCount discrete levels with a screen-pixel AA'd
// smoothstep at every boundary, returning the 0..1 gradient LUT position.
// t itself stays unclamped so fwidth keeps a clean derivative.
float illustrationBandLevel(float t, float bandCount, float softnessPx) {
  float x = t * bandCount;
  float i = floor(x);
  float w = min(max(fwidth(x), 0.00001) * softnessPx, 1.0);
  float level = i + smoothstep(1.0 - w, 1.0, x - i);
  return clamp(level / max(bandCount - 1.0, 1.0), 0.0, 1.0);
}
// Half-texel-correct sample position for the 256-texel band gradient LUT.
vec2 illustrationBandLutUv(float lutT) {
  return vec2((lutT * 255.0 + 0.5) / 256.0, 0.5);
}
`;
  Effect.IncludesShadersStore[EDGE_BREAK_INCLUDE] = `
float ilHash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float ilValueNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = ilHash21(cell);
  float b = ilHash21(cell + vec2(1.0, 0.0));
  float c = ilHash21(cell + vec2(0.0, 1.0));
  float d = ilHash21(cell + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float ilFbm(vec2 p) {
  return ilValueNoise(p) * 0.5714 + ilValueNoise(p * 2.0) * 0.2857 + ilValueNoise(p * 4.0) * 0.1429;
}
// params: x = lobe frequency, y = amplitude, z = brush tiling, w = brush mix.
// Returns a signed perturbation; the brush texture (when mixed in) replaces
// the procedural pattern with hand-painted bites.
float illustrationEdgeBreak(vec2 anchor, sampler2D brush, vec4 params) {
  float procedural = ilFbm(anchor * params.x) - 0.5;
  float brushed = texture2D(brush, anchor * params.z).r - 0.5;
  return mix(procedural, brushed, params.w) * params.y;
}
`;
  // Adapted from Babylon's computeShadowWithPCF3 (shadowsFragmentFunctions):
  // 3x3 percentage-closer filter against the scene ShadowGenerator's
  // depth-comparison map. Returns visibility in [0, 1]; the caller folds it
  // into the shade factor instead of multiplying a lit color, so cast shadows
  // speak the same ramp language as form shadows. WebGL2-only (as is PCF).
  Effect.IncludesShadersStore[PROP_SHADOW_INCLUDE] = `
float illustrationPropShadow(
  vec4 positionFromLight,
  float depthMetric,
  highp sampler2DShadow shadowSampler,
  vec2 sizeAndInverse,
  float strength
) {
  // Uniform, draw-wide fast path: when the editor prop is hidden, avoid the
  // projective divide and all four hardware comparison taps.
  if (strength <= 0.0) {
    return 1.0;
  }
  vec3 clipSpace = positionFromLight.xyz / positionFromLight.w;
  vec3 uvDepth = vec3(0.5 * clipSpace.xyz + vec3(0.5));
  if (depthMetric < 0.0 || depthMetric > 1.0 || uvDepth.x < 0.0 || uvDepth.x > 1.0 || uvDepth.y < 0.0 || uvDepth.y > 1.0) {
    return 1.0;
  }
  vec2 uv = uvDepth.xy * sizeAndInverse.x;
  uv += 0.5;
  vec2 st = fract(uv);
  vec2 base_uv = floor(uv) - 0.5;
  base_uv *= sizeAndInverse.y;
  vec2 uvw0 = 3.0 - 2.0 * st;
  vec2 uvw1 = 1.0 + 2.0 * st;
  vec2 u = vec2((2.0 - st.x) / uvw0.x - 1.0, st.x / uvw1.x + 1.0) * sizeAndInverse.y;
  vec2 v = vec2((2.0 - st.y) / uvw0.y - 1.0, st.y / uvw1.y + 1.0) * sizeAndInverse.y;
  float shadow = 0.0;
  shadow += uvw0.x * uvw0.y * texture(shadowSampler, vec3(base_uv.xy + vec2(u[0], v[0]), uvDepth.z));
  shadow += uvw1.x * uvw0.y * texture(shadowSampler, vec3(base_uv.xy + vec2(u[1], v[0]), uvDepth.z));
  shadow += uvw0.x * uvw1.y * texture(shadowSampler, vec3(base_uv.xy + vec2(u[0], v[1]), uvDepth.z));
  shadow += uvw1.x * uvw1.y * texture(shadowSampler, vec3(base_uv.xy + vec2(u[1], v[1]), uvDepth.z));
  return shadow / 16.0;
}
`;
  Effect.ShadersStore['illustrationGroundVertexShader'] = GROUND_VERTEX_SHADER;
  Effect.ShadersStore['illustrationGroundFragmentShader'] = GROUND_FRAGMENT_SHADER;
  Effect.ShadersStore['illustrationShrubVertexShader'] = SHRUB_VERTEX_SHADER;
  Effect.ShadersStore['illustrationShrubFragmentShader'] = SHRUB_FRAGMENT_SHADER;
  Effect.ShadersStore['illustrationShrubDepthVertexShader'] = SHRUB_DEPTH_VERTEX_SHADER;
  Effect.ShadersStore['illustrationShrubDepthFragmentShader'] = SHRUB_DEPTH_FRAGMENT_SHADER;
  Effect.ShadersStore['illustrationShrubLeafVertexShader'] = SHRUB_LEAF_VERTEX_SHADER;
  Effect.ShadersStore['illustrationShrubLeafFragmentShader'] = SHRUB_LEAF_FRAGMENT_SHADER;
  Effect.ShadersStore['illustrationShrubCoreVertexShader'] = SHRUB_CORE_VERTEX_SHADER;
  Effect.ShadersStore['illustrationShrubCoreFragmentShader'] = SHRUB_CORE_FRAGMENT_SHADER;
  Effect.ShadersStore['illustrationBladeVertexShader'] = BLADE_VERTEX_SHADER;
  Effect.ShadersStore['illustrationBladeFragmentShader'] = BLADE_FRAGMENT_SHADER;
}

/**
 * Brush slot placeholder: 1x1 mid-gray so brushMix can fade toward an actual
 * texture later without a shader recompile. Gray (not white) keeps the signed
 * `value - 0.5` perturbation neutral at any mix.
 */
function brushFallbackTexture(scene: Scene): RawTexture {
  const cached = BRUSH_FALLBACKS.get(scene);
  if (cached) return cached;
  const texture = new RawTexture(
    new Uint8Array([128, 128, 128, 255]),
    1,
    1,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Texture.NEAREST_SAMPLINGMODE,
  );
  BRUSH_FALLBACKS.set(scene, texture);
  return texture;
}

/** Neutral alpha field used until a dedicated shrub/leaf mask is connected. */
function whiteFallbackTexture(scene: Scene): RawTexture {
  const cached = WHITE_FALLBACKS.get(scene);
  if (cached) return cached;
  const texture = new RawTexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Texture.NEAREST_SAMPLINGMODE,
  );
  WHITE_FALLBACKS.set(scene, texture);
  return texture;
}

/** WYSIWYG hex parse: authored sRGB values pass through un-linearized. */
function hexToWysiwygRgb(value: string): [number, number, number] {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  if (!match) return [1, 1, 1];
  return [
    Number.parseInt(match[1]!, 16) / 255,
    Number.parseInt(match[2]!, 16) / 255,
    Number.parseInt(match[3]!, 16) / 255,
  ];
}

/** The subset of CompiledMeadow the illustration materials read. */
export type IllustrationShadingConfig = Pick<CompiledMeadow, 'lighting' | 'illustration'>;

/** Clamped, non-finite-guarded rim glow uniforms (x strength, y width). */
function clampedRimParams(strength: number, width: number): Vector2 {
  const safeStrength = Number.isFinite(strength) ? Math.max(0, Math.min(1, strength)) : 0;
  const safeWidth = Number.isFinite(width) ? Math.max(0.01, Math.min(1, width)) : 0.35;
  return new Vector2(safeStrength, safeWidth);
}

/** Packs the cluster lobes + sun-depth darkening into a material's uniforms. */
function applyClusterUniforms(
  material: ShaderMaterial,
  cluster: ShrubClusterData,
  shade: number,
): void {
  const packed = new Array<number>(MAX_SHRUB_LOBES * 4).fill(0);
  for (let index = 0; index < Math.min(MAX_SHRUB_LOBES, cluster.lobes.length); index++) {
    const lobe = cluster.lobes[index]!;
    const offset = index * 4;
    packed[offset] = lobe.center[0];
    packed[offset + 1] = lobe.center[1];
    packed[offset + 2] = lobe.center[2];
    packed[offset + 3] = lobe.scale;
  }
  material.setArray4('shrubLobes', packed);
  material.setFloat('shrubLobeCount', Math.min(MAX_SHRUB_LOBES, cluster.lobes.length));
  material.setVector4(
    'shrubClusterMid',
    new Vector4(cluster.mid[0], cluster.mid[1], cluster.mid[2], 1 / Math.max(0.001, cluster.extent)),
  );
  material.setFloat('shrubClusterShade', Number.isFinite(shade) ? Math.max(0, Math.min(1, shade)) : 0);
}

/** Patch-shared lighting strength (0 restores per-shrub lighting). */
function applyPatchShade(material: ShaderMaterial, shade: number): void {
  material.setFloat('shrubPatchShade', Number.isFinite(shade) ? Math.max(0, Math.min(1, shade)) : 0);
}

const NEUTRAL_CLUSTER: ShrubClusterData = {
  lobes: [{ center: [0, 0, 0], scale: 1 }],
  mid: [0, 0, 0],
  extent: 1,
};

/** Static shrub wind response; motion (offset/time) rides on setWindMotion. */
export interface ShrubWindConfig {
  seed: number;
  patchSize: number;
  /** Global tilt radians × layer influence × enabled gate; 0 = lean off. */
  tiltRadians: number;
  azimuthRadians: number;
  directionBias: number;
  bendExponent: number;
  /** 0..1 per-instance attenuation spread (hashed from the root in-shader). */
  influenceRandomness: number;
  /** World-unit per-card flutter amplitude; 0 = flutter off (core, proxy). */
  flutterAmplitude: number;
  /** 0..1 per-card stiffness + frequency spread. */
  swayJitter: number;
}

function applyShrubWindUniforms(material: ShaderMaterial, wind: ShrubWindConfig): void {
  material.setFloat('shrubWindSeed', Number.isFinite(wind.seed) ? wind.seed : 0);
  material.setFloat(
    'shrubWindAzimuth',
    Number.isFinite(wind.azimuthRadians) ? wind.azimuthRadians : 0,
  );
  material.setVector4(
    'shrubWindParams',
    new Vector4(
      Number.isFinite(wind.tiltRadians) ? Math.max(0, wind.tiltRadians) : 0,
      Math.max(0.0001, Number.isFinite(wind.patchSize) ? wind.patchSize : 12),
      Math.max(0, Math.min(1, Number.isFinite(wind.directionBias) ? wind.directionBias : 0.5)),
      Math.max(0.05, Number.isFinite(wind.bendExponent) ? wind.bendExponent : 1),
    ),
  );
  material.setVector4(
    'shrubWindDetail',
    new Vector4(
      Math.max(0, Number.isFinite(wind.flutterAmplitude) ? wind.flutterAmplitude : 0),
      Math.max(0, Math.min(1, Number.isFinite(wind.swayJitter) ? wind.swayJitter : 0)),
      Math.max(0, Math.min(1, Number.isFinite(wind.influenceRandomness) ? wind.influenceRandomness : 0)),
      0,
    ),
  );
}

function applyShrubWindMotion(
  material: ShaderMaterial,
  offsetX: number,
  offsetZ: number,
  time: number,
): void {
  material.setVector2('shrubWindOffset', new Vector2(offsetX, offsetZ));
  material.setFloat('shrubWindTime', time);
}

function initializeShrubWindUniforms(material: ShaderMaterial): void {
  material.setFloat('shrubWindSeed', 0);
  material.setFloat('shrubWindAzimuth', 0);
  material.setVector2('shrubWindOffset', new Vector2(0, 0));
  material.setVector4('shrubWindParams', new Vector4(0, 12, 0.5, 1));
  material.setVector4('shrubWindDetail', new Vector4(0, 0, 0, 0));
  material.setFloat('shrubWindTime', 0);
}

/** Pushes the active camera's position to a material on every bind. */
function attachCameraPosition(material: ShaderMaterial, scene: Scene): void {
  material.setVector3('shrubCameraPosition', new Vector3(0, 0, 0));
  material.onBindObservable.add(() => {
    const camera = scene.activeCamera;
    const effect = material.getEffect();
    if (!camera || !effect) return;
    const position = camera.globalPosition;
    effect.setFloat3('shrubCameraPosition', position.x, position.y, position.z);
  });
}

/** Uniform/sampler names shared by every material that takes the PCF tap. */
const PROP_SHADOW_UNIFORMS = [
  'propShadowLightMatrix',
  'propShadowDepthValues',
  'propShadowMapSizeAndInverse',
  'propShadowStrength',
];
const PROP_SHADOW_SAMPLER = 'propShadowSampler';

/**
 * Per-frame manual binding of the scene ShadowGenerator: the stock
 * bindShadowLight writes into the light's uniform buffer, which plain
 * ShaderMaterials do not carry, so the transform/map/depth range are pushed
 * as ordinary uniforms on every bind instead.
 */
function attachPropShadow(material: ShaderMaterial, generator: ShadowGenerator): void {
  const size = generator.getShadowMap()?.getSize().width ?? 1;
  material.setVector2('propShadowMapSizeAndInverse', new Vector2(size, 1 / size));
  material.onBindObservable.add(() => {
    const effect = material.getEffect();
    const camera = material.getScene().activeCamera;
    const map = generator.getShadowMapForRendering();
    if (!effect || !camera || !map) return;
    const light = generator.getLight();
    effect.setMatrix('propShadowLightMatrix', generator.getTransformMatrix());
    effect.setDepthStencilTexture(PROP_SHADOW_SAMPLER, map);
    effect.setFloat2(
      'propShadowDepthValues',
      light.getDepthMinZ(camera),
      light.getDepthMinZ(camera) + light.getDepthMaxZ(camera),
    );
  });
}

function applySunAndBand(material: ShaderMaterial, config: IllustrationShadingConfig): void {
  const sun = terrainSunDirection(config.lighting);
  material.setVector3('sunDirection', new Vector3(sun.x, sun.y, sun.z));
  // The terminator sits relative to the flat-ground sun response, so level
  // paint reads lit and any slope tilting away from the sun falls into the
  // shade band — under every environment preset's elevation.
  const flatResponse = Math.max(0, Math.sin((config.lighting.sunElevation * Math.PI) / 180));
  material.setVector3(
    'bandParams',
    new Vector3(
      Math.max(0.15, flatResponse + config.illustration.bandOffset),
      Math.max(0.005, config.illustration.bandSoftness),
      Math.max(0, config.illustration.gradientRange),
    ),
  );
}

export class IllustrationGroundMaterial extends ShaderMaterial {
  constructor(
    scene: Scene,
    groundTexture: BaseTexture,
    terrainNormalTexture: BaseTexture,
    shadeRampTexture: BaseTexture,
    shadeNoiseTexture: BaseTexture,
  ) {
    registerShaders();
    super('illustration-ground-material', scene, 'illustrationGround', {
      attributes: ['position', 'uv'],
      uniforms: [
        'world',
        'worldViewProjection',
        'sunDirection',
        'bandParams',
        'edgeBreakParams',
        'illustrationDebugFactor',
        ...PROP_SHADOW_UNIFORMS,
      ],
      samplers: [
        'groundTexture',
        'terrainNormalTexture',
        'edgeBrushTexture',
        'shadeRampTexture',
        'shadeNoiseTexture',
        PROP_SHADOW_SAMPLER,
      ],
    });
    this.setFloat('propShadowStrength', 1);
    this.setTexture('groundTexture', groundTexture);
    this.setTexture('terrainNormalTexture', terrainNormalTexture);
    this.setTexture('edgeBrushTexture', brushFallbackTexture(scene));
    this.setTexture('shadeRampTexture', shadeRampTexture);
    this.setTexture('shadeNoiseTexture', shadeNoiseTexture);
    this.setVector3('bandParams', new Vector3(0.25, 0.06, 0));
    this.setVector4('edgeBreakParams', new Vector4(0.35, 0.12, 0.05, 0));
    this.setVector3('sunDirection', new Vector3(0, 1, 0));
    this.setFloat('illustrationDebugFactor', 0);
  }

  setDebugFactor(enabled: boolean): void {
    this.setFloat('illustrationDebugFactor', enabled ? 1 : 0);
  }

  enablePropShadow(generator: ShadowGenerator): void {
    attachPropShadow(this, generator);
  }

  updateFromConfig(config: IllustrationShadingConfig): void {
    applyIllustrationShadingUniforms(this, config);
  }
}

/** Sun, band, and jag uniforms — shared by ground and blades so both evaluate
 *  byte-identical shading. Shade colors live in the baked ramp LUT. */
function applyIllustrationShadingUniforms(
  material: ShaderMaterial,
  config: IllustrationShadingConfig,
): void {
  applySunAndBand(material, config);
  applyEdgeBreakUniform(material, config);
}

function applyEdgeBreakUniform(material: ShaderMaterial, config: IllustrationShadingConfig): void {
  material.setVector4(
    'edgeBreakParams',
    new Vector4(
      1 / Math.max(0.25, config.illustration.jagScale),
      config.illustration.jagStrength,
      0.05,
      0,
    ),
  );
}

/**
 * Contour-blade material: renders the existing thin-instanced blade meshes
 * with the terrain's own paint. Each blade samples ground color and ground
 * normal at its root, so roots vanish into the terrain and contrast appears
 * only where a blade crosses a band boundary on screen.
 */
export class IllustrationBladeMaterial extends ShaderMaterial {
  constructor(
    scene: Scene,
    layerId: string,
    groundTexture: BaseTexture,
    terrainNormalTexture: BaseTexture,
    shadeRampTexture: BaseTexture,
    shadeNoiseTexture: BaseTexture,
    worldSize: number,
  ) {
    registerShaders();
    super(`illustration-blade-material:${layerId}`, scene, 'illustrationBlade', {
      attributes: ['position', 'bladeBend', 'bladeRowIndex', 'bladeTipColor'],
      uniforms: [
        'world',
        'viewProjection',
        'sunDirection',
        'bandParams',
        'edgeBreakParams',
        'bladeWorldSize',
        'bladeTipLift',
        'bladeAuthoredHeight',
        'bladeSegmentLengths',
        'bladeSegmentAngleWeights',
        'bladeHighlightParams',
        'ilWindSeed',
        'ilWindAzimuth',
        'ilWindOffset',
        'ilWindParams',
        ...PROP_SHADOW_UNIFORMS,
      ],
      samplers: [
        'groundTexture',
        'terrainNormalTexture',
        'edgeBrushTexture',
        'shadeRampTexture',
        'shadeNoiseTexture',
        PROP_SHADOW_SAMPLER,
      ],
    });
    this.setFloat('propShadowStrength', 1);
    // The blade mesh carries explicit front and back faces.
    this.backFaceCulling = true;
    this.setTexture('groundTexture', groundTexture);
    this.setTexture('terrainNormalTexture', terrainNormalTexture);
    this.setTexture('edgeBrushTexture', brushFallbackTexture(scene));
    this.setTexture('shadeRampTexture', shadeRampTexture);
    this.setTexture('shadeNoiseTexture', shadeNoiseTexture);
    this.setFloat('bladeWorldSize', worldSize);
    // Slight value lift toward the tip keeps blades legible inside a band
    // without breaking the root color match.
    this.setFloat('bladeTipLift', 1.06);
    this.setFloat('bladeAuthoredHeight', 1);
    this.setVector3('sunDirection', new Vector3(0, 1, 0));
    this.setVector3('bandParams', new Vector3(0.25, 0.06, 0));
    this.setVector4('edgeBreakParams', new Vector4(0.35, 0.12, 0.05, 0));
    this.setVector3('bladeHighlightParams', new Vector3(0, 0.35, 0.7));
    this.setFloat('ilWindSeed', 0);
    this.setFloat('ilWindAzimuth', 0);
    this.setVector2('ilWindOffset', new Vector2(0, 0));
    this.setVector4('ilWindParams', new Vector4(0, 12, 0.5, 1));
  }

  private windSpeed = 0;
  private windAzimuthRadians = 0;
  private windOffsetX = 0;
  private windOffsetZ = 0;

  setAuthoredHeight(height: number): void {
    this.setFloat('bladeAuthoredHeight', Math.max(0.001, height));
  }

  /** The authored segment bend profile, zero-padded like the PBR plugin's. */
  setBendProfile(profile: BladeBendProfile): void {
    const lengths = new Array<number>(12).fill(0);
    const weights = new Array<number>(12).fill(0);
    profile.segmentLengths.slice(0, 12).forEach((value, index) => (lengths[index] = value));
    profile.segmentAngleWeights.slice(0, 12).forEach((value, index) => (weights[index] = value));
    this.setFloats('bladeSegmentLengths', lengths);
    this.setFloats('bladeSegmentAngleWeights', weights);
  }

  /** Mirrors the PBR plugin's wind uniforms so both pipelines share one gust field. */
  setWind(
    seed: number,
    patchSize: number,
    tiltDegrees: number,
    layerInfluence: number,
    azimuthDegrees: number,
    directionBias: number,
    bendExponent: number,
    speed: number,
  ): void {
    this.windAzimuthRadians = (azimuthDegrees * Math.PI) / 180;
    this.windSpeed = Math.max(0, speed);
    this.setFloat('ilWindSeed', seed);
    this.setFloat('ilWindAzimuth', this.windAzimuthRadians);
    this.setVector4(
      'ilWindParams',
      new Vector4(
        Math.max(0, (tiltDegrees * Math.PI) / 180) * Math.max(0, layerInfluence),
        Math.max(0.0001, patchSize),
        Math.max(0, Math.min(1, directionBias)),
        Math.max(0.05, bendExponent),
      ),
    );
  }

  /** Scrolls the gust field exactly like BladeLightingPlugin.advanceWind. */
  advanceWind(deltaSeconds: number): void {
    const step = Math.max(0, Math.min(0.05, Number.isFinite(deltaSeconds) ? deltaSeconds : 0));
    const distance = this.windSpeed * step;
    if (distance === 0) return;
    this.windOffsetX += Math.cos(this.windAzimuthRadians) * distance;
    this.windOffsetZ += Math.sin(this.windAzimuthRadians) * distance;
    this.setVector2('ilWindOffset', new Vector2(this.windOffsetX, this.windOffsetZ));
  }

  /**
   * The fake-alpha bright-tip mix; blend 0 keeps the ordinary contour look.
   * The highlight color itself rides the per-instance bladeTipColor buffer
   * (the material node's Tip color port), not a uniform.
   */
  setHighlight(blend: number, fadeStart: number, fadeEnd: number): void {
    // A single NaN uniform corrupts every blade's color mix, so non-finite
    // inputs (e.g. params missing from an older document) disable the
    // highlight instead of propagating.
    const safe = (value: number, fallback: number): number =>
      Number.isFinite(value) ? value : fallback;
    const start = Math.max(0, Math.min(1, safe(fadeStart, 0.35)));
    this.setVector3(
      'bladeHighlightParams',
      new Vector3(
        Math.max(0, Math.min(1, safe(blend, 0))),
        start,
        Math.max(start + 0.001, safe(fadeEnd, 0.7)),
      ),
    );
  }

  enablePropShadow(generator: ShadowGenerator): void {
    attachPropShadow(this, generator);
  }

  updateFromConfig(config: IllustrationShadingConfig): void {
    applyIllustrationShadingUniforms(this, config);
  }
}

/**
 * The shrub's solid center: a real source mesh with crisp toon banding whose
 * terminator is bitten by adjustable fractal noise anchored to its surface.
 */
export class ShrubCoreMaterial extends ShaderMaterial {
  constructor(
    scene: Scene,
    layerId: string,
    gradientTexture: BaseTexture,
    shadeNoiseTexture: BaseTexture,
    worldSize: number,
  ) {
    registerShaders();
    super(`shrub-core-material:${layerId}`, scene, 'illustrationShrubCore', {
      attributes: ['position', 'normal', 'shrubLobeIndex', 'shrubPatch'],
      uniforms: [
        'world',
        'viewProjection',
        'sunDirection',
        'bandParams',
        'edgeBreakParams',
        'shrubBandCount',
        'shrubCoreJag',
        'shrubRimParams',
        'shrubLobes',
        'shrubLobeCount',
        'shrubClusterMid',
        'shrubClusterShade',
        'shrubPatchShade',
        'shrubSphereHeight',
        'shrubCameraPosition',
        'shrubWorldSize',
        ...SHRUB_WIND_UNIFORMS,
        ...PROP_SHADOW_UNIFORMS,
      ],
      samplers: ['shrubGradientTexture', 'shadeNoiseTexture', PROP_SHADOW_SAMPLER],
    });
    this.setFloat('propShadowStrength', 1);
    this.setTexture('shrubGradientTexture', gradientTexture);
    this.setTexture('shadeNoiseTexture', shadeNoiseTexture);
    this.setFloat('shrubBandCount', 2);
    this.setVector3('shrubCoreJag', new Vector3(1 / 0.45, 0.16, 0));
    this.setVector2('shrubRimParams', new Vector2(0.3, 0.35));
    this.setCluster(NEUTRAL_CLUSTER, 0);
    applyPatchShade(this, 0);
    this.setFloat('shrubSphereHeight', 1.1);
    this.setFloat('shrubWorldSize', worldSize);
    this.setVector3('bandParams', new Vector3(0.25, 0.06, 0));
    this.setVector4('edgeBreakParams', new Vector4(0.35, 0.12, 0.05, 0));
    this.setVector3('sunDirection', new Vector3(0, 1, 0));
    initializeShrubWindUniforms(this);
    attachCameraPosition(this, scene);
  }

  /** Static wind response; motion offsets ride on setWindMotion per frame. */
  setWind(wind: ShrubWindConfig): void {
    applyShrubWindUniforms(this, wind);
  }

  setWindMotion(offsetX: number, offsetZ: number, time: number): void {
    applyShrubWindMotion(this, offsetX, offsetZ, time);
  }

  /** Per-lobe centers/scales and the illustrator-style rear-lobe darkening. */
  setCluster(cluster: ShrubClusterData, shade: number): void {
    applyClusterUniforms(this, cluster, shade);
  }

  /** Patch-shared lighting strength (0 restores per-shrub lighting). */
  setPatchShade(shade: number): void {
    applyPatchShade(this, shade);
  }

  /** Local height of the generated core's shading center. */
  setCenterHeight(height: number): void {
    this.setFloat('shrubSphereHeight', Math.max(0, height));
  }

  setCore(jagScale: number, jagStrength: number, bandOffset: number): void {
    this.setVector3(
      'shrubCoreJag',
      new Vector3(1 / Math.max(0.05, jagScale), Math.max(0, jagStrength), bandOffset),
    );
  }

  /** Contour translucency: silhouette mix toward the brightest gradient stop. */
  setRim(strength: number, width: number): void {
    this.setVector2('shrubRimParams', clampedRimParams(strength, width));
  }

  /** Discrete brightness bands across the shared gradient LUT. */
  setBandCount(count: number): void {
    this.setFloat('shrubBandCount', Math.max(2, Math.round(Number.isFinite(count) ? count : 2)));
  }

  enablePropShadow(generator: ShadowGenerator): void {
    attachPropShadow(this, generator);
  }

  updateFromConfig(config: IllustrationShadingConfig): void {
    applyIllustrationShadingUniforms(this, config);
  }
}

/**
 * The shrub billboard material: camera-facing cards anchored on a resolved
 * source mesh, cut out by the layer's card texture, shaded as one volume through
 * the shared illustration pipeline. The formalized successor of the retired
 * card testbed, and the foundation for tree canopies.
 */
export class ShrubIllustrationMaterial extends ShaderMaterial {
  constructor(
    scene: Scene,
    layerId: string,
    maskTexture: BaseTexture,
    tintTexture: BaseTexture,
    gradientTexture: BaseTexture,
  ) {
    registerShaders();
    super(`shrub-illustration-material:${layerId}`, scene, 'illustrationShrub', {
      attributes: [
        'position',
        'uv',
        'shrubCorner',
        'shrubSurfaceNormal',
        'shrubCardRandom',
        'shrubLobeIndex',
        'shrubDensityRatio',
        'shrubPatch',
      ],
      uniforms: [
        'world',
        'viewProjection',
        'shrubSphereHeight',
        'shrubCameraPosition',
        'sunDirection',
        'bandParams',
        'edgeBreakParams',
        'shrubBandCount',
        'shrubMaskParams',
        'shrubCardBand',
        'shrubCardShape',
        'shrubRimParams',
        'shrubTint',
        'shrubLobes',
        'shrubLobeCount',
        'shrubClusterMid',
        'shrubClusterShade',
        'shrubPatchShade',
        ...SHRUB_WIND_UNIFORMS,
        ...PROP_SHADOW_UNIFORMS,
      ],
      samplers: [
        'edgeBrushTexture',
        'shrubMaskTexture',
        'shrubTintTexture',
        'shrubGradientTexture',
        PROP_SHADOW_SAMPLER,
      ],
      needAlphaTesting: true,
    });
    this.setFloat('propShadowStrength', 1);
    this.backFaceCulling = false;
    this.setTexture('edgeBrushTexture', brushFallbackTexture(scene));
    this.setTexture('shrubMaskTexture', maskTexture);
    this.setTexture('shrubTintTexture', tintTexture);
    this.setTexture('shrubGradientTexture', gradientTexture);
    this.setVector4('shrubTint', new Vector4(1, 1, 1, 0));
    this.setFloat('shrubBandCount', 2);
    this.setVector2('shrubMaskParams', new Vector2(1, 0.35));
    this.setVector3('shrubCardBand', new Vector3(0, 1 / 0.6, 0.28));
    this.setVector2('shrubCardShape', new Vector2(0, 0));
    this.setVector2('shrubRimParams', new Vector2(0.3, 0.35));
    this.setCluster(
      { lobes: [{ center: [0, 0, 0], scale: 1 }], mid: [0, 0, 0], extent: 1 },
      0,
    );
    applyPatchShade(this, 0);
    this.setFloat('shrubSphereHeight', 1.1);
    this.setVector3('bandParams', new Vector3(0.25, 0.06, 0));
    this.setVector4('edgeBreakParams', new Vector4(0.35, 0.12, 0.05, 0));
    this.setVector3('sunDirection', new Vector3(0, 1, 0));
    initializeShrubWindUniforms(this);
    // The vertex stage expands each collapsed dab toward the live camera; the
    // position is pushed on every bind (this observable never fires during
    // the shadow pass — the standalone depth wrapper binds its own material
    // there and expands along the light instead).
    attachCameraPosition(this, scene);
  }

  /** Static wind response; motion offsets ride on setWindMotion per frame. */
  setWind(wind: ShrubWindConfig): void {
    applyShrubWindUniforms(this, wind);
  }

  setWindMotion(offsetX: number, offsetZ: number, time: number): void {
    applyShrubWindMotion(this, offsetX, offsetZ, time);
  }

  setMask(tiling: number, erosionWidth: number): void {
    this.setVector2(
      'shrubMaskParams',
      new Vector2(Math.max(0.05, tiling), Math.max(0, Math.min(0.95, erosionWidth))),
    );
  }

  /** Discrete brightness bands across the shared gradient LUT. */
  setBandCount(count: number): void {
    this.setFloat('shrubBandCount', Math.max(2, Math.round(Number.isFinite(count) ? count : 2)));
  }

  /** Contour translucency: silhouette mix toward the brightest gradient stop. */
  setRim(strength: number, width: number): void {
    this.setVector2('shrubRimParams', clampedRimParams(strength, width));
  }

  /**
   * World-space displacement along each card's sampled surface normal.
   * Offset jitter is signed per card.
   */
  setCardShape(baseOffsetWorld: number, offsetJitterWorld: number): void {
    const base = Number.isFinite(baseOffsetWorld)
      ? Math.max(-100, Math.min(100, baseOffsetWorld))
      : 0;
    const jitter = Number.isFinite(offsetJitterWorld)
      ? Math.max(0, Math.min(100, offsetJitterWorld))
      : 0;
    this.setVector2('shrubCardShape', new Vector2(base, jitter));
  }

  /** Per-lobe centers/scales and the illustrator-style rear-lobe darkening. */
  setCluster(cluster: ShrubClusterData, shade: number): void {
    applyClusterUniforms(this, cluster, shade);
  }

  /** Patch-shared lighting strength (0 restores per-shrub lighting). */
  setPatchShade(shade: number): void {
    applyPatchShade(this, shade);
  }

  /** World-space height of the lunar shading center above the instance root. */
  setCenterHeight(height: number): void {
    this.setFloat('shrubSphereHeight', Math.max(0, height));
  }

  /** Noise-driven multiplicative tint: target color + strength at field white. */
  setTint(tintHex: string, strength: number): void {
    const tint = hexToWysiwygRgb(tintHex);
    this.setVector4(
      'shrubTint',
      new Vector4(tint[0], tint[1], tint[2], Math.max(0, Math.min(1, strength))),
    );
  }

  /**
   * The dab shell's terminator: band offset shifts the phase; jag scale is
   * world units per fractal lobe on the source surface (core semantics, so
   * matching values blend the shell seamlessly into the core).
   */
  setCardBand(bandOffset: number, jagScaleWorld: number, jagStrength: number): void {
    this.setVector3(
      'shrubCardBand',
      new Vector3(bandOffset, 1 / Math.max(0.05, jagScaleWorld), Math.max(0, jagStrength)),
    );
  }

  enablePropShadow(generator: ShadowGenerator): void {
    attachPropShadow(this, generator);
  }

  updateFromConfig(config: IllustrationShadingConfig): void {
    applyIllustrationShadingUniforms(this, config);
  }
}

/**
 * Shadow-map depth material for the shrub cards: the cutout logic alone, used
 * as a STANDALONE ShadowDepthWrapper base so the cards cast fluffy-shaped
 * shadows. The wrapper appends Babylon's depth write to these shaders and the
 * generator binds THIS material during the shadow pass — the visible card
 * material (and its camera/tint uniforms) never runs there. Its mask/erosion
 * and edge-break uniforms must be kept in sync with the visible material.
 */
export class ShrubDepthMaterial extends ShaderMaterial {
  constructor(scene: Scene, layerId: string, maskTexture: BaseTexture) {
    registerShaders();
    super(`shrub-depth-material:${layerId}`, scene, 'illustrationShrubDepth', {
      attributes: [
        'position',
        'uv',
        'shrubCorner',
        'shrubSurfaceNormal',
        'shrubCardRandom',
        'shrubDensityRatio',
      ],
      uniforms: [
        'world',
        'viewProjection',
        'shrubLightDirection',
        'shrubCardShape',
        'shrubMaskParams',
        'edgeBreakParams',
        ...SHRUB_WIND_UNIFORMS,
      ],
      samplers: ['edgeBrushTexture', 'shrubMaskTexture'],
    });
    this.backFaceCulling = false;
    this.setTexture('edgeBrushTexture', brushFallbackTexture(scene));
    this.setTexture('shrubMaskTexture', maskTexture);
    this.setVector2('shrubMaskParams', new Vector2(1, 0.35));
    this.setVector2('shrubCardShape', new Vector2(0, 0));
    this.setVector4('edgeBreakParams', new Vector4(0.35, 0.12, 0.05, 0));
    this.setVector3('shrubLightDirection', new Vector3(0, 1, 0));
    initializeShrubWindUniforms(this);
  }

  /** Must mirror the visible card material so shadows track both wind levels. */
  setWind(wind: ShrubWindConfig): void {
    applyShrubWindUniforms(this, wind);
  }

  setWindMotion(offsetX: number, offsetZ: number, time: number): void {
    applyShrubWindMotion(this, offsetX, offsetZ, time);
  }

  setMask(tiling: number, erosionWidth: number): void {
    this.setVector2(
      'shrubMaskParams',
      new Vector2(Math.max(0.05, tiling), Math.max(0, Math.min(0.95, erosionWidth))),
    );
  }

  /** Must mirror the visible card material so cutout shadows stay attached. */
  setCardShape(baseOffsetWorld: number, offsetJitterWorld: number): void {
    const base = Number.isFinite(baseOffsetWorld)
      ? Math.max(-100, Math.min(100, baseOffsetWorld))
      : 0;
    const jitter = Number.isFinite(offsetJitterWorld)
      ? Math.max(0, Math.min(100, offsetJitterWorld))
      : 0;
    this.setVector2('shrubCardShape', new Vector2(base, jitter));
  }

  updateFromConfig(config: IllustrationShadingConfig): void {
    // The edge break shapes the depth cutout; the sun direction orients the
    // dab expansion in the shadow pass (band uniforms are irrelevant here).
    applyEdgeBreakUniform(this, config);
    const sun = terrainSunDirection(config.lighting);
    this.setVector3('shrubLightDirection', new Vector3(sun.x, sun.y, sun.z));
  }
}

/**
 * Highlight-leaf material: flat bright accents that only survive where their
 * shell anchor is near the CURRENT silhouette and faces the sun. Positions
 * are world-anchored; visibility follows the camera by design, slivering
 * leaves in and out through the procedural leaf mask (no blending, no pop).
 */
export class ShrubLeafMaterial extends ShaderMaterial {
  private readonly leafMaskFallback: RawTexture;

  constructor(scene: Scene, layerId: string, maskTexture?: BaseTexture) {
    registerShaders();
    super(`shrub-leaf-material:${layerId}`, scene, 'illustrationShrubLeaf', {
      attributes: [
        'position',
        'uv',
        'shrubCorner',
        'shrubSurfaceNormal',
        'shrubCardRandom',
        'shrubLobeIndex',
        'shrubDensityRatio',
        'shrubPatch',
      ],
      uniforms: [
        'world',
        'viewProjection',
        'shrubSphereHeight',
        'shrubCameraPosition',
        'sunDirection',
        'shrubLeafColor',
        'shrubLeafGate',
        'shrubLeafShape',
        'shrubLobes',
        'shrubLobeCount',
        'shrubClusterMid',
        'shrubClusterShade',
        'shrubPatchShade',
        ...SHRUB_WIND_UNIFORMS,
        ...PROP_SHADOW_UNIFORMS,
      ],
      samplers: ['shrubLeafMaskTexture', PROP_SHADOW_SAMPLER],
      needAlphaTesting: true,
    });
    this.leafMaskFallback = whiteFallbackTexture(scene);
    this.setFloat('propShadowStrength', 1);
    this.backFaceCulling = false;
    this.setFloat('shrubSphereHeight', 1.1);
    this.setVector3('sunDirection', new Vector3(0, 1, 0));
    this.setVector3('shrubLeafColor', new Vector3(0.92, 0.97, 0.63));
    this.setVector2('shrubLeafGate', new Vector2(0.56, 0.3));
    this.setVector4('shrubLeafShape', new Vector4(0.15, 0, 0.35, 0));
    this.setTexture('shrubLeafMaskTexture', maskTexture ?? this.leafMaskFallback);
    this.setCluster(NEUTRAL_CLUSTER, 0);
    applyPatchShade(this, 0);
    initializeShrubWindUniforms(this);
    attachCameraPosition(this, scene);
  }

  /** Static wind response; motion offsets ride on setWindMotion per frame. */
  setWind(wind: ShrubWindConfig): void {
    applyShrubWindUniforms(this, wind);
  }

  setWindMotion(offsetX: number, offsetZ: number, time: number): void {
    applyShrubWindMotion(this, offsetX, offsetZ, time);
  }

  /** Per-lobe centers/scales; rear lobes shed their highlight leaves. */
  setCluster(cluster: ShrubClusterData, shade: number): void {
    applyClusterUniforms(this, cluster, shade);
  }

  /** Patch-shared lighting strength (0 restores per-shrub lighting). */
  setPatchShade(shade: number): void {
    applyPatchShade(this, shade);
  }

  /** Replaces the independent leaf alpha field; white is fully visible. */
  setLeafMask(maskTexture: BaseTexture | null): void {
    this.setTexture('shrubLeafMaskTexture', maskTexture ?? this.leafMaskFallback);
  }

  /**
   * World-space normal displacement, camera pull, and maximum facing jitter.
   * The offset jitter is signed and the facing jitter is a true cone angle.
   */
  setLeafShape(
    baseOffsetWorld: number,
    offsetJitterWorld: number,
    cameraPullWorld: number,
    facingJitterRadians: number,
  ): void {
    const offset = Number.isFinite(baseOffsetWorld)
      ? Math.max(-100, Math.min(100, baseOffsetWorld))
      : 0.15;
    const jitter = Number.isFinite(offsetJitterWorld)
      ? Math.max(0, Math.min(100, offsetJitterWorld))
      : 0;
    const pull = Number.isFinite(cameraPullWorld)
      ? Math.max(0, Math.min(100, cameraPullWorld))
      : 0.35;
    const facingJitter = Number.isFinite(facingJitterRadians)
      ? Math.max(0, Math.min(Math.PI, facingJitterRadians))
      : 0;
    this.setVector4('shrubLeafShape', new Vector4(offset, jitter, pull, facingJitter));
  }

  /** Flat WYSIWYG highlight paint. */
  setLeaf(colorHex: string): void {
    const color = hexToWysiwygRgb(colorHex);
    this.setVector3('shrubLeafColor', new Vector3(color[0], color[1], color[2]));
  }

  /**
   * Sun focus (0 loose lit hemisphere .. 1 tight cap at the sun point) and
   * the silhouette arc's HALF-width in degrees, centered on the sun's
   * on-screen direction (45 = a 90° stretch of contour; 0 = no contour).
   */
  setLeafGate(sunFocus: number, contourAngleDegrees: number): void {
    const focus = Number.isFinite(sunFocus) ? Math.max(0, Math.min(1, sunFocus)) : 0.5;
    const angle = Number.isFinite(contourAngleDegrees)
      ? Math.max(0, Math.min(180, contourAngleDegrees))
      : 0;
    this.setVector2('shrubLeafGate', new Vector2(0.2 + focus * 0.72, (angle * Math.PI) / 180));
  }

  /** World-space height of the shell center above the instance root. */
  setCenterHeight(height: number): void {
    this.setFloat('shrubSphereHeight', Math.max(0, height));
  }

  enablePropShadow(generator: ShadowGenerator): void {
    attachPropShadow(this, generator);
  }

  updateFromConfig(config: IllustrationShadingConfig): void {
    const sun = terrainSunDirection(config.lighting);
    this.setVector3('sunDirection', new Vector3(sun.x, sun.y, sun.z));
  }
}
