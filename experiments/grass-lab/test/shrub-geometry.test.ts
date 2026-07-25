import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildShrubCapsule,
  buildShrubClusterCore,
  buildShrubLeafTemplate,
  buildShrubStack,
  buildShrubSurface,
  buildShrubTemplate,
  displaceShrubSurface,
  pointInsideShrubSurface,
  sampleShrubClusterSurface,
  sampleShrubSurfaceSamples,
  subsetShrubTemplate,
  transformShrubSurface,
  type ShrubClusterData,
  type ShrubSurfaceMesh,
} from '../src/generator/shrub-geometry.js';

const CAPSULE_PARAMS = {
  radius: 1.2,
  subdivisions: 2,
  crossSections: 1,
  sectionSpacing: 0.6,
  scale: [1, 1, 1] as const,
};

function unitLength(values: Float32Array, offset: number): number {
  return Math.hypot(values[offset]!, values[offset + 1]!, values[offset + 2]!);
}

function openSquare(divisions: number): ShrubSurfaceMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const row = divisions + 1;
  for (let y = 0; y <= divisions; y++) {
    for (let x = 0; x <= divisions; x++) {
      positions.push(-1 + (2 * x) / divisions, -1 + (2 * y) / divisions, 0);
    }
  }
  for (let y = 0; y < divisions; y++) {
    for (let x = 0; x < divisions; x++) {
      const a = y * row + x;
      const b = a + 1;
      const d = (y + 1) * row + x;
      const c = d + 1;
      indices.push(a, b, c, a, c, d);
    }
  }
  return buildShrubSurface({ positions, indices, source: `square-${divisions}` });
}

function closedCube(): ShrubSurfaceMesh {
  return buildShrubSurface({
    positions: [
      -1, -1, -1,
      1, -1, -1,
      1, 1, -1,
      -1, 1, -1,
      -1, -1, 1,
      1, -1, 1,
      1, 1, 1,
      -1, 1, 1,
    ],
    indices: [
      0, 2, 1, 0, 3, 2,
      4, 5, 6, 4, 6, 7,
      0, 4, 7, 0, 7, 3,
      1, 2, 6, 1, 6, 5,
      0, 1, 5, 0, 5, 4,
      3, 7, 6, 3, 6, 2,
    ],
    pivot: 'asset-origin',
    source: 'cube',
  });
}

function nestedClosedCubes(): ShrubSurfaceMesh {
  const outer = closedCube();
  const positions = Array.from(outer.positions);
  const indices = Array.from(outer.indices);
  const innerVertexBase = positions.length / 3;
  for (let offset = 0; offset < outer.positions.length; offset += 3) {
    positions.push(
      outer.positions[offset]! * 0.4,
      outer.positions[offset + 1]! * 0.4,
      outer.positions[offset + 2]! * 0.4,
    );
  }
  for (const index of outer.indices) indices.push(index + innerVertexBase);
  return buildShrubSurface({
    positions,
    indices,
    pivot: 'asset-origin',
    source: 'nested-cubes',
  });
}

describe('surface jitter displacement', () => {
  const OPTIONS = { amplitude: 0.3, scale: 0.8, seed: 1337 };

  it('returns the input untouched at zero amplitude', () => {
    const surface = buildShrubCapsule(CAPSULE_PARAMS);
    assert.equal(displaceShrubSurface(surface, { ...OPTIONS, amplitude: 0 }), surface);
  });

  it('displaces every vertex along its normal within the amplitude, deterministically', () => {
    const surface = buildShrubCapsule(CAPSULE_PARAMS);
    const displaced = displaceShrubSurface(surface, OPTIONS);
    assert.notEqual(displaced, surface);
    let moved = 0;
    for (let vertex = 0; vertex < surface.positions.length / 3; vertex++) {
      const dx = displaced.positions[vertex * 3]! - surface.positions[vertex * 3]!;
      const dy = displaced.positions[vertex * 3 + 1]! - surface.positions[vertex * 3 + 1]!;
      const dz = displaced.positions[vertex * 3 + 2]! - surface.positions[vertex * 3 + 2]!;
      const distance = Math.hypot(dx, dy, dz);
      assert.ok(distance <= OPTIONS.amplitude + 1e-5);
      if (distance > 1e-6) {
        moved++;
        // Displacement is parallel to the source normal.
        const along =
          dx * surface.normals[vertex * 3]! +
          dy * surface.normals[vertex * 3 + 1]! +
          dz * surface.normals[vertex * 3 + 2]!;
        assert.ok(Math.abs(Math.abs(along) - distance) < 1e-4);
      }
    }
    assert.ok(moved > surface.positions.length / 6, 'most vertices moved');
    // Shading normals stay the smooth pre-displacement ones.
    assert.deepEqual(displaced.normals, surface.normals);
    // Deterministic per seed.
    assert.deepEqual(displaceShrubSurface(surface, OPTIONS).positions, displaced.positions);
    // A different seed produces a different shape.
    const reseeded = displaceShrubSurface(surface, { ...OPTIONS, seed: 99 });
    assert.notDeepEqual(reseeded.positions, displaced.positions);
  });

  it('keeps duplicated seam vertices together (position-keyed noise)', () => {
    const cube = closedCube();
    // Duplicate every vertex (simulating UV-seam splits) with shared positions.
    const positions = [...cube.positions, ...cube.positions];
    const indices = Array.from(cube.indices);
    const surface = buildShrubSurface({
      positions,
      indices: [
        ...indices,
        // Reference the duplicate range too so both copies stay in the mesh.
        ...indices.map((index) => index + cube.positions.length / 3),
      ],
      pivot: 'asset-origin',
      source: 'seamed-cube',
    });
    const displaced = displaceShrubSurface(surface, OPTIONS);
    const half = cube.positions.length;
    for (let offset = 0; offset < half; offset++) {
      assert.equal(displaced.positions[offset], displaced.positions[half + offset]);
    }
  });
});

