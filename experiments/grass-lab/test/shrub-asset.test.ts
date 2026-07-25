import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveShrubAssetUrl } from '../src/generator/shrub-asset.js';

describe('shrub asset references', () => {
  it('keeps portable project paths and normalizes project GLB paths', () => {
    assert.equal(resolveShrubAssetUrl('/models/shrubs/oak.glb'), '/models/shrubs/oak.glb');
    assert.equal(resolveShrubAssetUrl('./models/oak.glb'), './models/oak.glb');
    assert.equal(resolveShrubAssetUrl('models/oak.glb'), '/models/oak.glb');
  });

  it('rejects empty and unknown bare asset ids', () => {
    assert.throws(() => resolveShrubAssetUrl(''), /empty/);
    assert.throws(() => resolveShrubAssetUrl('not-registered'), /unknown/);
  });
});
