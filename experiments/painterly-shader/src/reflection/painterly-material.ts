import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';
import {
  SHOWCASE_BEVEL_NORMAL_GLSL,
  type ShowcaseBevelNormalProfile,
} from '../generator/showcase-bevel-normal.js';
import type { FrameUniforms } from '../generator/frame-uniforms.js';
import {
  SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
  SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_SOURCE_GLSL,
} from '../generator/showcase-effects-shaders.js';

// Painterly reflection shader, probe edition. The reflection source is a
// ReflectionProbe cubemap: the real rendered scene (meadow, bushes, horizon,
// skybox) captured as ONE composited image, so the Kuwahara filter works on
// true image neighborhoods — no per-layer seams — and every filter tap is a
// cheap texture fetch. Stylization: Kuwahara (direction-domain) + luminance
// banding, composited over the paint with Schlick Fresnel and finished with a
// Blinn-Phong sun glint. One material INSTANCE per reflective object, each
// bound to that object's own probe.
//
// This is a plain ShaderMaterial: Babylon's image processing (the scene's ACES
// tonemap) does NOT run on it, so the shader works directly in display space.
// The probe texture is an LDR image of the final rendered scene, which is
// exactly the space this shader composites in.

// ---------------------------------------------------------------------------
// VERT_SRC
// ---------------------------------------------------------------------------
const VERT_SRC = /* glsl */ `
precision highp float;

attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;

uniform mat4 world;
uniform mat4 worldView;
uniform mat4 worldViewProjection;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vLocalNormal;
varying vec2 vUv;
varying float vViewDepth;

void main() {
  // Everything downstream (reflection vectors, Fresnel) happens in world
  // space, so hand the fragment shader world-space position and normal.
  vec4 worldPos = world * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;

  // Keep the primitive-space inputs for the fragment shader's analytic
  // normal field. Unlike a topology bevel this leaves the silhouette intact.
  vLocalPos = position;
  vLocalNormal = normal;
  vUv = uv;

  vec4 clipPosition = worldViewProjection * vec4(position, 1.0);
  gl_Position = clipPosition;
  // Positive camera-space distance is the shared contract for every
  // depth-aware painterly pass. abs() keeps the material valid in Babylon
  // scenes using either handedness without changing the projected geometry.
  vViewDepth = abs((worldView * vec4(position, 1.0)).z);
}
`;

