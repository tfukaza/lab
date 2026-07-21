import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sampleBladeGrowthNoise, sampleBladeTintNoise, GROWTH_SEED_SALT, TINT_SEED_SALT } from '../src/generator/blade-patch-noise.js';
import { compileColorExpr, compileFieldExpr, fieldExprUsesGround, hexToLinearColor, type FieldExpr } from '../src/generator/field-expr.js';

const context = { groundPatches: (x: number, z: number) => (x + z) / 10 };

describe('field expressions', () => {
  it('evaluates each source deterministically', () => {
    const constant = compileFieldExpr({ kind: 'constant', value: 0.4 }, context);
    assert.equal(constant(12, -3), 0.4);

    const noise: FieldExpr = { kind: 'noise', type: 'perlin', patchSize: 20, seed: 77 };
    const sampleNoise = compileFieldExpr(noise, context);
    assert.equal(sampleNoise(5, 9), sampleNoise(5, 9));
    assert.notEqual(sampleNoise(5, 9), sampleNoise(6, 9));

    const random = compileFieldExpr({ kind: 'random', seed: 7 }, context);
    const value = random(1.23, 4.56);
    assert.equal(value, random(1.23, 4.56));
    assert.ok(value >= 0 && value < 1);
    // Neighboring blades (>= one quantum apart) land on unrelated values.
    assert.notEqual(value, random(1.2305, 4.56));

    const ground = compileFieldExpr({ kind: 'ground' }, context);
    assert.equal(ground(4, 6), 1);
  });

  it('reproduces the pre-expression inline noise samples bit-exactly', () => {
    // The compiler bakes seed ^ salt into noise exprs; the closure must then
    // match what sampleBladeGrowthNoise/sampleBladeTintNoise produced.
    const seed = 1337;
    const growth = compileFieldExpr(
      { kind: 'noise', type: 'perlin', patchSize: 21, seed: (seed ^ GROWTH_SEED_SALT) >>> 0 },
      context,
    );
    const tint = compileFieldExpr(
      { kind: 'noise', type: 'voronoi', patchSize: 25, seed: (seed ^ TINT_SEED_SALT) >>> 0 },
      context,
    );
    for (const [x, z] of [[0.5, 0.5], [-31.2, 14.9], [88, -47.5]] as const) {
      assert.equal(growth(x, z), sampleBladeGrowthNoise(x, z, seed, 21, 'perlin'));
      assert.equal(tint(x, z), sampleBladeTintNoise(x, z, seed, 25, 'voronoi'));
    }
  });

  it('composes math operations recursively', () => {
    const expr: FieldExpr = {
      kind: 'math',
      op: 'multiply',
      a: { kind: 'constant', value: 0.5 },
      b: {
        kind: 'math',
        op: 'add',
        a: { kind: 'ground' },
        b: { kind: 'constant', value: 1 },
      },
    };
    const sample = compileFieldExpr(expr, context);
    assert.equal(sample(4, 6), 0.5 * ((4 + 6) / 10 + 1));

    const minimum = compileFieldExpr(
      { kind: 'math', op: 'min', a: { kind: 'constant', value: 0.2 }, b: { kind: 'constant', value: 0.7 } },
      context,
    );
    assert.equal(minimum(0, 0), 0.2);
    const maximum = compileFieldExpr(
      { kind: 'math', op: 'max', a: { kind: 'constant', value: 0.2 }, b: { kind: 'constant', value: 0.7 } },
      context,
    );
    assert.equal(maximum(0, 0), 0.7);
    const difference = compileFieldExpr(
      { kind: 'math', op: 'subtract', a: { kind: 'constant', value: 1 }, b: { kind: 'ground' } },
      context,
    );
    assert.equal(difference(4, 6), 0);

    assert.equal(fieldExprUsesGround(expr), true);
    assert.equal(fieldExprUsesGround({ kind: 'random', seed: 1 }), false);
  });

  it('converts hex colors with Babylon-compatible gamma', () => {
    assert.deepEqual(hexToLinearColor('#ffffff'), { r: 1, g: 1, b: 1 });
    assert.deepEqual(hexToLinearColor('#000000'), { r: 0, g: 0, b: 0 });
    const grey = hexToLinearColor('#808080');
    assert.ok(Math.abs(grey.r - Math.pow(128 / 255, 2.2)) < 1e-9);
  });

  it('evaluates color ramps with sorted stops and clamped factors', () => {
    const ramp = compileColorExpr(
      {
        kind: 'ramp',
        stops: [
          { t: 1, color: '#ffffff' },
          { t: 0, color: '#000000' },
        ],
        factor: { kind: 'ground' },
      },
      context,
    );
    assert.deepEqual(ramp(0, 0), { r: 0, g: 0, b: 0 });
    assert.deepEqual(ramp(5, 5), { r: 1, g: 1, b: 1 });
    const mid = ramp(2.5, 2.5); // factor 0.5
    assert.ok(Math.abs(mid.r - 0.5) < 1e-9);
    // Out-of-range factors clamp to the end stops.
    assert.deepEqual(ramp(50, 50), { r: 1, g: 1, b: 1 });

    const constant = compileColorExpr({ kind: 'constant', color: '#ffffff' }, context);
    assert.deepEqual(constant(3, 3), { r: 1, g: 1, b: 1 });
  });
});
