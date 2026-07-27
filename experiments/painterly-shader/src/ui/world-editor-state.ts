import {
  normalizeWorldEditorState,
  type WorldEditorState,
} from '../generator/world-editor.js';
import {
  clearStoredValues,
  finishStorageMigration,
  readStoredValue,
} from './storage-migration.js';

export {
  EDITOR_CUBE_MAX_SIZE,
  EDITOR_CUBE_MIN_SIZE,
  EDITOR_CUBE_POSITION_LIMIT,
  WORLD_EDITOR_STATE_VERSION,
  createDefaultWorldEditorState,
  groundEditorCube,
  normalizeWorldEditorState,
  type EditorCubeTool,
  type EditorVector3,
  type WorldEditorState,
} from '../generator/world-editor.js';

export const WORLD_EDITOR_STORAGE_KEY = 'painterly-shader:world-editor:v2';
export const LEGACY_WORLD_EDITOR_STORAGE_KEY = 'terrain-lab:world-editor:v2';

export function loadStoredWorldEditorState(): WorldEditorState | null {
  if (typeof localStorage === 'undefined') return null;
  let sourceKey = WORLD_EDITOR_STORAGE_KEY;
  try {
    const stored = readStoredValue(
      WORLD_EDITOR_STORAGE_KEY,
      LEGACY_WORLD_EDITOR_STORAGE_KEY,
    );
    if (!stored) return null;
    sourceKey = stored.sourceKey;
    const state = normalizeWorldEditorState(JSON.parse(stored.raw));
    if (!state) localStorage.removeItem(stored.sourceKey);
    else
      finishStorageMigration(
        stored,
        WORLD_EDITOR_STORAGE_KEY,
        LEGACY_WORLD_EDITOR_STORAGE_KEY,
      );
    return state;
  } catch {
    localStorage.removeItem(sourceKey);
    return null;
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveWorldEditorStateDebounced(state: WorldEditorState): void {
  if (typeof localStorage === 'undefined') return;
  if (saveTimer !== null) clearTimeout(saveTimer);
  const snapshot = structuredClone(state);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(WORLD_EDITOR_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Editing remains available when browser storage is unavailable.
    }
  }, 200);
}

export function clearStoredWorldEditorState(): void {
  if (typeof localStorage === 'undefined') return;
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  clearStoredValues(
    WORLD_EDITOR_STORAGE_KEY,
    LEGACY_WORLD_EDITOR_STORAGE_KEY,
  );
}
