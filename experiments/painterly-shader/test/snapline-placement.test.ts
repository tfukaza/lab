import assert from 'node:assert/strict';
import test from 'node:test';
import { PlacementController } from '../../../SnapEngineJS/assets/snapline/core/src/placement';

test('headless placement previews an anchored position and commits once', () => {
  const commits: Array<{ id: string; x: number; y: number }> = [];
  const controller = new PlacementController<{ id: string }>({
    screenToWorld: ({ x, y }) => ({ x: x * 2, y: y * 2 }),
    callbacks: {
      onCommit: ({ payload, position }) => {
        commits.push({ id: payload.id, ...position });
      },
    },
  });

  controller.begin({ id: 'noise' }, { width: 100, height: 40 });
  assert.equal(controller.update({ x: 80, y: 50 }), true);
  assert.deepEqual(controller.snapshot.position, { x: 110, y: 80 });
  assert.equal(controller.commit(), true);
  assert.equal(controller.commit(), false);
  assert.deepEqual(commits, [{ id: 'noise', x: 110, y: 80 }]);
});

test('placement policy rejects a surface and cancellation reports its reason', () => {
  const reasons: string[] = [];
  const controller = new PlacementController<string>({
    screenToWorld: (point) => point,
    callbacks: {
      canPlace: ({ screen }) => screen.x >= 10,
      onCancel: ({ reason }) => reasons.push(reason),
    },
  });

  controller.begin('group', { width: 20, height: 20 }, { anchor: { x: 0, y: 1 } });
  assert.equal(controller.update({ x: 5, y: 30 }), false);
  assert.equal(controller.commit(), false);
  assert.deepEqual(controller.snapshot.position, { x: 5, y: 10 });
  assert.equal(controller.cancel('outside'), true);
  assert.deepEqual(reasons, ['outside']);
});
