import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildTerrainHeightGrid } from '../src/generator/terrain-displacement.js';
import {
  generateTerrainShadowMaskData,
  terrainShadowAmount,
  terrainSunDirection,
} from '../src/generator/terrain-shadow-mask.js';

const SETTINGS = { bias: 0.04, softness: 0.02, maxDistance: 8 };

function maskValue(
  mask: ReturnType<typeof generateTerrainShadowMaskData>,
  column: number,
  row: number,
): number {
  return mask.data[(row * mask.resolution + column) * 4] ?? 0;
}

describe('terrain-only shadow mask', () => {
  it('keeps flat terrain fully illuminated', () => {
    const grid = buildTerrainHeightGrid(
      {
        key: 'flat',
        sampleHeight: () => 0,
        applyToPhysics: false,
        maxHeight: 0,
      },
      8,
      8,
    );
    const mask = generateTerrainShadowMaskData(
      grid,
      terrainSunDirection({ sunAzimuth: 0, sunElevation: 10 }),
      SETTINGS,
    );
    assert.equal(mask.resolution, 8);
    assert.equal(mask.shadowCoverage, 0);
    assert.equal(maskValue(mask, 2, 2), 0);
    assert.equal(mask.data[3], 255);
  });

  it('casts terrain visibility opposite the current sun azimuth without transposing axes', () => {
    const xWall = buildTerrainHeightGrid(
      {
        key: 'x-wall',
        sampleHeight: (x) => (x > 0.25 ? 2 : 0),
        applyToPhysics: false,
        maxHeight: 2,
      },
      8,
      8,
    );
    const fromPositiveX = generateTerrainShadowMaskData(
      xWall,
      terrainSunDirection({ sunAzimuth: 0, sunElevation: 10 }),
      SETTINGS,
    );
    assert.equal(maskValue(fromPositiveX, 1, 4), 255);
    assert.equal(maskValue(fromPositiveX, 7, 4), 0);

    const zWall = buildTerrainHeightGrid(
      {
        key: 'z-wall',
        sampleHeight: (_x, z) => (z > 0.25 ? 2 : 0),
        applyToPhysics: false,
        maxHeight: 2,
      },
      8,
      8,
    );
    const fromPositiveZ = generateTerrainShadowMaskData(
      zWall,
      terrainSunDirection({ sunAzimuth: 90, sunElevation: 10 }),
      SETTINGS,
    );
    assert.equal(maskValue(fromPositiveZ, 4, 1), 255);
    assert.equal(maskValue(fromPositiveZ, 4, 7), 0);
  });

  it('removes long cast shadows as the sun approaches vertical', () => {
    const grid = buildTerrainHeightGrid(
      {
        key: 'high-sun-wall',
        sampleHeight: (x) => (x > 0.25 ? 2 : 0),
        applyToPhysics: false,
        maxHeight: 2,
      },
      8,
      8,
    );
    const mask = generateTerrainShadowMaskData(
      grid,
      terrainSunDirection({ sunAzimuth: 0, sunElevation: 85 }),
      SETTINGS,
    );
    assert.equal(mask.shadowCoverage, 0);
    assert.equal(maskValue(mask, 1, 4), 0);
  });

  it('uses bias and softness as a stable world-space visibility threshold', () => {
    assert.equal(terrainShadowAmount(0.04, 0.04, 0), 0);
    assert.equal(terrainShadowAmount(0.041, 0.04, 0), 1);
    assert.equal(terrainShadowAmount(-0.08, 0.04, 0.12), 0);
    assert.equal(terrainShadowAmount(0.04, 0.04, 0.12), 0.5);
    assert.equal(terrainShadowAmount(0.16, 0.04, 0.12), 1);
  });
});
