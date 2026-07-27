import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCanopyHull, type CanopyHullBall } from '../src/generator/shrub-hull.js';
import { buildShrubSurface, pointInsideShrubSurface } from '../src/generator/shrub-geometry.js';

const ball = (x: number, y: number, z: number, radius: number): CanopyHullBall => ({
  center: [x, y, z],
  radius,
});

function surfaceOf(hull: ReturnType<typeof buildCanopyHull>) {
  return buildShrubSurface({
    positions: hull.positions,
    indices: hull.indices,
    normals: hull.normals,
    pivot: [0, 0, 0],
    source: 'canopy-hull',
  });
}

describe('canopy hull extraction', () => {
  it('turns a single ball into a watertight sphere-like hull with outward winding', () => {
    const hull = buildCanopyHull([ball(0, 2, 0, 1)], { smoothness: 0.6 });
    assert.ok(hull.indices.length > 0);
    const surface = surfaceOf(hull);
    assert.equal(surface.watertight, true);
    const slack = 1.5 * hull.cellSize;
    for (let vertex = 0; vertex < hull.positions.length / 3; vertex++) {
      const distance = Math.hypot(
        hull.positions[vertex * 3]! - 0,
        hull.positions[vertex * 3 + 1]! - 2,
        hull.positions[vertex * 3 + 2]! - 0,
      );
      assert.ok(distance > 1 - slack && distance < 1 + slack, `vertex at distance ${distance}`);
      // Outward: both the sampled-grid and area-weighted normal leave the center.
      const outward =
        (hull.positions[vertex * 3]! - 0) * surface.normals[vertex * 3]! +
        (hull.positions[vertex * 3 + 1]! - 2) * surface.normals[vertex * 3 + 1]! +
        (hull.positions[vertex * 3 + 2]! - 0) * surface.normals[vertex * 3 + 2]!;
      assert.ok(outward > 0, `normal points inward at vertex ${vertex}`);
    }
    // Containment agrees with the winding.
    assert.equal(pointInsideShrubSurface(surface, [0, 2, 0]), true);
    assert.equal(pointInsideShrubSurface(surface, [0, 5, 0]), false);
  });

  it('derives unit normals from the scalar grid that track the union gradient', () => {
    const smoothness = 0.6;
    const balls = [
      ball(-0.65, 1, 0, 1),
      ball(0.75, 1.35, 0.25, 0.8),
    ];
    const hull = buildCanopyHull(balls, {
      smoothness,
      cellSize: 0.12,
      maxResolution: 64,
    });
    for (let vertex = 0; vertex < hull.positions.length / 3; vertex++) {
      const px = hull.positions[vertex * 3]!;
      const py = hull.positions[vertex * 3 + 1]!;
      const pz = hull.positions[vertex * 3 + 2]!;
      const nx = hull.normals[vertex * 3]!;
      const ny = hull.normals[vertex * 3 + 1]!;
      const nz = hull.normals[vertex * 3 + 2]!;
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5);

      // The trilinear grid gradient is an approximation of this analytic
      // Wyvill gradient, but should retain essentially the same direction.
      let gx = 0;
      let gy = 0;
      let gz = 0;
      for (const source of balls) {
        const support = source.radius * (1 + smoothness);
        const supportSquared = support * support;
        const dx = px - source.center[0];
        const dy = py - source.center[1];
        const dz = pz - source.center[2];
        const distanceSquared = dx * dx + dy * dy + dz * dz;
        if (distanceSquared >= supportSquared) continue;
        const falloff = 1 - distanceSquared / supportSquared;
        const weight = (6 * falloff * falloff) / supportSquared;
        gx += dx * weight;
        gy += dy * weight;
        gz += dz * weight;
      }
      const gradientLength = Math.hypot(gx, gy, gz);
      assert.ok(gradientLength > 1e-8);
      const alignment = (gx * nx + gy * ny + gz * nz) / gradientLength;
      assert.ok(alignment > 0.98, `grid normal diverged at vertex ${vertex}: ${alignment}`);
    }
  });

  it('is deterministic', () => {
    const balls = [ball(0, 1, 0, 0.8), ball(1.2, 1.6, 0.4, 0.6), ball(-0.9, 2, 0, 0.5)];
    const first = buildCanopyHull(balls, { smoothness: 0.6 });
    const second = buildCanopyHull(balls, { smoothness: 0.6 });
    assert.deepEqual(second.positions, first.positions);
    assert.deepEqual(second.indices, first.indices);
    assert.deepEqual(second.normals, first.normals);
  });

  it('keeps distant balls as separate shells of one mesh', () => {
    const hull = buildCanopyHull([ball(0, 1, 0, 1), ball(10, 1, 0, 1)], { smoothness: 0.6 });
    const surface = surfaceOf(hull);
    assert.equal(surface.watertight, true);
    assert.equal(pointInsideShrubSurface(surface, [0, 1, 0]), true);
    assert.equal(pointInsideShrubSurface(surface, [10, 1, 0]), true);
    assert.equal(pointInsideShrubSurface(surface, [5, 1, 0]), false);
    for (let vertex = 0; vertex < hull.positions.length / 3; vertex++) {
      assert.ok(Math.abs(hull.positions[vertex * 3]! - 5) > 2, 'no geometry near the midpoint');
    }
  });

  it('bridges close balls into one blob as smoothness rises', () => {
    const balls = [ball(-1.1, 1, 0, 1), ball(1.1, 1, 0, 1)];
    // Cell size fine enough to resolve the 0.2-unit gap between the spheres.
    const options = { cellSize: 0.15, maxResolution: 64 };
    // Barely-overlapping supports: two separate shells, nothing at the midpoint.
    const crisp = surfaceOf(buildCanopyHull(balls, { ...options, smoothness: 0.15 }));
    assert.equal(pointInsideShrubSurface(crisp, [0, 1, 0]), false);
    // Wide supports: the union grows a neck across the gap.
    const gooey = surfaceOf(buildCanopyHull(balls, { ...options, smoothness: 1.2 }));
    assert.equal(pointInsideShrubSurface(gooey, [0, 1, 0]), true);
  });

  it('returns empty meshes for no balls or fully clipped balls', () => {
    const empty = buildCanopyHull([], { smoothness: 0.6 });
    assert.equal(empty.positions.length, 0);
    assert.equal(empty.indices.length, 0);
    const clippedOut = buildCanopyHull([ball(0, 1, 0, 1)], {
      smoothness: 0.6,
      floorHeight: () => 50,
    });
    assert.equal(clippedOut.indices.length, 0);
  });

  it('clips against the floor and stays watertight', () => {
    const hull = buildCanopyHull([ball(0, 0.2, 0, 1)], {
      smoothness: 0.6,
      floorHeight: () => 0,
    });
    assert.ok(hull.indices.length > 0);
    const surface = surfaceOf(hull);
    assert.equal(surface.watertight, true);
    for (let vertex = 0; vertex < hull.positions.length / 3; vertex++) {
      assert.ok(hull.positions[vertex * 3 + 1]! >= -1.5 * hull.cellSize);
    }
    assert.equal(pointInsideShrubSurface(surface, [0, 0.6, 0]), true);
    assert.equal(pointInsideShrubSurface(surface, [0, -0.6, 0]), false);
  });

  it('respects the resolution clamp for widely spread balls', () => {
    const balls = Array.from({ length: 9 }, (_, index) => ball(index * 4, 1, index * 2, 0.7));
    const hull = buildCanopyHull(balls, { smoothness: 0.6, maxResolution: 24 });
    assert.ok(hull.dims[0] <= 24 && hull.dims[1] <= 24 && hull.dims[2] <= 24);
    assert.ok(hull.indices.length > 0);
    for (const value of hull.positions) assert.ok(Number.isFinite(value));
  });
});
