// ---------------------------------------------------------------------------
// Canopy hull (v12 'blob' mode): branch tips become METABALL centers and one
// iso-surface hull is extracted per canopy with Surface Nets. Foliage cards
// are then scattered on the hull and shaded with its smooth union normals —
// the whole canopy lights as one soft volume instead of per-clump lobes.
// The field is a sum of bounded Wyvill kernels (order-independent, splattable)
// whose iso level is chosen so an ISOLATED ball's surface sits exactly at its
// radius; `smoothness` widens each ball's support so neighbours bridge with
// fatter necks. Pure CPU module: deterministic and unit-testable.
// ---------------------------------------------------------------------------

export interface CanopyHullBall {
  center: [number, number, number];
  radius: number;
}

export interface CanopyHullOptions {
  /** Support widening (reach = 1 + smoothness): 0.05 = crisp union, 2 = gooey. */
  smoothness: number;
  /** Per-axis Surface Nets cell clamp. Default 48. */
  maxResolution?: number | undefined;
  /** Target cell size; derived from the ball radii when omitted. */
  cellSize?: number | undefined;
  /**
   * Local-space clip floor: corners below it are forced outside, producing a
   * watertight underside that follows the returned height (e.g. terrain).
   */
  floorHeight?: ((x: number, z: number) => number) | undefined;
}

export interface CanopyHullMesh {
  positions: Float32Array;
  /**
   * Trilinear scalar-grid gradients (the extracted union normal). Zeroed for
   * floor-clipped vertices so buildShrubSurface's area-weighted fallback blends
   * the flat underside into the sides.
   */
  normals: Float32Array;
  indices: Uint32Array;
  /** Diagnostics for tests. */
  cellSize: number;
  dims: [number, number, number];
}

const EMPTY_HULL: CanopyHullMesh = {
  positions: new Float32Array(0),
  normals: new Float32Array(0),
  indices: new Uint32Array(0),
  cellSize: 0,
  dims: [0, 0, 0],
};

const CELL_CORNERS: readonly [number, number, number][] = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 1, 1],
  [1, 1, 1],
];

const CELL_EDGES: readonly [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7], // x edges
  [0, 2], [1, 3], [4, 6], [5, 7], // y edges
  [0, 4], [1, 5], [2, 6], [3, 7], // z edges
];

