import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createDefaultMeadowSoundConfig,
  isEventEligible,
  normalizeHour,
  timeOfDayMix,
  windSoundMix,
} from '../src/generator/meadow-soundscape.js';

describe('meadow soundscape', () => {
  it('starts enabled at noon with a restrained layered mix', () => {
    assert.deepEqual(createDefaultMeadowSoundConfig(), {
      version: 1,
      enabled: true,
      timeOfDayHours: 12,
      masterVolume: 0.65,
      ambienceVolume: 0.42,
      windVolume: 0.7,
      grassVolume: 0.42,
      leavesVolume: 0.36,
      insectsVolume: 0.12,
      wildlifeVolume: 0.24,
      rareEventsVolume: 0.22,
    });
  });

  it('wraps the clock and crossfades between day and night beds', () => {
    assert.equal(normalizeHour(-1), 23);
    assert.equal(normalizeHour(25), 1);
    assert.deepEqual(timeOfDayMix(2), { day: 0, night: 1 });
    assert.deepEqual(timeOfDayMix(12), { day: 1, night: 0 });
    const dawn = timeOfDayMix(6);
    const dusk = timeOfDayMix(19.75);
    assert.equal(dawn.day + dawn.night, 1);
    assert.equal(dusk.day + dusk.night, 1);
    assert.ok(dawn.day > 0 && dawn.day < 1);
    assert.ok(dusk.night > 0 && dusk.night < 1);
  });

  it('gates wildlife and rare events to appropriate hours', () => {
    assert.equal(isEventEligible('songbird', 12), true);
    assert.equal(isEventEligible('songbird', 23), false);
    assert.equal(isEventEligible('crow', 6), true);
    assert.equal(isEventEligible('mourningDove', 9), false);
    assert.equal(isEventEligible('owl', 23), true);
    assert.equal(isEventEligible('owl', 12), false);
    assert.equal(isEventEligible('dog', 18), true);
    assert.equal(isEventEligible('jet', 21), false);
  });

  it('links wind, grass, and leaves to the visible terrain configuration', () => {
    const defaults = windSoundMix({
      windTiltDegrees: 18,
      windSpeed: 11,
      bladeCover: true,
      leafCover: true,
      leafWindInfluence: 0.55,
    });
    assert.deepEqual(defaults, { active: true, air: 1, grass: 1, leaves: 1 });
    assert.deepEqual(
      windSoundMix({
        windTiltDegrees: 0,
        windSpeed: 11,
        bladeCover: true,
        leafCover: true,
        leafWindInfluence: 0.55,
      }),
      { active: false, air: 0, grass: 0, leaves: 0 },
    );
    assert.deepEqual(
      windSoundMix({
        windTiltDegrees: 18,
        windSpeed: 11,
        bladeCover: false,
        leafCover: false,
        leafWindInfluence: 0.55,
      }),
      { active: true, air: 1, grass: 0, leaves: 0 },
    );
  });
});
