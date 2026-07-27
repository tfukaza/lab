import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { buildBroadleafVertexData, generateBroadleafGradientData } from './broadleaf-geometry.js';
import { buildFlowerHeadVertexData, type FlowerHeadVertexData } from './flower-geometry.js';

// The procedural foliage model catalog. A foliage layer's look is the model
// it selects: each entry owns its geometry builder, its named UV regions (the
// swatches a UV Map node shows for it), its albedo baker (region colors →
// texture in the model's own UV layout), and its lighting/material profile.
// List-ready: an 'imported' (.glb) entry kind slots in beside these.

export type FoliageModelId = 'flower-disc' | 'broadleaf';

export interface UvRegionSpec {
  id: string;
  label: string;
  defaultColor: string;
}

/** One vertex-stream shape for every catalog model (the broadleaf superset). */
export type FoliageGeometryData = FlowerHeadVertexData;

export interface FoliageAlbedo {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Construction-time material/plugin profile (rebuilt when the model swaps). */
export interface FoliageLightingProfile {
  diffuseDirectionality: number;
  viewFacing: number;
  glintSpread: number;
  stemMode: boolean;
  backFaceCulling: boolean;
  twoSidedLighting: boolean;
  environmentIntensity: number;
}

/** Per-update plugin args that depend on geometry params and region colors. */
export interface FoliageLightingUpdate {
  glintColor: { r: number; g: number; b: number };
  rootOcclusion: number;
  authoredHeight: number;
  width: number;
  topWidth: number;
  tipDropRatio: number;
}

export interface FoliageCatalogEntry {
  id: FoliageModelId;
  label: string;
  regions: readonly UvRegionSpec[];
  /** heads = flower scatter at grass-top; rosettes = plant/fan clumps at ground. */
  placementStyle: 'heads' | 'rosettes';
  geometryDefaults: Readonly<Record<string, number>>;
  buildGeometry(params: Record<string, number>): FoliageGeometryData;
  bakeAlbedo(colors: Record<string, string>): FoliageAlbedo;
  lighting: FoliageLightingProfile;
  lightingUpdate(geometry: Record<string, number>, colors: Record<string, string>): FoliageLightingUpdate;
}

/** Resolves a region color with the catalog default as fallback. */
export function regionColor(entry: FoliageCatalogEntry, colors: Record<string, string>, id: string): string {
  const region = entry.regions.find((candidate) => candidate.id === id);
  return colors[id] ?? region?.defaultColor ?? '#ffffff';
}

/** Flat-fills the horizontal texel band [u0, u1) with one color. */
function paintRegionBand(albedo: FoliageAlbedo, u0: number, u1: number, hex: string): void {
  const color = Color3.FromHexString(hex);
  const column0 = Math.max(0, Math.floor(u0 * albedo.width));
  const column1 = Math.min(albedo.width, Math.ceil(u1 * albedo.width));
  for (let row = 0; row < albedo.height; row++) {
    for (let column = column0; column < column1; column++) {
      const offset = (row * albedo.width + column) * 4;
      albedo.data[offset] = Math.round(color.r * 255);
      albedo.data[offset + 1] = Math.round(color.g * 255);
      albedo.data[offset + 2] = Math.round(color.b * 255);
      albedo.data[offset + 3] = 255;
    }
  }
}

const FLOWER_DISC_ENTRY: FoliageCatalogEntry = {
  id: 'flower-disc',
  label: 'Flower disc',
  regions: [
    { id: 'petals', label: 'Petals', defaultColor: '#f4f1dd' },
    { id: 'center', label: 'Center', defaultColor: '#a97651' },
  ],
  placementStyle: 'heads',
  geometryDefaults: {
    radius: 0.48,
    coneDepth: 0.18,
    centerRadius: 0.17,
    centerLift: 0.025,
    petalNormalStrength: 0.85,
    centerNormalStrength: 1.4,
  },
  buildGeometry: (params) =>
    buildFlowerHeadVertexData({
      radius: params.radius ?? 0.48,
      coneDepth: params.coneDepth ?? 0.18,
      centerRadius: params.centerRadius ?? 0.17,
      centerLift: params.centerLift ?? 0.025,
      petalNormalStrength: params.petalNormalStrength ?? 0.85,
      centerNormalStrength: params.centerNormalStrength ?? 1.4,
    }),
  bakeAlbedo(colors) {
    const albedo: FoliageAlbedo = { width: 16, height: 8, data: new Uint8Array(16 * 8 * 4) };
    paintRegionBand(albedo, 0, 0.5, regionColor(this, colors, 'petals'));
    paintRegionBand(albedo, 0.5, 1, regionColor(this, colors, 'center'));
    return albedo;
  },
  // Stem mode: heads float atop an invisible stem, so wind and crush pivot
  // around the ground point beneath each head.
  lighting: {
    diffuseDirectionality: 1,
    viewFacing: 0,
    glintSpread: 0,
    stemMode: true,
    backFaceCulling: true,
    twoSidedLighting: false,
    environmentIntensity: 0.2,
  },
  lightingUpdate: () => ({
    glintColor: { r: 1, g: 1, b: 1 },
    rootOcclusion: 0,
    authoredHeight: 1,
    width: 0.1,
    topWidth: 0.1,
    tipDropRatio: 0,
  }),
};

const BROADLEAF_ENTRY: FoliageCatalogEntry = {
  id: 'broadleaf',
  label: 'Broadleaf',
  regions: [
    { id: 'edge', label: 'Edge', defaultColor: '#6b9654' },
    { id: 'body', label: 'Body', defaultColor: '#7faa62' },
    { id: 'center', label: 'Center', defaultColor: '#acca7a' },
  ],
  placementStyle: 'rosettes',
  geometryDefaults: {
    length: 2.4,
    width: 1.1,
    rise: 0.72,
    seamStrength: 0.75,
    curveStrength: 0.55,
  },
  buildGeometry: (params) =>
    buildBroadleafVertexData({
      length: params.length ?? 2.4,
      width: params.width ?? 1.1,
      rise: params.rise ?? 0.72,
      seamStrength: params.seamStrength ?? 0.75,
      curveStrength: params.curveStrength ?? 0.55,
    }),
  // The leaf's single UV island bakes an oval radial gradient across its
  // three regions — delegated verbatim for exact visual parity.
  bakeAlbedo(colors) {
    return {
      width: 32,
      height: 64,
      data: generateBroadleafGradientData(
        32,
        64,
        regionColor(this, colors, 'edge'),
        regionColor(this, colors, 'body'),
        regionColor(this, colors, 'center'),
      ),
    };
  },
  lighting: {
    diffuseDirectionality: 0.6,
    viewFacing: 0,
    glintSpread: 0.45,
    stemMode: false,
    backFaceCulling: false,
    twoSidedLighting: true,
    environmentIntensity: 0.15,
  },
  lightingUpdate(geometry, colors) {
    const center = Color3.FromHexString(regionColor(this, colors, 'center')).toLinearSpace();
    return {
      glintColor: { r: center.r, g: center.g, b: center.b },
      rootOcclusion: 0.25,
      authoredHeight: geometry.rise ?? 0.72,
      width: geometry.width ?? 1.1,
      topWidth: geometry.width ?? 1.1,
      tipDropRatio: 0,
    };
  },
};

export const FOLIAGE_CATALOG: Record<FoliageModelId, FoliageCatalogEntry> = {
  'flower-disc': FLOWER_DISC_ENTRY,
  broadleaf: BROADLEAF_ENTRY,
};

export const FOLIAGE_MODEL_IDS = Object.keys(FOLIAGE_CATALOG) as readonly FoliageModelId[];

/** All geometry keys across the catalog — model nodes store the union so switching models never loses values. */
export const FOLIAGE_GEOMETRY_KEYS: readonly string[] = [
  ...new Set(Object.values(FOLIAGE_CATALOG).flatMap((entry) => Object.keys(entry.geometryDefaults))),
];

/** All region ids across the catalog — UV Map nodes seed the union of defaults. */
export function defaultUvMapColors(): Record<string, string> {
  const colors: Record<string, string> = {};
  for (const entry of Object.values(FOLIAGE_CATALOG))
    for (const region of entry.regions) colors[region.id] ??= region.defaultColor;
  return colors;
}
