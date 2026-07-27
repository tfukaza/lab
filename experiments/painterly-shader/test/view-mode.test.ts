import assert from 'node:assert/strict';
import test from 'node:test';
import {
  initialAppMode,
  initialViewMode,
  nextViewMode,
} from '../src/ui/view-mode.js';

test('view mode cycles through both splits and preview-only', () => {
  assert.equal(nextViewMode('vertical'), 'horizontal');
  assert.equal(nextViewMode('horizontal'), 'preview');
  assert.equal(nextViewMode('preview'), 'vertical');
});

test('app mode is public unless the exact dev flag is true', () => {
  assert.equal(initialAppMode(''), 'public');
  assert.equal(initialAppMode('?dev=false'), 'public');
  assert.equal(initialAppMode('?dev=1'), 'public');
  assert.equal(initialAppMode('?dev=true'), 'dev');
});

test('view mode defaults by app mode and honors explicit overrides', () => {
  assert.equal(initialViewMode(''), 'preview');
  assert.equal(initialViewMode('?view=vertical'), 'preview');
  assert.equal(initialViewMode('?dev=true'), 'vertical');
  assert.equal(initialViewMode('?dev=true&view=vertical'), 'vertical');
  assert.equal(initialViewMode('?dev=true&view=horizontal'), 'horizontal');
  assert.equal(initialViewMode('?dev=true&view=preview'), 'preview');
  assert.equal(initialViewMode('?dev=true&view=bogus'), 'vertical');
});
