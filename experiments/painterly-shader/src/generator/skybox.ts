import { experimentAssetUrl } from '../asset-url.js';

export const MEADOW_SKYBOX_IDS = ['morning', 'evening', 'deep-blue', 'night'] as const;

export type MeadowSkyboxId = (typeof MEADOW_SKYBOX_IDS)[number];

export interface MeadowSkyboxCatalogEntry {
  id: MeadowSkyboxId;
  label: string;
  url: string;
}

export const MEADOW_SKYBOX_CATALOG: Readonly<Record<MeadowSkyboxId, MeadowSkyboxCatalogEntry>> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    url: experimentAssetUrl('textures/skybox/meadow-morning.webp'),
  },
  evening: {
    id: 'evening',
    label: 'Evening',
    url: experimentAssetUrl('textures/skybox/meadow-evening.webp'),
  },
  'deep-blue': {
    id: 'deep-blue',
    label: 'Deep Blue',
    url: experimentAssetUrl('textures/skybox/meadow-deep-blue.webp'),
  },
  night: {
    id: 'night',
    label: 'Night',
    url: experimentAssetUrl('textures/skybox/meadow-night.webp'),
  },
};
