import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTourScrollState } from '../src/ui/tour/tour-scroll.js';

test('tour scroll resolves continuous camera progress and checkpoint phases', () => {
  assert.deepEqual(resolveTourScrollState(-100, 800, 15), {
    progress: 0,
    fromIndex: 0,
    toIndex: 1,
    segmentProgress: 0,
    cameraProgress: 0,
    activeIndex: 0,
    veilStrength: 0,
  });

  const midpoint = resolveTourScrollState(3.5 * 800, 800, 15);
  assert.equal(midpoint.progress, 3.5);
  assert.equal(midpoint.fromIndex, 3);
  assert.equal(midpoint.toIndex, 4);
  assert.equal(midpoint.activeIndex, 4);
  assert.equal(midpoint.cameraProgress, 0.5);
  assert.equal(midpoint.veilStrength, 1);

  const final = resolveTourScrollState(99_000, 800, 15);
  assert.equal(final.progress, 14);
  assert.equal(final.fromIndex, 14);
  assert.equal(final.toIndex, 14);
  assert.equal(final.activeIndex, 14);
  assert.equal(final.veilStrength, 0);
});

test('reduced motion jumps the camera and removes the transition veil', () => {
  const before = resolveTourScrollState(2.49 * 1000, 1000, 15, true);
  const after = resolveTourScrollState(2.51 * 1000, 1000, 15, true);
  assert.equal(before.cameraProgress, 0);
  assert.equal(before.activeIndex, 2);
  assert.equal(after.cameraProgress, 1);
  assert.equal(after.activeIndex, 3);
  assert.equal(after.veilStrength, 0);
});
