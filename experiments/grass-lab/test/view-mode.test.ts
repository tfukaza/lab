import assert from 'node:assert/strict';
import test from 'node:test';
import { initialViewMode, nextViewMode } from '../src/ui/view-mode.js';

test('view mode cycles through both splits and preview-only', () => {
  assert.equal(nextViewMode('vertical'), 'horizontal');
  assert.equal(nextViewMode('horizontal'), 'preview');
  assert.equal(nextViewMode('preview'), 'vertical');
});

test('initial view mode defaults to preview and honors the view search param', () => {
  assert.equal(initialViewMode(''), 'preview');
  assert.equal(initialViewMode('?view=vertical'), 'vertical');
  assert.equal(initialViewMode('?view=horizontal'), 'horizontal');
  assert.equal(initialViewMode('?view=preview'), 'preview');
  assert.equal(initialViewMode('?view=bogus'), 'preview');
  assert.equal(initialViewMode('?intro=off&view=vertical'), 'vertical');
});
