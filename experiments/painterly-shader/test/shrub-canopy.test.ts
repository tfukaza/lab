import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BranchCrowdIndex,
  collectSkeletonBalls,
  detectShrubPatches,
  growBranchSkeleton,
  mergeTipsIntoClumps,
  plantPatchSeeds,
  type BranchSkeleton,
  type BranchTip,
} from '../src/generator/shrub-canopy.js';

const FIELD_SIZE = 40;
/** A single smooth radial blob centered at (5, -3), radius 12. */
function blobField(x: number, z: number): number {
  const distance = Math.hypot(x - 5, z + 3);
  return Math.max(0, 1 - distance / 12);
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

describe('shrub patch detection', () => {
  it('finds one patch for a single blob with a sensible mid and extent', () => {
    const { patches } = detectShrubPatches(blobField, FIELD_SIZE);
    assert.equal(patches.length, 1);
    const patch = patches[0]!;
    assert.ok(Math.abs(patch.mid[0] - 5) < 1.5);
    assert.ok(Math.abs(patch.mid[2] + 3) < 1.5);
    assert.ok(patch.extent > 8 && patch.extent < 18);
    assert.ok(patch.peakValue > 0.9);
  });

  it('separates disjoint blobs into distinct patches', () => {
    const twoBlobs = (x: number, z: number) =>
      Math.max(
        Math.max(0, 1 - Math.hypot(x + 12, z + 12) / 5),
        Math.max(0, 1 - Math.hypot(x - 12, z - 12) / 5),
      );
    const { patches } = detectShrubPatches(twoBlobs, FIELD_SIZE);
    assert.equal(patches.length, 2);
  });
});

describe('shrub growth seeds', () => {
  it('plants spaced seeds inside the patch, more for bigger patches', () => {
    const { patches, grid } = detectShrubPatches(blobField, FIELD_SIZE);
    const sparse = plantPatchSeeds(patches[0]!, grid, { spacing: 8 });
    const dense = plantPatchSeeds(patches[0]!, grid, { spacing: 3 });
    assert.ok(sparse.length >= 1);
    assert.ok(dense.length > sparse.length);
    for (let a = 0; a < dense.length; a++) {
      assert.ok(blobField(dense[a]!.position[0], dense[a]!.position[1]) > 0);
      for (let b = a + 1; b < dense.length; b++) {
        const distance = Math.hypot(
          dense[a]!.position[0] - dense[b]!.position[0],
          dense[a]!.position[1] - dense[b]!.position[1],
        );
        assert.ok(distance >= 3 - 1e-9);
      }
    }
  });
});

describe('branch growth', () => {
  const OPTIONS = {
    iterations: 4,
    spread: 0.5,
    lift: 0.35,
    stepLength: 1,
    heightCap: 4.8,
  };

  it('grows a capped, outward-spreading skeleton deterministically', () => {
    const grow = () =>
      growBranchSkeleton([0, 0], { ...OPTIONS, rng: seededRandom(1337) });
    const skeleton = grow();
    assert.ok(skeleton.tips.length >= 1);
    assert.ok(skeleton.segments.length >= 1);
    for (const tip of skeleton.tips) {
      // The canopy cap: no tip settles above the resolved heightCap (small slack
      // for the pre-cap stop position).
      assert.ok(tip.position[1] <= OPTIONS.heightCap + 1e-6);
      assert.ok(tip.position[1] >= 0);
    }
    // Deterministic per rng seed.
    assert.deepEqual(grow(), skeleton);
    // Tips spread outward from the seed as iterations rise.
    const shortRun = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      iterations: 1,
      rng: seededRandom(1337),
    });
    const mean = (tips: BranchTip[]) =>
      tips.reduce((sum, tip) => sum + Math.hypot(tip.position[0], tip.position[2]), 0) /
      tips.length;
    assert.ok(mean(skeleton.tips) > mean(shortRun.tips));
  });

  it('uses the resolved height cap directly and leaves no root clump at zero', () => {
    const zero = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      heightCap: 0,
      rng: seededRandom(1337),
    });
    assert.deepEqual(zero, { segments: [], tips: [] });

    const short = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      heightCap: 0.6,
      rng: seededRandom(1337),
    });
    const tall = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      heightCap: 6,
      rng: seededRandom(1337),
    });
    const maximumY = (skeleton: BranchSkeleton) =>
      Math.max(0, ...skeleton.tips.map((tip) => tip.position[1]));
    assert.ok(maximumY(short) <= 0.6 + 1e-6);
    assert.ok(maximumY(tall) > maximumY(short));
  });
});

