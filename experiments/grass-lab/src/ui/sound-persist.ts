import {
  MEADOW_SOUND_CATALOG,
  MEADOW_SOUND_CATEGORY_IDS,
  type MeadowSoundConfigV2,
} from '../generator/meadow-soundscape.js';

export function validateSoundConfig(candidate: unknown): MeadowSoundConfigV2 | null {
  if (typeof candidate !== 'object' || candidate === null) return null;
  const config = candidate as Partial<MeadowSoundConfigV2>;
  if (config.version !== 2 || typeof config.enabled !== 'boolean' || typeof config.masterVolume !== 'number') return null;
  if (typeof config.categories !== 'object' || config.categories === null) return null;
  for (const categoryId of MEADOW_SOUND_CATEGORY_IDS) {
    const category = config.categories[categoryId];
    if (!category || typeof category.volume !== 'number' || typeof category.sounds !== 'object' || category.sounds === null)
      return null;
  }
  for (const sound of MEADOW_SOUND_CATALOG) {
    const level = config.categories[sound.category].sounds[sound.id];
    if (!level || typeof level.volume !== 'number') return null;
    if (sound.mode === 'one-shot' && typeof level.averageIntervalMinutes !== 'number') return null;
  }
  return structuredClone(config as MeadowSoundConfigV2);
}