describe('generic shrub surface construction', () => {
  it('builds a transformed capsule with complete generic surface metadata', () => {
    const surface = buildShrubCapsule(CAPSULE_PARAMS);
    assert.equal(surface.source, 'capsule');
    assert.ok(surface.watertight);
    assert.equal(surface.status.warning, null);
    assert.equal(surface.normals.length, surface.positions.length);
    assert.equal(surface.triangleAreas.length, surface.indices.length / 3);
    assert.equal(surface.areaCdf.length, surface.indices.length / 3);
    assert.equal(surface.areaCdf.at(-1), surface.totalArea);
    assert.ok(surface.bounds.radius > CAPSULE_PARAMS.radius * 0.95);
    const sphereArea = 4 * Math.PI * CAPSULE_PARAMS.radius ** 2;
    assert.ok(Math.abs(surface.totalArea - sphereArea) / sphereArea < 0.1);
    for (let offset = 0; offset < surface.normals.length; offset += 3) {
      assert.ok(Math.abs(unitLength(surface.normals, offset) - 1) < 1e-5);
    }
  });

  it('makes area and population independent of source tessellation', () => {
    const coarse = openSquare(1);
    const fine = openSquare(8);
    assert.ok(Math.abs(coarse.totalArea - 4) < 1e-6);
    assert.ok(Math.abs(fine.totalArea - 4) < 1e-6);
    const coarseSamples = sampleShrubSurfaceSamples(coarse, { density: 12.5, seed: 7 });
    const fineSamples = sampleShrubSurfaceSamples(fine, { density: 12.5, seed: 7 });
    assert.equal(coarseSamples.count, 50);
    assert.equal(fineSamples.count, 50);
  });

  it('generates smooth normals, transforms them, and supports both pivot modes', () => {
    const centered = buildShrubSurface({
      positions: [1, 1, 0, 3, 1, 0, 3, 3, 0, 1, 3, 0],
      indices: [0, 1, 2, 0, 2, 3],
      scale: [2, 0.5, 1],
      pivot: 'bounds-center',
    });
    assert.deepEqual(centered.bounds.center, [2, 2, 0]);
    assert.equal(centered.totalArea, 4);
    for (let offset = 0; offset < centered.normals.length; offset += 3) {
      assert.deepEqual(Array.from(centered.normals.slice(offset, offset + 3)), [0, 0, 1]);
    }

    const fromOrigin = buildShrubSurface({
      positions: [1, 1, 0, 3, 1, 0, 3, 3, 0, 1, 3, 0],
      indices: [0, 1, 2, 0, 2, 3],
      scale: [2, 0.5, 1],
      pivot: 'asset-origin',
    });
    assert.deepEqual(fromOrigin.bounds.center, [4, 1, 0]);

    const transformed = transformShrubSurface(openSquare(1), [-2, 0.5, 1]);
    assert.ok(Math.abs(transformed.totalArea - 4) < 1e-6);
    assert.ok(transformed.normals[2]! > 0.99);
  });

  it('uses generated normals only for missing authored normal entries', () => {
    const surface = buildShrubSurface({
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
      indices: [0, 1, 2],
      normals: [
        0, 2, 0,
        0, 0, 0,
        0, 2, 0,
      ],
      pivot: 'asset-origin',
    });
    assert.deepEqual(Array.from(surface.normals.slice(0, 3)), [0, 1, 0]);
    assert.deepEqual(Array.from(surface.normals.slice(3, 6)), [0, 0, 1]);
    assert.deepEqual(Array.from(surface.normals.slice(6, 9)), [0, 1, 0]);
  });

  it('welds imported position seams for smooth normals and watertight metadata', () => {
    const shared = closedCube();
    const splitPositions: number[] = [];
    const splitIndices: number[] = [];
    for (const sourceVertex of shared.indices) {
      splitPositions.push(
        shared.positions[sourceVertex * 3]!,
        shared.positions[sourceVertex * 3 + 1]!,
        shared.positions[sourceVertex * 3 + 2]!,
      );
      splitIndices.push(splitIndices.length);
    }
    const split = buildShrubSurface({
      positions: splitPositions,
      indices: splitIndices,
      source: 'split-seam-cube',
    });
    assert.equal(split.watertight, true);
    // Every duplicate of a spatial corner receives the same smoothed normal.
    const normalByPosition = new Map<string, number[]>();
    for (let vertex = 0; vertex < split.positions.length / 3; vertex++) {
      const key = Array.from(split.positions.slice(vertex * 3, vertex * 3 + 3)).join(',');
      const normal = Array.from(split.normals.slice(vertex * 3, vertex * 3 + 3));
      const previous = normalByPosition.get(key);
      if (previous === undefined) normalByPosition.set(key, normal);
      else assert.deepEqual(normal, previous);
    }
  });

  it('filters degenerate triangles and reports empty/open surfaces safely', () => {
    const empty = buildShrubSurface({
      positions: [0, 0, 0, 1, 0, 0],
      indices: [0, 0, 1],
      source: 'empty',
    });
    assert.equal(empty.indices.length, 0);
    assert.equal(empty.totalArea, 0);
    assert.equal(empty.watertight, false);
    assert.match(empty.status.warning ?? '', /no non-degenerate triangles/i);
    assert.equal(
      sampleShrubSurfaceSamples(empty, { density: 100, seed: 1 }).count,
      0,
    );
  });
});