describe('branch settle', () => {
  const OPTIONS = {
    iterations: 4,
    spread: 0.5,
    lift: 0.35,
    stepLength: 1,
    heightCap: 4.8,
  };

  it('leaves growth byte-identical at settle 0', () => {
    const legacy = growBranchSkeleton([0, 0], { ...OPTIONS, rng: seededRandom(1337) });
    const explicit = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      settle: 0,
      rng: seededRandom(1337),
    });
    assert.deepEqual(explicit, legacy);
  });

  it('keeps every joint inside the height budget with settle on', () => {
    const budget = OPTIONS.heightCap;
    const skeleton = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      settle: 1,
      rng: seededRandom(1337),
    });
    for (const segment of skeleton.segments) {
      assert.ok(segment.to[1] >= 0 && segment.to[1] <= budget + 1e-6);
    }
    for (const tip of skeleton.tips) {
      assert.ok(tip.position[1] >= 0 && tip.position[1] <= budget + 1e-6);
    }
  });

  it('spreads farther horizontally under a tight height cap', () => {
    const tight = { ...OPTIONS, heightCap: 1.2 };
    const mean = (tips: BranchTip[]) =>
      tips.reduce((sum, tip) => sum + Math.hypot(tip.position[0], tip.position[2]), 0) /
      tips.length;
    const legacy = growBranchSkeleton([0, 0], { ...tight, rng: seededRandom(1337) });
    const settled = growBranchSkeleton([0, 0], {
      ...tight,
      settle: 1,
      rng: seededRandom(1337),
    });
    // Deflected tips keep growing sideways where legacy ones stopped.
    assert.ok(settled.segments.length > legacy.segments.length);
    assert.ok(mean(settled.tips) > mean(legacy.tips));
  });

  it('is deterministic with settle on', () => {
    const grow = () =>
      growBranchSkeleton([0, 0], { ...OPTIONS, settle: 0.7, rng: seededRandom(7) });
    assert.deepEqual(grow(), grow());
  });
});

describe('skeleton metaballs', () => {
  it('anchors every source to the ground and dedups coincident joints', () => {
    const skeleton = growBranchSkeleton([3, -2], {
      iterations: 4,
      spread: 0.5,
      lift: 0.35,
      stepLength: 1,
      heightCap: 4.8,
      settle: 0.7,
      rng: seededRandom(1337),
    });
    const balls = collectSkeletonBalls(
      [{ seedPoint: [3, -2], segments: skeleton.segments }],
      3,
      -2,
      1.2,
    );
    // Seed ball at the localized origin, on the ground, full radius.
    assert.deepEqual(balls[0]!.center, [0, 0, 0]);
    assert.equal(balls[0]!.radius, 1.2);
    assert.ok(balls.length > 2, 'skeleton joints become balls');
    assert.ok(balls.length <= skeleton.segments.length + 1, 'dedup never adds');
    for (const ball of balls) {
      assert.ok(ball.radius >= 0.6 - 1e-9 && ball.radius <= 1.2 + 1e-9);
      assert.ok(ball.center[1] >= 0);
    }
    // Duplicate sources collapse onto the same grid cells.
    const doubled = collectSkeletonBalls(
      [
        { seedPoint: [3, -2], segments: skeleton.segments },
        { seedPoint: [3, -2], segments: skeleton.segments },
      ],
      3,
      -2,
      1.2,
    );
    assert.equal(doubled.length, balls.length);
    // Deterministic.
    assert.deepEqual(
      collectSkeletonBalls([{ seedPoint: [3, -2], segments: skeleton.segments }], 3, -2, 1.2),
      balls,
    );
  });
});

