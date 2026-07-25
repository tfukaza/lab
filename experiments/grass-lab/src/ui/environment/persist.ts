import { validateSoundConfig } from '../sound-persist.js';
import {
  ENVIRONMENT_CONFIG_VERSION,
  type MeadowEnvironmentConfig,
} from './types.js';

const STORAGE_KEY = 'terrain-lab:environment:v3';

const LIGHTING_NUMBER_KEYS = [
  'ambient',
  'skylight',
  'sun',
  'sunAzimuth',
  'sunElevation',
  'terrainShadowBias',
  'terrainShadowSoftness',
  'terrainShadowDistance',
] as const;

const POST_PROCESSING_NUMBER_KEYS = [
  'brightness',
  'contrast',
  'hueDegrees',
  'saturation',
  'warmth',
  'focusOffset',
  'fStop',
  'bloomWeight',
  'bloomThreshold',
] as const;

export function validateEnvironmentConfig(candidate: unknown): MeadowEnvironmentConfig | null {
  if (typeof candidate !== 'object' || candidate === null) return null;
  const config = candidate as Partial<MeadowEnvironmentConfig>;
  if (config.version !== ENVIRONMENT_CONFIG_VERSION) return null;
  if (!config.lighting || !config.postProcessing || !config.wind || !config.interaction) return null;
  if (
    LIGHTING_NUMBER_KEYS.some(
      (key) =>
        typeof config.lighting?.[key] !== 'number' ||
        !Number.isFinite(config.lighting[key]),
    ) ||
    typeof config.lighting.ambientColor !== 'string' ||
    typeof config.lighting.sunColor !== 'string'
  ) {
    return null;
  }
  if (
    POST_PROCESSING_NUMBER_KEYS.some(
      (key) =>
        typeof config.postProcessing?.[key] !== 'number' ||
        !Number.isFinite(config.postProcessing[key]),
    ) ||
    typeof config.postProcessing.depthOfFieldEnabled !== 'boolean' ||
    typeof config.postProcessing.bloomEnabled !== 'boolean' ||
    !['low', 'medium', 'high'].includes(config.postProcessing.blurQuality)
  ) {
    return null;
  }
  const sound = validateSoundConfig(config.sound);
  if (!sound) return null;
  const numericObjects = [config.lighting, config.wind, config.interaction];
  if (
    numericObjects.some((value) =>
      Object.values(value as object).some(
        (entry) => typeof entry !== 'number' && typeof entry !== 'string',
      ),
    )
  ) return null;
  return structuredClone({ ...config, sound } as MeadowEnvironmentConfig);
}

export function loadStoredEnvironment(): MeadowEnvironmentConfig | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const config = validateEnvironmentConfig(JSON.parse(raw));
    if (!config) localStorage.removeItem(STORAGE_KEY);
    return config;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveEnvironmentDebounced(config: MeadowEnvironmentConfig): void {
  if (typeof localStorage === 'undefined') return;
  if (saveTimer !== null) clearTimeout(saveTimer);
  const snapshot = structuredClone(config);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // The live environment remains valid if storage is unavailable.
    }
  }, 300);
}

export function clearStoredEnvironment(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}
