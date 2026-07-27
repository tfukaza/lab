import {
  compileColorExpr,
  compileFieldExpr,
  prepareRampStops,
  sampleRampStops,
  type ColorExpr,
  type ColorStop,
  type FieldExpr,
} from './field-expr.js';

/** Bakes a graph-authored color expression across the square terrain. */
export function generateGroundTextureData(
  resolution: number,
  worldSize: number,
  colorExpr: ColorExpr,
): Uint8Array {
  const sample = compileColorExpr(colorExpr);
  const data = new Uint8Array(resolution * resolution * 4);
  const texelToWorld = worldSize / resolution;
  let offset = 0;
  for (let row = 0; row < resolution; row++) {
    const z = (row + 0.5) * texelToWorld - worldSize / 2;
    for (let column = 0; column < resolution; column++) {
      const x = (column + 0.5) * texelToWorld - worldSize / 2;
      const color = sample(x, z);
      data[offset] = Math.round(Math.min(1, Math.max(0, color.r)) ** (1 / 2.2) * 255);
      data[offset + 1] = Math.round(Math.min(1, Math.max(0, color.g)) ** (1 / 2.2) * 255);
      data[offset + 2] = Math.round(Math.min(1, Math.max(0, color.b)) ** (1 / 2.2) * 255);
      data[offset + 3] = 255;
      offset += 4;
    }
  }
  return data;
}

export const SHADE_RAMP_TEXTURE_RESOLUTION = 256;

/**
 * Bakes the shade tint ramp into a 1D LUT (RGBA rows of one texel height).
 * The illustration shaders sample it by shade factor: t=0 is the darkest
 * shade multiplier, t=1 is fully lit. A null stop list synthesizes the legacy
 * two-stop ramp from the flat shade color so an unwired port keeps today's
 * look.
 */
export function generateShadeRampTextureData(
  resolution: number,
  stops: readonly ColorStop[] | null,
  fallbackShadeColor: string,
): Uint8Array {
  const resolved = prepareRampStops(
    stops && stops.length > 0
      ? stops
      : [
          { t: 0, color: fallbackShadeColor },
          { t: 1, color: '#ffffff' },
        ],
  );
  const data = new Uint8Array(resolution * 4);
  for (let texel = 0; texel < resolution; texel++) {
    const color = sampleRampStops(resolved, texel / (resolution - 1));
    const offset = texel * 4;
    data[offset] = Math.round(Math.min(1, Math.max(0, color.r)) ** (1 / 2.2) * 255);
    data[offset + 1] = Math.round(Math.min(1, Math.max(0, color.g)) ** (1 / 2.2) * 255);
    data[offset + 2] = Math.round(Math.min(1, Math.max(0, color.b)) ** (1 / 2.2) * 255);
    data[offset + 3] = 255;
  }
  return data;
}

/**
 * Bakes a scalar field across the square terrain as a grayscale texture
 * (value in R=G=B, no gamma — it is data, not paint). Used for the
 * shadow-texture field; 0.5 is the neutral value.
 */
export function generateFieldTextureData(
  resolution: number,
  worldSize: number,
  fieldExpr: FieldExpr,
): Uint8Array {
  const sample = compileFieldExpr(fieldExpr);
  const data = new Uint8Array(resolution * resolution * 4);
  const texelToWorld = worldSize / resolution;
  let offset = 0;
  for (let row = 0; row < resolution; row++) {
    const z = (row + 0.5) * texelToWorld - worldSize / 2;
    for (let column = 0; column < resolution; column++) {
      const x = (column + 0.5) * texelToWorld - worldSize / 2;
      const value = sample(x, z);
      const byte = Math.round(Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0)) * 255);
      data[offset] = byte;
      data[offset + 1] = byte;
      data[offset + 2] = byte;
      data[offset + 3] = 255;
      offset += 4;
    }
  }
  return data;
}
