import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { defaultShrubPlacementParams } from '../src/generator/config.js';
import {
  classifyShrubLod,
  projectedSphereDiameterPixels,
  SHRUB_LOD_CARD_RATIO,
  SHRUB_LOD_LEAF_RATIO,
} from '../src/generator/shrub-lod.js';

describe('shrub projected-size LOD', () => {
  it('uses the automatic 24/8/2 pixel bands', () => {
    const settings = defaultShrubPlacementParams();
    assert.equal(classifyShrubLod(24, settings), 'near');
    assert.equal(classifyShrubLod(12, settings), 'mid');
    assert.equal(classifyShrubLod(4, settings), 'far');
    assert.equal(classifyShrubLod(1.9, settings), 'culled');
  });

  it('supports custom thresholds and quality bias', () => {
    const settings = {
      ...defaultShrubPlacementParams(),
      lodMode: 'custom' as const,
      fullDetailPixels: 40,
      reducedDetailPixels: 20,
      cullBelowPixels: 5,
      lodBias: 2,
    };
    assert.equal(classifyShrubLod(21, settings), 'near');
    assert.equal(classifyShrubLod(11, settings), 'mid');
    assert.equal(classifyShrubLod(3, settings), 'far');
  });

  it('uses hysteresis in both directions', () => {
    const settings = defaultShrubPlacementParams();
    assert.equal(classifyShrubLod(22, settings, 'near'), 'near');
    assert.equal(classifyShrubLod(18, settings, 'near'), 'mid');
    assert.equal(classifyShrubLod(26, settings, 'mid'), 'mid');
    assert.equal(classifyShrubLod(29, settings, 'mid'), 'near');
  });

  it('keeps full mode at full detail', () => {
    const settings = { ...defaultShrubPlacementParams(), lodMode: 'full' as const };
    assert.equal(classifyShrubLod(0, settings), 'near');
  });

  it('projects a sphere consistently and uses nested density ratios', () => {
    const pixels = projectedSphereDiameterPixels(1, 10, Math.PI / 2, 1000);
    assert.ok(Math.abs(pixels - 100) < 1e-9);
    assert.deepEqual(
      [SHRUB_LOD_CARD_RATIO.near, SHRUB_LOD_CARD_RATIO.mid, SHRUB_LOD_CARD_RATIO.far],
      [1, 0.5, 0],
    );
    assert.deepEqual(
      [SHRUB_LOD_LEAF_RATIO.near, SHRUB_LOD_LEAF_RATIO.mid, SHRUB_LOD_LEAF_RATIO.far],
      [1, 0.25, 0],
    );
  });
});
