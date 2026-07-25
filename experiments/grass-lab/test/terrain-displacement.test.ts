import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  buildTerrainHeightGrid,
  createTerrainSurface,
  generateTerrainNormalTextureData,
  sampleTerrainGridHeight,
  terrainGridHeight,
  type TerrainSurface,
} from '../src/generator/terrain-displacement.js';

describe('ground displacement', () => {
  it('maps fields upward from the original ground and clamps unsafe values', () => {
    const flat = createTerrainSurface(null);
    assert.equal(flat.sampleHeight(10, -4), 0);
    assert.equal(flat.applyToPhysics, false);

    const negative = createTerrainSurface({
      field: { kind: 'constant', value: -2 },
      maxHeight: 3,
      applyToPhysics: false,
    });
    const middle = createTerrainSurface({
      field: { kind: 'constant', value: 0.5 },
      maxHeight: 3,
      applyToPhysics: false,
    });
    const over = createTerrainSurface({
      field: { kind: 'constant', value: 8 },
      maxHeight: 3,
      applyToPhysics: true,
    });
    assert.equal(negative.sampleHeight(0, 0), 0);
    assert.equal(middle.sampleHeight(0, 0), 1.5);
    assert.equal(over.sampleHeight(0, 0), 3);
    assert.equal(over.applyToPhysics, true);
  });

  it('builds the X-major grid Rapier expects without transposing Z', () => {
    const grid = buildTerrainHeightGrid(
      {
        key: 'asymmetric',
        sampleHeight: (x, z) => x + z * 10,
        applyToPhysics: true,
        maxHeight: 12,
      },
      2,
      2,
    );
    assert.equal(grid.heights.length, 9);
    assert.equal(terrainGridHeight(grid, 0, 0), -11);
    assert.equal(terrainGridHeight(grid, 1, 0), -10);
    assert.equal(terrainGridHeight(grid, 0, 1), -1);
    assert.equal(terrainGridHeight(grid, 2, 2), 11);
    assert.equal(sampleTerrainGridHeight(grid, -0.5, -0.5), -5.5);
  });

  it('produces matching Rapier height and slope normals', async () => {
    await RAPIER.init();
    const grid = buildTerrainHeightGrid(
      {
        key: 'x-slope',
        sampleHeight: (x) => x + 1,
        applyToPhysics: true,
        maxHeight: 2,
      },
      2,
      2,
    );
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(
      RAPIER.ColliderDesc.heightfield(
        grid.subdivisions,
        grid.subdivisions,
        grid.heights,
        { x: grid.worldSize, y: 1, z: grid.worldSize },
      ),
      body,
    );
    world.step();
    const hit = world.castRayAndGetNormal(
      new RAPIER.Ray({ x: 0.5, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }),
      10,
      true,
    );
    assert.ok(hit);
    assert.ok(Math.abs(5 - hit.timeOfImpact - 1.5) < 1e-5);
    assert.ok(Math.abs(hit.normal.x + Math.SQRT1_2) < 1e-5);
    assert.ok(Math.abs(hit.normal.y - Math.SQRT1_2) < 1e-5);
    assert.ok(Math.abs(hit.normal.z) < 1e-5);
    world.free();
  });

  it('bakes flat surfaces as straight-up normals and slopes as tilted unit normals', () => {
    const flat = generateTerrainNormalTextureData(createTerrainSurface(null), 4, 16);
    for (let texel = 0; texel < flat.length; texel += 4) {
      assert.equal(flat[texel], 128);
      assert.equal(flat[texel + 1], 255);
      assert.equal(flat[texel + 2], 128);
      assert.equal(flat[texel + 3], 0);
    }

    // A constant eastward ramp: rising toward +X tilts every normal toward -X
    // (encoded red < 128) while staying unit length after decode.
    const ramp: TerrainSurface = {
      key: 'test-ramp',
      sampleHeight: (x) => (x + 8) * 0.25,
      applyToPhysics: false,
      maxHeight: 4,
    };
    const baked = generateTerrainNormalTextureData(ramp, 4, 16);
    assert.deepEqual(baked, generateTerrainNormalTextureData(ramp, 4, 16));
    for (let texel = 0; texel < baked.length; texel += 4) {
      const x = (baked[texel]! / 255) * 2 - 1;
      const y = (baked[texel + 1]! / 255) * 2 - 1;
      const z = (baked[texel + 2]! / 255) * 2 - 1;
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 0.02);
      assert.ok(x < -0.1);
      assert.ok(Math.abs(z) < 0.02);
    }
    // Alpha carries normalized height: the east column sits above the west.
    assert.ok(baked[3 * 4 + 3]! > baked[3]!);
  });
});
