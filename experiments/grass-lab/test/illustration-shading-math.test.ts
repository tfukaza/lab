import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  contourPlacementWeight,
  ilFbm,
  illustrationBandSignedValue,
  illustrationBandThreshold,
  illustrationCrestWeight,
  ilValueNoise,
} from '../src/generator/illustration-shading-math.js';
import {
  generateFieldTextureData,
  generateShadeRampTextureData,
} from '../src/generator/ground-color.js';

const FLAT = () => 0;
const SUN_UP = { x: 0, y: 1, z: 0 };
const NO_JAG = { jagScale: 3, jagStrength: 0 };

describe('illustration shading CPU twins', () => {
  it('mirrors the GLSL noise deterministically inside [0, 1]', () => {
    for (const [x, z] of [[0.3, -1.7], [12.9, 4.2], [-6.05, 0.01]] as const) {
      const value = ilValueNoise(x, z);
      assert.equal(value, ilValueNoise(x, z));
      assert.ok(value >= 0 && value <= 1);
      const fbm = ilFbm(x, z);
      assert.equal(fbm, ilFbm(x, z));
      assert.ok(fbm >= 0 && fbm <= 1);
    }
  });

  it('places the terminator threshold relative to the flat-ground sun response', () => {
    assert.ok(Math.abs(illustrationBandThreshold({ sunElevation: 90 }, -0.18) - 0.82) < 1e-12);
    // The floor keeps a usable band under grazing suns.
    assert.equal(illustrationBandThreshold({ sunElevation: 5 }, -0.5), 0.15);
  });

  it('signs the band value by lit side and tilts it with slope', () => {
    // Flat ground under a vertical sun: fully lit relative to any threshold < 1.
    assert.ok(
      Math.abs(illustrationBandSignedValue(0, 0, FLAT, SUN_UP, 0.6, NO_JAG) - 0.4) < 1e-12,
    );
    // A slope tilts the normal away from the vertical sun and lowers the value.
    const ramp = (x: number) => x * 0.5;
    const sloped = illustrationBandSignedValue(0, 0, ramp, SUN_UP, 0.6, NO_JAG);
    assert.ok(sloped < 0.4);
    assert.equal(sloped, illustrationBandSignedValue(0, 0, ramp, SUN_UP, 0.6, NO_JAG));
  });

  it('weights crests positively and valleys not at all', () => {
    const dome = (x: number, z: number) => Math.max(0, 1 - (x * x + z * z) / 16) * 2;
    assert.ok(illustrationCrestWeight(0, 0, dome, 0.6) > 0.1);
    assert.equal(illustrationCrestWeight(12, 12, dome, 0.6), 0);
    const bowl = (x: number, z: number) => Math.min(1, (x * x + z * z) / 16) * 2;
    assert.equal(illustrationCrestWeight(0, 0, bowl, 0.6), 0);
  });

  it('keeps blades near the terminator on both sides and culls the rest at full focus', () => {
    const settings = {
      contourFocus: 1,
      contourWidth: 0.12,
      crestStrength: 0,
      jagScale: 3,
      jagStrength: 0,
    };
    // Flat ground, vertical sun: signed value = 1 - threshold everywhere.
    const onContour = contourPlacementWeight(0, 0, FLAT, SUN_UP, 1, settings);
    const litSide = contourPlacementWeight(0, 0, FLAT, SUN_UP, 0.95, settings);
    const shadeSide = contourPlacementWeight(0, 0, FLAT, SUN_UP, 1.05, settings);
    const farField = contourPlacementWeight(0, 0, FLAT, SUN_UP, 0.5, settings);
    assert.equal(onContour, 1);
    assert.ok(litSide > 0.3 && litSide < 1);
    assert.ok(shadeSide > 0.3 && shadeSide < 1);
    assert.equal(farField, 0);
    // Zero focus disables the concentration entirely.
    assert.equal(
      contourPlacementWeight(0, 0, FLAT, SUN_UP, 0.5, { ...settings, contourFocus: 0 }),
      1,
    );
  });

  it('bakes the shade ramp LUT with the legacy two-stop fallback', () => {
    const lut = generateShadeRampTextureData(8, null, '#67ac62');
    // t=0 texel is the shade color (round-tripped through linear + gamma).
    assert.ok(Math.abs(lut[0]! - 0x67) <= 1);
    assert.ok(Math.abs(lut[1]! - 0xac) <= 1);
    assert.ok(Math.abs(lut[2]! - 0x62) <= 1);
    // t=1 texel is pure white: the lit paint passes through unchanged.
    assert.deepEqual([lut[28], lut[29], lut[30], lut[31]], [255, 255, 255, 255]);
    const authored = generateShadeRampTextureData(
      8,
      [
        { t: 0, color: '#000000' },
        { t: 1, color: '#ffffff' },
      ],
      '#67ac62',
    );
    assert.equal(authored[0], 0);
    assert.equal(authored[28], 255);
  });

  it('bakes scalar fields as grayscale data with 0.5 as neutral', () => {
    const neutral = generateFieldTextureData(4, 16, { kind: 'constant', value: 0.5 });
    for (let texel = 0; texel < neutral.length; texel += 4) {
      assert.equal(neutral[texel], 128);
      assert.equal(neutral[texel + 1], 128);
      assert.equal(neutral[texel + 2], 128);
      assert.equal(neutral[texel + 3], 255);
    }
  });
});
