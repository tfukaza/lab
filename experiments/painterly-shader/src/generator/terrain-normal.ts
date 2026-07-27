import { compileFieldExpr } from './field-expr.js';
import type { CompiledGroundNormal } from './config.js';

export const TERRAIN_WORLD_SIZE = 256;
export const TERRAIN_NORMAL_TEXTURE_RESOLUTION = 512;

/**
 * A virtual scalar surface used only to bake ground normals and evaluate
 * illustration contour placement. It never changes geometry or physics.
 */
export interface GroundNormalField {
  key: string;
  sampleElevation: (x: number, z: number) => number;
  strength: number;
}

const FLAT_ELEVATION = (): number => 0;

export function createGroundNormalField(
  normal: CompiledGroundNormal | null,
): GroundNormalField {
  if (!normal || !Number.isFinite(normal.strength) || normal.strength <= 0) {
    return {
      key: 'flat',
      sampleElevation: FLAT_ELEVATION,
      strength: 0,
    };
  }
  const sampleField = compileFieldExpr(normal.field);
  const strength = Math.max(0, normal.strength);
  return {
    key: JSON.stringify([normal.field, strength]),
    sampleElevation: (x, z) => {
      const value = sampleField(x, z);
      return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * strength;
    },
    strength,
  };
}

/**
 * Bakes tangent-space normals from the virtual scalar field. Babylon's ground
 * tangents map tangent X to world X, tangent Y to world Z, and tangent Z to
 * world up, so RGB stores (world X, world Z, world Y). Alpha is always opaque.
 */
export function generateGroundNormalTextureData(
  field: GroundNormalField,
  resolution = TERRAIN_NORMAL_TEXTURE_RESOLUTION,
  worldSize = TERRAIN_WORLD_SIZE,
): Uint8Array {
  const safeResolution = Math.max(1, Math.round(resolution));
  const safeWorldSize = Number.isFinite(worldSize) && worldSize > 0 ? worldSize : TERRAIN_WORLD_SIZE;
  const data = new Uint8Array(safeResolution * safeResolution * 4);
  const texelToWorld = safeWorldSize / safeResolution;
  let offset = 0;
  for (let row = 0; row < safeResolution; row++) {
    const z = (row + 0.5) * texelToWorld - safeWorldSize / 2;
    for (let column = 0; column < safeResolution; column++) {
      const x = (column + 0.5) * texelToWorld - safeWorldSize / 2;
      const slopeX =
        (field.sampleElevation(x + texelToWorld, z) -
          field.sampleElevation(x - texelToWorld, z)) /
        (2 * texelToWorld);
      const slopeZ =
        (field.sampleElevation(x, z + texelToWorld) -
          field.sampleElevation(x, z - texelToWorld)) /
        (2 * texelToWorld);
      const inverseLength = 1 / Math.hypot(slopeX, 1, slopeZ);
      // Tangent-space X, Y, Z = world X, world Z, world up.
      data[offset] = Math.round((-slopeX * inverseLength * 0.5 + 0.5) * 255);
      data[offset + 1] = Math.round((-slopeZ * inverseLength * 0.5 + 0.5) * 255);
      data[offset + 2] = Math.round((inverseLength * 0.5 + 0.5) * 255);
      data[offset + 3] = 255;
      offset += 4;
    }
  }
  return data;
}
