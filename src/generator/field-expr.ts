import { latticeHash, sampleBladeTiltPatch, scalarNoise2D, type BladeNoiseType } from './blade-patch-noise.js';

// ---------------------------------------------------------------------------
// Field expressions: the compiled form of everything the node graph can wire
// into a spatial scalar input (height, density, tint, growth, ramp factors).
// Trees are pure serializable data — JSON.stringify doubles as the canonical
// cache key — and the engine compiles a tree to a closure once per bake, so
// per-sample cost inside the instance loops stays flat.
// ---------------------------------------------------------------------------

export type FieldMathOp = 'add' | 'subtract' | 'multiply' | 'min' | 'max' | 'mix' | 'invert';

export type FieldExpr =
  | { kind: 'constant'; value: number }
  // seed is absolute: the compiler bakes all salting/mixing before emitting.
  | { kind: 'noise'; type: BladeNoiseType; patchSize: number; seed: number }
  | { kind: 'random'; seed: number }
  | { kind: 'ground' }
  // t is only present for op 'mix': a*(1-t) + b*t.
  | { kind: 'math'; op: FieldMathOp; a: FieldExpr; b: FieldExpr; t?: FieldExpr };

export interface FieldExprContext {
  groundPatches(x: number, z: number): number;
}

const RANDOM_FIELD_SALT = 0x9a4d05e1;
// World positions quantize to 1/4096 unit before hashing, keeping the hash
// integer-only (deterministic across platforms) while staying far below blade
// spacing, so neighboring blades still land on unrelated values.
const RANDOM_QUANTUM = 4096;

export function compileFieldExpr(expr: FieldExpr, context: FieldExprContext): (x: number, z: number) => number {
  switch (expr.kind) {
    case 'constant': {
      const { value } = expr;
      return () => value;
    }
    case 'noise': {
      const { type, seed } = expr;
      const patchSize = Math.max(0.001, expr.patchSize);
      return (x, z) => scalarNoise2D(type, x / patchSize, z / patchSize, seed);
    }
    case 'random': {
      const seed = (expr.seed ^ RANDOM_FIELD_SALT) >>> 0;
      return (x, z) =>
        latticeHash(Math.round(x * RANDOM_QUANTUM), Math.round(z * RANDOM_QUANTUM), seed) / 4294967296;
    }
    case 'ground':
      return (x, z) => context.groundPatches(x, z);
    case 'math': {
      const a = compileFieldExpr(expr.a, context);
      const b = compileFieldExpr(expr.b, context);
      switch (expr.op) {
        case 'add':
          return (x, z) => a(x, z) + b(x, z);
        case 'subtract':
          return (x, z) => a(x, z) - b(x, z);
        case 'multiply':
          return (x, z) => a(x, z) * b(x, z);
        case 'min':
          return (x, z) => Math.min(a(x, z), b(x, z));
        case 'mix': {
          const t = compileFieldExpr(expr.t ?? { kind: 'constant', value: 0.5 }, context);
          return (x, z) => {
            const weight = t(x, z);
            return a(x, z) * (1 - weight) + b(x, z) * weight;
          };
        }
        // invert ignores b: 1 - a. The idiomatic way to turn a noise map into
        // a "patch" (low where the noise is high) before wiring it to a field.
        case 'invert':
          return (x, z) => 1 - a(x, z);
        default:
          return (x, z) => Math.max(a(x, z), b(x, z));
      }
    }
  }
}

export function fieldExprUsesGround(expr: FieldExpr): boolean {
  if (expr.kind === 'ground') return true;
  if (expr.kind === 'math')
    return fieldExprUsesGround(expr.a) || fieldExprUsesGround(expr.b) || (expr.t ? fieldExprUsesGround(expr.t) : false);
  return false;
}

// ---------------------------------------------------------------------------
// Vector expressions: an RGB-valued spatial field (a "map"). The blade tilt
// input is one of these — RG pack the facing direction (dir = channel*2-1),
// B is lean strength — like a normal/flow map. Parallel to FieldExpr and
// ColorExpr: pure serializable data compiled to a per-sample closure once.
// ---------------------------------------------------------------------------

export interface Vec3 {
  r: number;
  g: number;
  b: number;
}

export type VectorExpr =
  | { kind: 'constant'; r: number; g: number; b: number }
  // The cellular Voronoi clump field, emitted as literal 0-1 RGB:
  // [directionX*0.5+0.5, directionZ*0.5+0.5, strength].
  | { kind: 'clump'; patchSize: number; cellJitter: number; transitionWidth: number; seed: number };

