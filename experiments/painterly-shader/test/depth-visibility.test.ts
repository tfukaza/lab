import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEPTH_VISIBILITY_GLSL,
  DEPTH_VISIBILITY_WORLD_TOLERANCE,
  encodeCoverageWeightedViewDepth,
  hardwareDepthToViewDepth,
  isViewDepthVisible,
  isViewDepthVisibleAgainstHardwareDepth,
  reconstructCoverageWeightedViewDepth,
  viewDepthToHardwareDepth,
  type DepthCameraRange,
} from '../src/generator/depth-visibility.js';

function closeTo(
  actual: number,
  expected: number,
  relativeEpsilon = 1e-10,
): void {
  const scale = Math.max(1, Math.abs(expected));
  assert.ok(
    Math.abs(actual - expected) <= relativeEpsilon * scale,
    `expected ${actual} to be within ${relativeEpsilon * scale} of ${expected}`,
  );
}

describe('shared depth visibility math', () => {
  const ranges: DepthCameraRange[] = [
    { near: 0.1, far: 1_000, reverseDepth: false },
    { near: 0.1, far: 1_000, reverseDepth: true },
    { near: 0.05, far: 10_000, reverseDepth: false },
    { near: 0.05, far: 10_000, reverseDepth: true },
  ];

  it('maps WebGL hardware endpoints for conventional and reverse depth', () => {
    for (const range of ranges) {
      const nearHardwareDepth = range.reverseDepth ? 1 : 0;
      const farHardwareDepth = range.reverseDepth ? 0 : 1;
      closeTo(
        hardwareDepthToViewDepth(nearHardwareDepth, range),
        range.near,
      );
      closeTo(hardwareDepthToViewDepth(farHardwareDepth, range), range.far);
    }
  });

  it('round-trips view depth across 1k and 10k far planes', () => {
    for (const range of ranges) {
      for (const viewDepth of [
        range.near,
        range.near * 2,
        1,
        17.25,
        range.far / 2,
        range.far,
      ]) {
        const hardwareDepth = viewDepthToHardwareDepth(viewDepth, range);
        closeTo(
          hardwareDepthToViewDepth(hardwareDepth, range),
          viewDepth,
          1e-9,
        );
      }
    }
  });

  it('uses a fixed 5 mm world-space visibility tolerance', () => {
    assert.equal(DEPTH_VISIBILITY_WORLD_TOLERANCE, 0.005);
    assert.equal(isViewDepthVisible(42, 42), true);
    assert.equal(isViewDepthVisible(41, 42), true);
    assert.equal(isViewDepthVisible(42.0049, 42), true);
    assert.equal(isViewDepthVisible(42.0051, 42), false);
    assert.equal(isViewDepthVisible(Number.NaN, 42), false);
  });

  it('produces the same visibility result against normal and reverse hardware depth', () => {
    for (const reverseDepth of [false, true]) {
      const range = { near: 0.1, far: 10_000, reverseDepth };
      const sceneHardwareDepth = viewDepthToHardwareDepth(125, range);
      assert.equal(
        isViewDepthVisibleAgainstHardwareDepth(
          125.0049,
          sceneHardwareDepth,
          range,
        ),
        true,
      );
      assert.equal(
        isViewDepthVisibleAgainstHardwareDepth(
          125.0051,
          sceneHardwareDepth,
          range,
        ),
        false,
      );
      assert.equal(
        isViewDepthVisibleAgainstHardwareDepth(124, sceneHardwareDepth, range),
        true,
      );
    }
  });

  it('reconstructs coverage-weighted depth after a multisample resolve', () => {
    const first = encodeCoverageWeightedViewDepth(10, 0.25);
    const second = encodeCoverageWeightedViewDepth(14, 0.75);
    const resolvedWeightedDepth =
      (first.weightedDepth + second.weightedDepth) / 2;
    const resolvedCoverage = (first.coverage + second.coverage) / 2;

    closeTo(
      reconstructCoverageWeightedViewDepth(
        resolvedWeightedDepth,
        resolvedCoverage,
      ),
      13,
    );

    const partial = encodeCoverageWeightedViewDepth(37, 0.125);
    closeTo(
      reconstructCoverageWeightedViewDepth(
        partial.weightedDepth,
        partial.coverage,
      ),
      37,
    );
  });

  it('uses an explicit empty-depth fallback when coverage is absent', () => {
    assert.equal(
      reconstructCoverageWeightedViewDepth(0, 0),
      Number.POSITIVE_INFINITY,
    );
    assert.equal(reconstructCoverageWeightedViewDepth(0, 0, 10_000), 10_000);
  });

  it('keeps the shader include on the same tolerance and weighted-depth contract', () => {
    assert.match(
      DEPTH_VISIBILITY_GLSL,
      /DEPTH_VISIBILITY_WORLD_TOLERANCE=0\.005/,
    );
    assert.match(
      DEPTH_VISIBILITY_GLSL,
      /viewDepth\*clampedCoverage,clampedCoverage/,
    );
    assert.match(
      DEPTH_VISIBILITY_GLSL,
      /weightedDepth\/coverage/,
    );
    assert.match(
      DEPTH_VISIBILITY_GLSL,
      /reverseDepth>0\.5\?1\.0-sampledDepth:sampledDepth/,
    );
  });
});
