import { get, writable, type Readable } from 'svelte/store';
import type { MeadowSoundConfigV2 } from '../../generator/meadow-soundscape.js';
import { createDefaultEnvironment, loadEnvironmentPreset } from './presets.js';
import {
  clearStoredEnvironment,
  loadStoredEnvironment,
  saveEnvironmentDebounced,
} from './persist.js';
import type { MeadowEnvironmentConfig } from './types.js';

type EnvironmentListener = () => void;
const environmentWritable = writable<MeadowEnvironmentConfig>(
  loadStoredEnvironment() ?? createDefaultEnvironment(),
);
const listeners = new Set<EnvironmentListener>();

export const environment: Readable<MeadowEnvironmentConfig> = {
  subscribe: environmentWritable.subscribe,
};

export function currentEnvironment(): MeadowEnvironmentConfig {
  return get(environmentWritable);
}

export function onEnvironmentChange(listener: EnvironmentListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function replace(config: MeadowEnvironmentConfig): void {
  const snapshot = structuredClone(config);
  environmentWritable.set(snapshot);
  saveEnvironmentDebounced(snapshot);
  for (const listener of listeners) listener();
}

export function setEnvironmentParam(
  section: 'wind' | 'interaction' | 'lighting' | 'postProcessing',
  key: string,
  value: number | string | boolean,
): void {
  const next = structuredClone(currentEnvironment());
  const target = next[section] as unknown as Record<string, number | string | boolean>;
  if (key in target) target[key] = value;
  replace(next);
}

export function setEnvironmentSound(sound: MeadowSoundConfigV2): void {
  replace({ ...currentEnvironment(), sound: structuredClone(sound) });
}

export async function applyEnvironmentPreset(id: string): Promise<boolean> {
  const preset = await loadEnvironmentPreset(id);
  if (!preset) return false;
  replace(preset.environmentConfig);
  return true;
}

export function resetEnvironment(): void {
  clearStoredEnvironment();
  replace(createDefaultEnvironment());
}
