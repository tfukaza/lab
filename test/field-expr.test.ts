import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  sampleBladeGrowthNoise,
  sampleBladeTiltPatch,
  sampleBladeTintNoise,
  GROWTH_SEED_SALT,
  TINT_SEED_SALT,
} from '../src/generator/blade-patch-noise.js';
import {
  compileColorExpr,
  compileFieldExpr,
  compileVectorExpr,
  fieldExprUsesGround,
  hexToLinearColor,
  linearColorToHex,
  tintToRampStops,
  type FieldExpr,
} from '../src/generator/field-expr.js';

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

  it('compiles a clump vector map as literal 0-1 RGB from the Voronoi sampler', () => {
    const shape = { patchSize: 12, cellJitter: 0.5, transitionWidth: 0.32, seed: 1337 } as const;
    const sampleTilt = compileVectorExpr({ kind: 'clump', ...shape });
    for (const [x, z] of [
      [0, 0],
      [3.7, -12.2],
      [51.5, 44.1],
      [-80.25, 17.75],
    ] as const) {
      const reference = sampleBladeTiltPatch(x, z, shape.seed, shape.patchSize, shape.cellJitter, shape.transitionWidth);
      const tilt = sampleTilt(x, z);
      // RGB is bit-exact against the sampler's rgb triple.
      assert.equal(tilt.r, reference.rgb[0]);
      assert.equal(tilt.g, reference.rgb[1]);
      assert.equal(tilt.b, reference.rgb[2]);
      // RG decode to the facing direction; B is the strength.
      assert.ok(tilt.r >= 0 && tilt.r <= 1 && tilt.g >= 0 && tilt.g <= 1);
      assert.ok(Math.abs((tilt.r * 2 - 1) - reference.directionX) < 1e-12);
      assert.ok(Math.abs((tilt.g * 2 - 1) - reference.directionZ) < 1e-12);
      assert.equal(tilt.b, reference.strength);
    }
  });

  it('compiles a constant vector map', () => {
    const sample = compileVectorExpr({ kind: 'constant', r: 0.25, g: 0.5, b: 0.75 });
    assert.deepEqual(sample(1, 2), { r: 0.25, g: 0.5, b: 0.75 });
    assert.deepEqual(sample(9, -4), { r: 0.25, g: 0.5, b: 0.75 });
  });

  it('inverts a field with the unary invert op (1 - a, ignoring b)', () => {
    const invert = compileFieldExpr(
      {
        kind: 'math',
        op: 'invert',
        a: { kind: 'noise', type: 'perlin', patchSize: 20, seed: 77 },
        b: { kind: 'constant', value: 0.9 }, // ignored
      },
      context,
    );
    const noise = compileFieldExpr({ kind: 'noise', type: 'perlin', patchSize: 20, seed: 77 }, context);
    for (const [x, z] of [
      [0, 0],
      [5, 9],
      [-12.3, 4.1],
    ] as const) {
      assert.ok(Math.abs(invert(x, z) - (1 - noise(x, z))) < 1e-12);
    }
  });

  it('mixes two fields by a weight field', () => {
    const mix = compileFieldExpr(
      {
        kind: 'math',
        op: 'mix',
        a: { kind: 'constant', value: 0.2 },
        b: { kind: 'constant', value: 0.8 },
        t: { kind: 'constant', value: 0.25 },
      },
      context,
    );
    assert.ok(Math.abs(mix(0, 0) - (0.2 * 0.75 + 0.8 * 0.25)) < 1e-12);
    // The jitter idiom: mix(structure, random, w) stays within the envelope.
    const jittered = compileFieldExpr(
      {
        kind: 'math',
        op: 'mix',
        a: { kind: 'noise', type: 'perlin', patchSize: 20, seed: 77 },
        b: { kind: 'random', seed: 7 },
        t: { kind: 'constant', value: 0.3 },
      },
      context,
    );
    const base = compileFieldExpr({ kind: 'noise', type: 'perlin', patchSize: 20, seed: 77 }, context);
    for (const [x, z] of [
      [1.5, 2.5],
      [10.1, -4.4],
    ] as const) {
      assert.ok(Math.abs(jittered(x, z) - base(x, z)) <= 0.3 + 1e-12);
    }
    // t propagates through the ground-usage walk.
    assert.equal(
      fieldExprUsesGround({
        kind: 'math',
        op: 'mix',
        a: { kind: 'constant', value: 0 },
        b: { kind: 'constant', value: 1 },
        t: { kind: 'ground' },
      }),
      true,
    );
  });

  it('round-trips hex colors through linear space', () => {
    for (const hex of ['#587f49', '#91b86f', '#ffde0a', '#000000', '#ffffff', '#123456']) {
      assert.equal(linearColorToHex(hexToLinearColor(hex)), hex);
    }
  });

  it('decomposes the retired tint lerp into per-endpoint ramp stops', () => {
    // strength <= 1: two stops, never reaching the tint swatch.
    const gentle = tintToRampStops('#587f49', '#ffde0a', 0.5);
    assert.equal(gentle.length, 2);
    assert.equal(gentle[0]!.color, '#587f49');
    // strength > 1: clamp knee at 1/strength, then flat at the swatch.
    const strong = tintToRampStops('#91b86f', '#ffde0a', 1.35);
    assert.equal(strong.length, 3);
    assert.deepEqual(strong.map((stop) => stop.t), [0, 0.74, 1]);
    assert.equal(strong[1]!.color, '#ffde0a');
    assert.equal(strong[2]!.color, '#ffde0a');

    // Parity with the old shader: mix(mix(root,tip,h), tint, clamp(s*t))
    // equals mix(rampRoot(t), rampTip(t), h) within 8-bit stop rounding.
    const root = hexToLinearColor('#587f49');
    const tip = hexToLinearColor('#91b86f');
    const tint = hexToLinearColor('#ffde0a');
    const strength = 1.35;
    const rampRoot = compileColorExpr(
      { kind: 'ramp', stops: tintToRampStops('#587f49', '#ffde0a', strength), factor: { kind: 'ground' } },
      { groundPatches: (x) => x },
    );
    const rampTip = compileColorExpr(
      { kind: 'ramp', stops: tintToRampStops('#91b86f', '#ffde0a', strength), factor: { kind: 'ground' } },
      { groundPatches: (x) => x },
    );
    const mix = (a: number, b: number, w: number): number => a + (b - a) * w;
    for (const t of [0, 0.2, 0.5, 0.74, 0.9, 1]) {
      for (const h of [0, 0.35, 1]) {
        const influence = Math.min(1, Math.max(0, strength * t));
        const oldR = mix(mix(root.r, tip.r, h), tint.r, influence);
        const oldG = mix(mix(root.g, tip.g, h), tint.g, influence);
        const oldB = mix(mix(root.b, tip.b, h), tint.b, influence);
        const newRoot = rampRoot(t, 0);
        const newTip = rampTip(t, 0);
        assert.ok(Math.abs(mix(newRoot.r, newTip.r, h) - oldR) < 0.02);
        assert.ok(Math.abs(mix(newRoot.g, newTip.g, h) - oldG) < 0.02);
        assert.ok(Math.abs(mix(newRoot.b, newTip.b, h) - oldB) < 0.02);
      }
    }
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
