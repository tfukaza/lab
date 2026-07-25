import type { LightingSettings } from './config.js';
import {
  sampleTerrainGridHeight,
  type TerrainHeightGrid,
} from './terrain-displacement.js';

export interface TerrainShadowMaskSettings {
  bias: number;
  softness: number;
  maxDistance: number;
}

export interface TerrainShadowMaskData {
  data: Uint8Array;
  resolution: number;
  /** Average shadow-mask value in the normalized 0-1 range. */
  shadowCoverage: number;
}

export interface TerrainLightDirection {
  x: number;
  y: number;
  z: number;
}

const EPSILON = 1e-6;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

/** Converts the environment's author-facing angles into a point-to-sun vector. */
export function terrainSunDirection(
  lighting: Pick<LightingSettings, 'sunAzimuth' | 'sunElevation'>,
): TerrainLightDirection {
  const azimuth = (lighting.sunAzimuth * Math.PI) / 180;
  const elevation = (lighting.sunElevation * Math.PI) / 180;
  return {
    x: Math.cos(elevation) * Math.cos(azimuth),
    y: Math.sin(elevation),
    z: Math.cos(elevation) * Math.sin(azimuth),
  };
}

export function terrainShadowSettings(
  lighting: Pick<
    LightingSettings,
    'terrainShadowBias' | 'terrainShadowSoftness' | 'terrainShadowDistance'
  >,
): TerrainShadowMaskSettings {
  return {
    bias: lighting.terrainShadowBias,
    softness: lighting.terrainShadowSoftness,
    maxDistance: lighting.terrainShadowDistance,
  };
}

/** Soft binary threshold used to turn terrain/ray clearance into a mask value. */
export function terrainShadowAmount(
  maximumClearance: number,
  bias: number,
  softness: number,
): number {
  if (!Number.isFinite(maximumClearance)) return 0;
  const safeBias = Math.max(0, Number.isFinite(bias) ? bias : 0);
  const safeSoftness = Math.max(0, Number.isFinite(softness) ? softness : 0);
  if (safeSoftness <= EPSILON) return maximumClearance > safeBias ? 1 : 0;
  const progress = clamp01(
    (maximumClearance - (safeBias - safeSoftness)) / (safeSoftness * 2),
  );
  return progress * progress * (3 - 2 * progress);
}

/**
 * Builds a world-aligned terrain-only visibility texture.
 *
 * Each texel starts on the displaced surface and walks toward the sun. Any
 * later height sample above that rising ray contributes occlusion. Scene
 * meshes are deliberately absent, so this remains stable under foliage,
 * interaction and prop changes.
 */
export function generateTerrainShadowMaskData(
  grid: TerrainHeightGrid,
  lightDirection: TerrainLightDirection,
  settings: TerrainShadowMaskSettings,
): TerrainShadowMaskData {
  const resolution = Math.max(1, grid.subdivisions);
  const data = new Uint8Array(resolution * resolution * 4);
  for (let offset = 3; offset < data.length; offset += 4) data[offset] = 255;

  const directionLength = Math.hypot(
    lightDirection.x,
    lightDirection.y,
    lightDirection.z,
  );
  const horizontalLength = Math.hypot(lightDirection.x, lightDirection.z);
  if (
    directionLength <= EPSILON ||
    horizontalLength <= EPSILON ||
    lightDirection.y <= 0 ||
    grid.maximum - grid.minimum <= EPSILON
  ) {
    return { data, resolution, shadowCoverage: 0 };
  }

  const directionX = lightDirection.x / horizontalLength;
  const directionZ = lightDirection.z / horizontalLength;
  const raySlope = lightDirection.y / horizontalLength;
  const texelSize = grid.worldSize / resolution;
  const stepDistance = Math.max(0.25, texelSize * 0.5);
  const safeBias = Math.max(0, Number.isFinite(settings.bias) ? settings.bias : 0);
  const safeSoftness = Math.max(
    0,
    Number.isFinite(settings.softness) ? settings.softness : 0,
  );
  const configuredDistance = Math.max(
    0,
    Math.min(
      grid.worldSize,
      Number.isFinite(settings.maxDistance) ? settings.maxDistance : 0,
    ),
  );
  // Once the ray has risen beyond the full terrain height range it cannot
  // encounter a future blocker. This is especially important at noon, where
  // a 128-unit authored trace usually collapses to one or two samples.
  const possibleOccluderDistance = Math.max(
    0,
    (grid.maximum - grid.minimum - safeBias + safeSoftness) / raySlope,
  );
  const maximumDistance = Math.min(configuredDistance, possibleOccluderDistance);
  const maximumSteps = Math.ceil(maximumDistance / stepDistance);
  const half = grid.worldSize / 2;
  let shadowTotal = 0;
  let byteOffset = 0;

  for (let row = 0; row < resolution; row++) {
    const originZ = (row + 0.5) * texelSize - half;
    for (let column = 0; column < resolution; column++) {
      const originX = (column + 0.5) * texelSize - half;
      const originHeight = sampleTerrainGridHeight(grid, originX, originZ);
      let maximumClearance = Number.NEGATIVE_INFINITY;
      let fullyShadowed = false;

      for (let step = 1; step <= maximumSteps; step++) {
        const distance = Math.min(maximumDistance, step * stepDistance);
        const sampleX = originX + directionX * distance;
        const sampleZ = originZ + directionZ * distance;
        if (sampleX < -half || sampleX > half || sampleZ < -half || sampleZ > half)
          break;
        const rayHeight = originHeight + raySlope * distance;
        maximumClearance = Math.max(
          maximumClearance,
          sampleTerrainGridHeight(grid, sampleX, sampleZ) - rayHeight,
        );
        if (maximumClearance >= safeBias + safeSoftness) {
          fullyShadowed = true;
          break;
        }
        if (distance >= maximumDistance) break;
      }

      const amount = fullyShadowed
        ? 1
        : terrainShadowAmount(maximumClearance, safeBias, safeSoftness);
      const byte = Math.round(amount * 255);
      data[byteOffset] = byte;
      data[byteOffset + 1] = byte;
      data[byteOffset + 2] = byte;
      shadowTotal += amount;
      byteOffset += 4;
    }
  }

  return {
    data,
    resolution,
    shadowCoverage: shadowTotal / (resolution * resolution),
  };
}
