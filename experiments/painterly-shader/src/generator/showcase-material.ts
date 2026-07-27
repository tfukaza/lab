import {
  DEFAULT_PAINTERLY_PARAMS,
  VIEW_MODES,
  type PainterlyParams,
} from '../reflection/painterly-material.js';
import {
  CUBE_SIZE,
  SPHERE_DIAMETER,
} from '../reflection/test-objects.js';

export const SHOWCASE_MATERIAL_STATE_VERSION = 1 as const;
export const SHOWCASE_MATERIAL_DOCUMENT_VERSION = 1 as const;
export const SHOWCASE_TEXTURED_OBJECT_ID =
  'specular-blue-stripe-silver' as const;
export const SHOWCASE_OBJECT_IDS = [
  'specular-sphere',
  'specular-cube',
  'specular-cylinder-vertical',
  'specular-cylinder-horizontal',
  SHOWCASE_TEXTURED_OBJECT_ID,
] as const;
export const SHOWCASE_MATERIAL_IDS = ['painterly-specular', 'matte-pbr'] as const;
export const SHOWCASE_PREVIEW_MODES = [
  'composite',
  'raw-reflection',
  'stylized-reflection',
  'diffuse-raw',
  'diffuse-banded',
  'specular-raw',
  'specular-banded',
  'edge-mask',
  'exaggerated-specular',
] as const;

export type ShowcaseObjectId = (typeof SHOWCASE_OBJECT_IDS)[number];
export type ShowcaseMaterialId = (typeof SHOWCASE_MATERIAL_IDS)[number];
export type ShowcasePreviewMode = (typeof SHOWCASE_PREVIEW_MODES)[number];
export type ShowcasePosition = [number, number, number];

const SHOWCASE_SUBMERGED_FRACTION = 0.1;
export const SHOWCASE_CYLINDER_DIAMETER = 8;
export const SHOWCASE_CYLINDER_HEIGHT = 12;
/** Scales the imported 0.998-unit long mesh to the 12-unit showcase size. */
export const SHOWCASE_TEXTURED_MESH_SCALE = 12.02348;
const submergedCenter = (verticalSize: number): number =>
  Number((verticalSize * (0.5 - SHOWCASE_SUBMERGED_FRACTION)).toFixed(6));
export const SHOWCASE_DEFAULT_POSITIONS: Record<
  ShowcaseObjectId,
  ShowcasePosition
> = {
  'specular-sphere': [
    0,
    submergedCenter(SPHERE_DIAMETER),
    0,
  ],
  'specular-cube': [
    -14,
    submergedCenter(CUBE_SIZE),
    2,
  ],
  'specular-cylinder-vertical': [
    14,
    submergedCenter(SHOWCASE_CYLINDER_HEIGHT),
    2,
  ],
  'specular-cylinder-horizontal': [
    27,
    submergedCenter(SHOWCASE_CYLINDER_DIAMETER),
    2,
  ],
  [SHOWCASE_TEXTURED_OBJECT_ID]: [
    41,
    1.706,
    2,
  ],
};

export interface ShowcaseGeometryParams {
  /** Width of the procedural edge-normal transition. The silhouette is unchanged. */
  bevel: number;
}

export interface PainterlyShowcaseMaterial {
  kind: 'painterly-reflection';
  name: string;
  params: PainterlyParams & ShowcaseGeometryParams;
}

export interface PbrShowcaseMaterial {
  kind: 'pbr';
  name: string;
  params: {
    baseColor: string;
    metallic: number;
    roughness: number;
    bevel: number;
  };
}

export type ShowcaseMaterialDefinition =
  | PainterlyShowcaseMaterial
  | PbrShowcaseMaterial;

export interface ShowcaseMaterialState {
  version: typeof SHOWCASE_MATERIAL_STATE_VERSION;
  assignments: Record<ShowcaseObjectId, ShowcaseMaterialId>;
  positions: Record<ShowcaseObjectId, ShowcasePosition>;
  materials: {
    'painterly-specular': PainterlyShowcaseMaterial;
    'matte-pbr': PbrShowcaseMaterial;
  };
}