describe('stratified surface sampling', () => {
  const surface = buildShrubCapsule(CAPSULE_PARAMS);

  it('is deterministic per seed and exposes interpolated unit normals', () => {
    const options = { density: 5, seed: 1337, distributionJitter: 0.45 };
    const first = sampleShrubSurfaceSamples(surface, options);
    const again = sampleShrubSurfaceSamples(surface, options);
    const different = sampleShrubSurfaceSamples(surface, { ...options, seed: 7331 });
    assert.equal(first.count, Math.round(5 * surface.totalArea));
    assert.deepEqual(Array.from(first.anchors), Array.from(again.anchors));
    assert.deepEqual(Array.from(first.normals), Array.from(again.normals));
    assert.notDeepEqual(Array.from(first.anchors), Array.from(different.anchors));
    for (let offset = 0; offset < first.normals.length; offset += 3) {
      assert.ok(Math.abs(unitLength(first.normals, offset) - 1) < 1e-5);
    }
  });

  it('blends low-discrepancy positions toward seeded random jitter', () => {
    const even = sampleShrubSurfaceSamples(surface, {
      density: 5,
      seed: 1337,
      distributionJitter: 0,
    });
    const random = sampleShrubSurfaceSamples(surface, {
      density: 5,
      seed: 1337,
      distributionJitter: 1,
    });
    assert.equal(even.count, random.count);
    assert.notDeepEqual(Array.from(even.anchors), Array.from(random.anchors));
  });

  it('can omit triangle metadata without changing deterministic samples', () => {
    const options = { density: 7, seed: 91, distributionJitter: 0.7 };
    const withTriangles = sampleShrubSurfaceSamples(surface, options);
    const anchorsOnly = sampleShrubSurfaceSamples(surface, {
      ...options,
      includeTriangleIndices: false,
    });
    const triangleIndices = withTriangles.triangleIndices;
    assert.ok(triangleIndices);
    assert.equal(triangleIndices.length, withTriangles.count);
    assert.equal(anchorsOnly.triangleIndices, undefined);
    assert.deepEqual(anchorsOnly.anchors, withTriangles.anchors);
    assert.deepEqual(anchorsOnly.normals, withTriangles.normals);
    // Ordered equal-area strata let the implementation advance one CDF
    // cursor; the selected source triangles therefore never move backwards.
    for (let sample = 1; sample < withTriangles.count; sample++) {
      assert.ok(
        triangleIndices[sample]! >= triangleIndices[sample - 1]!,
      );
    }
  });
});

