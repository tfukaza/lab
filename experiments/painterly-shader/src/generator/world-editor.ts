export const WORLD_EDITOR_STATE_VERSION = 2 as const;
export const EDITOR_CUBE_MIN_SIZE = 0.25;
export const EDITOR_CUBE_MAX_SIZE = 128;
export const EDITOR_CUBE_POSITION_LIMIT = 1024;

export type EditorCubeTool = 'move' | 'scale';
export type EditorVector3 = [number, number, number];

export interface WorldEditorState {
  version: typeof WORLD_EDITOR_STATE_VERSION;
  cube: {
    visible: boolean;
    position: EditorVector3;
    size: EditorVector3;
    tool: EditorCubeTool;
  };
  rustedCarVisible: boolean;
  stopSignVisible: boolean;
  interactionSphereVisible: boolean;
  showcaseObjectsVisible: boolean;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function finiteVector(value: unknown): EditorVector3 | null {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    value.some((entry) => typeof entry !== 'number' || !Number.isFinite(entry))
  ) {
    return null;
  }
  return [value[0] as number, value[1] as number, value[2] as number];
}

export function createDefaultWorldEditorState(): WorldEditorState {
  return {
    version: WORLD_EDITOR_STATE_VERSION,
    cube: {
      visible: false,
      // The scene grounds this default against the current visual terrain.
      position: [30, 4, 18],
      size: [8, 8, 8],
      tool: 'move',
    },
    rustedCarVisible: false,
    stopSignVisible: false,
    interactionSphereVisible: false,
    showcaseObjectsVisible: false,
  };
}

export function normalizeWorldEditorState(candidate: unknown): WorldEditorState | null {
  if (typeof candidate !== 'object' || candidate === null) return null;
  const state = candidate as Partial<WorldEditorState>;
  if (state.version !== WORLD_EDITOR_STATE_VERSION) return null;
  if (typeof state.cube !== 'object' || state.cube === null) return null;
  const position = finiteVector(state.cube.position);
  const size = finiteVector(state.cube.size);
  if (
    !position ||
    !size ||
    typeof state.cube.visible !== 'boolean' ||
    (state.cube.tool !== 'move' && state.cube.tool !== 'scale') ||
    typeof state.rustedCarVisible !== 'boolean' ||
    typeof state.stopSignVisible !== 'boolean' ||
    typeof state.interactionSphereVisible !== 'boolean'
  ) {
    return null;
  }
  return {
    version: WORLD_EDITOR_STATE_VERSION,
    cube: {
      visible: state.cube.visible,
      position: position.map((value) =>
        clamp(value, -EDITOR_CUBE_POSITION_LIMIT, EDITOR_CUBE_POSITION_LIMIT),
      ) as EditorVector3,
      size: size.map((value) =>
        clamp(Math.abs(value), EDITOR_CUBE_MIN_SIZE, EDITOR_CUBE_MAX_SIZE),
      ) as EditorVector3,
      tool: state.cube.tool,
    },
    rustedCarVisible: state.rustedCarVisible,
    stopSignVisible: state.stopSignVisible,
    interactionSphereVisible: state.interactionSphereVisible,
    // States saved before showcase visibility became configurable migrate to
    // the new hidden-by-default behavior.
    showcaseObjectsVisible: state.showcaseObjectsVisible === true,
  };
}

export function groundEditorCube(
  state: WorldEditorState,
  terrainHeight: number,
): WorldEditorState {
  const next = structuredClone(state);
  const safeHeight = Number.isFinite(terrainHeight) ? terrainHeight : 0;
  next.cube.position[1] = safeHeight + next.cube.size[1] * 0.5;
  return next;
}
