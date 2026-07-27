import { experimentAssetUrl } from '../asset-url.js';

export const TERRAIN_REFERENCE_ASSETS = {
  coverAtlas: experimentAssetUrl('textures/terrain/ground-cover-v2.png'),
  productionAlbedo: experimentAssetUrl('textures/terrain/arena-ground-albedo.webp'),
  productionNormal: experimentAssetUrl('textures/terrain/arena-ground-normal.webp'),
  productionOrm: experimentAssetUrl('textures/terrain/arena-ground-orm.webp'),
  sharedDetail: experimentAssetUrl('textures/terrain/arena-ground-detail.webp'),
} as const;