describe('cluster population and overlap handling', () => {
  it('scales sample count by each lobe scale squared', () => {
    const surface = openSquare(1);
    const cluster: ShrubClusterData = {
      lobes: [
        { center: [-10, 0, 0], scale: 1 },
        { center: [0, 0, 0], scale: 0.5 },
        { center: [10, 0, 0], scale: 2 },
      ],
      mid: [0, 0, 0],
      extent: 12,
    };
    const samples = sampleShrubClusterSurface(surface, cluster, {
      density: 10,
      seed: 4,
    });
    assert.equal(samples.count, 40 + 10 + 160);
    assert.equal(samples.overlapCulling, 'disabled-open-mesh');
    assert.match(samples.warning ?? '', /open or non-manifold/i);
  });

  it('culls a closed lobe buried in a sibling and skips culling for open meshes', () => {
    const cube = closedCube();
    assert.ok(cube.watertight);
    assert.equal(pointInsideShrubSurface(cube, [0, 0, 0]), true);
    assert.equal(pointInsideShrubSurface(cube, [2, 0, 0]), false);
    const nested: ShrubClusterData = {
      lobes: [
        { center: [0, 0, 0], scale: 1 },
        { center: [0, 0, 0], scale: 0.5 },
      ],
      mid: [0, 0, 0],
      extent: 2,
    };
    const unculled = sampleShrubClusterSurface(cube, nested, {
      density: 2,
      seed: 19,
      cullBuried: false,
    });
    const culled = sampleShrubClusterSurface(cube, nested, {
      density: 2,
      seed: 19,
    });
    assert.equal(unculled.count, 48 + 12);
    assert.equal(culled.count, 48);
    assert.equal(culled.overlapCulling, 'enabled');

    const open = openSquare(1);
    const openSamples = sampleShrubClusterSurface(open, nested, {
      density: 2,
      seed: 19,
    });
    assert.equal(openSamples.count, 8 + 2);
    assert.equal(openSamples.overlapCulling, 'disabled-open-mesh');
  });

  it('treats disconnected nested watertight shells as a union', () => {
    const nestedShells = nestedClosedCubes();
    assert.equal(nestedShells.watertight, true);
    // The center is inside both shells. A single parity count across every
    // triangle would see two exits and incorrectly classify it as outside.
    assert.equal(pointInsideShrubSurface(nestedShells, [0, 0, 0]), true);
    // Between the shells is still inside the outer component.
    assert.equal(pointInsideShrubSurface(nestedShells, [0.7, 0, 0]), true);
    assert.equal(pointInsideShrubSurface(nestedShells, [1.2, 0, 0]), false);
  });
});

