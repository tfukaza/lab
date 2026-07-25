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
  | { kind: 'noise'; type: BladeNoiseType; patchSize: number; seed: number; contrast?: number; offset?: number }
  | { kind: 'random'; seed: number }
  // t is only present for op 'mix': a*(1-t) + b*t.
  | { kind: 'math'; op: FieldMathOp; a: FieldExpr; b: FieldExpr; t?: FieldExpr };

/** Applies the Noise node's centered contrast and brightness-style offset. */
export function adjustNoiseValue(value: number, contrast = 1, offset = 0): number {
  return Math.min(1, Math.max(0, (value - 0.5) * contrast + 0.5 + offset));
}

const RANDOM_FIELD_SALT = 0x9a4d05e1;
// World positions quantize to 1/4096 unit before hashing, keeping the hash
// integer-only (deterministic across platforms) while staying far below blade
// spacing, so neighboring blades still land on unrelated values.
const RANDOM_QUANTUM = 4096;

export function compileFieldExpr(expr: FieldExpr): (x: number, z: number) => number {
  switch (expr.kind) {
    case 'constant': {
      const { value } = expr;
      return () => value;
    }
    case 'noise': {
      const { type, seed } = expr;
      const patchSize = Math.max(0.001, expr.patchSize);
      const contrast = expr.contrast ?? 1;
      const offset = expr.offset ?? 0;
      return (x, z) => adjustNoiseValue(scalarNoise2D(type, x / patchSize, z / patchSize, seed), contrast, offset);
    }
    case 'random': {
      const seed = (expr.seed ^ RANDOM_FIELD_SALT) >>> 0;
      return (x, z) =>
        latticeHash(Math.round(x * RANDOM_QUANTUM), Math.round(z * RANDOM_QUANTUM), seed) / 4294967296;
    }
    case 'math': {
      const a = compileFieldExpr(expr.a);
      const b = compileFieldExpr(expr.b);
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
          const t = compileFieldExpr(expr.t ?? { kind: 'constant', value: 0.5 });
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
  | {
      kind: 'clump';
      noiseType: BladeNoiseType;
      patchSize: number;
      cellJitter: number;
      transitionWidth: number;
      directionIntensity: number;
      directionRotationDegrees: number;
      strengthBaseline: number;
      strengthJitter: number;
      /** Null uses the vector map's internal seeded field. */
      strengthOffset: FieldExpr | null;
      seed: number;
    };

export function compileVectorExpr(expr: VectorExpr): (x: number, z: number) => Vec3 {
  if (expr.kind === 'constant') {
    const value: Vec3 = { r: expr.r, g: expr.g, b: expr.b };
    return () => value;
  }
  const {
    noiseType,
    patchSize,
    cellJitter,
    transitionWidth,
    directionIntensity,
    directionRotationDegrees,
    strengthBaseline,
    strengthJitter,
    strengthOffset,
    seed,
  } = expr;
  const sampleStrengthOffset = strengthOffset ? compileFieldExpr(strengthOffset) : null;
  return (x, z) => {
    const [r, g, b] = sampleBladeTiltPatch(
      x,
      z,
      seed,
      patchSize,
      cellJitter,
      transitionWidth,
      noiseType,
      directionIntensity,
      directionRotationDegrees,
      strengthBaseline,
      strengthJitter,
      sampleStrengthOffset?.(x, z),
    ).rgb;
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

export type ColorBlendMode =
  | 'mix'
  | 'multiply'
  | 'add'
  | 'subtract'
  | 'screen'
  | 'darken'
  | 'lighten'
  | 'overlay';

export type ColorExpr =
  | { kind: 'constant'; color: string }
  | { kind: 'ramp'; stops: ColorStop[]; factor: FieldExpr }
  | {
      kind: 'adjust';
      color: ColorExpr;
      hueDegrees: number;
      saturation: number;
      intensity: FieldExpr;
      contrast: number;
      gamma: number;
      clampResult: boolean;
    }
  | {
      kind: 'blend';
      mode: ColorBlendMode;
      a: ColorExpr;
      b: ColorExpr;
      factor: FieldExpr;
      clampFactor: boolean;
      clampResult: boolean;
    };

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

function clampChannel(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function rgbToHsv(color: LinearColor): readonly [number, number, number] {
  const r = Math.max(0, color.r);
  const g = Math.max(0, color.g);
  const b = Math.max(0, color.b);
  const maximum = Math.max(r, g, b);
  const minimum = Math.min(r, g, b);
  const delta = maximum - minimum;
  if (delta <= 1e-12) return [0, 0, maximum];
  const hueSector =
    maximum === r
      ? ((g - b) / delta) % 6
      : maximum === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4;
  return [((hueSector / 6) % 1 + 1) % 1, maximum <= 1e-12 ? 0 : delta / maximum, maximum];
}

function hsvToRgb(hue: number, saturation: number, value: number): LinearColor {
  const h = ((hue % 1) + 1) % 1;
  const s = Math.max(0, saturation);
  const chroma = value * s;
  const sector = h * 6;
  const secondary = chroma * (1 - Math.abs((sector % 2) - 1));
  const [r, g, b] =
    sector < 1 ? [chroma, secondary, 0]
    : sector < 2 ? [secondary, chroma, 0]
    : sector < 3 ? [0, chroma, secondary]
    : sector < 4 ? [0, secondary, chroma]
    : sector < 5 ? [secondary, 0, chroma]
    : [chroma, 0, secondary];
  const match = value - chroma;
  return { r: r + match, g: g + match, b: b + match };
}

function clampColor(color: LinearColor): LinearColor {
  return { r: clampChannel(color.r), g: clampChannel(color.g), b: clampChannel(color.b) };
}

function mapColor(color: LinearColor, transform: (channel: number) => number): LinearColor {
  return { r: transform(color.r), g: transform(color.g), b: transform(color.b) };
}

function blendChannel(mode: ColorBlendMode, a: number, b: number): number {
  switch (mode) {
    case 'multiply': return a * b;
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'screen': return 1 - (1 - a) * (1 - b);
    case 'darken': return Math.min(a, b);
    case 'lighten': return Math.max(a, b);
    case 'overlay': return a < 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b);
    default: return b;
  }
}

export interface LinearRampStop {
  t: number;
  color: LinearColor;
}

/** Sorts authored hex stops ascending and converts them to linear colors. */
export function prepareRampStops(stops: readonly ColorStop[]): LinearRampStop[] {
  return [...stops]
    .sort((left, right) => left.t - right.t)
    .map((stop) => ({ t: stop.t, color: hexToLinearColor(stop.color) }));
}

/**
 * Samples prepared (sorted, linear) stops at t. Clamps t to [0, 1] and holds
 * the end colors past the outer stops; empty stops sample white.
 */
export function sampleRampStops(stops: readonly LinearRampStop[], t: number): LinearColor {
  if (stops.length === 0) return { r: 1, g: 1, b: 1 };
  const value = Math.max(0, Math.min(1, t));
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
}

export function compileColorExpr(expr: ColorExpr): (x: number, z: number) => LinearColor {
  if (expr.kind === 'constant') {
    const color = hexToLinearColor(expr.color);
    return () => color;
  }
  if (expr.kind === 'adjust') {
    const sampleColor = compileColorExpr(expr.color);
    const sampleIntensity = compileFieldExpr(expr.intensity);
    const hueOffset = expr.hueDegrees / 360;
    const saturationMultiplier = Math.max(0, expr.saturation);
    const contrast = Math.max(0, expr.contrast);
    const gamma = Math.max(0.001, expr.gamma);
    const inverseGamma = 1 / gamma;
    return (x, z) => {
      const source = sampleColor(x, z);
      const [hue, saturation, value] = rgbToHsv(source);
      let adjusted = hsvToRgb(hue + hueOffset, saturation * saturationMultiplier, value);
      const intensity = sampleIntensity(x, z);
      adjusted = mapColor(adjusted, (channel) => channel * intensity);
      adjusted = mapColor(adjusted, (channel) => (channel - 0.18) * contrast + 0.18);
      adjusted = mapColor(adjusted, (channel) => Math.sign(channel) * Math.pow(Math.abs(channel), inverseGamma));
      return expr.clampResult ? clampColor(adjusted) : adjusted;
    };
  }
  if (expr.kind === 'blend') {
    const sampleA = compileColorExpr(expr.a);
    const sampleB = compileColorExpr(expr.b);
    const sampleFactor = compileFieldExpr(expr.factor);
    return (x, z) => {
      const a = sampleA(x, z);
      const b = sampleB(x, z);
      const rawFactor = sampleFactor(x, z);
      const factor = expr.clampFactor ? clampChannel(rawFactor) : rawFactor;
      const channel = (aValue: number, bValue: number): number => {
        const blended = blendChannel(expr.mode, aValue, bValue);
        return aValue + (blended - aValue) * factor;
      };
      const result = { r: channel(a.r, b.r), g: channel(a.g, b.g), b: channel(a.b, b.b) };
      return expr.clampResult ? clampColor(result) : result;
    };
  }
  const stops = prepareRampStops(expr.stops);
  const factor = compileFieldExpr(expr.factor);
  return (x, z) => sampleRampStops(stops, factor(x, z));
}
