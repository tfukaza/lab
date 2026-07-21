import { sampleBladeTiltPatch } from './blade-patch-noise.js';
import type { CompiledGrassLayer, TerrainLabConfigV26 } from './config.js';
import { compileFieldExpr, fieldExprUsesGround } from './field-expr.js';
import { createGroundColorSampler } from './ground-color.js';
import type { TerrainDebugView } from './config.js';

export type BladeDebugField = 'tint' | 'growth' | 'tilt';

export function bladeDebugFieldForView(view: TerrainDebugView): BladeDebugField | null {
  if (view === 'bladeTint') return 'tint';
  if (view === 'bladeGrowth') return 'growth';
  if (view === 'bladeTilt') return 'tilt';
  return null;
}

/**
 * Bakes the selected blade field into an RGBA byte texture covering
 * worldSize x worldSize units centered on the origin — the same texel-to-world
 * loop as generateGroundTextureData, so the overlay aligns with blade
 * placement by construction. Bytes are raw (no gamma) because the debug
 * override outputs them directly. Texels outside the blade field are dimmed so
 * the spread extent stays visible. The overlay reads the given compiled grass
 * layer (the first enabled one); with no grass layer it renders neutral gray.
 */
export function generateBladeDebugTextureData(
  field: BladeDebugField,
  resolution: number,
  worldSize: number,
  layer: CompiledGrassLayer | null,
  ground: TerrainLabConfigV26['ground'] & { seed: number },
): Uint8Array {
  const data = new Uint8Array(resolution * resolution * 4);
  if (!layer) {
    for (let offset = 0; offset < data.length; offset += 4) {
      data[offset] = 64;
      data[offset + 1] = 64;
      data[offset + 2] = 64;
      data[offset + 3] = 255;
    }
    return data;
  }
  const blades = layer.params;
  const expr = field === 'growth' ? layer.fields.height : layer.material.tint;
  const groundSampler = field !== 'tilt' && fieldExprUsesGround(expr) ? createGroundColorSampler(ground.seed, ground) : null;
  const sampleExpr =
    field === 'tilt'
      ? null
      : compileFieldExpr(expr, { groundPatches: (x, z) => groundSampler?.samplePatches(x, z) ?? 0 });
  const halfSpread = blades.spread / 2;
  const texelToWorld = worldSize / resolution;
  let offset = 0;
  for (let row = 0; row < resolution; row++) {
    const z = (row + 0.5) * texelToWorld - worldSize / 2;
    for (let column = 0; column < resolution; column++) {
      const x = (column + 0.5) * texelToWorld - worldSize / 2;
      let red: number;
      let green: number;
      let blue: number;
      if (field === 'tilt') {
        [red, green, blue] = sampleBladeTiltPatch(
          x,
          z,
          blades.seed,
          blades.tiltNoisePatchSize,
          blades.tiltCellJitter,
          blades.tiltTransitionWidth,
        ).rgb;
      } else {
        red = green = blue = sampleExpr!(x, z);
      }
      const insideField = Math.abs(x) <= halfSpread && Math.abs(z) <= halfSpread;
      const dim = insideField ? 1 : 0.35;
      data[offset] = Math.round(Math.min(1, Math.max(0, red)) * dim * 255);
      data[offset + 1] = Math.round(Math.min(1, Math.max(0, green)) * dim * 255);
      data[offset + 2] = Math.round(Math.min(1, Math.max(0, blue)) * dim * 255);
      data[offset + 3] = 255;
      offset += 4;
    }
  }
  return data;
}
