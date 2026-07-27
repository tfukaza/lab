import {
  normalizeShowcaseMaterialState,
  type ShowcaseMaterialState,
} from '../generator/showcase-material.js';
import {
  clearStoredValues,
  finishStorageMigration,
  readStoredValue,
} from './storage-migration.js';

export {
  SHOWCASE_MATERIAL_IDS,
  SHOWCASE_MATERIAL_DOCUMENT_VERSION,
  SHOWCASE_OBJECT_IDS,
  SHOWCASE_PREVIEW_MODES,
  SHOWCASE_DEFAULT_POSITIONS,
  createShowcaseMaterialDocument,
  createDefaultShowcaseMaterialState,
  materialUsers,
  normalizeShowcaseMaterialState,
  parseShowcaseMaterialDocument,
  type PainterlyShowcaseMaterial,
  type PbrShowcaseMaterial,
  type ShowcaseMaterialDefinition,
  type ShowcaseMaterialDocument,
  type ShowcaseMaterialId,
  type ShowcaseMaterialState,
  type ShowcaseObjectId,
  type ShowcasePreviewMode,
  type ShowcasePosition,
} from '../generator/showcase-material.js';

export const SHOWCASE_MATERIAL_STORAGE_KEY = 'painterly-shader:showcase-materials:v1';
export const LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY =
  'terrain-lab:showcase-materials:v1';

export function loadStoredShowcaseMaterialState(): ShowcaseMaterialState | null {
  if (typeof localStorage === 'undefined') return null;
  let sourceKey = SHOWCASE_MATERIAL_STORAGE_KEY;
  try {
    const stored = readStoredValue(
      SHOWCASE_MATERIAL_STORAGE_KEY,
      LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
    );
    if (!stored) return null;
    sourceKey = stored.sourceKey;
    const state = normalizeShowcaseMaterialState(JSON.parse(stored.raw));
    finishStorageMigration(
      stored,
      SHOWCASE_MATERIAL_STORAGE_KEY,
      LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
    );
    return state;
  } catch {
    localStorage.removeItem(sourceKey);
    return null;
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveShowcaseMaterialStateDebounced(state: ShowcaseMaterialState): void {
  if (typeof localStorage === 'undefined') return;
  if (saveTimer !== null) clearTimeout(saveTimer);
  const snapshot = structuredClone(state);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(SHOWCASE_MATERIAL_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Material editing remains available when browser storage is unavailable.
    }
  }, 200);
}

export function clearStoredShowcaseMaterialState(): void {
  if (typeof localStorage === 'undefined') return;
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  clearStoredValues(
    SHOWCASE_MATERIAL_STORAGE_KEY,
    LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
  );
}