// ---------------------------------------------------------------------------
// FRAG_SRC
// ---------------------------------------------------------------------------
const FRAG_SRC = /* glsl */ `
#ifdef PAINTERLY_AUXILIARY_BLOOM_SOURCE
${SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL}
#elif defined(PAINTERLY_AUXILIARY)
${SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL}
#endif

precision highp float;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vLocalNormal;
varying vec2 vUv;
varying float vViewDepth;

uniform vec3 cameraPosition;
uniform mat4 world;
uniform float uBevelAmount;
uniform float uBevelShape;
uniform vec3 uBevelHalfExtents;

${SHOWCASE_BEVEL_NORMAL_GLSL}

// Paint
uniform vec3 uBaseColor;
uniform sampler2D uBaseColorTex;
uniform float uBaseColorTextureEnabled;
uniform float uF0;
uniform float uFresnelExp;
uniform float uFresnelEnabled;    // 0 = no Fresnel: flat, view-independent blend
uniform float uFlatReflectivity;  // the constant blend used when Fresnel is off
uniform float uReflectionIntensity; // artistic gain on the probe after the raw diagnostic
uniform vec3 uBorderColor;
uniform float uBorderBleedPixels; // inward fade width in CSS pixels
uniform float uCssToRenderScale; // framebuffer pixels per CSS pixel

// Light (uSunDir points TOWARD the sun)
uniform vec3 uSunDir;
uniform vec3 uAmbientCol;
uniform float uDiffuseStrength; // scales the diffuse ramp — with uGlossiness, sets the diffuse:specular ratio
uniform float uSpecularStrength; // 0 = off, 1 = authored overlay, up to 4 = boosted
uniform float uExaggeratedSpecularAmount;
uniform vec3 uExaggeratedSpecularTint;
uniform float uRegularSpecularBloom;
uniform float uExaggeratedSpecularBloom;
uniform float uObjectId;

#ifdef PAINTERLY_AUXILIARY_BLOOM_SOURCE
${SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL}
#elif defined(PAINTERLY_AUXILIARY)
${SHOWCASE_EFFECTS_SOURCE_GLSL}
#endif

// Color ramps for the banded lighting: the band value picks a POSITION along
// a user-authored gradient with up to MAX_RAMP stops (evenly spaced), so the
// dark side, midtones, and bright side can each be art-directed colors
// instead of scalar multiples of one sun color.
const int MAX_RAMP = 6;
uniform vec3 uDiffuseRamp[MAX_RAMP];
uniform float uDiffuseRampCount;
uniform vec3 uSpecRamp[MAX_RAMP];
uniform float uSpecRampCount;
uniform float uGlossiness;     // strength of the clearcoat sun glint
uniform float uSpecRoughness;  // highlight roughness: 0 = tight glint, 1 = broad sheen
uniform float uReflRoughness;  // reflection-image roughness (strong response, see below)
uniform float uSpecBands;      // cel bands in the highlight falloff
uniform float uSpecBandSoftness; // blur between highlight band boundaries
uniform float uDiffuseBands;   // cel bands in the base paint's sun shading
uniform float uDiffuseBandSoftness; // blur between diffuse band boundaries
uniform float uBandWobble;     // noise offset of lighting band boundaries
uniform float uBandWobbleScale; // spatial frequency of that wobble

// View / stylization. uViewMode selects a pipeline layer to inspect:
// 0 composite / 1 raw-reflection / 2 stylized-reflection / 3 fresnel /
// 4 diffuse-raw / 5 diffuse-banded / 6 specular-raw / 7 specular-banded /
// 8 lighting-unfiltered / 9 lighting-filtered / 10 edge-mask /
// 11 exaggerated-specular / 12 internal combined bloom source
uniform float uViewMode;
uniform float uBandCount;     // number of quantization bands
uniform float uBandSoftness;  // smoothstep width of band boundaries
uniform float uBandStrength;  // 0 = unbanded, 1 = fully banded
uniform float uKuwahara;      // Kuwahara filter strength on the reflected image
uniform float uKuwaharaRadius; // Kuwahara window size (radians of direction offset)
uniform float uLightKuwahara; // SEPARATE Kuwahara strength for spec+diffuse lighting
uniform float uLightKuwaharaRadius; // window size of the lighting filter

// This object's ReflectionProbe cubemap.
uniform samplerCube uReflectionTex;

// The reflection image has its OWN roughness control, independent of the
// highlight's uSpecRoughness, and it responds at double strength (user-tuned
// feel: the image blur should come on fast — max blur by slider value 0.5).
float reflectionRoughness() {
  return min(uReflRoughness * 2.0, 1.0);
}

// One reflection lookup: a probe fetch. Roughness biases toward blurrier
// mips of the probe render (belt and braces — the real roughness blur is the
// multi-tap cone below, since RTT cube mip sampling proved unreliable).
// The Y flip compensates for cube-RTT face orientation (probe renders are
// vertically inverted relative to static cubemap sampling).
vec3 sampleReflection(vec3 rd) {
  vec3 coords = vec3(rd.x, -rd.y, rd.z);
  return textureLod(uReflectionTex, coords, reflectionRoughness() * 6.0).rgb;
}

// Shared tangent frame perpendicular to a direction, for spreading sample
// taps across the reflection cone.
void tangentFrame(vec3 rd, out vec3 tangentA, out vec3 tangentB) {
  vec3 up = abs(rd.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  tangentA = normalize(cross(rd, up));
  tangentB = cross(rd, tangentA);
}

// Explicit roughness blur for when the Kuwahara window is off: average five
// taps spread across a cone that widens with roughness. A rough clearcoat's
// reflection lobe is wide — this IS that lobe, just five samples of it.
vec3 blurredReflection(vec3 rd) {
  if (uReflRoughness < 0.01) return sampleReflection(rd);
  vec3 tangentA;
  vec3 tangentB;
  tangentFrame(rd, tangentA, tangentB);
  float spread = reflectionRoughness() * 0.08;
  vec3 sum = sampleReflection(rd) * 2.0;
  sum += sampleReflection(normalize(rd + tangentA * spread));
  sum += sampleReflection(normalize(rd - tangentA * spread));
  sum += sampleReflection(normalize(rd + tangentB * spread));
  sum += sampleReflection(normalize(rd - tangentB * spread));
  return sum / 6.0;
}

// Posterize x (in [0, 1]) into "bands" levels. The transition between
// neighboring levels is a smoothstep of width "softness" centered mid-cell —
// a HARD threshold here would make bands pop and crawl on a moving curved
// surface, which is exactly the artifact to avoid.
float posterize(float x, float bands, float softness) {
  float t = x * bands;
  float i = floor(t);
  float f = t - i;
  float w = max(softness * 0.5, 0.001);
  float edge = smoothstep(0.5 - w, 0.5 + w, f);
  return clamp((i + edge) / bands, 0.0, 1.0);
}

// Compact 3D value noise for the band wobble (the shrub-style irregularity):
// stable, purely position-driven, sampled by the surface NORMAL so the
// wobble rides the object.
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float valueNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), u.x),
      mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), u.x),
      u.y
    ),
    mix(
      mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), u.x),
      mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), u.x),
      u.y
    ),
    u.z
  );
}

// Signed band-boundary offset for a given normal: pushes the gradient value
// up/down locally so band borders wobble organically instead of tracing
// perfect circles. seed decorrelates the diffuse and specular wobbles.
float bandWobbleOffset(vec3 n, float seed) {
  return (valueNoise(n * uBandWobbleScale + vec3(seed)) - 0.5) * 2.0 * uBandWobble;
}

// The specular gradient position, in ANGLE space. Banding the raw
// Blinn-Phong value does not blend properly: the pow() falloff sweeps the
// whole 0..1 range inside a razor-thin angular ring, so band-softness
// (a fraction of the VALUE range) occupies almost no surface area and the
// rings look hard regardless. Instead: measure the angle to the half-vector,
// normalize it by the lobe's angular radius (where the pow falloff dies to
// ~1%), and band THAT — rings are evenly spaced in angle and softness
// feathers uniformly between adjacent rings. 1.0 at the lobe center, 0.0 at
// the lobe's edge.
float specularGradient(vec3 n, vec3 V) {
  vec3 H = normalize(uSunDir + V);
  float cosH = clamp(dot(n, H), 0.0, 1.0);
  float specPower = exp2(mix(11.0, 1.0, uSpecRoughness));
  float lobeAngle = acos(pow(0.01, 1.0 / specPower));
  float angle = acos(cosH);
  return clamp(1.0 - angle / lobeAngle, 0.0, 1.0);
}

// The diffuse gradient position, by ANGLE relative to the sun: 1.0 facing
// the sun directly, 0.0 facing directly away — the darkest band. Using the
// angle (acos) rather than the cosine spaces the bands EVENLY in angle, and
// the full front+back range means every surface participates: bands march
// from the brightest spot all the way around into the dark side, where the
// bottom band leaves only the flat ambient floor.
float sunAngleGradient(vec3 n) {
  float cosAngle = clamp(dot(n, uSunDir), -1.0, 1.0);
  return 1.0 - acos(cosAngle) / 3.14159265;
}

// Sample an evenly spaced color ramp at t in [0, 1]. Written twice (one per
// ramp) to keep the uniforms addressed directly — no array parameters.
vec3 sampleDiffuseRamp(float t) {
  float count = max(uDiffuseRampCount, 2.0);
  float pos = clamp(t, 0.0, 1.0) * (count - 1.0);
  float i = floor(min(pos, count - 1.001));
  return mix(uDiffuseRamp[int(i)], uDiffuseRamp[int(i) + 1], pos - i);
}

vec3 sampleSpecRamp(float t) {
  float count = max(uSpecRampCount, 2.0);
  float pos = clamp(t, 0.0, 1.0) * (count - 1.0);
  float i = floor(min(pos, count - 1.001));
  return mix(uSpecRamp[int(i)], uSpecRamp[int(i) + 1], pos - i);
}

// Adjacent-band color blending. Each band owns ONE discrete color (the ramp
// sampled at the band's position); the soft transition is a LINEAR mix of
// the two NEIGHBORING band colors only. This is the whole fix for the
// "background color between bands" artifact: the old approach smoothed the
// band VALUE and re-sampled the ramp at intermediate positions, dragging in
// colors that belong to neither band (midpoint ramp stops, dark low ends).
// Linear (not smoothstep) blending also kills the Mach-band ripple the
// S-curve created at every boundary. Softness 0 = hard cel cut at the
// midline between band centers, softness 1 = fully piecewise-linear through
// the band color sequence.
vec3 bandedDiffuseColor(float t) {
  float bandCount = max(uDiffuseBands, 2.0);
  float pos = min(clamp(t, 0.0, 1.0) * (bandCount - 1.0), bandCount - 1.0001);
  float k = floor(pos);
  float f = pos - k;
  float h = max(uDiffuseBandSoftness * 0.5, 0.0001);
  float m = clamp((f - 0.5) / (2.0 * h) + 0.5, 0.0, 1.0);
  vec3 c0 = sampleDiffuseRamp(k / (bandCount - 1.0));
  vec3 c1 = sampleDiffuseRamp((k + 1.0) / (bandCount - 1.0));
  return mix(c0, c1, m);
}

vec3 bandedSpecColor(float t) {
  float bandCount = max(uSpecBands, 2.0);
  float pos = min(clamp(t, 0.0, 1.0) * (bandCount - 1.0), bandCount - 1.0001);
  float k = floor(pos);
  float f = pos - k;
  float h = max(uSpecBandSoftness * 0.5, 0.0001);
  float m = clamp((f - 0.5) / (2.0 * h) + 0.5, 0.0, 1.0);
  vec3 c0 = sampleSpecRamp(k / (bandCount - 1.0));
  vec3 c1 = sampleSpecRamp((k + 1.0) / (bandCount - 1.0));
  return mix(c0, c1, m);
}

// The texture is a replacement for the authored solid base rather than a
// tint multiplier. That lets an imported albedo retain its original colors,
// while the disabled path remains pixel-identical to the original material.
// Beauty and auxiliary materials compile this same function, so their color
// attachment cannot drift from the visible surface.
vec3 surfaceBaseColor() {
  if (uBaseColorTextureEnabled < 0.5) {
    return uBaseColor;
  }
  return texture(uBaseColorTex, vUv).rgb;
}

vec3 diffuseComposite(vec3 n, vec3 baseColor) {
  float diffT = sunAngleGradient(n) + bandWobbleOffset(n, 71.3) / max(uDiffuseBands - 1.0, 1.0);
  vec3 diffuseLight = uAmbientCol + bandedDiffuseColor(diffT) * uDiffuseStrength;
  return baseColor * diffuseLight;
}

// The direct highlight remains separate all the way through the pipeline.
// Composite adds it last, so neither Fresnel/environment mixing nor the
// diffuse Kuwahara filter can attenuate it.
vec3 specularOverlay(vec3 n, vec3 V) {
  float specT = specularGradient(n, V)
    + bandWobbleOffset(n, 13.7) / max(uSpecBands - 1.0, 1.0);
  return bandedSpecColor(specT) * uGlossiness * 2.0;
}

vec3 exaggeratedSpecularGain(
  vec3 n,
  vec3 V,
  float edgeMask,
  vec3 regularSpecularBase
) {
  if (uExaggeratedSpecularAmount <= 0.0001 || edgeMask <= 0.0001) {
    return vec3(0.0);
  }
  vec3 H = normalize(uSunDir + V);
  float steering = clamp(uExaggeratedSpecularAmount * edgeMask, 0.0, 1.0);
  vec3 steeredNormal = normalize(mix(n, H, steering));
  vec3 steered = specularOverlay(steeredNormal, V);
  // The base highlight is already in Composite. Add only the extra light
  // created by steering so amount zero is pixel-identical to regular specular.
  return max(steered - regularSpecularBase, vec3(0.0))
    * uExaggeratedSpecularTint
    * edgeMask;
}

void painterlySpecularLayers(
  vec3 n,
  vec3 V,
  float edgeMask,
  out vec3 regularSpecular,
  out vec3 exaggeratedSpecular
) {
  vec3 regularSpecularBase = specularOverlay(n, V);
  regularSpecular = regularSpecularBase * uSpecularStrength;
  exaggeratedSpecular = exaggeratedSpecularGain(
    n,
    V,
    edgeMask,
    regularSpecularBase
  ) * uSpecularStrength;
}

vec3 painterlySelectiveBloomEmission(
  vec3 regularSpecular,
  vec3 exaggeratedSpecular
) {
  return regularSpecular * uRegularSpecularBloom
    + exaggeratedSpecular * uExaggeratedSpecularBloom;
}

vec3 lightingComposite(vec3 n, vec3 V, vec3 baseColor) {
  return diffuseComposite(n, baseColor)
    + specularOverlay(n, V) * uSpecularStrength;
}

// The geometry outline supplies a crisp exterior silhouette, including across
// hard cube/cylinder normals. This companion mask lets the same authored color
// feather inward on rounded or beveled grazing surfaces. A zero width is a
// strict off switch; otherwise the color reaches full strength at the rim and
// fades out after the configured number of CSS pixels. fwidth converts the
// facing-angle gradient into one framebuffer-pixel step, so zooming changes
// the object's size without changing the visible width of this fade.
float inwardBorderMask(vec3 n, vec3 V) {
  if (uBorderBleedPixels <= 0.0001) return 0.0;
  float facing = abs(dot(normalize(n), normalize(V)));
  float renderPixels = uBorderBleedPixels * uCssToRenderScale;
  // facing itself has a square-root profile at a smooth silhouette. Squaring
  // it produces an approximately linear implicit contour field, so field /
  // gradient is a stable framebuffer-pixel distance to that contour.
  float contourField = facing * facing;
  vec2 contourGradient = vec2(dFdx(contourField), dFdy(contourField));
  float distancePixels =
    contourField / max(length(contourGradient), 0.000001);
  return 1.0 - smoothstep(0.0, renderPixels, distancePixels);
}

// Quantize the reflection into flat color bands, hue-preserving: the bands
// are computed on luminance, then the color is rescaled toward the banded
// luminance so a blue sky stays blue instead of posterizing per-channel.
// Band softness FOLLOWS roughness: posterize would otherwise snap even a
// heavily mip-blurred reflection back into crisp band edges, silently
// defeating the roughness blur.
vec3 bandReflection(vec3 col) {
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float softness = max(uBandSoftness, reflectionRoughness());
  float banded = posterize(luma, uBandCount, softness);
  float ratio = clamp(banded / max(luma, 0.02), 0.0, 2.5);
  return mix(col, col * ratio, uBandStrength);
}

// WEIGHTED Kuwahara combiner over a 5x5 window's four overlapping 3x3
// quadrants. Hard pick-the-lowest-variance Kuwahara terraces smooth
// gradients: on a ramp all quadrants tie, the winner is arbitrary, and the
// transition snaps into displaced strips that read like drop shadows between
// bands. Inverse-variance WEIGHTING fixes that: at a real edge the
// low-variance side outweighs the rest by orders of magnitude (edge kept),
// while on a ramp the tie averages all four means back into a smooth blend.
vec3 weightedQuadrants(vec3 samples[25]) {
  vec3 accum = vec3(0.0);
  float weightSum = 0.0;
  for (int q = 0; q < 4; q++) {
    int x0 = (q == 0 || q == 2) ? 0 : 2;
    int y0 = (q < 2) ? 0 : 2;
    vec3 mean = vec3(0.0);
    vec3 meanSq = vec3(0.0);
    for (int j = 0; j < 3; j++) {
      for (int i = 0; i < 3; i++) {
        vec3 c = samples[(y0 + j) * 5 + (x0 + i)];
        mean += c;
        meanSq += c * c;
      }
    }
    mean /= 9.0;
    vec3 variance3 = meanSq / 9.0 - mean * mean;
    float variance = variance3.r + variance3.g + variance3.b;
    float weight = 1.0 / pow(0.0004 + variance, 3.0);
    accum += mean * weight;
    weightSum += weight;
  }
  return accum / weightSum;
}

// The classic painterly filter, run in the reflection-direction domain: the
// "pixel neighborhood" is a 5x5 grid of DIRECTIONS around the reflection
// vector, spread uKuwaharaRadius radians apart on a tangent frame. Kuwahara
// then works as usual: the window splits into four overlapping 3x3 quadrants,
// and the output is the MEAN of the quadrant with the LOWEST variance. That
// flattens regions into paint patches while keeping borders organic — the
// smoothing never averages across a strong edge, because the quadrant
// straddling it always has higher variance than the one that does not.
vec3 kuwaharaReflection(vec3 rd, out vec3 centerSample) {
  vec3 tangentA;
  vec3 tangentB;
  tangentFrame(rd, tangentA, tangentB);

  // Roughness widens the whole sampling window: the quadrant means then
  // average over a bigger cone of the reflected image, which is a genuine
  // (edge-aware) blur — broad soft washes on a rough coat, tight patches on
  // a polished one.
  float radius = uKuwaharaRadius + reflectionRoughness() * 0.12;

  vec3 samples[25];
  for (int j = 0; j < 5; j++) {
    for (int i = 0; i < 5; i++) {
      vec2 offset = (vec2(float(i), float(j)) - 2.0) * 0.5 * radius;
      vec3 dir = normalize(rd + tangentA * offset.x + tangentB * offset.y);
      samples[j * 5 + i] = sampleReflection(dir);
    }
  }
  centerSample = samples[12];
  return weightedQuadrants(samples);
}

// SEPARATE Kuwahara for the diffuse lighting base, with its own strength and
// radius, independent of the reflection filter. The specular overlay is
// deliberately applied later and never blurred or attenuated. Each tap direction
// implies the perturbed normal n' = normalize(dir + V) (the inverse of
// reflect), so the window sweeps across the surface's lit image. Pure ALU,
// no texture fetches: much cheaper than the reflection window.
vec3 kuwaharaLighting(
  vec3 rd,
  vec3 V,
  vec3 baseColor,
  out vec3 centerSample
) {
  vec3 tangentA;
  vec3 tangentB;
  tangentFrame(rd, tangentA, tangentB);

  vec3 samples[25];
  for (int j = 0; j < 5; j++) {
    for (int i = 0; i < 5; i++) {
      vec2 offset = (vec2(float(i), float(j)) - 2.0) * 0.5 * uLightKuwaharaRadius;
      vec3 dir = normalize(rd + tangentA * offset.x + tangentB * offset.y);
      vec3 n = normalize(dir + V);
      samples[j * 5 + i] = diffuseComposite(n, baseColor);
    }
  }
  centerSample = samples[12];
  return weightedQuadrants(samples);
}

// Keep the fragment-output write in main(). Babylon declares its WebGL2
// beauty output immediately before main, so writing gl_FragColor from an
// earlier helper would be rewritten to glFragColor before that declaration.
// Returning the shaded value also gives the auxiliary and beauty variants one
// identical shading path.
void painterlySurfaceFrame(
  out vec3 N,
  out vec3 V,
  out float edgeMask
) {
  vec3 localNormal = showcaseProceduralNormal(
    vLocalPos,
    vLocalNormal,
    uBevelAmount,
    uBevelShape,
    uBevelHalfExtents
  );
  N = normalize(mat3(world) * localNormal);
  edgeMask = showcaseProceduralEdgeMask(
    vLocalPos,
    vLocalNormal,
    uBevelAmount,
    uBevelShape,
    uBevelHalfExtents
  );
  // V points from the surface toward the camera; reflect() expects the
  // incident direction (camera toward surface), hence reflect(-V, N).
  V = normalize(cameraPosition - vWorldPos);
}

// The bloom-only MRT variant needs the same procedural normal and authored
// highlight layers as beauty, but not the diffuse/base-color or reflected
// source image. Keeping this as a separate compile-time entry point lets the
// GLSL compiler eliminate both 25-sample Kuwahara filters and their samplers.
vec3 shadePainterlyBloomSource() {
  vec3 N;
  vec3 V;
  float edgeMask;
  painterlySurfaceFrame(N, V, edgeMask);

  vec3 regularSpecular;
  vec3 exaggeratedSpecular;
  painterlySpecularLayers(
    N,
    V,
    edgeMask,
    regularSpecular,
    exaggeratedSpecular
  );
  return painterlySelectiveBloomEmission(
    regularSpecular,
    exaggeratedSpecular
  );
}

vec4 shadePainterly(out vec3 selectiveBloomEmission) {
  selectiveBloomEmission = vec3(0.0);

  vec3 N;
  vec3 V;
  float edgeMask;
  painterlySurfaceFrame(N, V, edgeMask);

  vec3 R = reflect(-V, N);
  int mode = int(uViewMode + 0.5);

  if (mode == 10) {
    return vec4(vec3(edgeMask), 1.0);
  }
  if (mode == 11) {
    vec3 regularSpecular;
    vec3 exaggeratedSpecular;
    painterlySpecularLayers(
      N,
      V,
      edgeMask,
      regularSpecular,
      exaggeratedSpecular
    );
    return vec4(exaggeratedSpecular, 1.0);
  }
  if (mode == 12) {
    vec3 regularSpecular;
    vec3 exaggeratedSpecular;
    painterlySpecularLayers(
      N,
      V,
      edgeMask,
      regularSpecular,
      exaggeratedSpecular
    );
    return vec4(
      painterlySelectiveBloomEmission(
        regularSpecular,
        exaggeratedSpecular
      ),
      1.0
    );
  }

  if (mode == 1) {
    // Raw probe lookup — no filter, no banding.
    return vec4(sampleReflection(R), 1.0);
  }

  // Schlick's Fresnel approximation: reflectivity rises from F0 (looking
  // straight at the surface) to 1.0 at grazing angles. F0 = 0.04 is the
  // physical value for a dielectric clearcoat — car paint is only ~4%
  // reflective face-on; the mirror look lives at the silhouette. Computed
  // BEFORE the reflection so low-contribution pixels can skip the filter.
  // With Fresnel DISABLED the blend collapses to the flat, view-independent
  // uFlatReflectivity — the smooth rim gradient disappears entirely.
  float cosTheta = clamp(dot(N, V), 0.0, 1.0);
  float schlick = uF0 + (1.0 - uF0) * pow(1.0 - cosTheta, uFresnelExp);
  float fresnel = mix(uFlatReflectivity, schlick, uFresnelEnabled);

  // --- scalar layer inspectors (grayscale) ---------------------------------
  if (mode == 3) {
    // The Fresnel blend factor: a SMOOTH gradient by design — it is the
    // usual suspect when composite view still shows a soft ramp.
    return vec4(vec3(fresnel), 1.0);
  }
  if (mode == 4) {
    return vec4(vec3(sunAngleGradient(N)), 1.0);
  }
  if (mode == 5) {
    // The actual banded diffuse COLORS the composite consumes (wobble incl).
    float t = sunAngleGradient(N) + bandWobbleOffset(N, 71.3) / max(uDiffuseBands - 1.0, 1.0);
    return vec4(bandedDiffuseColor(t), 1.0);
  }
  if (mode == 6) {
    // The angle-space gradient the banding actually consumes.
    return vec4(vec3(specularGradient(N, V)), 1.0);
  }
  if (mode == 7) {
    // The actual banded specular COLORS the composite consumes (wobble incl).
    float t = specularGradient(N, V) + bandWobbleOffset(N, 13.7) / max(uSpecBands - 1.0, 1.0);
    return vec4(bandedSpecColor(t), 1.0);
  }
  if (mode == 8) {
    // The banded lighting composite BEFORE its Kuwahara filter.
    return vec4(lightingComposite(N, V, surfaceBaseColor()), 1.0);
  }
  if (mode == 9) {
    // Filtered diffuse with the final specular overlay on top.
    vec3 baseColor = surfaceBaseColor();
    vec3 centerLight;
    vec3 filteredLight = kuwaharaLighting(R, V, baseColor, centerLight);
    return vec4(
      mix(centerLight, filteredLight, uLightKuwahara)
        + specularOverlay(N, V) * uSpecularStrength,
      1.0
    );
  }

  // Stylization step 1: Kuwahara-filter the reflected image. Blending by
  // uKuwahara reuses the window's center sample, so partial strength costs
  // nothing extra. In composite view, pixels where Fresnel makes the
  // reflection invisible skip the 25-tap window entirely.
  bool wantFilter = uKuwahara > 0.001 && (mode == 2 || fresnel > 0.03);
  vec3 reflection;
  if (wantFilter) {
    vec3 centerSample;
    vec3 filtered = kuwaharaReflection(R, centerSample);
    reflection = mix(centerSample, filtered, uKuwahara);
  } else {
    reflection = blurredReflection(R);
  }

  // Artistic environment gain is deliberately downstream of Raw Reflection
  // so mode 1 remains a trustworthy one-to-one probe diagnostic.
  reflection *= uReflectionIntensity;

  // Stylization step 2: flatten the reflection into painted bands.
  reflection = bandReflection(reflection);

  if (mode == 2) {
    // Stylized-reflection view: the full painted reflection across the whole
    // body, before the Fresnel composite hides it face-on.
    return vec4(reflection, 1.0);
  }

  // Filter only the diffuse surface image. Specular is added after every
  // environment/diffuse operation as a normalized final overlay.
  vec3 baseColor = surfaceBaseColor();
  vec3 litColor;
  if (uLightKuwahara > 0.001) {
    vec3 centerLight;
    vec3 filteredLight = kuwaharaLighting(R, V, baseColor, centerLight);
    litColor = mix(centerLight, filteredLight, uLightKuwahara);
  } else {
    litColor = diffuseComposite(N, baseColor);
  }

  // Clearcoat is a dielectric: it reflects without tinting, so the
  // reflection is BLENDED over the lit surface by Fresnel weight —
  // never multiplied by it. A red car reflects a blue sky as blue.
  vec3 regularSpecular;
  vec3 exaggeratedSpecular;
  painterlySpecularLayers(
    N,
    V,
    edgeMask,
    regularSpecular,
    exaggeratedSpecular
  );
  vec3 result = mix(litColor, reflection, fresnel);
  result += regularSpecular;
  result += exaggeratedSpecular;
  result = mix(result, uBorderColor, inwardBorderMask(N, V));

  selectiveBloomEmission = painterlySelectiveBloomEmission(
    regularSpecular,
    exaggeratedSpecular
  );
  return vec4(result, 1.0);
}

void main() {
#ifdef PAINTERLY_AUXILIARY_BLOOM_SOURCE
  // Bloom-only rendering writes a compact emission + packed-metadata MRT.
  vec3 selectiveBloomEmission = shadePainterlyBloomSource();
  showcaseWriteBloomSource(
    selectiveBloomEmission,
    1.0,
    vViewDepth,
    uObjectId
  );
#else
  vec3 selectiveBloomEmission;
  vec4 painterlyColor = shadePainterly(selectiveBloomEmission);

#ifdef PAINTERLY_AUXILIARY
  // The MRT is cleared to zero, so MSAA resolve stores value*coverage in the
  // value attachments and coverage in attachment 2. Depth and coverage stay
  // separate so silhouettes reconstruct without treating coverage*depth as
  // view depth.
  showcaseWriteEffectsSource(
    painterlyColor.rgb,
    selectiveBloomEmission,
    painterlyColor.a,
    vViewDepth,
    uObjectId
  );
#else
  gl_FragColor = painterlyColor;
#endif
#endif
}
`;

