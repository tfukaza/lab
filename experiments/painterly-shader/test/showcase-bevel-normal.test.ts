import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SHOWCASE_BEVEL_SHAPE,
  proceduralShowcaseEdgeMask,
  proceduralShowcaseNormal,
  showcaseBevelNormalProfile,
  steerShowcaseSpecularNormal,
} from '../src/generator/showcase-bevel-normal.js';
import { SHOWCASE_TEXTURED_OBJECT_ID } from '../src/generator/showcase-material.js';

const closeTo = (actual: number, expected: number, epsilon = 1e-4): void => {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
};

describe('procedural showcase bevel normals', () => {
  it('leaves cube face centers and authored smooth meshes unchanged', () => {
    assert.deepEqual(
      proceduralShowcaseNormal('specular-cube', [4.5, 0, 0], [1, 0, 0], 0.65),
      [1, 0, 0],
    );
    assert.deepEqual(
      proceduralShowcaseNormal('specular-sphere', [3, 4, 1], [0.5, 0.8, 0.1], 2),
      proceduralShowcaseNormal('specular-sphere', [3, 4, 1], [0.5, 0.8, 0.1], 0),
    );
    assert.deepEqual(
      proceduralShowcaseNormal(
        SHOWCASE_TEXTURED_OBJECT_ID,
        [0.4, 0.1, -0.05],
        [0.2, 0.95, -0.1],
        2,
      ),
      proceduralShowcaseNormal(
        SHOWCASE_TEXTURED_OBJECT_ID,
        [0.4, 0.1, -0.05],
        [0.2, 0.95, -0.1],
        0,
      ),
    );
    assert.equal(
      showcaseBevelNormalProfile(SHOWCASE_TEXTURED_OBJECT_ID).shape,
      SHOWCASE_BEVEL_SHAPE.none,
    );
  });

  it('smoothly turns a cube face normal toward its adjacent face', () => {
    const inside = proceduralShowcaseNormal(
      'specular-cube',
      [4.5, 4.1, 0],
      [1, 0, 0],
      0.65,
    );
    const edge = proceduralShowcaseNormal(
      'specular-cube',
      [4.5, 4.5, 0],
      [1, 0, 0],
      0.65,
    );
    assert.ok(inside[0] < 1 && inside[1] > 0);
    closeTo(edge[0], Math.SQRT1_2);
    closeTo(edge[1], Math.SQRT1_2);
    closeTo(edge[2], 0);
  });

  it('makes cylinder cap and side normals meet smoothly at the rim', () => {
    const capEdge = proceduralShowcaseNormal(
      'specular-cylinder-vertical',
      [4, 6, 0],
      [0, 1, 0],
      0.65,
    );
    const sideEdge = proceduralShowcaseNormal(
      'specular-cylinder-horizontal',
      [4, 6, 0],
      [1, 0, 0],
      0.65,
    );
    closeTo(capEdge[0], Math.SQRT1_2);
    closeTo(capEdge[1], Math.SQRT1_2);
    closeTo(sideEdge[0], Math.SQRT1_2);
    closeTo(sideEdge[1], Math.SQRT1_2);
  });

  it('disables the effect at zero width', () => {
    assert.deepEqual(
      proceduralShowcaseNormal('specular-cube', [4.5, 4.5, 0], [1, 0, 0], 0),
      [1, 0, 0],
    );
  });

  it('generates a smooth white edge mask without marking face centers or spheres', () => {
    closeTo(
      proceduralShowcaseEdgeMask('specular-cube', [4.5, 4.5, 0], [1, 0, 0], 0.65),
      1,
    );
    closeTo(
      proceduralShowcaseEdgeMask('specular-cube', [4.5, 4.175, 0], [1, 0, 0], 0.65),
      0.5,
    );
    closeTo(
      proceduralShowcaseEdgeMask('specular-cube', [4.5, 0, 0], [1, 0, 0], 0.65),
      0,
    );
    closeTo(
      proceduralShowcaseEdgeMask(
        'specular-cylinder-vertical',
        [4, 6, 0],
        [0, 1, 0],
        0.65,
      ),
      1,
    );
    closeTo(
      proceduralShowcaseEdgeMask('specular-sphere', [6, 0, 0], [1, 0, 0], 2),
      0,
    );
    closeTo(
      proceduralShowcaseEdgeMask(
        SHOWCASE_TEXTURED_OBJECT_ID,
        [0.4, 0.1, -0.05],
        [0.2, 0.95, -0.1],
        2,
      ),
      0,
    );
  });

  it('steers masked normals continuously toward the sun-view half-vector', () => {
    assert.deepEqual(
      steerShowcaseSpecularNormal([1, 0, 0], [0, 1, 0], [0, 1, 0], 0, 1),
      [1, 0, 0],
    );
    const halfway = steerShowcaseSpecularNormal(
      [1, 0, 0],
      [0, 1, 0],
      [0, 1, 0],
      0.5,
      1,
    );
    closeTo(halfway[0], Math.SQRT1_2);
    closeTo(halfway[1], Math.SQRT1_2);
    assert.deepEqual(
      steerShowcaseSpecularNormal([1, 0, 0], [0, 1, 0], [0, 1, 0], 1, 1),
      [0, 1, 0],
    );
    assert.deepEqual(
      steerShowcaseSpecularNormal([1, 0, 0], [0, 1, 0], [0, 1, 0], 1, 0),
      [1, 0, 0],
    );
  });
});
