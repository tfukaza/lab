import assert from 'node:assert/strict';
import test from 'node:test';
import { nextViewMode } from '../src/ui/view-mode.js';

test('view mode cycles through both splits and preview-only', () => {
  assert.equal(nextViewMode('vertical'), 'horizontal');
  assert.equal(nextViewMode('horizontal'), 'preview');
  assert.equal(nextViewMode('preview'), 'vertical');
});