// ---------------------------------------------------------------------------
// Params + material factory
// ---------------------------------------------------------------------------

// Pipeline layers inspectable via viewMode, in shader index order.
export const VIEW_MODES = [
  'composite',
  'raw-reflection',
  'stylized-reflection',
  'fresnel',
  'diffuse-raw',
  'diffuse-banded',
  'specular-raw',
  'specular-banded',
  'lighting-unfiltered',
  'lighting-filtered',
  'edge-mask',
  'exaggerated-specular',
  'specular-bloom-source',
] as const;

export type ViewMode = (typeof VIEW_MODES)[number];

export interface PainterlyParams {
  baseColor: string;
  borderColor: string;
  borderThicknessPixels: number;
  borderBleedPixels: number;
  f0: number;
  fresnelExponent: number;
  fresnelEnabled: boolean;
  flatReflectivity: number;
  reflectionIntensity: number;
  sunAzimuthDegrees: number;
  sunElevationDegrees: number;
  ambientColor: string;
  glossiness: number;
  specularStrength: number;
  exaggeratedSpecularAmount: number;
  exaggeratedSpecularTint: string;
  regularSpecularBloom: number;
  exaggeratedSpecularBloom: number;
  specularBloomRadius: number;
  finalKuwaharaStrength: number;
  finalKuwaharaRadiusPixels: number;
  diffuseStrength: number;
  bandWobble: number;
  bandWobbleScale: number;
  specularRoughness: number;
  specularBands: number;
  specularBandSoftness: number;
  diffuseBands: number;
  diffuseBandSoftness: number;
  reflectionRoughness: number;
  diffuseRampStops: number;
  diffuseStop0: string;
  diffuseStop1: string;
  diffuseStop2: string;
  diffuseStop3: string;
  diffuseStop4: string;
  diffuseStop5: string;
  specularRampStops: number;
  specularStop0: string;
  specularStop1: string;
  specularStop2: string;
  specularStop3: string;
  specularStop4: string;
  specularStop5: string;
  viewMode: ViewMode;
  bandCount: number;
  bandSoftness: number;
  bandStrength: number;
  kuwahara: number;
  kuwaharaRadius: number;
  lightingKuwahara: number;
  lightingKuwaharaRadius: number;
}