export function buildCanopyHull(
  balls: readonly CanopyHullBall[],
  options: CanopyHullOptions,
): CanopyHullMesh {
  if (balls.length === 0) return EMPTY_HULL;
  for (const ball of balls) {
    if (
      !Number.isFinite(ball.center[0]) ||
      !Number.isFinite(ball.center[1]) ||
      !Number.isFinite(ball.center[2]) ||
      !Number.isFinite(ball.radius) ||
      ball.radius <= 0
    ) {
      throw new RangeError('Canopy hull balls must have finite centers and positive radii.');
    }
  }
  const reach = 1 + Math.max(0.05, Math.min(2, options.smoothness));
  const iso = (1 - 1 / (reach * reach)) ** 3;
  const maxResolution = Math.max(8, Math.round(options.maxResolution ?? 48));

  // Cell sizing: start from the ball radii, grow until every axis fits the
  // resolution clamp. Radii are clamped up to 0.75·cell so small tips never
  // fall between corners (which feeds back into the extent — hence the loop).
  let minRadius = Infinity;
  let maxRadius = 0;
  for (const ball of balls) {
    minRadius = Math.min(minRadius, ball.radius);
    maxRadius = Math.max(maxRadius, ball.radius);
  }
  let cell = options.cellSize ?? Math.max(minRadius * 0.6, maxRadius / 6);
  let radii = new Float64Array(balls.length);
  let min: [number, number, number] = [0, 0, 0];
  let max: [number, number, number] = [0, 0, 0];
  let dims: [number, number, number] = [0, 0, 0];
  for (let attempt = 0; attempt < 6; attempt++) {
    min = [Infinity, Infinity, Infinity];
    max = [-Infinity, -Infinity, -Infinity];
    for (let index = 0; index < balls.length; index++) {
      const ball = balls[index]!;
      const radius = Math.max(ball.radius, 0.75 * cell);
      radii[index] = radius;
      const support = radius * reach;
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis]!, ball.center[axis]! - support);
        max[axis] = Math.max(max[axis]!, ball.center[axis]! + support);
      }
    }
    let maxSpan = 0;
    for (let axis = 0; axis < 3; axis++) {
      const span = max[axis]! - min[axis]!;
      maxSpan = Math.max(maxSpan, span);
      dims[axis] = Math.ceil(span / cell) + 2;
    }
    if (Math.max(...dims) <= maxResolution) break;
    // Growing the cell also grows the clamped radii (and thus the span), so
    // the analytic floor alone can oscillate one cell over — grow monotonically.
    cell = Math.max(cell * 1.25, maxSpan / (maxResolution - 2));
  }
  const [nx, ny, nz] = dims;
  const origin: [number, number, number] = [min[0] - cell, min[1] - cell, min[2] - cell];

  // Corner field: splat each ball into only the corners inside its support.
  const cx = nx + 1;
  const cy = ny + 1;
  const cz = nz + 1;
  const field = new Float32Array(cx * cy * cz);
  const cornerIndex = (ix: number, iy: number, iz: number) => (iz * cy + iy) * cx + ix;
  for (let index = 0; index < balls.length; index++) {
    const ball = balls[index]!;
    const radius = radii[index]!;
    const support = radius * reach;
    const supportSq = support * support;
    const loX = Math.max(0, Math.ceil((ball.center[0] - support - origin[0]) / cell));
    const hiX = Math.min(nx, Math.floor((ball.center[0] + support - origin[0]) / cell));
    const loY = Math.max(0, Math.ceil((ball.center[1] - support - origin[1]) / cell));
    const hiY = Math.min(ny, Math.floor((ball.center[1] + support - origin[1]) / cell));
    const loZ = Math.max(0, Math.ceil((ball.center[2] - support - origin[2]) / cell));
    const hiZ = Math.min(nz, Math.floor((ball.center[2] + support - origin[2]) / cell));
    for (let iz = loZ; iz <= hiZ; iz++) {
      const dz = origin[2] + iz * cell - ball.center[2];
      for (let iy = loY; iy <= hiY; iy++) {
        const dy = origin[1] + iy * cell - ball.center[1];
        for (let ix = loX; ix <= hiX; ix++) {
          const dx = origin[0] + ix * cell - ball.center[0];
          const distanceSq = dx * dx + dy * dy + dz * dz;
          if (distanceSq >= supportSq) continue;
          const falloff = 1 - distanceSq / supportSq;
          const corner = cornerIndex(ix, iy, iz);
          field[corner] = field[corner]! + falloff * falloff * falloff;
        }
      }
    }
  }

  // Signed samples (inside > 0) with the floor clip applied per column.
  const floorHeight = options.floorHeight;
  const floors = floorHeight ? new Float32Array(cx * cz) : null;
  if (floors && floorHeight) {
    for (let iz = 0; iz < cz; iz++) {
      for (let ix = 0; ix < cx; ix++) {
        floors[iz * cx + ix] = floorHeight(origin[0] + ix * cell, origin[2] + iz * cell);
      }
    }
  }
  const clipped = floors ? new Uint8Array(cx * cy * cz) : null;
  for (let iz = 0; iz < cz; iz++) {
    for (let iy = 0; iy < cy; iy++) {
      const worldY = origin[1] + iy * cell;
      for (let ix = 0; ix < cx; ix++) {
        const corner = cornerIndex(ix, iy, iz);
        if (floors && worldY < floors[iz * cx + ix]!) {
          field[corner] = -iso;
          clipped![corner] = 1;
        } else {
          field[corner] = field[corner]! - iso;
        }
      }
    }
  }

  // Surface Nets pass 1: one vertex per straddling cell, at the mass point of
  // its sign-changing edge crossings. Normals come from the trilinear gradient
  // of the SAME sampled scalar grid, so their cost is O(vertices) rather than
  // O(vertices × balls), and they follow the extracted surface faithfully.
  // Floor-clipped vertices stay zero so buildShrubSurface blends the underside.
  const cellVertex = new Int32Array(nx * ny * nz).fill(-1);
  const cellIndexOf = (ix: number, iy: number, iz: number) => (iz * ny + iy) * nx + ix;
  const positions: number[] = [];
  const normals: number[] = [];
  const samples = new Float32Array(8);
  for (let iz = 0; iz < nz; iz++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        let insideCount = 0;
        let touchesClip = false;
        for (let corner = 0; corner < 8; corner++) {
          const [ox, oy, oz] = CELL_CORNERS[corner]!;
          const id = cornerIndex(ix + ox, iy + oy, iz + oz);
          const value = field[id]!;
          samples[corner] = value;
          if (value > 0) insideCount++;
          if (clipped?.[id]) touchesClip = true;
        }
        if (insideCount === 0 || insideCount === 8) continue;
        let sumX = 0;
        let sumY = 0;
        let sumZ = 0;
        let crossings = 0;
        for (const [a, b] of CELL_EDGES) {
          const sa = samples[a]!;
          const sb = samples[b]!;
          if (sa > 0 === sb > 0) continue;
          const t = sa / (sa - sb);
          const [ax, ay, az] = CELL_CORNERS[a]!;
          const [bx, by, bz] = CELL_CORNERS[b]!;
          sumX += ix + ax + (bx - ax) * t;
          sumY += iy + ay + (by - ay) * t;
          sumZ += iz + az + (bz - az) * t;
          crossings++;
        }
        const gridX = sumX / crossings;
        const gridY = sumY / crossings;
        const gridZ = sumZ / crossings;
        const px = origin[0] + gridX * cell;
        const py = origin[1] + gridY * cell;
        const pz = origin[2] + gridZ * cell;
        cellVertex[cellIndexOf(ix, iy, iz)] = positions.length / 3;
        positions.push(px, py, pz);
        if (touchesClip) {
          normals.push(0, 0, 0);
        } else {
          const tx = Math.max(0, Math.min(1, gridX - ix));
          const ty = Math.max(0, Math.min(1, gridY - iy));
          const tz = Math.max(0, Math.min(1, gridZ - iz));
          const ox = 1 - tx;
          const oy = 1 - ty;
          const oz = 1 - tz;
          const f000 = samples[0]!;
          const f100 = samples[1]!;
          const f010 = samples[2]!;
          const f110 = samples[3]!;
          const f001 = samples[4]!;
          const f101 = samples[5]!;
          const f011 = samples[6]!;
          const f111 = samples[7]!;
          // Positive scalar values are inside the blob; negate the field
          // gradient to get an outward-facing normal.
          const gx = -(
            oy * oz * (f100 - f000) +
            ty * oz * (f110 - f010) +
            oy * tz * (f101 - f001) +
            ty * tz * (f111 - f011)
          );
          const gy = -(
            ox * oz * (f010 - f000) +
            tx * oz * (f110 - f100) +
            ox * tz * (f011 - f001) +
            tx * tz * (f111 - f101)
          );
          const gz = -(
            ox * oy * (f001 - f000) +
            tx * oy * (f101 - f100) +
            ox * ty * (f011 - f010) +
            tx * ty * (f111 - f110)
          );
          const length = Math.hypot(gx, gy, gz);
          if (length > 1e-9) {
            normals.push(gx / length, gy / length, gz / length);
          } else {
            normals.push(0, 0, 0);
          }
        }
      }
    }
  }

  // Surface Nets pass 2: a quad around every sign-changing grid edge, wound so
  // cross(B-A, C-A) points outward (matches buildShrubSurface's convention).
  const indices: number[] = [];
  const emitQuad = (
    q0: number,
    q1: number,
    q2: number,
    q3: number,
    startsInside: boolean,
  ): void => {
    if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) return;
    if (startsInside) indices.push(q0, q1, q2, q0, q2, q3);
    else indices.push(q0, q3, q2, q0, q2, q1);
  };

  // X edges: the surrounding cells traverse (Y, Z), and Y×Z = X.
  for (let iz = 1; iz < nz; iz++) {
    for (let iy = 1; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const s0 = field[cornerIndex(ix, iy, iz)]!;
        const s1 = field[cornerIndex(ix + 1, iy, iz)]!;
        if ((s0 > 0) === (s1 > 0)) continue;
        emitQuad(
          cellVertex[cellIndexOf(ix, iy - 1, iz - 1)]!,
          cellVertex[cellIndexOf(ix, iy, iz - 1)]!,
          cellVertex[cellIndexOf(ix, iy, iz)]!,
          cellVertex[cellIndexOf(ix, iy - 1, iz)]!,
          s0 > 0,
        );
      }
    }
  }

  // Y edges: the surrounding cells traverse (Z, X), and Z×X = Y.
  for (let iz = 1; iz < nz; iz++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 1; ix < nx; ix++) {
        const s0 = field[cornerIndex(ix, iy, iz)]!;
        const s1 = field[cornerIndex(ix, iy + 1, iz)]!;
        if ((s0 > 0) === (s1 > 0)) continue;
        emitQuad(
          cellVertex[cellIndexOf(ix - 1, iy, iz - 1)]!,
          cellVertex[cellIndexOf(ix - 1, iy, iz)]!,
          cellVertex[cellIndexOf(ix, iy, iz)]!,
          cellVertex[cellIndexOf(ix, iy, iz - 1)]!,
          s0 > 0,
        );
      }
    }
  }

  // Z edges: the surrounding cells traverse (X, Y), and X×Y = Z.
  for (let iz = 0; iz < nz; iz++) {
    for (let iy = 1; iy < ny; iy++) {
      for (let ix = 1; ix < nx; ix++) {
        const s0 = field[cornerIndex(ix, iy, iz)]!;
        const s1 = field[cornerIndex(ix, iy, iz + 1)]!;
        if ((s0 > 0) === (s1 > 0)) continue;
        emitQuad(
          cellVertex[cellIndexOf(ix - 1, iy - 1, iz)]!,
          cellVertex[cellIndexOf(ix, iy - 1, iz)]!,
          cellVertex[cellIndexOf(ix, iy, iz)]!,
          cellVertex[cellIndexOf(ix - 1, iy, iz)]!,
          s0 > 0,
        );
      }
    }
  }

  if (indices.length === 0) return EMPTY_HULL;
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    indices: Uint32Array.from(indices),
    cellSize: cell,
    dims: [nx, ny, nz],
  };
}
