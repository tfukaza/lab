import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_SHRUB_SCALE_BUCKETS,
  SHRUB_SCALE_BUCKET_RATIO,
  shrubScaleAreaError,
  shrubScaleBucketIndex,
  shrubScaleBucketRepresentative,
} from '../src/generator/shrub-scale-buckets.js';

describe('shrub scale buckets', () => {
  it('are stable logarithmic buckets with representative one at unit scale', () => {
    assert.equal(MAX_SHRUB_SCALE_BUCKETS, 6);
    assert.equal(shrubScaleBucketIndex(1), 0);
    assert.equal(shrubScaleBucketRepresentative(0), 1);
    assert.equal(
      shrubScaleBucketRepresentative(1),
      SHRUB_SCALE_BUCKET_RATIO,
    );
  });

  it('keep nearest-bucket surface density within roughly ten percent', () => {
    for (let step = 0; step <= 500; step++) {
      const scale = 0.2 * (4 / 0.2) ** (step / 500);
      const representative = shrubScaleBucketRepresentative(
        shrubScaleBucketIndex(scale),
      );
      assert.ok(
        shrubScaleAreaError(scale, representative) <= 0.101,
        `${scale} mapped to ${representative}`,
      );
    }
  });
});
