import { compileFieldExpr } from './field-expr.js';
import type { CompiledGroundDisplacement } from './config.js';

export const TERRAIN_WORLD_SIZE = 256;
export const TERRAIN_SUBDIVISIONS = 128;

export interface TerrainSurface {
  /** Stable rebuild key shared by the terrain mesh and every grounded layer. */
  key: string;
  /** Upward-only world-space height at an X/Z coordinate. */
  sampleHeight: (x: number, z: number) => number;
  /** Whether dynamic/interactive systems use this surface instead of y=0. */
  applyToPhysics: boolean;
  maxHeight: number;
}

export interface TerrainHeightGrid {
  subdivisions: number;
  worldSize: number;
  /**
   * Rapier heightfields consume a column-major (X-major) matrix containing
   * (subdivisions + 1)^2 vertices.
   */
  heights: Float32Array;
  minimum: number;
  maximum: number;
}

const FLAT_HEIGHT = (): number => 0;

export function createTerrainSurface(
  displacement: CompiledGroundDisplacement | null,
): TerrainSurface {
  if (!displacement || displacement.maxHeight <= 0) {
    return {
      key: 'flat',
      sampleHeight: FLAT_HEIGHT,
      applyToPhysics: false,
      maxHeight: 0,
    };
  }
  const sampleField = compileFieldExpr(displacement.field);
  const maxHeight = Math.max(0, displacement.maxHeight);
  return {
    key: JSON.stringify([displacement.field, maxHeight]),
    sampleHeight: (x, z) => {
      const value = sampleField(x, z);
      return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * maxHeight;
    },
    applyToPhysics: displacement.applyToPhysics,
    maxHeight,
  };
}

export function buildTerrainHeightGrid(
  surface: TerrainSurface,
  subdivisions = TERRAIN_SUBDIVISIONS,
  worldSize = TERRAIN_WORLD_SIZE,
): TerrainHeightGrid {
  const segments = Math.max(1, Math.round(subdivisions));
  const side = segments + 1;
  const heights = new Float32Array(side * side);
  let minimum = Number.POSITIVE_INFINITY;
  let maximum = Number.NEGATIVE_INFINITY;
  for (let column = 0; column < side; column++) {
    const x = -worldSize / 2 + (column / segments) * worldSize;
    for (let row = 0; row < side; row++) {
      const z = -worldSize / 2 + (row / segments) * worldSize;
      const height = surface.sampleHeight(x, z);
      heights[column * side + row] = height;
      minimum = Math.min(minimum, height);
      maximum = Math.max(maximum, height);
    }
  }
  return {
    subdivisions: segments,
    worldSize,
    heights,
    minimum: Number.isFinite(minimum) ? minimum : 0,
    maximum: Number.isFinite(maximum) ? maximum : 0,
  };
}

export const TERRAIN_NORMAL_TEXTURE_RESOLUTION = 512;

/**
 * Bakes per-texel world normals (RGB, encoded *0.5+0.5) plus normalized height
 * (A) across the square terrain. The illustration material reads this instead
 * of mesh normals so shading detail is independent of the vertex grid. Normals
 * are baked directly — an 8-bit height channel would band once the shader
 * finite-differences it.
 */
export function generateTerrainNormalTextureData(
  surface: TerrainSurface,
  resolution = TERRAIN_NORMAL_TEXTURE_RESOLUTION,
  worldSize = TERRAIN_WORLD_SIZE,
): Uint8Array {
  const data = new Uint8Array(resolution * resolution * 4);
  const texelToWorld = worldSize / resolution;
  const inverseMaxHeight = surface.maxHeight > 0 ? 1 / surface.maxHeight : 0;
  let offset = 0;
  for (let row = 0; row < resolution; row++) {
    const z = (row + 0.5) * texelToWorld - worldSize / 2;
    for (let column = 0; column < resolution; column++) {
      const x = (column + 0.5) * texelToWorld - worldSize / 2;
      const slopeX =
        (surface.sampleHeight(x + texelToWorld, z) - surface.sampleHeight(x - texelToWorld, z)) /
        (2 * texelToWorld);
      const slopeZ =
        (surface.sampleHeight(x, z + texelToWorld) - surface.sampleHeight(x, z - texelToWorld)) /
        (2 * texelToWorld);
      const inverseLength = 1 / Math.hypot(slopeX, 1, slopeZ);
      data[offset] = Math.round((-slopeX * inverseLength * 0.5 + 0.5) * 255);
      data[offset + 1] = Math.round((inverseLength * 0.5 + 0.5) * 255);
      data[offset + 2] = Math.round((-slopeZ * inverseLength * 0.5 + 0.5) * 255);
      data[offset + 3] = Math.round(
        Math.max(0, Math.min(1, surface.sampleHeight(x, z) * inverseMaxHeight)) * 255,
      );
      offset += 4;
    }
  }
  return data;
}

export function terrainGridHeight(
  grid: TerrainHeightGrid,
  column: number,
  row: number,
): number {
  const side = grid.subdivisions + 1;
  const x = Math.max(0, Math.min(grid.subdivisions, Math.round(column)));
  const z = Math.max(0, Math.min(grid.subdivisions, Math.round(row)));
  return grid.heights[x * side + z] ?? 0;
}

/** Bilinear world-space lookup matching the X-major Rapier grid layout. */
export function sampleTerrainGridHeight(
  grid: TerrainHeightGrid,
  worldX: number,
  worldZ: number,
): number {
  const half = grid.worldSize / 2;
  const coordinateX = Math.max(
    0,
    Math.min(
      grid.subdivisions,
      ((worldX + half) / grid.worldSize) * grid.subdivisions,
    ),
  );
  const coordinateZ = Math.max(
    0,
    Math.min(
      grid.subdivisions,
      ((worldZ + half) / grid.worldSize) * grid.subdivisions,
    ),
  );
  const minimumX = Math.floor(coordinateX);
  const minimumZ = Math.floor(coordinateZ);
  const maximumX = Math.min(grid.subdivisions, minimumX + 1);
  const maximumZ = Math.min(grid.subdivisions, minimumZ + 1);
  const fractionX = coordinateX - minimumX;
  const fractionZ = coordinateZ - minimumZ;
  const near = terrainGridHeight(grid, minimumX, minimumZ) * (1 - fractionX)
    + terrainGridHeight(grid, maximumX, minimumZ) * fractionX;
  const far = terrainGridHeight(grid, minimumX, maximumZ) * (1 - fractionX)
    + terrainGridHeight(grid, maximumX, maximumZ) * fractionX;
  return near * (1 - fractionZ) + far * fractionZ;
}
