import type { CompiledGrassLayer, TerrainLabConfigV26 } from './config.js';
import { compileFieldExpr, fieldExprUsesGround, type FieldExpr } from './field-expr.js';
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
 * the field-size extent stays visible. The overlay reads the given compiled
 * grass layer (the first enabled one); with no grass layer it renders neutral
 * gray. The tilt view maps the direction expr's angle to an RG direction
 * vector and the tilt expr to B, matching the old clump rgb visualization.
 */
export function generateBladeDebugTextureData(
  field: BladeDebugField,
  resolution: number,
  worldSize: number,
  layer: CompiledGrassLayer | null,
  fieldSize: number,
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
  const exprs: FieldExpr[] =
    field === 'tilt' ? [layer.fields.direction, layer.fields.tilt] : [field === 'growth' ? layer.fields.height : layer.material.tint];
  const usesGround = exprs.some((expr) => fieldExprUsesGround(expr));
  const groundSampler = usesGround ? createGroundColorSampler(ground.seed, ground) : null;
  const context = { groundPatches: (x: number, z: number) => groundSampler?.samplePatches(x, z) ?? 0 };
  const samplers = exprs.map((expr) => compileFieldExpr(expr, context));
  const halfSpread = fieldSize / 2;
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
        const angle = samplers[0]!(x, z) * Math.PI * 2;
        red = Math.sin(angle) * 0.5 + 0.5;
        green = Math.cos(angle) * 0.5 + 0.5;
        blue = samplers[1]!(x, z);
      } else {
        red = green = blue = samplers[0]!(x, z);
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