// User-tuned baseline (2026-07-26): warm exaggerated highlights, balanced
// bloom, Fresnel disabled, and authored diffuse/specular color ramps.
export const DEFAULT_PAINTERLY_PARAMS: PainterlyParams = {
  baseColor: '#ffffff',
  borderColor: '#557682',
  borderThicknessPixels: 0,
  borderBleedPixels: 2,
  f0: 0.04,
  fresnelExponent: 1.5,
  fresnelEnabled: false,
  flatReflectivity: 0.5,
  reflectionIntensity: 1.8,
  sunAzimuthDegrees: 297,
  sunElevationDegrees: 78,
  ambientColor: '#505358',
  glossiness: 0.1,
  specularStrength: 2.6,
  exaggeratedSpecularAmount: 0.61,
  exaggeratedSpecularTint: '#ffa970',
  regularSpecularBloom: 1.1,
  exaggeratedSpecularBloom: 1.1,
  specularBloomRadius: 32,
  finalKuwaharaStrength: 0,
  finalKuwaharaRadiusPixels: 1,
  diffuseStrength: 0.18,
  bandWobble: 0.065,
  bandWobbleScale: 6.5,
  specularRoughness: 0.7,
  specularBands: 4,
  specularBandSoftness: 0.53,
  diffuseBands: 8,
  diffuseBandSoftness: 0.53,
  reflectionRoughness: 0.29,
  diffuseRampStops: 5,
  diffuseStop0: '#213a3f',
  diffuseStop1: '#273844',
  diffuseStop2: '#5f7586',
  diffuseStop3: '#798b8b',
  diffuseStop4: '#bcc7c7',
  diffuseStop5: '#d6d6d6',
  specularRampStops: 2,
  specularStop0: '#000000',
  specularStop1: '#ffd79e',
  specularStop2: '#ffeb85',
  specularStop3: '#ffe18f',
  specularStop4: '#ffecb8',
  specularStop5: '#ffe3bd',
  viewMode: 'composite',
  bandCount: 5,
  bandSoftness: 0.26,
  bandStrength: 0,
  kuwahara: 0.5,
  kuwaharaRadius: 0.005,
  lightingKuwahara: 0.53,
  lightingKuwaharaRadius: 0.02,
};

