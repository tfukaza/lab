import type { IllustrationGroundSettings, LightingSettings } from './config.js';

// ---------------------------------------------------------------------------
// CPU twins of the illustration shading GLSL (illustration-material.ts).
// Used for world-space blade placement along the band contours. Bit-exactness
// with the GPU is NOT required here — these weight *placement* only; color
// matching comes from the blade shader sampling the same textures as the
// terrain.
// ---------------------------------------------------------------------------

export interface Direction3 {
  x: number;
  y: number;
  z: number;
}

function fract(value: number): number {
  return value - Math.floor(value);
}

function smoothstep01(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

function mix(a: number, b: number, amount: number): number {
  return a + (b - a) * amount;
}

/** TS mirror of the GLSL `ilHash21`. */
export function ilHash21(x: number, z: number): number {
  return fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453123);
}

/** TS mirror of the GLSL `ilValueNoise`. */
export function ilValueNoise(x: number, z: number): number {
  const cellX = Math.floor(x);
  const cellZ = Math.floor(z);
  const fx = smoothstep01(x - cellX);
  const fz = smoothstep01(z - cellZ);
  const a = ilHash21(cellX, cellZ);
  const b = ilHash21(cellX + 1, cellZ);
  const c = ilHash21(cellX, cellZ + 1);
  const d = ilHash21(cellX + 1, cellZ + 1);
  return mix(mix(a, b, fx), mix(c, d, fx), fz);
}

/** TS mirror of the GLSL `ilFbm` (3 fixed octaves). */
export function ilFbm(x: number, z: number): number {
  return (
    ilValueNoise(x, z) * 0.5714
    + ilValueNoise(x * 2, z * 2) * 0.2857
    + ilValueNoise(x * 4, z * 4) * 0.1429
  );
}

/** Mirror of the material's terminator placement: flat-ground response + offset. */
export function illustrationBandThreshold(
  lighting: Pick<LightingSettings, 'sunElevation'>,
  bandOffset: number,
): number {
  const flatResponse = Math.max(0, Math.sin((lighting.sunElevation * Math.PI) / 180));
  return Math.max(0.15, flatResponse + bandOffset);
}

const NORMAL_SAMPLE_STEP = 0.5;

/**
 * Signed distance (in band-value units) from the jagged terminator: positive
 * is the lit side, negative the shade side. Mirrors the fragment shader's
 * `dot(normal, toSun) - threshold + jag` with the same central-difference
 * ground normal the terrain normal bake uses.
 */
export function illustrationBandSignedValue(
  x: number,
  z: number,
  sampleHeight: (x: number, z: number) => number,
  toSun: Direction3,
  threshold: number,
  settings: Pick<IllustrationGroundSettings, 'jagScale' | 'jagStrength'>,
): number {
  const slopeX =
    (sampleHeight(x + NORMAL_SAMPLE_STEP, z) - sampleHeight(x - NORMAL_SAMPLE_STEP, z))
    / (2 * NORMAL_SAMPLE_STEP);
  const slopeZ =
    (sampleHeight(x, z + NORMAL_SAMPLE_STEP) - sampleHeight(x, z - NORMAL_SAMPLE_STEP))
    / (2 * NORMAL_SAMPLE_STEP);
  const inverseLength = 1 / Math.hypot(slopeX, 1, slopeZ);
  const facing =
    (-slopeX * toSun.x + toSun.y - slopeZ * toSun.z) * inverseLength;
  const jagFrequency = 1 / Math.max(0.25, settings.jagScale);
  const jag = (ilFbm(x * jagFrequency, z * jagFrequency) - 0.5) * settings.jagStrength;
  return facing - threshold + jag;
}

const CREST_SAMPLE_STEP = 0.75;
const CREST_GAIN = 5;

/**
 * Convex-crest response: the negative Laplacian of the height field, scaled.
 * High on clump tops and ridge lines (the places that read as silhouettes),
 * near zero on flats and negative (clamped away) in valleys.
 */
export function illustrationCrestWeight(
  x: number,
  z: number,
  sampleHeight: (x: number, z: number) => number,
  crestStrength: number,
): number {
  const center = sampleHeight(x, z);
  const laplacian =
    (sampleHeight(x + CREST_SAMPLE_STEP, z)
      + sampleHeight(x - CREST_SAMPLE_STEP, z)
      + sampleHeight(x, z + CREST_SAMPLE_STEP)
      + sampleHeight(x, z - CREST_SAMPLE_STEP)
      - 4 * center)
    / (CREST_SAMPLE_STEP * CREST_SAMPLE_STEP);
  return Math.max(0, Math.min(1, -laplacian * crestStrength * CREST_GAIN));
}

/**
 * Placement weight for illustration-mode blades: 1 everywhere at contourFocus
 * 0; at focus 1 only terminator neighborhoods (both sides) and convex crests
 * keep their blades.
 */
export function contourPlacementWeight(
  x: number,
  z: number,
  sampleHeight: (x: number, z: number) => number,
  toSun: Direction3,
  threshold: number,
  settings: Pick<
    IllustrationGroundSettings,
    'contourFocus' | 'contourWidth' | 'crestStrength' | 'jagScale' | 'jagStrength'
  >,
): number {
  const signedValue = illustrationBandSignedValue(x, z, sampleHeight, toSun, threshold, settings);
  const terminator =
    1 - smoothstep01(Math.abs(signedValue) / Math.max(0.005, settings.contourWidth));
  const crest = illustrationCrestWeight(x, z, sampleHeight, settings.crestStrength);
  const focus = Math.max(0, Math.min(1, settings.contourFocus));
  return mix(1, Math.max(terminator, crest), focus);
}
/** Converts the environment's author-facing angles into a point-to-sun vector. */
export function terrainSunDirection(
  lighting: Pick<LightingSettings, 'sunAzimuth' | 'sunElevation'>,
): Direction3 {
  const azimuth = (lighting.sunAzimuth * Math.PI) / 180;
  const elevation = (lighting.sunElevation * Math.PI) / 180;
  return {
    x: Math.cos(elevation) * Math.cos(azimuth),
    y: Math.sin(elevation),
    z: Math.cos(elevation) * Math.sin(azimuth),
  };
}
