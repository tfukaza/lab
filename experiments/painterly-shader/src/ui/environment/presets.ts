import cozy from './presets/cozy.json';
import goldenSunset from './presets/golden-sunset.json';
import moonlitNight from './presets/moonlit-night.json';
import { validateEnvironmentConfig } from './persist.js';
import type { EnvironmentPresetDocument } from './types.js';

export interface EnvironmentPreset {
  id: string;
  name: string;
}

export const ENVIRONMENT_PRESETS: readonly EnvironmentPreset[] = [
  { id: 'cozy', name: 'Cozy' },
  { id: 'golden-sunset', name: 'Golden Sunset' },
  { id: 'moonlit-night', name: 'Moonlit Night' },
];

function presetDocument(source: unknown): EnvironmentPresetDocument | null {
  if (typeof source !== 'object' || source === null) return null;
  const candidate = source as { formatVersion?: unknown; environmentConfig?: unknown };
  if (candidate.formatVersion !== 1) return null;
  const environmentConfig = validateEnvironmentConfig(candidate.environmentConfig);
  return environmentConfig ? { formatVersion: 1, environmentConfig } : null;
}

export async function loadEnvironmentPreset(id: string): Promise<EnvironmentPresetDocument | null> {
  if (id === 'cozy') return presetDocument(cozy);
  if (id === 'golden-sunset') return presetDocument(goldenSunset);
  if (id === 'moonlit-night') return presetDocument(moonlitNight);
  return null;
}

export function createDefaultEnvironment(): import('./types.js').MeadowEnvironmentConfig {
  const document = presetDocument(cozy);
  if (!document) throw new Error('Cozy environment preset is invalid');
  return document.environmentConfig;
}