describe('shrub templates and core geometry', () => {
  const surface = closedCube();
  const cluster = buildShrubStack({
    levels: 1,
    spread: 0,
    lift: 0,
    decay: 0.75,
    seed: 1337,
    baseRadius: 1,
  });

  it('repeats the sampled surface normal on every card vertex', () => {
    const template = buildShrubTemplate(surface, cluster, {
      centerY: 1.25,
      tuftDensity: 2,
      tuftSize: 0.8,
      tuftSizeJitter: 0,
      cardRollJitterDegrees: 0,
      pointiness: 0,
      seed: 1337,
    });
    assert.equal(template.cardCount, 48);
    assert.equal(template.anchorNormals.length, template.cardCount * 4 * 3);
    for (let card = 0; card < template.cardCount; card++) {
      const firstPosition = Array.from(template.positions.slice(card * 12, card * 12 + 3));
      const firstNormal = Array.from(template.anchorNormals.slice(card * 12, card * 12 + 3));
      assert.ok(Math.abs(Math.hypot(...(firstNormal as [number, number, number])) - 1) < 1e-5);
      for (let vertex = 1; vertex < 4; vertex++) {
        assert.deepEqual(
          Array.from(template.positions.slice(card * 12 + vertex * 3, card * 12 + vertex * 3 + 3)),
          firstPosition,
        );
        assert.deepEqual(
          Array.from(template.anchorNormals.slice(card * 12 + vertex * 3, card * 12 + vertex * 3 + 3)),
          firstNormal,
        );
      }
      assert.ok(Math.abs(Math.abs(template.corners[card * 8]!) - 0.4) < 1e-6);
      assert.ok(Math.abs(Math.abs(template.corners[card * 8 + 1]!) - 0.4) < 1e-6);
    }
  });

  it('uses explicit size/roll jitter and normal-directed offsets', () => {
    const flat = buildShrubLeafTemplate(surface, cluster, {
      centerY: 0,
      leafDensity: 1,
      leafSize: 0.4,
      leafSizeJitter: 0.4,
      leafRollJitterDegrees: 65,
      surfaceOffset: 0,
      seed: 21,
    });
    const lifted = buildShrubLeafTemplate(surface, cluster, {
      centerY: 0,
      leafDensity: 1,
      leafSize: 0.4,
      leafSizeJitter: 0.4,
      leafRollJitterDegrees: 65,
      surfaceOffset: 0.25,
      seed: 21,
    });
    assert.equal(flat.cardCount, lifted.cardCount);
    let variedCorner = false;
    for (let card = 0; card < flat.cardCount; card++) {
      const offset = card * 12;
      const dx = lifted.positions[offset]! - flat.positions[offset]!;
      const dy = lifted.positions[offset + 1]! - flat.positions[offset + 1]!;
      const dz = lifted.positions[offset + 2]! - flat.positions[offset + 2]!;
      const nx = flat.anchorNormals[offset]!;
      const ny = flat.anchorNormals[offset + 1]!;
      const nz = flat.anchorNormals[offset + 2]!;
      assert.ok(Math.abs(dx - nx * 0.25) < 1e-5);
      assert.ok(Math.abs(dy - ny * 0.25) < 1e-5);
      assert.ok(Math.abs(dz - nz * 0.25) < 1e-5);
      if (Math.abs(Math.abs(flat.corners[card * 8]!) - 0.2) > 1e-4) variedCorner = true;
    }
    assert.ok(variedCorner);
  });

  it('compacts reduced LOD templates as stable whole-card subsets', () => {
    const full = buildShrubTemplate(surface, cluster, {
      centerY: 0,
      tuftDensity: 4,
      tuftSize: 0.6,
      seed: 91,
    });
    const reduced = subsetShrubTemplate(full, 0.5);
    assert.ok(reduced.cardCount > 0);
    assert.ok(reduced.cardCount < full.cardCount);
    assert.equal(reduced.positions.length, reduced.cardCount * 12);
    assert.equal(reduced.indices.length, reduced.cardCount * 6);
    for (let card = 0; card < reduced.cardCount; card++) {
      const random = reduced.cardRandoms[card * 4]!;
      assert.ok(random <= 0.5);
      const sourceCard = Array.from(
        { length: full.cardCount },
        (_, index) => index,
      ).find((index) => full.cardRandoms[index * 4] === random);
      assert.notEqual(sourceCard, undefined);
      assert.deepEqual(
        Array.from(reduced.positions.slice(card * 12, card * 12 + 12)),
        Array.from(full.positions.slice(sourceCard! * 12, sourceCard! * 12 + 12)),
      );
    }
  });

  it('copies real source normals into every core lobe', () => {
    const stacked = buildShrubStack({
      levels: 3,
      spread: 0.4,
      lift: 0.4,
      decay: 0.75,
      seed: 7,
      baseRadius: 1,
    });
    const core = buildShrubClusterCore(surface, stacked, 0.8, 1);
    assert.equal(core.normals.length, core.positions.length);
    assert.equal(core.indices.length, surface.indices.length * 3);
    for (let lobe = 0; lobe < stacked.lobes.length; lobe++) {
      const offset = lobe * surface.normals.length;
      assert.deepEqual(
        Array.from(core.normals.slice(offset, offset + surface.normals.length)),
        Array.from(surface.normals),
      );
    }
  });

  it('insets the core along the surface normals when requested', () => {
    const cluster: ShrubClusterData = {
      lobes: [{ center: [0, 0, 0], scale: 1 }],
      mid: [0, 0, 0],
      extent: 1,
    };
    const plain = buildShrubClusterCore(surface, cluster, 1, 0);
    const defaulted = buildShrubClusterCore(surface, cluster, 1, 0, 0);
    assert.deepEqual(defaulted.positions, plain.positions);
    const inset = 0.2;
    const tucked = buildShrubClusterCore(surface, cluster, 1, 0, inset);
    for (let vertex = 0; vertex < surface.positions.length / 3; vertex++) {
      for (let axis = 0; axis < 3; axis++) {
        const expected =
          surface.positions[vertex * 3 + axis]! - surface.normals[vertex * 3 + axis]! * inset;
        assert.ok(Math.abs(tucked.positions[vertex * 3 + axis]! - expected) < 1e-5);
      }
    }
  });
});
