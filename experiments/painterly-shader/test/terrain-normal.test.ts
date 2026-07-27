import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createGroundNormalField,
  generateGroundNormalTextureData,
  type GroundNormalField,
} from '../src/generator/terrain-normal.js';

describe('ground normal map', () => {
  it('keeps the virtual field bounded and neutral when disabled', () => {
    const flat = createGroundNormalField(null);
    assert.equal(flat.sampleElevation(10, -4), 0);
    assert.equal(flat.strength, 0);

    const negative = createGroundNormalField({
      field: { kind: 'constant', value: -2 },
      strength: 3,
    });
    const middle = createGroundNormalField({
      field: { kind: 'constant', value: 0.5 },
      strength: 3,
    });
    const over = createGroundNormalField({
      field: { kind: 'constant', value: 8 },
      strength: 3,
    });
    assert.equal(negative.sampleElevation(0, 0), 0);
    assert.equal(middle.sampleElevation(0, 0), 1.5);
    assert.equal(over.sampleElevation(0, 0), 3);
    assert.equal(createGroundNormalField({ field: { kind: 'constant', value: 1 }, strength: 0 }).key, 'flat');
  });

  it('bakes flat fields as opaque tangent-space up normals', () => {
    const flat = generateGroundNormalTextureData(createGroundNormalField(null), 4, 16);
    for (let texel = 0; texel < flat.length; texel += 4) {
      assert.deepEqual(Array.from(flat.slice(texel, texel + 4)), [128, 128, 255, 255]);
    }
  });

  it('encodes asymmetric slopes in tangent X/Y and remains deterministic', () => {
    const ramp: GroundNormalField = {
      key: 'test-ramp',
      sampleElevation: (x, z) => x * 0.25 + z * 0.125,
      strength: 4,
    };
    const baked = generateGroundNormalTextureData(ramp, 4, 16);
    assert.deepEqual(baked, generateGroundNormalTextureData(ramp, 4, 16));
    for (let texel = 0; texel < baked.length; texel += 4) {
      const tangentX = (baked[texel]! / 255) * 2 - 1;
      const tangentY = (baked[texel + 1]! / 255) * 2 - 1;
      const tangentZ = (baked[texel + 2]! / 255) * 2 - 1;
      assert.ok(Math.abs(Math.hypot(tangentX, tangentY, tangentZ) - 1) < 0.02);
      assert.ok(tangentX < -0.1);
      assert.ok(tangentY < -0.05);
      assert.ok(tangentZ > 0.9);
      assert.equal(baked[texel + 3], 255);
    }
  });
});
