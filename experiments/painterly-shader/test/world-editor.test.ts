import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EDITOR_CUBE_MAX_SIZE,
  EDITOR_CUBE_MIN_SIZE,
  EDITOR_CUBE_POSITION_LIMIT,
  createDefaultWorldEditorState,
  groundEditorCube,
  normalizeWorldEditorState,
} from '../src/generator/world-editor.js';

describe('terrain world editor state', () => {
  it('starts with every optional world object hidden', () => {
    const state = createDefaultWorldEditorState();
    assert.equal(state.version, 2);
    assert.equal(state.cube.visible, false);
    assert.deepEqual(state.cube.position, [30, 4, 18]);
    assert.deepEqual(state.cube.size, [8, 8, 8]);
    assert.equal(state.cube.tool, 'move');
    assert.equal(state.rustedCarVisible, false);
    assert.equal(state.stopSignVisible, false);
    assert.equal(state.interactionSphereVisible, false);
    assert.equal(state.showcaseObjectsVisible, false);
  });

  it('migrates showcase visibility to hidden for previously saved states', () => {
    const oldState = createDefaultWorldEditorState() as Partial<
      ReturnType<typeof createDefaultWorldEditorState>
    >;
    delete oldState.showcaseObjectsVisible;
    const normalized = normalizeWorldEditorState(oldState);
    assert.ok(normalized);
    assert.equal(normalized.showcaseObjectsVisible, false);
  });

  it('rejects stale or malformed local state', () => {
    assert.equal(normalizeWorldEditorState(null), null);
    assert.equal(
      normalizeWorldEditorState({
        ...createDefaultWorldEditorState(),
        version: 1,
      }),
      null,
    );
    assert.equal(
      normalizeWorldEditorState({
        ...createDefaultWorldEditorState(),
        cube: {
          ...createDefaultWorldEditorState().cube,
          position: [0, Number.NaN, 0],
        },
      }),
      null,
    );
  });

  it('clamps positions and converts negative or extreme scale to safe sizes', () => {
    const state = createDefaultWorldEditorState();
    state.cube.position = [
      -EDITOR_CUBE_POSITION_LIMIT * 2,
      12,
      EDITOR_CUBE_POSITION_LIMIT * 2,
    ];
    state.cube.size = [-0.01, 16, EDITOR_CUBE_MAX_SIZE * 2];
    const normalized = normalizeWorldEditorState(state);
    assert.ok(normalized);
    assert.deepEqual(normalized.cube.position, [
      -EDITOR_CUBE_POSITION_LIMIT,
      12,
      EDITOR_CUBE_POSITION_LIMIT,
    ]);
    assert.deepEqual(normalized.cube.size, [
      EDITOR_CUBE_MIN_SIZE,
      16,
      EDITOR_CUBE_MAX_SIZE,
    ]);
  });

  it('places the cube base on the sampled visual terrain without changing X/Z', () => {
    const state = createDefaultWorldEditorState();
    state.cube.position = [17, 100, -22];
    state.cube.size = [5, 10, 3];
    const grounded = groundEditorCube(state, 6.5);
    assert.deepEqual(grounded.cube.position, [17, 11.5, -22]);
    assert.notEqual(grounded, state);
    assert.deepEqual(state.cube.position, [17, 100, -22]);
  });
});