export function applyPainterlyParams(material: ShaderMaterial, params: PainterlyParams): void {
  material.setColor3('uBaseColor', Color3.FromHexString(params.baseColor));
  material.setColor3('uBorderColor', Color3.FromHexString(params.borderColor));
  material.setFloat('uBorderBleedPixels', params.borderBleedPixels);
  material.setFloat('uF0', params.f0);
  material.setFloat('uFresnelExp', params.fresnelExponent);
  material.setFloat('uFresnelEnabled', params.fresnelEnabled ? 1 : 0);
  material.setFloat('uFlatReflectivity', params.flatReflectivity);
  material.setFloat('uReflectionIntensity', params.reflectionIntensity);
  const azimuth = (params.sunAzimuthDegrees * Math.PI) / 180;
  const elevation = (params.sunElevationDegrees * Math.PI) / 180;
  // Sun DIRECTION here points toward the sun (the scene light stores the
  // opposite convention — light travel direction).
  material.setVector3(
    'uSunDir',
    new Vector3(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth),
    ),
  );
  material.setColor3('uAmbientCol', Color3.FromHexString(params.ambientColor));
  const flattenRamp = (stops: string[]): number[] => {
    const flat: number[] = [];
    for (const hex of stops) {
      const color = Color3.FromHexString(hex);
      flat.push(color.r, color.g, color.b);
    }
    return flat;
  };
  material.setFloat('uDiffuseRampCount', params.diffuseRampStops);
  material.setArray3(
    'uDiffuseRamp',
    flattenRamp([
      params.diffuseStop0,
      params.diffuseStop1,
      params.diffuseStop2,
      params.diffuseStop3,
      params.diffuseStop4,
      params.diffuseStop5,
    ]),
  );
  material.setFloat('uSpecRampCount', params.specularRampStops);
  material.setArray3(
    'uSpecRamp',
    flattenRamp([
      params.specularStop0,
      params.specularStop1,
      params.specularStop2,
      params.specularStop3,
      params.specularStop4,
      params.specularStop5,
    ]),
  );
  material.setFloat('uGlossiness', params.glossiness);
  material.setFloat('uSpecularStrength', params.specularStrength);
  material.setFloat('uExaggeratedSpecularAmount', params.exaggeratedSpecularAmount);
  material.setColor3(
    'uExaggeratedSpecularTint',
    Color3.FromHexString(params.exaggeratedSpecularTint),
  );
  material.setFloat('uRegularSpecularBloom', params.regularSpecularBloom);
  material.setFloat('uExaggeratedSpecularBloom', params.exaggeratedSpecularBloom);
  material.setFloat('uDiffuseStrength', params.diffuseStrength);
  material.setFloat('uBandWobble', params.bandWobble);
  material.setFloat('uBandWobbleScale', params.bandWobbleScale);
  material.setFloat('uSpecRoughness', params.specularRoughness);
  material.setFloat('uSpecBands', params.specularBands);
  material.setFloat('uSpecBandSoftness', params.specularBandSoftness);
  material.setFloat('uDiffuseBands', params.diffuseBands);
  material.setFloat('uDiffuseBandSoftness', params.diffuseBandSoftness);
  material.setFloat('uReflRoughness', params.reflectionRoughness);
  material.setFloat('uViewMode', Math.max(VIEW_MODES.indexOf(params.viewMode), 0));
  material.setFloat('uBandCount', params.bandCount);
  material.setFloat('uBandSoftness', params.bandSoftness);
  material.setFloat('uBandStrength', params.bandStrength);
  material.setFloat('uKuwahara', params.kuwahara);
  material.setFloat('uKuwaharaRadius', params.kuwaharaRadius);
  material.setFloat('uLightKuwahara', params.lightingKuwahara);
  material.setFloat('uLightKuwaharaRadius', params.lightingKuwaharaRadius);
}