describe('branch crowding', () => {
  const OPTIONS = {
    iterations: 4,
    spread: 0.5,
    lift: 0.35,
    stepLength: 1,
    heightCap: 6,
  };

  it('leaves growth byte-identical when crowding is omitted', () => {
    const legacy = growBranchSkeleton([0, 0], { ...OPTIONS, rng: seededRandom(1337) });
    const explicit = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      crowding: undefined,
      rng: seededRandom(1337),
    });
    assert.deepEqual(explicit, legacy);
  });

  it('lets a lone seed grow even when the radius exceeds the step length', () => {
    // A tip's own parent point never counts as a competitor — without the
    // exclusion the very first extension would be crowded by the seed.
    const crowding = new BranchCrowdIndex(1.5);
    const skeleton = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      crowding,
      rng: seededRandom(1337),
    });
    assert.ok(skeleton.segments.length >= 1);
  });

  it('stops a second seed from growing into space the first one claimed', () => {
    const crowding = new BranchCrowdIndex(0.8);
    const first = growBranchSkeleton([0, 0], {
      ...OPTIONS,
      crowding,
      rng: seededRandom(1337),
    });
    const uncontested = growBranchSkeleton([0.4, 0], {
      ...OPTIONS,
      rng: seededRandom(99),
    });
    const contested = growBranchSkeleton([0.4, 0], {
      ...OPTIONS,
      crowding,
      rng: seededRandom(99),
    });
    assert.ok(first.segments.length >= 1);
    // Competition prunes growth: fewer segments than the free-space run.
    assert.ok(contested.segments.length < uncontested.segments.length);
    // Every accepted extension of the second seed keeps its distance from
    // the first seed's accepted points (its own chain is the exception).
    const firstPoints = first.segments.map((segment) => segment.to);
    for (const segment of contested.segments) {
      for (const point of firstPoints) {
        const distance = Math.hypot(
          segment.to[0] - point[0],
          segment.to[1] - point[1],
          segment.to[2] - point[2],
        );
        assert.ok(distance >= 0.8 - 1e-9);
      }
    }
  });

  it('is deterministic with crowding on', () => {
    const grow = () => {
      const crowding = new BranchCrowdIndex(0.8);
      growBranchSkeleton([0, 0], { ...OPTIONS, crowding, rng: seededRandom(1) });
      return growBranchSkeleton([2, 0], { ...OPTIONS, crowding, rng: seededRandom(2) });
    };
    assert.deepEqual(grow(), grow());
  });
});

describe('tip merging into clumps', () => {
  const MERGE = {
    mergeRadius: 1.2,
    baseRadius: 1.2,
    clusterLobes: 4,
    canopyHeight: 6,
  };
  const tip = (x: number, y: number, z: number, dir: [number, number, number]): BranchTip => ({
    position: [x, y, z],
    direction: dir,
    generation: 2,
  });

  it('keeps every tip separate when fusion is off (mergeRadius 0)', () => {
    const specs = mergeTipsIntoClumps(
      [tip(0, 2, 0, [1, 0.3, 0]), tip(0.2, 2.1, 0, [1, 0.2, 0]), tip(8, 2, 0, [0, 1, 0])],
      { ...MERGE, mergeRadius: 0, ovalTendency: 0.7, rng: seededRandom(7) },
    );
    assert.equal(specs.length, 3);
  });

  it('fuses nearby tips and keeps distant ones separate', () => {
    const specs = mergeTipsIntoClumps(
      [
        tip(0, 2, 0, [1, 0.3, 0]),
        tip(0.5, 2.2, 0.2, [1, 0.2, 0]),
        tip(8, 2, 0, [0, 1, 0]),
      ],
      { ...MERGE, ovalTendency: 0.7, rng: seededRandom(7) },
    );
    assert.equal(specs.length, 2);
    // The fused clump is bigger than the lone one.
    const sorted = [...specs].sort((a, b) => b.scale - a.scale);
    assert.ok(sorted[0]!.scale > sorted[1]!.scale);
  });

  it('sweeps round blobs to outward-shooting ovals with the tendency knob', () => {
    const tips = Array.from({ length: 12 }, (_, index) =>
      tip(index * 3, 2, 0, [0.9, 0.44, 0]),
    );
    const round = mergeTipsIntoClumps(tips, { ...MERGE, ovalTendency: 0, rng: seededRandom(7) });
    assert.ok(round.every((spec) => spec.shape === 'round' && spec.tilt === 0));
    const oval = mergeTipsIntoClumps(tips, { ...MERGE, ovalTendency: 1, rng: seededRandom(7) });
    const ovals = oval.filter((spec) => spec.shape === 'oval');
    assert.ok(ovals.length > oval.length / 2);
    for (const spec of ovals) {
      // The long axis heads along the growth direction (+X here) and the
      // tilt lifts it by at most the clamp.
      assert.ok(Math.abs(spec.yaw) < 0.3);
      assert.ok(spec.tilt > 0 && spec.tilt <= 0.9 + 1e-9);
    }
  });
});
