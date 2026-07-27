import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  AUDIO_REQUESTED_LATENCY_SECONDS,
  createDefaultMeadowSoundConfig,
  MEADOW_SOUND_CATALOG,
  MEADOW_SOUND_CATEGORY_IDS,
  MEADOW_NORMALIZATION_PEAK_DB,
  MEADOW_NORMALIZATION_TARGET_DB,
  meadowSoundLevel,
  meadowNormalizationGain,
  migrateMeadowSoundConfig,
  randomizedEventDelaySeconds,
  windSoundMix,
} from '../src/generator/meadow-soundscape.js';
import { validateSoundConfig } from '../src/ui/sound-persist.js';

describe('meadow soundscape', () => {
  it('normalizes meadow recordings by gated loudness with a safe peak ceiling', () => {
    assert.equal(MEADOW_NORMALIZATION_TARGET_DB, -18);
    assert.equal(MEADOW_NORMALIZATION_PEAK_DB, -1);
    const sampleRate = 1_000;
    const tone = (amplitude: number, length = 1_000) =>
      Float32Array.from({ length }, (_, index) => Math.sin(index * Math.PI / 5) * amplitude);
    const quietGain = meadowNormalizationGain([tone(0.04)], sampleRate);
    const loudGain = meadowNormalizationGain([tone(0.8)], sampleRate);
    assert.ok(quietGain > 3, 'quiet ambience should be raised to the shared baseline');
    assert.ok(loudGain < 0.3, 'loud effects should be reduced to the shared baseline');

    const sparse = new Float32Array(4_000);
    sparse.set(tone(0.4), 1_500);
    const sparseGain = meadowNormalizationGain([sparse], sampleRate);
    const continuousGain = meadowNormalizationGain([tone(0.4)], sampleRate);
    assert.ok(Math.abs(sparseGain - continuousGain) < 1e-6, 'silence must not inflate one-shot loudness');

    const transient = tone(0.04);
    transient[123] = 1;
    const transientGain = meadowNormalizationGain([transient], sampleRate);
    assert.ok(transientGain <= 10 ** (MEADOW_NORMALIZATION_PEAK_DB / 20) + 1e-6);
    assert.equal(meadowNormalizationGain([new Float32Array(100)], sampleRate), 1);
  });

  it('uses an interactive but resilient audio latency hint', () => {
    assert.equal(AUDIO_REQUESTED_LATENCY_SECONDS, 0.15);
  });

  it('starts with a timeless, restrained category and per-sound mix', () => {
    assert.deepEqual(createDefaultMeadowSoundConfig(), {
      version: 2,
      enabled: true,
      masterVolume: 0.65,
      categories: {
        atmosphere: {
          volume: 0.7,
          sounds: { meadow1: { volume: 0.6 }, meadow2: { volume: 0.19 }, wind: { volume: 1 } },
        },
        wildlife: {
          volume: 0.24,
          sounds: {
            birds: { volume: 0.55 },
            crow: { volume: 0.38 },
            mourningDove: { volume: 0.42, averageIntervalMinutes: 1.5 },
            owl: { volume: 0, averageIntervalMinutes: 2.75 },
            dog: { volume: 0.26, averageIntervalMinutes: 5 },
          },
        },
        insects: { volume: 0.12, sounds: { cicadas: { volume: 0 }, crickets: { volume: 0 } } },
        miscellaneous: { volume: 0.22, sounds: { jet: { volume: 0.34, averageIntervalMinutes: 6 } } },
      },
    });
  });

  it('accepts only complete current sound configurations for presets and storage', () => {
    const config = createDefaultMeadowSoundConfig();
    const validated = validateSoundConfig(config);
    assert.deepEqual(validated, config);
    assert.notEqual(validated, config);
    assert.equal(validateSoundConfig({ ...config, version: 1 }), null);
    const incomplete = structuredClone(config) as unknown as { categories: { wildlife: { sounds: Record<string, unknown> } } };
    delete incomplete.categories.wildlife.sounds.owl;
    assert.equal(validateSoundConfig(incomplete), null);
  });

  it('uses category and sound gains as independent levels', () => {
    const config = createDefaultMeadowSoundConfig();
    assert.equal(config.categories.atmosphere.volume * meadowSoundLevel(config, 'meadow1').volume, 0.42);
    assert.equal(config.categories.wildlife.volume * meadowSoundLevel(config, 'birds').volume, 0.132);
    assert.equal(meadowSoundLevel(config, 'cicadas').volume, 0);
    assert.equal(meadowSoundLevel(config, 'jet').averageIntervalMinutes, 6);
  });

  it('uses one registry for every built-in sound and its attribution', () => {
    assert.deepEqual(MEADOW_SOUND_CATEGORY_IDS, ['atmosphere', 'wildlife', 'insects', 'miscellaneous']);
    assert.equal(new Set(MEADOW_SOUND_CATALOG.map((sound) => sound.id)).size, MEADOW_SOUND_CATALOG.length);
    assert.deepEqual(MEADOW_SOUND_CATALOG.filter((sound) => sound.mode === 'loop').map((sound) => sound.id),
      ['meadow1', 'meadow2', 'wind', 'birds', 'crow', 'cicadas', 'crickets']);
    assert.deepEqual(MEADOW_SOUND_CATALOG.filter((sound) => sound.mode === 'one-shot').map((sound) => sound.id),
      ['mourningDove', 'owl', 'dog', 'jet']);
    for (const sound of MEADOW_SOUND_CATALOG)
      for (const asset of sound.assets) assert.ok(fs.statSync(`public${asset}`).size > 10_000, `${sound.id} asset is missing`);
    const cicadas = MEADOW_SOUND_CATALOG.find((sound) => sound.id === 'cicadas')!;
    assert.equal(cicadas.credit?.authorLabel, 'freesound_community');
    assert.equal(cicadas.credit?.sourceLabel, 'Pixabay');
    const crow = MEADOW_SOUND_CATALOG.find((sound) => sound.id === 'crow')!;
    assert.deepEqual(crow.assets, ['/audio/meadow/crow.mp3']);
    assert.equal(crow.mode, 'loop');
    assert.equal(crow.credit?.authorLabel, 'Spin Opel');
    assert.equal(crow.credit?.sourceLabel, 'Pixabay');
  });

  it('migrates legacy clock-based settings into an equivalent static mix', () => {
    const migrated = migrateMeadowSoundConfig({
      version: 1, enabled: true, timeOfDayHours: 12, masterVolume: 0.65,
      ambienceVolume: 0.42, windVolume: 0.7, insectsVolume: 0.12,
      wildlifeVolume: 0.24, rareEventsVolume: 0.22,
    });
    assert.equal(migrated.version, 2);
    assert.equal(migrated.categories.atmosphere.volume, 1);
    assert.equal(meadowSoundLevel(migrated, 'meadow1').volume, 0.42);
    assert.equal(meadowSoundLevel(migrated, 'crickets').volume, 0);
    assert.equal(meadowSoundLevel(migrated, 'owl').volume, 0);
    assert.ok(meadowSoundLevel(migrated, 'dog').volume > 0);
  });

  it('randomizes one-shots within half to one-and-a-half times the average interval', () => {
    assert.equal(randomizedEventDelaySeconds(6, 0), 180);
    assert.equal(randomizedEventDelaySeconds(6, 0.5), 360);
    assert.equal(randomizedEventDelaySeconds(6, 1), 540);
    assert.equal(randomizedEventDelaySeconds(0, 0.5), 0);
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