const painterlyBaseColorFallbackTextures = new WeakMap<Scene, RawTexture>();

function painterlyBaseColorFallbackTexture(scene: Scene): RawTexture {
  const existing = painterlyBaseColorFallbackTextures.get(scene);
  if (existing) return existing;
  const texture = RawTexture.CreateRGBATexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    scene,
    false,
    false,
  );
  texture.name = 'painterly-base-color-fallback';
  painterlyBaseColorFallbackTextures.set(scene, texture);
  return texture;
}

/**
 * Select an optional UV-mapped base-color texture.
 *
 * The texture replaces `PainterlyParams.baseColor` when present. Passing
 * `null` restores the original solid-color path without rebuilding the
 * material. Texture ownership remains with the caller.
 */
export function setPainterlyBaseColorTexture(
  material: ShaderMaterial,
  texture: BaseTexture | null,
): void {
  // Keep the 2D sampler explicitly bound even when the solid-color branch is
  // active. Otherwise it aliases the cubemap sampler's default texture unit;
  // WebGL rejects the draw because one unit cannot serve sampler2D and
  // samplerCube simultaneously. The removed textured showcase asset used to
  // mask this by incidentally binding uBaseColorTex for the shared effect.
  material.setTexture(
    'uBaseColorTex',
    texture ?? painterlyBaseColorFallbackTexture(material.getScene()),
  );
  material.setFloat('uBaseColorTextureEnabled', texture ? 1 : 0);
}

