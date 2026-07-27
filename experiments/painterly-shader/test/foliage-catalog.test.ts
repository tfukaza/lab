import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateBroadleafGradientData } from '../src/generator/broadleaf-geometry.js';
import { buildFlowerHeadVertexData } from '../src/generator/flower-geometry.js';
import {
  defaultUvMapColors,
  FOLIAGE_CATALOG,
  FOLIAGE_GEOMETRY_KEYS,
  FOLIAGE_MODEL_IDS,
} from '../src/generator/foliage-catalog.js';

describe('foliage catalog', () => {
  it('every entry has consistent regions, geometry, and albedo', () => {
    for (const id of FOLIAGE_MODEL_IDS) {
      const entry = FOLIAGE_CATALOG[id];
      assert.equal(entry.id, id);
      assert.ok(entry.regions.length >= 2, `${id} has named regions`);
      for (const region of entry.regions) {
        assert.match(region.defaultColor, /^#[0-9a-f]{6}$/i, `${id}:${region.id} default color`);
        assert.ok(region.label.length > 0);
      }

      const geometry = entry.buildGeometry({ ...entry.geometryDefaults });
      const vertexCount = geometry.positions.length / 3;
      assert.ok(vertexCount > 0, `${id} produces vertices`);
      assert.equal(geometry.normals.length, vertexCount * 3, `${id} normals`);
      assert.equal(geometry.specNormals.length, vertexCount * 3, `${id} spec normals`);
      assert.equal(geometry.uvs.length, vertexCount * 2, `${id} uvs`);
      assert.equal(geometry.colors.length, vertexCount * 4, `${id} colors`);
      assert.equal(geometry.foldWeights.length, vertexCount, `${id} fold weights`);
      assert.equal(geometry.indices.length % 3, 0, `${id} triangles`);
      for (const index of geometry.indices) assert.ok(index >= 0 && index < vertexCount, `${id} index bounds`);
      for (let vertex = 0; vertex < vertexCount; vertex++) {
        const u = geometry.uvs[vertex * 2]!;
        const v = geometry.uvs[vertex * 2 + 1]!;
        assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1, `${id} uv in range (${u}, ${v})`);
      }

      const albedo = entry.bakeAlbedo({});
      assert.equal(albedo.data.length, albedo.width * albedo.height * 4, `${id} albedo bytes`);
      // Baking with no colors falls back to region defaults: fully opaque.
      for (let texel = 3; texel < albedo.data.length; texel += 4) assert.equal(albedo.data[texel], 255);

      const update = entry.lightingUpdate({ ...entry.geometryDefaults }, {});
      assert.ok(update.authoredHeight > 0, `${id} authored height`);
    }
  });

  it('splits the flower head into petal and center UV islands', () => {
    const head = buildFlowerHeadVertexData({
      radius: 0.48,
      coneDepth: 0.18,
      centerRadius: 0.17,
      centerLift: 0.025,
      petalNormalStrength: 0.85,
      centerNormalStrength: 1.4,
    });
    // Two 8-segment discs, three vertices per wedge, one triangle each.
    assert.equal(head.positions.length / 3, 48);
    assert.equal(head.indices.length, 48);
    const vertexCount = head.positions.length / 3;
    for (let vertex = 0; vertex < vertexCount; vertex++) {
      const u = head.uvs[vertex * 2]!;
      const y = head.positions[vertex * 3 + 1]!;
      const normalOffset = vertex * 3;
      const normalLength = Math.hypot(
        head.normals[normalOffset]!,
        head.normals[normalOffset + 1]!,
        head.normals[normalOffset + 2]!,
      );
      assert.ok(Math.abs(normalLength - 1) < 1e-6, `vertex ${vertex} has a normalized smooth-lighting vector`);
      if (vertex < vertexCount / 2) {
        assert.ok(u < 0.5, `petal vertex ${vertex} maps left of the seam (u=${u})`);
        assert.equal(y, vertex % 3 === 0 ? -0.18 : 0, 'petal centers form the lowered cone apex');
      } else {
        assert.ok(u > 0.5, `center vertex ${vertex} maps right of the seam (u=${u})`);
        const expectedCenterY = -0.18 + 0.18 * (0.17 / 0.48) + 0.025;
        assert.ok(Math.abs(y - expectedCenterY) < 1e-12, 'center disc rests above the cone surface');
      }
    }
  });

  it('bakes flower petal and center colors into their island bands', () => {
    const entry = FOLIAGE_CATALOG['flower-disc'];
    const albedo = entry.bakeAlbedo({ petals: '#ff0000', center: '#0000ff' });
    const texel = (column: number, row: number): readonly [number, number, number] => {
      const offset = (row * albedo.width + column) * 4;
      return [albedo.data[offset]!, albedo.data[offset + 1]!, albedo.data[offset + 2]!];
    };
    assert.deepEqual(texel(0, 0), [255, 0, 0]);
    assert.deepEqual(texel(albedo.width / 2 - 1, albedo.height - 1), [255, 0, 0]);
    assert.deepEqual(texel(albedo.width / 2, 0), [0, 0, 255]);
    assert.deepEqual(texel(albedo.width - 1, albedo.height - 1), [0, 0, 255]);
  });

  it('bakes the broadleaf albedo from its authored gradient', () => {
    const entry = FOLIAGE_CATALOG.broadleaf;
    const colors = { edge: '#6b9654', body: '#7faa62', center: '#acca7a' };
    const albedo = entry.bakeAlbedo(colors);
    assert.equal(albedo.width, 32);
    assert.equal(albedo.height, 64);
    assert.deepEqual(
      Array.from(albedo.data),
      Array.from(generateBroadleafGradientData(32, 64, colors.edge, colors.body, colors.center)),
    );
  });

  it('exposes the geometry-key union and region-default union', () => {
    assert.deepEqual(
      [...FOLIAGE_GEOMETRY_KEYS].sort(),
      [
        'centerLift',
        'centerNormalStrength',
        'centerRadius',
        'coneDepth',
        'curveStrength',
        'length',
        'petalNormalStrength',
        'radius',
        'rise',
        'seamStrength',
        'width',
      ].sort(),
    );
    const colors = defaultUvMapColors();
    for (const entry of Object.values(FOLIAGE_CATALOG))
      for (const region of entry.regions) assert.ok(colors[region.id], `default for ${region.id}`);
  });
});
