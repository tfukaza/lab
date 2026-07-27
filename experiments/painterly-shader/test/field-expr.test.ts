import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sampleBladeTiltPatch, scalarNoise2D } from '../src/generator/blade-patch-noise.js';
import {
  adjustNoiseValue,
  compileColorExpr,
  compileFieldExpr,
  compileVectorExpr,
  hexToLinearColor,
  linearColorToHex,
  prepareRampStops,
  sampleRampStops,
  type ColorBlendMode,
  type ColorExpr,
  type FieldExpr,
} from '../src/generator/field-expr.js';

describe('current field expressions', () => {
  it('evaluates constants, noise, random fields, and adjustment controls deterministically', () => {
    assert.equal(compileFieldExpr({ kind: 'constant', value: 0.75 })(12, -4), 0.75);
    const noise = { kind: 'noise', type: 'fractal', patchSize: 16, seed: 42 } as const;
    const sample = compileFieldExpr(noise);
    assert.equal(sample(8, -3), scalarNoise2D('fractal', 8 / 16, -3 / 16, 42));
    assert.equal(sample(8, -3), sample(8, -3));

    const clumps = compileFieldExpr({ kind: 'noise', type: 'clumps', patchSize: 14, seed: 1337 });
    assert.equal(clumps(9, -6), scalarNoise2D('clumps', 9 / 14, -6 / 14, 1337));

    const random = compileFieldExpr({ kind: 'random', seed: 99 });
    assert.equal(random(1.25, -9.5), random(1.25, -9.5));
    assert.notEqual(random(1.25, -9.5), random(1.5, -9.5));
    assert.equal(adjustNoiseValue(0.5, 2, 0.1), 0.6);
    assert.equal(adjustNoiseValue(1, 2, 0.1), 1);
    assert.equal(adjustNoiseValue(0, 2, -0.1), 0);
    assert.ok(Math.abs(adjustNoiseValue(0.51, 32) - 0.82) < 1e-12);
    assert.equal(adjustNoiseValue(0.52, 32), 1);
  });

  it('samples prepared ramp stops with clamping and end holds', () => {
    const stops = prepareRampStops([
      { t: 1, color: '#ffffff' },
      { t: 0, color: '#000000' },
    ]);
    // Authoring order is irrelevant; ends hold; t clamps to [0, 1].
    assert.deepEqual(sampleRampStops(stops, -3), hexToLinearColor('#000000'));
    assert.deepEqual(sampleRampStops(stops, 7), hexToLinearColor('#ffffff'));
    const middle = sampleRampStops(stops, 0.5);
    assert.ok(middle.r > 0 && middle.r < 1);
    assert.equal(middle.r, middle.g);
    assert.deepEqual(sampleRampStops([], 0.4), { r: 1, g: 1, b: 1 });
  });

  it('composes every math operation recursively', () => {
    const value = (expr: FieldExpr): number => compileFieldExpr(expr)(0, 0);
    const constant = (amount: number): FieldExpr => ({ kind: 'constant', value: amount });
    assert.equal(value({ kind: 'math', op: 'add', a: constant(2), b: constant(3) }), 5);
    assert.equal(value({ kind: 'math', op: 'subtract', a: constant(2), b: constant(3) }), -1);
    assert.equal(value({ kind: 'math', op: 'multiply', a: constant(2), b: constant(3) }), 6);
    assert.equal(value({ kind: 'math', op: 'min', a: constant(2), b: constant(3) }), 2);
    assert.equal(value({ kind: 'math', op: 'max', a: constant(2), b: constant(3) }), 3);
    assert.equal(value({ kind: 'math', op: 'invert', a: constant(0.2), b: constant(99) }), 0.8);
    assert.equal(value({ kind: 'math', op: 'mix', a: constant(2), b: constant(6), t: constant(0.25) }), 3);
  });

  it('compiles vector maps with RG direction and independently mapped B strength', () => {
    const expr = {
      kind: 'clump',
      noiseType: 'voronoi',
      patchSize: 18,
      cellJitter: 0.5,
      transitionWidth: 0.2,
      directionIntensity: 1,
      directionRotationDegrees: 15,
      strengthBaseline: 0.25,
      strengthJitter: 0.2,
      strengthOffset: { kind: 'constant', value: 1 },
      seed: 91,
    } as const;
    const sample = compileVectorExpr(expr)(7.5, -3.25);
    const reference = sampleBladeTiltPatch(7.5, -3.25, 91, 18, 0.5, 0.2, 'voronoi', 1, 15, 0.25, 0.2, 1);
    assert.deepEqual(sample, { r: reference.rgb[0], g: reference.rgb[1], b: reference.rgb[2] });
    assert.ok(sample.b >= 0 && sample.b <= 1);

    const constant = compileVectorExpr({ kind: 'constant', r: 0.25, g: 0.75, b: 1 });
    assert.deepEqual(constant(100, -100), { r: 0.25, g: 0.75, b: 1 });
  });

  it('evaluates sorted color ramps and clamps their factor', () => {
    const sample = compileColorExpr({
      kind: 'ramp',
      stops: [
        { t: 1, color: '#ffffff' },
        { t: 0, color: '#000000' },
        { t: 0.5, color: '#808080' },
      ],
      factor: { kind: 'constant', value: 0.25 },
    });
    const color = sample(0, 0);
    const middle = hexToLinearColor('#808080');
    assert.ok(Math.abs(color.r - middle.r * 0.5) < 1e-12);
    assert.deepEqual(compileColorExpr({ kind: 'constant', color: '#123456' })(0, 0), hexToLinearColor('#123456'));
  });

  it('applies full color correction in scene-linear space with field-driven intensity', () => {
    const base = hexToLinearColor('#808080');
    const neutral: ColorExpr = {
      kind: 'adjust',
      color: { kind: 'constant', color: '#808080' },
      hueDegrees: 0,
      saturation: 1,
      intensity: { kind: 'constant', value: 1 },
      contrast: 1,
      gamma: 1,
      clampResult: true,
    };
    assert.deepEqual(compileColorExpr(neutral)(0, 0), base);

    const darkened = compileColorExpr({
      ...neutral,
      intensity: {
        kind: 'math',
        op: 'multiply',
        a: { kind: 'constant', value: 0.82 },
        b: { kind: 'constant', value: 1 },
      },
    })(0, 0);
    assert.ok(Math.abs(darkened.r - base.r * 0.82) < 1e-12);

    const hueShifted = compileColorExpr({
      ...neutral,
      color: { kind: 'constant', color: '#ff0000' },
      hueDegrees: 120,
    })(0, 0);
    assert.ok(hueShifted.g > 0.999999 && hueShifted.r < 1e-12 && hueShifted.b < 1e-12);

    const corrected = compileColorExpr({ ...neutral, contrast: 1.5, gamma: 2, clampResult: false })(0, 0);
    const expected = Math.sqrt((base.r - 0.18) * 1.5 + 0.18);
    assert.ok(Math.abs(corrected.r - expected) < 1e-12);

    const clamped = compileColorExpr({
      ...neutral,
      color: { kind: 'constant', color: '#ffffff' },
      intensity: { kind: 'constant', value: 2 },
    })(0, 0);
    assert.deepEqual(clamped, { r: 1, g: 1, b: 1 });
  });

  it('implements the core eight color blend modes with factor and result clamping', () => {
    const a = hexToLinearColor('#808080');
    const b = hexToLinearColor('#404040');
    const expectedChannel = (mode: ColorBlendMode): number => {
      switch (mode) {
        case 'mix': return b.r;
        case 'multiply': return a.r * b.r;
        case 'add': return a.r + b.r;
        case 'subtract': return a.r - b.r;
        case 'screen': return 1 - (1 - a.r) * (1 - b.r);
        case 'darken': return Math.min(a.r, b.r);
        case 'lighten': return Math.max(a.r, b.r);
        case 'overlay': return a.r < 0.5 ? 2 * a.r * b.r : 1 - 2 * (1 - a.r) * (1 - b.r);
      }
    };
    for (const mode of ['mix', 'multiply', 'add', 'subtract', 'screen', 'darken', 'lighten', 'overlay'] as const) {
      const result = compileColorExpr({
        kind: 'blend',
        mode,
        a: { kind: 'constant', color: '#808080' },
        b: { kind: 'constant', color: '#404040' },
        factor: { kind: 'constant', value: 1 },
        clampFactor: true,
        clampResult: false,
      })(0, 0);
      assert.ok(Math.abs(result.r - expectedChannel(mode)) < 1e-12, mode);
    }

    const extrapolated = compileColorExpr({
      kind: 'blend',
      mode: 'add',
      a: { kind: 'constant', color: '#ffffff' },
      b: { kind: 'constant', color: '#ffffff' },
      factor: { kind: 'constant', value: 2 },
      clampFactor: false,
      clampResult: false,
    })(0, 0);
    assert.equal(extrapolated.r, 3);
    const clamped = compileColorExpr({
      kind: 'blend',
      mode: 'add',
      a: { kind: 'constant', color: '#ffffff' },
      b: { kind: 'constant', color: '#ffffff' },
      factor: { kind: 'constant', value: 2 },
      clampFactor: true,
      clampResult: true,
    })(0, 0);
    assert.deepEqual(clamped, { r: 1, g: 1, b: 1 });
  });

  it('round-trips hex colors through linear space', () => {
    for (const color of ['#000000', '#ffffff', '#47832f', '#a2df58'])
      assert.equal(linearColorToHex(hexToLinearColor(color)), color);
  });
});
