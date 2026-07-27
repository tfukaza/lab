import type {
  InteractionSettings,
  LightingSettings,
  PostProcessingSettings,
  WindSettings,
} from '../../generator/config.js';
import type { MeadowSoundConfigV2 } from '../../generator/meadow-soundscape.js';

export const ENVIRONMENT_CONFIG_VERSION = 5;

export interface MeadowEnvironmentConfig {
  version: typeof ENVIRONMENT_CONFIG_VERSION;
  lighting: LightingSettings;
  postProcessing: PostProcessingSettings;
  wind: WindSettings;
  interaction: InteractionSettings;
  sound: MeadowSoundConfigV2;
}

export interface EnvironmentPresetDocument {
  formatVersion: 1;
  environmentConfig: MeadowEnvironmentConfig;
}

export interface NodePresetDocument {
  formatVersion: 1;
  nodeConfig: import('../graph/types.js').MeadowGraphDoc;
}
