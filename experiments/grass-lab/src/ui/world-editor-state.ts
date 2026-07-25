import {
  normalizeWorldEditorState,
  type WorldEditorState,
} from '../generator/world-editor.js';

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

export const WORLD_EDITOR_STORAGE_KEY = 'terrain-lab:world-editor:v2';

export function loadStoredWorldEditorState(): WorldEditorState | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WORLD_EDITOR_STORAGE_KEY);
    if (!raw) return null;
    const state = normalizeWorldEditorState(JSON.parse(raw));
    if (!state) localStorage.removeItem(WORLD_EDITOR_STORAGE_KEY);
    return state;
  } catch {
    localStorage.removeItem(WORLD_EDITOR_STORAGE_KEY);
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
  localStorage.removeItem(WORLD_EDITOR_STORAGE_KEY);
}