export function applyPainterlyBevelNormal(
  material: ShaderMaterial,
  profile: ShowcaseBevelNormalProfile,
  amount: number,
): void {
  material.setFloat('uBevelAmount', Math.max(0, amount));
  material.setFloat('uBevelShape', profile.shape);
  material.setVector3(
    'uBevelHalfExtents',
    new Vector3(
      profile.halfExtents[0],
      profile.halfExtents[1],
      profile.halfExtents[2],
    ),
  );
}

export type PainterlyAuxiliaryMode = 'full' | 'bloom-source';

export interface PainterlyReflectionMaterialOptions {
  /**
   * Optional UV-mapped albedo. It replaces the solid `baseColor` in the
   * diffuse layer while leaving reflections and specular overlays unchanged.
   */
  baseColorTexture?: BaseTexture | null;
  /**
   * Backward-compatible shorthand for `auxiliaryMode: 'full'`.
   * Beauty materials leave this disabled and write the regular framebuffer.
   */
  auxiliary?: boolean;
  /**
   * Emit the consolidated five-attachment screen-effect source contract.
   *
   * `full` shades and writes source color for final Kuwahara and diagnostics.
   * `bloom-source` writes a two-attachment emission plus packed
   * coverage/depth/id contract, avoiding reflection and lighting Kuwahara.
   */
  auxiliaryMode?: PainterlyAuxiliaryMode;
  /**
   * Stable normalized identifier written to the auxiliary object-id target.
   * Zero is reserved for the cleared background.
   */
  objectId?: number;
  /**
   * Scene-owned frame snapshot. Supplying it removes this material's
   * per-instance before-render observer; all beauty and auxiliary variants
   * then consume exactly the same camera/viewport values for the frame.
   */
  frameUniforms?: FrameUniforms;
}