export interface ShowcaseMaterialDocument {
  formatVersion: typeof SHOWCASE_MATERIAL_DOCUMENT_VERSION;
  showcaseMaterialState: ShowcaseMaterialState;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export function createDefaultShowcaseMaterialState(): ShowcaseMaterialState {
  return {
    version: SHOWCASE_MATERIAL_STATE_VERSION,
    assignments: {
      'specular-sphere': 'painterly-specular',
      'specular-cube': 'painterly-specular',
      'specular-cylinder-vertical': 'painterly-specular',
      'specular-cylinder-horizontal': 'painterly-specular',
      [SHOWCASE_TEXTURED_OBJECT_ID]: 'painterly-specular',
    },
    positions: structuredClone(SHOWCASE_DEFAULT_POSITIONS),
    materials: {
      'painterly-specular': {
        kind: 'painterly-reflection',
        name: 'Painterly specular',
        params: {
          ...structuredClone(DEFAULT_PAINTERLY_PARAMS),
          bevel: 0.65,
        },
      },
      'matte-pbr': {
        kind: 'pbr',
        name: 'Matte PBR',
        params: {
          baseColor: '#ededed',
          metallic: 0,
          roughness: 0.72,
          bevel: 0.35,
        },
      },
    },
  };
}

function normalizePainterlyParams(
  candidate: unknown,
  fallback: PainterlyParams & ShowcaseGeometryParams,
): PainterlyParams & ShowcaseGeometryParams {
  const normalized = structuredClone(fallback);
  if (typeof candidate !== 'object' || candidate === null) return normalized;
  const source = candidate as Partial<PainterlyParams>;
  const sourceRecord = candidate as Record<string, unknown>;
  for (const key of Object.keys(normalized) as (keyof PainterlyParams)[]) {
    const value = source[key];
    if (typeof value === typeof normalized[key])
      (normalized as unknown as Record<string, unknown>)[key] = value;
  }
  normalized.reflectionIntensity = clamp(normalized.reflectionIntensity, 0, 4);
  normalized.specularStrength = clamp(normalized.specularStrength, 0, 4);
  normalized.exaggeratedSpecularAmount = clamp(
    normalized.exaggeratedSpecularAmount,
    0,
    1,
  );
  normalized.regularSpecularBloom = clamp(normalized.regularSpecularBloom, 0, 2);
  normalized.exaggeratedSpecularBloom = clamp(
    normalized.exaggeratedSpecularBloom,
    0,
    2,
  );
  normalized.specularBloomRadius = clamp(normalized.specularBloomRadius, 8, 128);
  normalized.finalKuwaharaStrength = clamp(
    normalized.finalKuwaharaStrength,
    0,
    1,
  );
  normalized.finalKuwaharaRadiusPixels = clamp(
    normalized.finalKuwaharaRadiusPixels,
    0.5,
    8,
  );
  normalized.exaggeratedSpecularTint =
    typeof normalized.exaggeratedSpecularTint === 'string' &&
    HEX_COLOR.test(normalized.exaggeratedSpecularTint)
      ? normalized.exaggeratedSpecularTint
      : fallback.exaggeratedSpecularTint;
  normalized.borderColor =
    typeof normalized.borderColor === 'string' && HEX_COLOR.test(normalized.borderColor)
      ? normalized.borderColor
      : fallback.borderColor;
  if (
    typeof sourceRecord.borderThicknessPixels !== 'number' &&
    typeof sourceRecord.borderThickness === 'number' &&
    Number.isFinite(sourceRecord.borderThickness)
  ) {
    normalized.borderThicknessPixels = sourceRecord.borderThickness * (2 / 0.035);
  }
  if (
    typeof sourceRecord.borderBleedPixels !== 'number' &&
    typeof sourceRecord.borderBleed === 'number' &&
    Number.isFinite(sourceRecord.borderBleed)
  ) {
    normalized.borderBleedPixels = sourceRecord.borderBleed * 10;
  }
  normalized.borderThicknessPixels = clamp(
    Number.isFinite(normalized.borderThicknessPixels)
      ? normalized.borderThicknessPixels
      : fallback.borderThicknessPixels,
    0,
    16,
  );
  normalized.borderBleedPixels = clamp(
    Number.isFinite(normalized.borderBleedPixels)
      ? normalized.borderBleedPixels
      : fallback.borderBleedPixels,
    0,
    24,
  );
  normalized.bevel = clamp(normalized.bevel, 0, 2);
  if (!VIEW_MODES.includes(normalized.viewMode)) normalized.viewMode = fallback.viewMode;
  return normalized;
}

function validAssignment(value: unknown, fallback: ShowcaseMaterialId): ShowcaseMaterialId {
  return typeof value === 'string' && SHOWCASE_MATERIAL_IDS.includes(value as ShowcaseMaterialId)
    ? (value as ShowcaseMaterialId)
    : fallback;
}

function normalizePosition(
  candidate: unknown,
  fallback: ShowcasePosition,
): ShowcasePosition {
  if (!Array.isArray(candidate) || candidate.length !== 3)
    return [...fallback];
  return candidate.map((value, index) =>
    typeof value === 'number' && Number.isFinite(value)
      ? clamp(value, -200, 200)
      : fallback[index]!,
  ) as ShowcasePosition;
}

export function normalizeShowcaseMaterialState(candidate: unknown): ShowcaseMaterialState {
  const fallback = createDefaultShowcaseMaterialState();
  if (typeof candidate !== 'object' || candidate === null) return fallback;
  const source = candidate as Partial<ShowcaseMaterialState>;
  if (source.version !== SHOWCASE_MATERIAL_STATE_VERSION) return fallback;
  const painterlyCandidate = source.materials?.['painterly-specular'];
  const pbrCandidate = source.materials?.['matte-pbr'];
  const pbrParams =
    pbrCandidate?.kind === 'pbr' && typeof pbrCandidate.params === 'object'
      ? pbrCandidate.params
      : fallback.materials['matte-pbr'].params;
  return {
    version: SHOWCASE_MATERIAL_STATE_VERSION,
    assignments: {
      'specular-sphere': validAssignment(
        source.assignments?.['specular-sphere'],
        fallback.assignments['specular-sphere'],
      ),
      'specular-cube': validAssignment(
        source.assignments?.['specular-cube'],
        fallback.assignments['specular-cube'],
      ),
      'specular-cylinder-vertical': validAssignment(
        source.assignments?.['specular-cylinder-vertical'],
        fallback.assignments['specular-cylinder-vertical'],
      ),
      'specular-cylinder-horizontal': validAssignment(
        source.assignments?.['specular-cylinder-horizontal'],
        fallback.assignments['specular-cylinder-horizontal'],
      ),
      [SHOWCASE_TEXTURED_OBJECT_ID]: validAssignment(
        source.assignments?.[SHOWCASE_TEXTURED_OBJECT_ID],
        fallback.assignments[SHOWCASE_TEXTURED_OBJECT_ID],
      ),
    },
    positions: {
      'specular-sphere': normalizePosition(
        source.positions?.['specular-sphere'],
        fallback.positions['specular-sphere'],
      ),
      'specular-cube': normalizePosition(
        source.positions?.['specular-cube'],
        fallback.positions['specular-cube'],
      ),
      'specular-cylinder-vertical': normalizePosition(
        source.positions?.['specular-cylinder-vertical'],
        fallback.positions['specular-cylinder-vertical'],
      ),
      'specular-cylinder-horizontal': normalizePosition(
        source.positions?.['specular-cylinder-horizontal'],
        fallback.positions['specular-cylinder-horizontal'],
      ),
      [SHOWCASE_TEXTURED_OBJECT_ID]: normalizePosition(
        source.positions?.[SHOWCASE_TEXTURED_OBJECT_ID],
        fallback.positions[SHOWCASE_TEXTURED_OBJECT_ID],
      ),
    },
    materials: {
      'painterly-specular': {
        kind: 'painterly-reflection',
        name:
          painterlyCandidate?.kind === 'painterly-reflection' &&
          typeof painterlyCandidate.name === 'string'
            ? painterlyCandidate.name
            : fallback.materials['painterly-specular'].name,
        params: normalizePainterlyParams(
          painterlyCandidate?.kind === 'painterly-reflection'
            ? painterlyCandidate.params
            : null,
          fallback.materials['painterly-specular'].params,
        ),
      },
      'matte-pbr': {
        kind: 'pbr',
        name:
          pbrCandidate?.kind === 'pbr' && typeof pbrCandidate.name === 'string'
            ? pbrCandidate.name
            : fallback.materials['matte-pbr'].name,
        params: {
          baseColor:
            typeof pbrParams.baseColor === 'string' && HEX_COLOR.test(pbrParams.baseColor)
              ? pbrParams.baseColor
              : fallback.materials['matte-pbr'].params.baseColor,
          metallic: clamp(
            typeof pbrParams.metallic === 'number' && Number.isFinite(pbrParams.metallic)
              ? pbrParams.metallic
              : fallback.materials['matte-pbr'].params.metallic,
            0,
            1,
          ),
          roughness: clamp(
            typeof pbrParams.roughness === 'number' && Number.isFinite(pbrParams.roughness)
              ? pbrParams.roughness
              : fallback.materials['matte-pbr'].params.roughness,
            0,
            1,
          ),
          bevel: clamp(
            typeof pbrParams.bevel === 'number' && Number.isFinite(pbrParams.bevel)
              ? pbrParams.bevel
              : fallback.materials['matte-pbr'].params.bevel,
            0,
            2,
          ),
        },
      },
    },
  };
}

export function materialUsers(
  state: ShowcaseMaterialState,
  materialId: ShowcaseMaterialId,
): ShowcaseObjectId[] {
  return SHOWCASE_OBJECT_IDS.filter((objectId) => state.assignments[objectId] === materialId);
}

export function createShowcaseMaterialDocument(
  state: ShowcaseMaterialState,
): ShowcaseMaterialDocument {
  return {
    formatVersion: SHOWCASE_MATERIAL_DOCUMENT_VERSION,
    showcaseMaterialState: normalizeShowcaseMaterialState(state),
  };
}

export function parseShowcaseMaterialDocument(
  candidate: unknown,
): ShowcaseMaterialState | null {
  if (typeof candidate !== 'object' || candidate === null) return null;
  const document = candidate as Partial<ShowcaseMaterialDocument>;
  if (
    document.formatVersion !== SHOWCASE_MATERIAL_DOCUMENT_VERSION ||
    typeof document.showcaseMaterialState !== 'object' ||
    document.showcaseMaterialState === null ||
    document.showcaseMaterialState.version !== SHOWCASE_MATERIAL_STATE_VERSION
  ) {
    return null;
  }
  return normalizeShowcaseMaterialState(document.showcaseMaterialState);
}
