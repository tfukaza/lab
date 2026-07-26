import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';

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

uniform mat4 world;
uniform mat4 worldViewProjection;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  // Everything downstream (reflection vectors, Fresnel) happens in world
  // space, so hand the fragment shader world-space position and normal.
  vec4 worldPos = world * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;

  // mat3(world) drops translation, keeping only rotation+scale. Strictly the
  // normal should use the inverse-transpose to survive non-uniform scaling,
  // but every mesh here is uniformly scaled, where the two are equivalent.
  vWorldNormal = normalize(mat3(world) * normal);

  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

// ---------------------------------------------------------------------------
// FRAG_SRC
// ---------------------------------------------------------------------------
const FRAG_SRC = /* glsl */ `
precision highp float;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

uniform vec3 cameraPosition;

// Paint
uniform vec3 uBaseColor;
uniform float uF0;
uniform float uFresnelExp;

// Light (uSunDir points TOWARD the sun)
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmbientCol;
uniform float uGlossiness;     // strength of the clearcoat sun glint
uniform float uSpecRoughness;  // highlight roughness: 0 = tight glint, 1 = broad sheen
uniform float uReflRoughness;  // reflection-image roughness (strong response, see below)

// View / stylization
uniform float uViewMode;      // 0 = composite, 1 = raw reflection, 2 = stylized reflection
uniform float uBandCount;     // number of quantization bands
uniform float uBandSoftness;  // smoothstep width of band boundaries
uniform float uBandStrength;  // 0 = unbanded, 1 = fully banded
uniform float uKuwahara;      // Kuwahara filter strength on the reflected image
uniform float uKuwaharaRadius; // Kuwahara window size (radians of direction offset)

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

  float bestVariance = 1e30;
  vec3 bestMean = centerSample;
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
    if (variance < bestVariance) {
      bestVariance = variance;
      bestMean = mean;
    }
  }
  return bestMean;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  // V points from the surface toward the camera; reflect() expects the
  // incident direction (camera toward surface), hence reflect(-V, N).
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 R = reflect(-V, N);

  if (uViewMode > 0.5 && uViewMode < 1.5) {
    // Raw A/B view: the untouched probe lookup — no filter, no banding.
    gl_FragColor = vec4(sampleReflection(R), 1.0);
    return;
  }

  // Schlick's Fresnel approximation: reflectivity rises from F0 (looking
  // straight at the surface) to 1.0 at grazing angles. F0 = 0.04 is the
  // physical value for a dielectric clearcoat — car paint is only ~4%
  // reflective face-on; the mirror look lives at the silhouette. Computed
  // BEFORE the reflection so low-contribution pixels can skip the filter.
  float cosTheta = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = uF0 + (1.0 - uF0) * pow(1.0 - cosTheta, uFresnelExp);

  // Stylization step 1: Kuwahara-filter the reflected image. Blending by
  // uKuwahara reuses the window's center sample, so partial strength costs
  // nothing extra. In composite view, pixels where Fresnel makes the
  // reflection invisible skip the 25-tap window entirely.
  bool wantFilter = uKuwahara > 0.001 && (uViewMode > 1.5 || fresnel > 0.03);
  vec3 reflection;
  if (wantFilter) {
    vec3 centerSample;
    vec3 filtered = kuwaharaReflection(R, centerSample);
    reflection = mix(centerSample, filtered, uKuwahara);
  } else {
    reflection = blurredReflection(R);
  }

  // Stylization step 2: flatten the reflection into painted bands.
  reflection = bandReflection(reflection);

  if (uViewMode > 1.5) {
    // Stylized-reflection view: the full painted reflection across the whole
    // body, before the Fresnel composite hides it face-on. This is the view
    // for judging the illustration look of the reflection itself.
    gl_FragColor = vec4(reflection, 1.0);
    return;
  }

  // Cheap two-term diffuse: a flat ambient plus a one-sided sun lambert.
  // Good enough to keep the paint from reading flat; not trying to be PBR.
  float lambert = max(dot(N, uSunDir), 0.0);
  vec3 diffuseLight = uAmbientCol + uSunCol * lambert;

  // Clearcoat is a dielectric: it reflects without tinting, so the
  // reflection is BLENDED over the lit base color by Fresnel weight —
  // never multiplied by it. A red car reflects a blue sky as blue.
  vec3 result = mix(uBaseColor * diffuseLight, reflection, fresnel);

  // Directional-light specular glint (Blinn-Phong): H is the half-vector
  // between the sun and view directions, and the surface flashes where the
  // normal lines up with it. Roughness maps to the pow() exponent
  // exponentially (r = 0 → ~2048, tight glint / r = 1 → ~2, broad sheen)
  // because perceived highlight size scales with the log of the exponent.
  // ADDED after the composite and sun-colored, not paint-colored: a
  // dielectric's highlight is untinted light bouncing off the clearcoat,
  // same rule as the reflection.
  vec3 H = normalize(uSunDir + V);
  float specPower = exp2(mix(11.0, 1.0, uSpecRoughness));
  float spec = pow(max(dot(N, H), 0.0), specPower);
  result += uSunCol * spec * uGlossiness * 2.0;

  gl_FragColor = vec4(result, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Params + material factory
// ---------------------------------------------------------------------------

export interface PainterlyParams {
  baseColor: string;
  f0: number;
  fresnelExponent: number;
  sunAzimuthDegrees: number;
  sunElevationDegrees: number;
  sunColor: string;
  ambientColor: string;
  glossiness: number;
  specularRoughness: number;
  reflectionRoughness: number;
  viewMode: 'composite' | 'raw-reflection' | 'stylized-reflection';
  bandCount: number;
  bandSoftness: number;
  bandStrength: number;
  kuwahara: number;
  kuwaharaRadius: number;
}

// User-tuned baseline (2026-07-25): soft-fresnel pale paint in composite
// view, near-max reflection blur with a moderately tight sun glint.
export const DEFAULT_PAINTERLY_PARAMS: PainterlyParams = {
  baseColor: '#ffe8e5',
  f0: 0.04,
  fresnelExponent: 1.5,
  // Matches the scene sun so the painterly lambert and the real shadow agree.
  sunAzimuthDegrees: 293,
  sunElevationDegrees: 63,
  sunColor: '#fffce5',
  ambientColor: '#5c6670',
  glossiness: 0.69,
  specularRoughness: 0.32,
  reflectionRoughness: 0.95,
  viewMode: 'composite',
  bandCount: 8,
  bandSoftness: 0.21,
  bandStrength: 1,
  kuwahara: 1,
  kuwaharaRadius: 0.022,
};

export function applyPainterlyParams(material: ShaderMaterial, params: PainterlyParams): void {
  material.setColor3('uBaseColor', Color3.FromHexString(params.baseColor));
  material.setFloat('uF0', params.f0);
  material.setFloat('uFresnelExp', params.fresnelExponent);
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
  material.setColor3('uSunCol', Color3.FromHexString(params.sunColor));
  material.setColor3('uAmbientCol', Color3.FromHexString(params.ambientColor));
  material.setFloat('uGlossiness', params.glossiness);
  material.setFloat('uSpecRoughness', params.specularRoughness);
  material.setFloat('uReflRoughness', params.reflectionRoughness);
  material.setFloat(
    'uViewMode',
    params.viewMode === 'raw-reflection' ? 1 : params.viewMode === 'stylized-reflection' ? 2 : 0,
  );
  material.setFloat('uBandCount', params.bandCount);
  material.setFloat('uBandSoftness', params.bandSoftness);
  material.setFloat('uBandStrength', params.bandStrength);
  material.setFloat('uKuwahara', params.kuwahara);
  material.setFloat('uKuwaharaRadius', params.kuwaharaRadius);
}

export function createPainterlyReflectionMaterial(
  scene: Scene,
  reflectionTexture: BaseTexture,
): ShaderMaterial {
  const material = new ShaderMaterial(
    'painterly-reflection',
    scene,
    { vertexSource: VERT_SRC, fragmentSource: FRAG_SRC },
    {
      attributes: ['position', 'normal'],
      uniforms: [
        'world',
        'worldViewProjection',
        'cameraPosition',
        'uBaseColor',
        'uF0',
        'uFresnelExp',
        'uSunDir',
        'uSunCol',
        'uAmbientCol',
        'uGlossiness',
        'uSpecRoughness',
        'uReflRoughness',
        'uViewMode',
        'uBandCount',
        'uBandSoftness',
        'uBandStrength',
        'uKuwahara',
        'uKuwaharaRadius',
      ],
      samplers: ['uReflectionTex'],
    },
  );
  material.setTexture('uReflectionTex', reflectionTexture);
  // ShaderMaterial does not reliably auto-bind cameraPosition; push it every
  // frame so world-space view vectors stay correct while orbiting.
  scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera;
    if (camera) material.setVector3('cameraPosition', camera.globalPosition);
  });
  return material;
}