export function createPainterlyReflectionMaterial(
  scene: Scene,
  reflectionTexture: BaseTexture,
  options: PainterlyReflectionMaterialOptions = {},
): ShaderMaterial {
  const auxiliaryMode =
    options.auxiliaryMode ?? (options.auxiliary ? 'full' : null);
  const defines =
    auxiliaryMode === 'bloom-source'
      ? ['PAINTERLY_AUXILIARY', 'PAINTERLY_AUXILIARY_BLOOM_SOURCE']
      : auxiliaryMode === 'full'
        ? ['PAINTERLY_AUXILIARY']
        : [];
  const material = new ShaderMaterial(
    auxiliaryMode === 'bloom-source'
      ? 'painterly-reflection-bloom-source'
      : auxiliaryMode === 'full'
        ? 'painterly-reflection-auxiliary'
        : 'painterly-reflection',
    scene,
    { vertexSource: VERT_SRC, fragmentSource: FRAG_SRC },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: [
        'world',
        'worldView',
        'worldViewProjection',
        'cameraPosition',
        'uBevelAmount',
        'uBevelShape',
        'uBevelHalfExtents',
        'uBaseColor',
        'uBaseColorTextureEnabled',
        'uBorderColor',
        'uBorderBleedPixels',
        'uCssToRenderScale',
        'uF0',
        'uFresnelExp',
        'uFresnelEnabled',
        'uFlatReflectivity',
        'uReflectionIntensity',
        'uSunDir',
        'uAmbientCol',
        'uDiffuseRamp',
        'uDiffuseRampCount',
        'uSpecRamp',
        'uSpecRampCount',
        'uGlossiness',
        'uSpecularStrength',
        'uExaggeratedSpecularAmount',
        'uExaggeratedSpecularTint',
        'uRegularSpecularBloom',
        'uExaggeratedSpecularBloom',
        'uObjectId',
        'uDiffuseStrength',
        'uBandWobble',
        'uBandWobbleScale',
        'uSpecRoughness',
        'uSpecBands',
        'uSpecBandSoftness',
        'uDiffuseBands',
        'uDiffuseBandSoftness',
        'uReflRoughness',
        'uViewMode',
        'uBandCount',
        'uBandSoftness',
        'uBandStrength',
        'uKuwahara',
        'uKuwaharaRadius',
        'uLightKuwahara',
        'uLightKuwaharaRadius',
      ],
      samplers: ['uReflectionTex', 'uBaseColorTex'],
      defines,
    },
  );
  material.setTexture('uReflectionTex', reflectionTexture);
  setPainterlyBaseColorTexture(material, options.baseColorTexture ?? null);
  material.setFloat(
    'uObjectId',
    Math.max(0, Math.min(1, options.objectId ?? 0)),
  );
  if (options.frameUniforms) {
    material.onBindObservable.add(() => {
      const effect = material.getEffect();
      if (!effect) return;
      const frame = options.frameUniforms!;
      effect.setVector3('cameraPosition', frame.cameraPosition);
      effect.setFloat('uCssToRenderScale', frame.cssViewport.w);
    });
  } else {
    // Standalone reflection demo compatibility. The main meadow renderer
    // always supplies one shared FrameUniforms instance.
    scene.onBeforeRenderObservable.add(() => {
      const camera = scene.activeCamera;
      if (camera) {
        material.setVector3('cameraPosition', camera.globalPosition);
      }
      const engine = scene.getEngine();
      const clientRect = engine.getRenderingCanvasClientRect();
      material.setFloat(
        'uCssToRenderScale',
        engine.getRenderHeight() /
          Math.max(clientRect?.height ?? engine.getRenderHeight(), 1),
      );
    });
  }
  return material;
}