export function compileVectorExpr(expr: VectorExpr): (x: number, z: number) => Vec3 {
  if (expr.kind === 'constant') {
    const value: Vec3 = { r: expr.r, g: expr.g, b: expr.b };
    return () => value;
  }
  const { patchSize, cellJitter, transitionWidth, seed } = expr;
  return (x, z) => {
    const [r, g, b] = sampleBladeTiltPatch(x, z, seed, patchSize, cellJitter, transitionWidth).rgb;
    return { r, g, b };
  };
}

// ---------------------------------------------------------------------------
// Color expressions: a color input is either a constant swatch or a ramp
// looked up by a field. Root->tip gradient semantics stay built into the
// blade material — a ColorExpr only decides the color at a blade's position.
// ---------------------------------------------------------------------------

export interface ColorStop {
  t: number;
  color: string; // sRGB hex
}

export type ColorExpr =
  | { kind: 'constant'; color: string }
  | { kind: 'ramp'; stops: ColorStop[]; factor: FieldExpr };

export interface LinearColor {
  r: number;
  g: number;
  b: number;
}

/** Matches Babylon's Color3.FromHexString(...).toLinearSpace() (gamma 2.2). */
export function hexToLinearColor(hex: string): LinearColor {
  const parsed = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const value = parsed ? parseInt(parsed[1]!, 16) : 0;
  const gamma = (byte: number): number => Math.pow(byte / 255, 2.2);
  return { r: gamma((value >> 16) & 0xff), g: gamma((value >> 8) & 0xff), b: gamma(value & 0xff) };
}

/** Inverse of hexToLinearColor (gamma 1/2.2, 8-bit rounded). */
export function linearColorToHex(color: LinearColor): string {
  const byte = (channel: number): number =>
    Math.max(0, Math.min(255, Math.round(Math.pow(Math.max(0, Math.min(1, channel)), 1 / 2.2) * 255)));
  const value = (byte(color.r) << 16) | (byte(color.g) << 8) | byte(color.b);
  return `#${value.toString(16).padStart(6, '0')}`;
}

/**
 * Converts the retired tint system's per-endpoint effect into ramp stops.
 * The old shader lerped the composed gradient color toward the tint swatch by
 * clamp(strength * noise); by bilinearity that equals lerping EACH gradient
 * endpoint toward the swatch by the same weight, which is exactly a
 * piecewise-linear ramp over the noise factor: below strength 1 the ramp
 * never reaches the swatch, above it the clamp becomes a knee at 1/strength.
 * Stops mix in linear space (like compileColorExpr and the shader), then
 * round to hex — parity within 8-bit precision.
 */
export function tintToRampStops(baseHex: string, tintHex: string, strength: number): ColorStop[] {
  const base = hexToLinearColor(baseHex);
  const tint = hexToLinearColor(tintHex);
  const clamped = Math.max(0, strength);
  const mixTowardTint = (weight: number): string =>
    linearColorToHex({
      r: base.r + (tint.r - base.r) * weight,
      g: base.g + (tint.g - base.g) * weight,
      b: base.b + (tint.b - base.b) * weight,
    });
  if (clamped <= 1) return [{ t: 0, color: baseHex }, { t: 1, color: mixTowardTint(clamped) }];
  const knee = Math.round((1 / clamped) * 100) / 100; // ramp UI works in 0.01 steps
  return [
    { t: 0, color: baseHex },
    { t: knee, color: tintHex },
    { t: 1, color: tintHex },
  ];
}

export function compileColorExpr(expr: ColorExpr, context: FieldExprContext): (x: number, z: number) => LinearColor {
  if (expr.kind === 'constant') {
    const color = hexToLinearColor(expr.color);
    return () => color;
  }
  const stops = [...expr.stops]
    .sort((left, right) => left.t - right.t)
    .map((stop) => ({ t: stop.t, color: hexToLinearColor(stop.color) }));
  if (stops.length === 0) {
    const fallback: LinearColor = { r: 1, g: 1, b: 1 };
    return () => fallback;
  }
  const factor = compileFieldExpr(expr.factor, context);
  return (x, z) => {
    const value = Math.max(0, Math.min(1, factor(x, z)));
    if (value <= stops[0]!.t) return stops[0]!.color;
    for (let index = 1; index < stops.length; index++) {
      const right = stops[index]!;
      if (value > right.t) continue;
      const left = stops[index - 1]!;
      const span = Math.max(1e-6, right.t - left.t);
      const amount = (value - left.t) / span;
      return {
        r: left.color.r + (right.color.r - left.color.r) * amount,
        g: left.color.g + (right.color.g - left.color.g) * amount,
        b: left.color.b + (right.color.b - left.color.b) * amount,
      };
    }
    return stops[stops.length - 1]!.color;
  };
}
