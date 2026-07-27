// ---------------------------------------------------------------------------
// Shrub surface geometry
//
// A shrub is populated from an indexed triangle surface, not from its source
// vertex count. Cards and accent leaves are sampled per square world unit,
// which keeps their apparent density stable when the source is resized,
// retessellated, or replaced by imported geometry.
// ---------------------------------------------------------------------------

export type ShrubVec3 = [number, number, number];

export interface ShrubSurfaceBounds {
  min: ShrubVec3;
  max: ShrubVec3;
  size: ShrubVec3;
  center: ShrubVec3;
  radius: number;
}

export type ShrubOverlapCullingStatus =
  | 'enabled'
  | 'disabled-open-mesh'
  | 'disabled-by-option';

export interface ShrubSurfaceStatus {
  overlapCulling: Exclude<ShrubOverlapCullingStatus, 'disabled-by-option'>;
  warning: string | null;
}

/** Generic, render-ready shrub source surface. */
export interface ShrubSurfaceMesh {
  positions: Float32Array;
  indices: Uint32Array;
  /** Unit, smooth per-vertex normals in the same space as positions. */
  normals: Float32Array;
  /** Area of every indexed triangle. */
  triangleAreas: Float64Array;
  /** Absolute cumulative triangle areas; the final entry is totalArea. */
  areaCdf: Float64Array;
  totalArea: number;
  bounds: ShrubSurfaceBounds;
  /** The point that source transforms were applied around. */
  pivot: ShrubVec3;
  /** True only when every undirected edge belongs to exactly two triangles. */
  watertight: boolean;
  status: ShrubSurfaceStatus;
  /** Diagnostic source label such as "capsule" or an asset id. */
  source: string;
}

export interface ShrubSurfaceBuildInput {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  /** Optional source normals. Smooth area-weighted normals are generated when omitted. */
  normals?: ArrayLike<number>;
  /** Per-axis source transform. Negative components are supported. */
  scale?: readonly [number, number, number];
  /** Defaults to the untransformed bounds center. */
  pivot?:
    | readonly [number, number, number]
    | 'bounds-center'
    | 'asset-origin';
  source?: string;
}

export interface ShrubCapsuleParams {
  /** Cross-section radius of the capsule (world units, before scale). */
  radius: number;
  /** Midpoint subdivision passes: 0 = crisp diamond, 2-3 ≈ smooth capsule. */
  subdivisions: number;
  /** Diamond rings along the X axis; 1 = sphere/diamond, more = elongated. */
  crossSections: number;
  /** World units between consecutive cross-sections. */
  sectionSpacing: number;
  /** Per-axis scale applied last (x = long axis, y = up, z = depth). */
  scale: readonly [number, number, number];
}

export interface ShrubSurfaceSampleOptions {
  density: number;
  seed: number;
  /**
   * 0 keeps samples at low-discrepancy positions inside equal-area strata;
   * 1 blends fully toward independently seeded random positions.
   */
  distributionJitter?: number | undefined;
  /**
   * Retain the source triangle for every sample. Template generation does not
   * need this data and disables it to avoid an otherwise unused allocation.
   * Defaults to true for callers that inspect the sampling result directly.
   */
  includeTriangleIndices?: boolean | undefined;
}

export interface ShrubSurfaceSamples {
  anchors: Float32Array;
  normals: Float32Array;
  /** Source triangle for every anchor, when requested. */
  triangleIndices?: Uint32Array | undefined;
  count: number;
}

export interface ShrubTemplateData {
  /** Anchor positions, repeated for each of the 4 collapsed vertices. */
  positions: Float32Array;
  /** Surface normal at each repeated anchor. */
  anchorNormals: Float32Array;
  /** Card UVs (0..1 per quad). */
  uvs: Float32Array;
  /** Per-vertex half-size corner offsets, expanded in-shader. */
  corners: Float32Array;
  /** One deterministic random per card, shared by its 4 vertices. */
  cardRandoms: Float32Array;
  /** Per-vertex cluster lobe index (shared by a card's 4 vertices). */
  lobeIndices: Float32Array;
  indices: Uint32Array;
  cardCount: number;
  overlapCulling: ShrubOverlapCullingStatus;
  warning: string | null;
}

/**
 * Builds a compact GPU template from a deterministic subset of whole cards.
 * The source random is preserved, so a reduced LOD is a stable subset of the
 * full shell rather than a newly sampled pattern that pops at transitions.
 */
export function subsetShrubTemplate(
  source: ShrubTemplateData,
  maximumRandom: number,
): ShrubTemplateData {
  const threshold = clamp(
    Number.isFinite(maximumRandom) ? maximumRandom : 0,
    0,
    1,
  );
  if (threshold >= 1) return source;
  const selected: number[] = [];
  for (let card = 0; card < source.cardCount; card++) {
    if (source.cardRandoms[card * 4]! <= threshold) selected.push(card);
  }
  const cardCount = selected.length;
  const positions = new Float32Array(cardCount * 4 * 3);
  const anchorNormals = new Float32Array(cardCount * 4 * 3);
  const uvs = new Float32Array(cardCount * 4 * 2);
  const corners = new Float32Array(cardCount * 4 * 2);
  const cardRandoms = new Float32Array(cardCount * 4);
  const lobeIndices = new Float32Array(cardCount * 4);
  const indices = new Uint32Array(cardCount * 6);
  for (let targetCard = 0; targetCard < cardCount; targetCard++) {
    const sourceCard = selected[targetCard]!;
    positions.set(
      source.positions.subarray(sourceCard * 12, sourceCard * 12 + 12),
      targetCard * 12,
    );
    anchorNormals.set(
      source.anchorNormals.subarray(sourceCard * 12, sourceCard * 12 + 12),
      targetCard * 12,
    );
    uvs.set(source.uvs.subarray(sourceCard * 8, sourceCard * 8 + 8), targetCard * 8);
    corners.set(
      source.corners.subarray(sourceCard * 8, sourceCard * 8 + 8),
      targetCard * 8,
    );
    cardRandoms.set(
      source.cardRandoms.subarray(sourceCard * 4, sourceCard * 4 + 4),
      targetCard * 4,
    );
    lobeIndices.set(
      source.lobeIndices.subarray(sourceCard * 4, sourceCard * 4 + 4),
      targetCard * 4,
    );
    const base = targetCard * 4;
    indices.set([base, base + 1, base + 2, base, base + 2, base + 3], targetCard * 6);
  }
  return {
    positions,
    anchorNormals,
    uvs,
    corners,
    cardRandoms,
    lobeIndices,
    indices,
    cardCount,
    overlapCulling: source.overlapCulling,
    warning: source.warning,
  };
}

/** Cluster shading data is a fixed-size uniform array in the shaders. */
export const MAX_SHRUB_LOBES = 8;

export interface ShrubLobe {
  /** Local offset of the lobe center from the cluster origin. */
  center: ShrubVec3;
  /** Uniform scale of this lobe's copy of the layer surface. */
  scale: number;
}

export interface ShrubClusterData {
  lobes: ShrubLobe[];
  /** Midpoint of the lobe centers (local space). */
  mid: ShrubVec3;
  /** Bounding radius of the cluster (centers + lobe radii). */
  extent: number;
}

export interface ShrubClusterSampleOptions extends ShrubSurfaceSampleOptions {
  /** One-sided, squared-distribution displacement along the surface normal. */
  pointiness?: number | undefined;
  /** Constant world-space displacement along the surface normal. */
  surfaceOffset?: number | undefined;
  /** Signed world-space displacement jitter along the surface normal. */
  offsetJitter?: number | undefined;
  /** Defaults to true for closed meshes and is automatically disabled for open meshes. */
  cullBuried?: boolean | undefined;
}

export interface ShrubClusterSamples {
  anchors: Float32Array;
  normals: Float32Array;
  lobeIndices: Float32Array;
  count: number;
  overlapCulling: ShrubOverlapCullingStatus;
  warning: string | null;
}

export interface ShrubCardTemplateParams {
  centerY: number;
  tuftDensity: number;
  tuftSize: number;
  tuftSizeJitter?: number | undefined;
  cardRollJitterDegrees?: number | undefined;
  distributionJitter?: number | undefined;
  pointiness?: number | undefined;
  surfaceOffset?: number | undefined;
  offsetJitter?: number | undefined;
  seed: number;
}

export interface ShrubLeafTemplateParams {
  centerY: number;
  leafDensity: number;
  leafSize: number;
  leafSizeJitter?: number | undefined;
  leafRollJitterDegrees?: number | undefined;
  distributionJitter?: number | undefined;
  pointiness?: number | undefined;
  surfaceOffset?: number | undefined;
  offsetJitter?: number | undefined;
  seed: number;
}

export interface BuildShrubStackParams {
  /** Lobes in the stack (1 = single clump). */
  levels: number;
  /** Per-level horizontal jitter (breaks concentric stacking). */
  spread: number;
  /** Stack openness: 0 squashed overlap, 1 airy tower. */
  lift: number;
  /** Scale decay per level (pyramid taper). */
  decay: number;
  seed: number;
  /** Mean radius of the base volume (for spacing/jitter distances). */
  baseRadius: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

const AXES = [0, 1, 2] as const;

function cardHash(index: number, seed: number): number {
  let hash = Math.imul(index + 1, 0x9e3779b9) ^ Math.imul(seed | 0, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function normalize(x: number, y: number, z: number): ShrubVec3 {
  const length = Math.hypot(x, y, z);
  return length > 1e-12 ? [x / length, y / length, z / length] : [0, 1, 0];
}

function triangleCross(
  positions: Float32Array,
  a: number,
  b: number,
  c: number,
): ShrubVec3 {
  const abx = positions[b * 3]! - positions[a * 3]!;
  const aby = positions[b * 3 + 1]! - positions[a * 3 + 1]!;
  const abz = positions[b * 3 + 2]! - positions[a * 3 + 2]!;
  const acx = positions[c * 3]! - positions[a * 3]!;
  const acy = positions[c * 3 + 1]! - positions[a * 3 + 1]!;
  const acz = positions[c * 3 + 2]! - positions[a * 3 + 2]!;
  return [
    aby * acz - abz * acy,
    abz * acx - abx * acz,
    abx * acy - aby * acx,
  ];
}

function triangleArea(positions: Float32Array, a: number, b: number, c: number): number {
  const cross = triangleCross(positions, a, b, c);
  return Math.hypot(cross[0], cross[1], cross[2]) / 2;
}

function boundsOf(positions: ArrayLike<number>): ShrubSurfaceBounds {
  if (positions.length === 0) {
    return {
      min: [0, 0, 0],
      max: [0, 0, 0],
      size: [0, 0, 0],
      center: [0, 0, 0],
      radius: 0,
    };
  }
  const min: ShrubVec3 = [Infinity, Infinity, Infinity];
  const max: ShrubVec3 = [-Infinity, -Infinity, -Infinity];
  for (let offset = 0; offset < positions.length; offset += 3) {
    for (const axis of AXES) {
      const value = Number(positions[offset + axis]);
      if (!Number.isFinite(value)) throw new RangeError('Shrub surface positions must be finite.');
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  const center: ShrubVec3 = [
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2,
  ];
  const size: ShrubVec3 = [
    max[0] - min[0],
    max[1] - min[1],
    max[2] - min[2],
  ];
  let radius = 0;
  for (let offset = 0; offset < positions.length; offset += 3) {
    radius = Math.max(
      radius,
      Math.hypot(
        Number(positions[offset]) - center[0],
        Number(positions[offset + 1]) - center[1],
        Number(positions[offset + 2]) - center[2],
      ),
    );
  }
  return { min, max, size, center, radius };
}

interface WeldedTopology {
  /** Canonical welded vertex id for every source vertex. */
  vertexIds: Uint32Array;
  vertexCount: number;
}

/**
 * Welding is needed by smooth-normal generation, manifold checks, and the
 * optional containment BVH. A surface owns an immutable positions array, so a
 * weak cache safely shares the quantization pass without extending its life.
 */
const weldedTopologyByPositions = new WeakMap<Float32Array, WeldedTopology>();

function buildWeldedTopology(
  positions: Float32Array,
  knownBounds?: ShrubSurfaceBounds,
): WeldedTopology {
  const bounds = knownBounds ?? boundsOf(positions);
  const extent = Math.max(1, bounds.size[0], bounds.size[1], bounds.size[2]);
  const inverseTolerance = 1 / (extent * 1e-6);
  const vertexIds = new Uint32Array(positions.length / 3);
  const idByPosition = new Map<string, number>();
  for (let vertex = 0; vertex < vertexIds.length; vertex++) {
    const key =
      `${Math.round(positions[vertex * 3]! * inverseTolerance)}:` +
      `${Math.round(positions[vertex * 3 + 1]! * inverseTolerance)}:` +
      `${Math.round(positions[vertex * 3 + 2]! * inverseTolerance)}`;
    let id = idByPosition.get(key);
    if (id === undefined) {
      id = idByPosition.size;
      idByPosition.set(key, id);
    }
    vertexIds[vertex] = id;
  }
  return { vertexIds, vertexCount: idByPosition.size };
}

function weldedTopologyFor(
  positions: Float32Array,
  knownBounds?: ShrubSurfaceBounds,
): WeldedTopology {
  let topology = weldedTopologyByPositions.get(positions);
  if (topology === undefined) {
    topology = buildWeldedTopology(positions, knownBounds);
    weldedTopologyByPositions.set(positions, topology);
  }
  return topology;
}

function weldedEdgeKey(
  topology: WeldedTopology,
  from: number,
  to: number,
): number {
  const fromId = topology.vertexIds[from]!;
  const toId = topology.vertexIds[to]!;
  const low = Math.min(fromId, toId);
  const high = Math.max(fromId, toId);
  // Browser-sized meshes remain many orders of magnitude below the largest
  // vertex count for which this pairing is an exact JavaScript integer.
  return low * topology.vertexCount + high;
}

function generatedSmoothNormals(
  positions: Float32Array,
  indices: Uint32Array,
): Float32Array {
  // Accumulate by welded position rather than raw vertex index. Imported
  // meshes commonly duplicate vertices at UV/material seams even though those
  // vertices describe one smooth shrub surface.
  const topology = weldedTopologyFor(positions);
  const accumulated = new Float64Array(topology.vertexCount * 3);
  for (let offset = 0; offset < indices.length; offset += 3) {
    const a = indices[offset]!;
    const b = indices[offset + 1]!;
    const c = indices[offset + 2]!;
    const abx = positions[b * 3]! - positions[a * 3]!;
    const aby = positions[b * 3 + 1]! - positions[a * 3 + 1]!;
    const abz = positions[b * 3 + 2]! - positions[a * 3 + 2]!;
    const acx = positions[c * 3]! - positions[a * 3]!;
    const acy = positions[c * 3 + 1]! - positions[a * 3 + 1]!;
    const acz = positions[c * 3 + 2]! - positions[a * 3 + 2]!;
    const crossX = aby * acz - abz * acy;
    const crossY = abz * acx - abx * acz;
    const crossZ = abx * acy - aby * acx;
    const aTarget = topology.vertexIds[a]! * 3;
    const bTarget = topology.vertexIds[b]! * 3;
    const cTarget = topology.vertexIds[c]! * 3;
    accumulated[aTarget] = accumulated[aTarget]! + crossX;
    accumulated[aTarget + 1] = accumulated[aTarget + 1]! + crossY;
    accumulated[aTarget + 2] = accumulated[aTarget + 2]! + crossZ;
    accumulated[bTarget] = accumulated[bTarget]! + crossX;
    accumulated[bTarget + 1] = accumulated[bTarget + 1]! + crossY;
    accumulated[bTarget + 2] = accumulated[bTarget + 2]! + crossZ;
    accumulated[cTarget] = accumulated[cTarget]! + crossX;
    accumulated[cTarget + 1] = accumulated[cTarget + 1]! + crossY;
    accumulated[cTarget + 2] = accumulated[cTarget + 2]! + crossZ;
  }
  const normals = new Float32Array(positions.length);
  for (let vertex = 0; vertex < positions.length / 3; vertex++) {
    const source = topology.vertexIds[vertex]! * 3;
    const x = accumulated[source]!;
    const y = accumulated[source + 1]!;
    const z = accumulated[source + 2]!;
    const length = Math.hypot(x, y, z);
    if (length > 1e-12) {
      normals[vertex * 3] = x / length;
      normals[vertex * 3 + 1] = y / length;
      normals[vertex * 3 + 2] = z / length;
    } else {
      normals[vertex * 3 + 1] = 1;
    }
  }
  return normals;
}

function meshIsWatertight(positions: Float32Array, indices: Uint32Array): boolean {
  if (indices.length === 0) return false;
  const topology = weldedTopologyFor(positions);
  const edges = new Map<number, number>();
  for (let offset = 0; offset < indices.length; offset += 3) {
    const a = indices[offset]!;
    const b = indices[offset + 1]!;
    const c = indices[offset + 2]!;
    const ab = weldedEdgeKey(topology, a, b);
    const bc = weldedEdgeKey(topology, b, c);
    const ca = weldedEdgeKey(topology, c, a);
    edges.set(ab, (edges.get(ab) ?? 0) + 1);
    edges.set(bc, (edges.get(bc) ?? 0) + 1);
    edges.set(ca, (edges.get(ca) ?? 0) + 1);
  }
  for (const count of edges.values()) {
    if (count !== 2) return false;
  }
  return true;
}

/**
 * Converts arbitrary indexed triangle data into the canonical shrub surface.
 * Degenerate triangles are discarded. Scaling is baked into both positions
 * and normals, so totalArea always describes the final authored shape.
 */
export function buildShrubSurface(input: ShrubSurfaceBuildInput): ShrubSurfaceMesh {
  if (input.positions.length % 3 !== 0) {
    throw new RangeError('Shrub surface position length must be divisible by 3.');
  }
  if (input.indices.length % 3 !== 0) {
    throw new RangeError('Shrub surface index length must be divisible by 3.');
  }
  if (input.normals !== undefined && input.normals.length !== input.positions.length) {
    throw new RangeError('Shrub surface normals must match the position length.');
  }
  const vertexCount = input.positions.length / 3;
  const pivot: ShrubVec3 =
    input.pivot === undefined || input.pivot === 'bounds-center'
      ? [...boundsOf(input.positions).center]
      : input.pivot === 'asset-origin'
        ? [0, 0, 0]
        : [input.pivot[0], input.pivot[1], input.pivot[2]];
  const scale: ShrubVec3 = input.scale === undefined
    ? [1, 1, 1]
    : [input.scale[0], input.scale[1], input.scale[2]];
  for (const value of [...pivot, ...scale]) {
    if (!Number.isFinite(value)) throw new RangeError('Shrub surface transform values must be finite.');
  }
  if (scale.some((value) => Math.abs(value) < 1e-8)) {
    throw new RangeError('Shrub surface scale components must be non-zero.');
  }

  const positions = new Float32Array(input.positions.length);
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    for (const axis of AXES) {
      const source = Number(input.positions[vertex * 3 + axis]);
      if (!Number.isFinite(source)) throw new RangeError('Shrub surface positions must be finite.');
      positions[vertex * 3 + axis] = pivot[axis] + (source - pivot[axis]) * scale[axis];
    }
  }

  // A negative determinant reverses winding. Swap two corners so source front
  // faces and source normals retain their semantic direction after mirroring.
  const mirrored = scale[0] * scale[1] * scale[2] < 0;
  const keptIndices: number[] = [];
  for (let offset = 0; offset < input.indices.length; offset += 3) {
    const sourceA = Number(input.indices[offset]);
    const sourceB = Number(input.indices[offset + 1]);
    const sourceC = Number(input.indices[offset + 2]);
    if (
      !Number.isInteger(sourceA) ||
      !Number.isInteger(sourceB) ||
      !Number.isInteger(sourceC) ||
      sourceA < 0 ||
      sourceB < 0 ||
      sourceC < 0 ||
      sourceA >= vertexCount ||
      sourceB >= vertexCount ||
      sourceC >= vertexCount
    ) {
      throw new RangeError('Shrub surface indices must reference valid vertices.');
    }
    const a = sourceA;
    const b = mirrored ? sourceC : sourceB;
    const c = mirrored ? sourceB : sourceC;
    if (a === b || b === c || c === a || triangleArea(positions, a, b, c) <= 1e-12) continue;
    keptIndices.push(a, b, c);
  }
  const indices = Uint32Array.from(keptIndices);
  const transformedBounds = boundsOf(positions);
  // Manifold validation always needs welding. Seed the weak cache with the
  // bounds we already need for the result so topology does not scan twice.
  weldedTopologyFor(positions, transformedBounds);
  const normals = new Float32Array(positions.length);
  if (input.normals === undefined) {
    normals.set(generatedSmoothNormals(positions, indices));
  } else {
    let needsFallback = false;
    for (let vertex = 0; vertex < vertexCount; vertex++) {
      const nx = Number(input.normals[vertex * 3]) / scale[0];
      const ny = Number(input.normals[vertex * 3 + 1]) / scale[1];
      const nz = Number(input.normals[vertex * 3 + 2]) / scale[2];
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) {
        throw new RangeError('Shrub surface normals must be finite.');
      }
      const length = Math.hypot(nx, ny, nz);
      if (length <= 1e-12) {
        needsFallback = true;
      } else {
        normals[vertex * 3] = nx / length;
        normals[vertex * 3 + 1] = ny / length;
        normals[vertex * 3 + 2] = nz / length;
      }
    }
    if (needsFallback) {
      const fallbackNormals = generatedSmoothNormals(positions, indices);
      for (let vertex = 0; vertex < vertexCount; vertex++) {
        const target = vertex * 3;
        if (
          Math.abs(normals[target]!) <= 1e-12 &&
          Math.abs(normals[target + 1]!) <= 1e-12 &&
          Math.abs(normals[target + 2]!) <= 1e-12
        ) {
          normals[target] = fallbackNormals[target]!;
          normals[target + 1] = fallbackNormals[target + 1]!;
          normals[target + 2] = fallbackNormals[target + 2]!;
        }
      }
    }
  }

  const triangleCount = indices.length / 3;
  const triangleAreas = new Float64Array(triangleCount);
  const areaCdf = new Float64Array(triangleCount);
  let totalArea = 0;
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const area = triangleArea(
      positions,
      indices[triangle * 3]!,
      indices[triangle * 3 + 1]!,
      indices[triangle * 3 + 2]!,
    );
    triangleAreas[triangle] = area;
    totalArea += area;
    areaCdf[triangle] = totalArea;
  }
  const watertight = meshIsWatertight(positions, indices);
  const empty = triangleCount === 0;
  const warning = watertight
    ? null
    : empty
      ? 'Surface has no non-degenerate triangles; overlap culling is disabled.'
      : 'Surface is open or non-manifold; buried-card overlap culling is disabled.';
  return {
    positions,
    indices,
    normals,
    triangleAreas,
    areaCdf,
    totalArea,
    bounds: transformedBounds,
    pivot,
    watertight,
    status: {
      overlapCulling: watertight ? 'enabled' : 'disabled-open-mesh',
      warning,
    },
    source: input.source ?? 'mesh',
  };
}

/** Applies an additional baked scale around the surface's current pivot. */
export function transformShrubSurface(
  surface: ShrubSurfaceMesh,
  scale: readonly [number, number, number],
  pivot: readonly [number, number, number] = surface.pivot,
): ShrubSurfaceMesh {
  return buildShrubSurface({
    positions: surface.positions,
    indices: surface.indices,
    normals: surface.normals,
    scale,
    pivot,
    source: surface.source,
  });
}

export interface ShrubSurfaceDisplaceOptions {
  /** Peak world-unit displacement along the vertex normal (±). */
  amplitude: number;
  /** Noise wavelength in world units. */
  scale: number;
  seed: number;
}

/** Seeded 3D lattice hash for the surface-displacement value noise. */
function displaceHash(x: number, y: number, z: number, seed: number): number {
  let value = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b9) ^ (seed >>> 0)) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35) >>> 0;
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function displaceValueNoise(x: number, y: number, z: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const tx = x - x0;
  const ty = y - y0;
  const tz = z - z0;
  const fade = (t: number) => t * t * (3 - 2 * t);
  const fx = fade(tx);
  const fy = fade(ty);
  const fz = fade(tz);
  let result = 0;
  for (let cz = 0; cz <= 1; cz++) {
    for (let cy = 0; cy <= 1; cy++) {
      for (let cx = 0; cx <= 1; cx++) {
        const weight =
          (cx === 1 ? fx : 1 - fx) * (cy === 1 ? fy : 1 - fy) * (cz === 1 ? fz : 1 - fz);
        result += displaceHash(x0 + cx, y0 + cy, z0 + cz, seed) * weight;
      }
    }
  }
  return result;
}

/**
 * Roughens a surface by displacing every vertex along its (welded-smooth)
 * normal with seeded 3D value noise. The noise is keyed on POSITION, so
 * seam-duplicated vertices move together and the mesh never cracks. The
 * pre-displacement normals are kept on the result: the silhouette turns
 * spiky while the band shading stays a soft painted volume. Pure — the
 * input surface is untouched.
 */
export function displaceShrubSurface(
  surface: ShrubSurfaceMesh,
  options: ShrubSurfaceDisplaceOptions,
): ShrubSurfaceMesh {
  const amplitude = options.amplitude;
  if (!(amplitude > 0)) return surface;
  const wavelength = Math.max(0.05, options.scale);
  const seed = options.seed >>> 0;
  const positions = new Float32Array(surface.positions.length);
  for (let vertex = 0; vertex < surface.positions.length / 3; vertex++) {
    const px = surface.positions[vertex * 3]!;
    const py = surface.positions[vertex * 3 + 1]!;
    const pz = surface.positions[vertex * 3 + 2]!;
    // Two octaves; sample coordinates come from the position (welded key).
    const sx = px / wavelength;
    const sy = py / wavelength;
    const sz = pz / wavelength;
    const noise =
      displaceValueNoise(sx, sy, sz, seed) * 0.68 +
      displaceValueNoise(sx * 2.13 + 7.7, sy * 2.13 + 3.1, sz * 2.13 + 5.9, seed ^ 0x51f7) * 0.32;
    const offset = (noise - 0.5) * 2 * amplitude;
    positions[vertex * 3] = px + surface.normals[vertex * 3]! * offset;
    positions[vertex * 3 + 1] = py + surface.normals[vertex * 3 + 1]! * offset;
    positions[vertex * 3 + 2] = pz + surface.normals[vertex * 3 + 2]! * offset;
  }
  return buildShrubSurface({
    positions,
    indices: surface.indices,
    normals: surface.normals,
    pivot: surface.pivot,
    source: surface.source,
  });
}

/** Projects a unit-space point onto the capsule implicit surface. */
function projectToCapsule(
  x: number,
  y: number,
  z: number,
  radius: number,
  axisHalf: number,
): ShrubVec3 {
  const cx = clamp(x, -axisHalf, axisHalf);
  const dx = x - cx;
  const length = Math.hypot(dx, y, z);
  if (length < 1e-9) return [cx + radius, 0, 0];
  const factor = radius / length;
  return [cx + dx * factor, y * factor, z * factor];
}

/**
 * Builds the existing octa-capsule as a generic transformed shrub surface.
 * Subdivision controls silhouette quality only; sampling density uses area.
 */
export function buildShrubCapsule(params: ShrubCapsuleParams): ShrubSurfaceMesh {
  const radius = Math.max(0.05, params.radius);
  const subdivisions = clamp(Math.round(params.subdivisions), 0, 5);
  const crossSections = clamp(Math.round(params.crossSections), 1, 12);
  const spacing = Math.max(0.01, params.sectionSpacing);
  const axisHalf = ((crossSections - 1) * spacing) / 2;

  let positions: number[] = [];
  let triangles: number[] = [];
  positions.push(-(axisHalf + radius), 0, 0);
  positions.push(axisHalf + radius, 0, 0);
  for (let section = 0; section < crossSections; section++) {
    const x = crossSections === 1 ? 0 : -axisHalf + section * spacing;
    positions.push(x, radius, 0, x, 0, radius, x, -radius, 0, x, 0, -radius);
  }
  const ringStart = (section: number) => 2 + section * 4;
  const first = ringStart(0);
  const last = ringStart(crossSections - 1);
  for (let corner = 0; corner < 4; corner++) {
    const a = first + corner;
    const b = first + ((corner + 1) % 4);
    triangles.push(0, b, a);
    const c = last + corner;
    const d = last + ((corner + 1) % 4);
    triangles.push(1, c, d);
  }
  for (let section = 0; section < crossSections - 1; section++) {
    const near = ringStart(section);
    const far = ringStart(section + 1);
    for (let corner = 0; corner < 4; corner++) {
      const next = (corner + 1) % 4;
      triangles.push(near + corner, far + corner, far + next);
      triangles.push(near + corner, far + next, near + next);
    }
  }

  for (let pass = 0; pass < subdivisions; pass++) {
    const midpointByEdge = new Map<string, number>();
    const nextTriangles: number[] = [];
    const midpoint = (a: number, b: number): number => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const existing = midpointByEdge.get(key);
      if (existing !== undefined) return existing;
      const index = positions.length / 3;
      positions.push(
        (positions[a * 3]! + positions[b * 3]!) / 2,
        (positions[a * 3 + 1]! + positions[b * 3 + 1]!) / 2,
        (positions[a * 3 + 2]! + positions[b * 3 + 2]!) / 2,
      );
      midpointByEdge.set(key, index);
      return index;
    };
    for (let offset = 0; offset < triangles.length; offset += 3) {
      const a = triangles[offset]!;
      const b = triangles[offset + 1]!;
      const c = triangles[offset + 2]!;
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      nextTriangles.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    triangles = nextTriangles;
  }

  const sourceNormals = new Float32Array(positions.length);
  for (let vertex = 0; vertex < positions.length / 3; vertex++) {
    const projected = projectToCapsule(
      positions[vertex * 3]!,
      positions[vertex * 3 + 1]!,
      positions[vertex * 3 + 2]!,
      radius,
      axisHalf,
    );
    positions[vertex * 3] = projected[0];
    positions[vertex * 3 + 1] = projected[1];
    positions[vertex * 3 + 2] = projected[2];
    const centerX = clamp(projected[0], -axisHalf, axisHalf);
    sourceNormals.set(
      normalize(projected[0] - centerX, projected[1], projected[2]),
      vertex * 3,
    );
  }
  const safeScale: ShrubVec3 = [
    Math.max(0.05, params.scale[0]),
    Math.max(0.05, params.scale[1]),
    Math.max(0.05, params.scale[2]),
  ];
  const surface = buildShrubSurface({
    positions,
    indices: triangles,
    normals: sourceNormals,
    scale: safeScale,
    pivot: [0, 0, 0],
    source: 'capsule',
  });
  return surface;
}

function radicalInverseBase2(index: number): number {
  let bits = index >>> 0;
  bits = ((bits << 16) | (bits >>> 16)) >>> 0;
  bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0;
  bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0;
  bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0;
  bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0;
  return bits / 4294967296;
}

/**
 * Deterministic equal-area stratified surface sampling with smooth,
 * interpolated source normals.
 */
export function sampleShrubSurfaceSamples(
  surface: ShrubSurfaceMesh,
  options: ShrubSurfaceSampleOptions,
): ShrubSurfaceSamples {
  const count = Math.max(0, Math.round(Math.max(0, options.density) * surface.totalArea));
  const anchors = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const triangleIndices =
    options.includeTriangleIndices === false ? undefined : new Uint32Array(count);
  if (count === 0 || surface.totalArea <= 0 || surface.indices.length === 0) {
    return { anchors, normals, ...(triangleIndices ? { triangleIndices } : {}), count: 0 };
  }
  const jitter = clamp(options.distributionJitter ?? 0.5, 0, 1);
  const random = seededRandom(options.seed ^ 0x65f4a);
  const rotationU = cardHash(0, options.seed ^ 0xbad5);
  const rotationV = cardHash(1, options.seed ^ 0xf17d);
  // Equal-area strata are ordered and never overlap, so sample targets are
  // monotonic. Advancing one CDF cursor is O(samples + triangles), while a
  // binary search per sample was O(samples · log(triangles)).
  let triangle = 0;
  for (let sample = 0; sample < count; sample++) {
    const stratumOffset = 0.5 + (random() - 0.5) * jitter;
    const target = ((sample + stratumOffset) / count) * surface.totalArea;
    while (
      triangle < surface.areaCdf.length - 1 &&
      surface.areaCdf[triangle]! < target
    ) {
      triangle++;
    }
    if (triangleIndices) triangleIndices[sample] = triangle;
    const a = surface.indices[triangle * 3]!;
    const b = surface.indices[triangle * 3 + 1]!;
    const c = surface.indices[triangle * 3 + 2]!;

    // Low-discrepancy barycentrics, blended with seeded random barycentrics.
    const lowA = (radicalInverseBase2(sample + 1) + rotationU) % 1;
    const lowB = ((sample + 0.5) * 0.6180339887498949 + rotationV) % 1;
    const randomA = random();
    const randomB = random();
    const r1 = lowA + (randomA - lowA) * jitter;
    const r2 = lowB + (randomB - lowB) * jitter;
    const root = Math.sqrt(clamp(r1, 0, 1));
    const wa = 1 - root;
    const wb = root * (1 - r2);
    const wc = root * r2;
    for (const axis of AXES) {
      anchors[sample * 3 + axis] =
        surface.positions[a * 3 + axis]! * wa +
        surface.positions[b * 3 + axis]! * wb +
        surface.positions[c * 3 + axis]! * wc;
    }
    const normal = normalize(
      surface.normals[a * 3]! * wa +
        surface.normals[b * 3]! * wb +
        surface.normals[c * 3]! * wc,
      surface.normals[a * 3 + 1]! * wa +
        surface.normals[b * 3 + 1]! * wb +
        surface.normals[c * 3 + 1]! * wc,
      surface.normals[a * 3 + 2]! * wa +
        surface.normals[b * 3 + 2]! * wb +
        surface.normals[c * 3 + 2]! * wc,
    );
    normals.set(normal, sample * 3);
  }
  return { anchors, normals, ...(triangleIndices ? { triangleIndices } : {}), count };
}

/** Compatibility helper returning positions only. */
export function sampleShrubSurface(
  surface: ShrubSurfaceMesh,
  density: number,
  seed: number,
): Float32Array {
  return sampleShrubSurfaceSamples(surface, {
    density,
    seed,
    includeTriangleIndices: false,
  }).anchors;
}

/**
 * Stacks lobes into a tapered, slightly irregular cluster. Density generation
 * remains independent: each lobe later contributes surfaceArea × scale².
 */
export function buildShrubStack(params: BuildShrubStackParams): ShrubClusterData {
  const levels = clamp(Math.round(params.levels), 1, MAX_SHRUB_LOBES);
  const random = seededRandom(params.seed ^ 0xc105);
  const baseRadius = Math.max(0.05, params.baseRadius);
  const lobes: ShrubLobe[] = [{ center: [0, 0, 0], scale: 1 }];
  for (let level = 1; level < levels; level++) {
    const previous = lobes[level - 1]!;
    const scale = Math.max(0.25, previous.scale * clamp(params.decay, 0.5, 0.95));
    const step =
      baseRadius * (previous.scale + scale) * 0.5 * (0.5 + 0.7 * clamp(params.lift, 0, 1));
    const jitterRadius = baseRadius * scale * Math.max(0, params.spread) * 0.45 * random();
    const azimuth = random() * Math.PI * 2;
    lobes.push({
      center: [
        previous.center[0] + Math.cos(azimuth) * jitterRadius,
        previous.center[1] + step,
        previous.center[2] + Math.sin(azimuth) * jitterRadius,
      ],
      scale,
    });
  }
  const mid: ShrubVec3 = [0, 0, 0];
  for (const lobe of lobes) {
    mid[0] += lobe.center[0] / lobes.length;
    mid[1] += lobe.center[1] / lobes.length;
    mid[2] += lobe.center[2] / lobes.length;
  }
  let extent = baseRadius;
  for (const lobe of lobes) {
    extent = Math.max(
      extent,
      Math.hypot(
        lobe.center[0] - mid[0],
        lobe.center[1] - mid[1],
        lobe.center[2] - mid[2],
      ) + baseRadius * lobe.scale,
    );
  }
  return { lobes, mid, extent };
}

interface TriangleBounds {
  min: ShrubVec3;
  max: ShrubVec3;
  center: ShrubVec3;
  triangle: number;
}

type TriangleBvh =
  | { min: ShrubVec3; max: ShrubVec3; triangles: Uint32Array }
  | { min: ShrubVec3; max: ShrubVec3; left: TriangleBvh; right: TriangleBvh };

/**
 * A surface may contain several disconnected closed shells. Keeping one BVH
 * per welded edge-connected component lets containment use union semantics
 * instead of accidentally XORing nested/overlapping shells.
 */
const componentBvhsBySurface = new WeakMap<ShrubSurfaceMesh, readonly TriangleBvh[]>();

function triangleBounds(surface: ShrubSurfaceMesh, triangle: number): TriangleBounds {
  const min: ShrubVec3 = [Infinity, Infinity, Infinity];
  const max: ShrubVec3 = [-Infinity, -Infinity, -Infinity];
  for (let corner = 0; corner < 3; corner++) {
    const vertex = surface.indices[triangle * 3 + corner]!;
    for (const axis of AXES) {
      const value = surface.positions[vertex * 3 + axis]!;
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  return {
    min,
    max,
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    triangle,
  };
}

function buildTriangleBvh(entries: TriangleBounds[]): TriangleBvh {
  const min: ShrubVec3 = [Infinity, Infinity, Infinity];
  const max: ShrubVec3 = [-Infinity, -Infinity, -Infinity];
  for (const entry of entries) {
    for (const axis of AXES) {
      min[axis] = Math.min(min[axis], entry.min[axis]);
      max[axis] = Math.max(max[axis], entry.max[axis]);
    }
  }
  if (entries.length <= 12) {
    return { min, max, triangles: Uint32Array.from(entries.map((entry) => entry.triangle)) };
  }
  const spans: ShrubVec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const axis = spans[1] > spans[0] ? (spans[2] > spans[1] ? 2 : 1) : (spans[2] > spans[0] ? 2 : 0);
  entries.sort((a, b) => a.center[axis] - b.center[axis]);
  const middle = Math.floor(entries.length / 2);
  return {
    min,
    max,
    left: buildTriangleBvh(entries.slice(0, middle)),
    right: buildTriangleBvh(entries.slice(middle)),
  };
}

function triangleComponents(surface: ShrubSurfaceMesh): number[][] {
  const triangleCount = surface.indices.length / 3;
  const parent = Int32Array.from({ length: triangleCount }, (_, triangle) => triangle);
  const find = (triangle: number): number => {
    let root = triangle;
    while (parent[root]! !== root) root = parent[root]!;
    while (parent[triangle]! !== triangle) {
      const next = parent[triangle]!;
      parent[triangle] = root;
      triangle = next;
    }
    return root;
  };
  const union = (a: number, b: number): void => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent[rootB] = rootA;
  };

  const topology = weldedTopologyFor(surface.positions);
  const firstTriangleByEdge = new Map<number, number>();
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const a = surface.indices[triangle * 3]!;
    const b = surface.indices[triangle * 3 + 1]!;
    const c = surface.indices[triangle * 3 + 2]!;
    let key = weldedEdgeKey(topology, a, b);
    let adjacent = firstTriangleByEdge.get(key);
    if (adjacent === undefined) firstTriangleByEdge.set(key, triangle);
    else union(triangle, adjacent);
    key = weldedEdgeKey(topology, b, c);
    adjacent = firstTriangleByEdge.get(key);
    if (adjacent === undefined) firstTriangleByEdge.set(key, triangle);
    else union(triangle, adjacent);
    key = weldedEdgeKey(topology, c, a);
    adjacent = firstTriangleByEdge.get(key);
    if (adjacent === undefined) firstTriangleByEdge.set(key, triangle);
    else union(triangle, adjacent);
  }

  const components = new Map<number, number[]>();
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const root = find(triangle);
    const component = components.get(root);
    if (component === undefined) components.set(root, [triangle]);
    else component.push(triangle);
  }
  return [...components.values()];
}

function componentBvhsFor(surface: ShrubSurfaceMesh): readonly TriangleBvh[] {
  if (surface.indices.length === 0) return [];
  const existing = componentBvhsBySurface.get(surface);
  if (existing !== undefined) return existing;
  const built = triangleComponents(surface).map((component) =>
    buildTriangleBvh(component.map((triangle) => triangleBounds(surface, triangle))),
  );
  componentBvhsBySurface.set(surface, built);
  return built;
}

const CONTAINMENT_RAY: ShrubVec3 = normalize(1, 0.000371, 0.000619);

function rayHitsBounds(origin: ShrubVec3, node: TriangleBvh): boolean {
  let near = 0;
  let far = Infinity;
  for (const axis of AXES) {
    const inverse = 1 / CONTAINMENT_RAY[axis];
    let a = (node.min[axis] - origin[axis]) * inverse;
    let b = (node.max[axis] - origin[axis]) * inverse;
    if (a > b) [a, b] = [b, a];
    near = Math.max(near, a);
    far = Math.min(far, b);
    if (far < near) return false;
  }
  return far > 1e-8;
}

function rayTriangleDistance(
  surface: ShrubSurfaceMesh,
  triangle: number,
  origin: ShrubVec3,
): number | null {
  const a = surface.indices[triangle * 3]!;
  const b = surface.indices[triangle * 3 + 1]!;
  const c = surface.indices[triangle * 3 + 2]!;
  const ax = surface.positions[a * 3]!;
  const ay = surface.positions[a * 3 + 1]!;
  const az = surface.positions[a * 3 + 2]!;
  const edge1: ShrubVec3 = [
    surface.positions[b * 3]! - ax,
    surface.positions[b * 3 + 1]! - ay,
    surface.positions[b * 3 + 2]! - az,
  ];
  const edge2: ShrubVec3 = [
    surface.positions[c * 3]! - ax,
    surface.positions[c * 3 + 1]! - ay,
    surface.positions[c * 3 + 2]! - az,
  ];
  const p: ShrubVec3 = [
    CONTAINMENT_RAY[1] * edge2[2] - CONTAINMENT_RAY[2] * edge2[1],
    CONTAINMENT_RAY[2] * edge2[0] - CONTAINMENT_RAY[0] * edge2[2],
    CONTAINMENT_RAY[0] * edge2[1] - CONTAINMENT_RAY[1] * edge2[0],
  ];
  const determinant = edge1[0] * p[0] + edge1[1] * p[1] + edge1[2] * p[2];
  if (Math.abs(determinant) < 1e-10) return null;
  const inverse = 1 / determinant;
  const t: ShrubVec3 = [origin[0] - ax, origin[1] - ay, origin[2] - az];
  const u = (t[0] * p[0] + t[1] * p[1] + t[2] * p[2]) * inverse;
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const q: ShrubVec3 = [
    t[1] * edge1[2] - t[2] * edge1[1],
    t[2] * edge1[0] - t[0] * edge1[2],
    t[0] * edge1[1] - t[1] * edge1[0],
  ];
  const v =
    (CONTAINMENT_RAY[0] * q[0] +
      CONTAINMENT_RAY[1] * q[1] +
      CONTAINMENT_RAY[2] * q[2]) *
    inverse;
  if (v < -1e-9 || u + v > 1 + 1e-9) return null;
  const distance = (edge2[0] * q[0] + edge2[1] * q[1] + edge2[2] * q[2]) * inverse;
  return distance > 1e-8 ? distance : null;
}

function countRayIntersections(
  surface: ShrubSurfaceMesh,
  node: TriangleBvh,
  point: ShrubVec3,
): number {
  if (!rayHitsBounds(point, node)) return 0;
  if ('triangles' in node) {
    let count = 0;
    for (const triangle of node.triangles) {
      if (rayTriangleDistance(surface, triangle, point) !== null) count++;
    }
    return count;
  }
  return (
    countRayIntersections(surface, node.left, point) +
    countRayIntersections(surface, node.right, point)
  );
}

/** Union-of-shells closed-mesh containment test used for sibling-lobe culling. */
export function pointInsideShrubSurface(
  surface: ShrubSurfaceMesh,
  point: readonly [number, number, number],
): boolean {
  if (!surface.watertight) return false;
  const epsilon = 1e-7;
  if (
    point[0] <= surface.bounds.min[0] + epsilon ||
    point[0] >= surface.bounds.max[0] - epsilon ||
    point[1] <= surface.bounds.min[1] + epsilon ||
    point[1] >= surface.bounds.max[1] - epsilon ||
    point[2] <= surface.bounds.min[2] + epsilon ||
    point[2] >= surface.bounds.max[2] - epsilon
  ) {
    return false;
  }
  const localPoint: ShrubVec3 = [point[0], point[1], point[2]];
  for (const component of componentBvhsFor(surface)) {
    if (countRayIntersections(surface, component, localPoint) % 2 === 1) return true;
  }
  return false;
}

/**
 * Samples every lobe at density × transformed area × lobe.scale². For closed
 * source surfaces, anchors buried inside sibling lobes are rejected.
 */
export function sampleShrubClusterSurface(
  surface: ShrubSurfaceMesh,
  cluster: ShrubClusterData,
  options: ShrubClusterSampleOptions,
): ShrubClusterSamples {
  const anchors: number[] = [];
  const normals: number[] = [];
  const lobeIndices: number[] = [];
  const pokeRandom = seededRandom(options.seed ^ 0x90c7);
  const cullingRequested = options.cullBuried ?? true;
  const overlapCulling: ShrubOverlapCullingStatus = !cullingRequested
    ? 'disabled-by-option'
    : surface.watertight
      ? 'enabled'
      : 'disabled-open-mesh';
  const warning =
    overlapCulling === 'disabled-open-mesh'
      ? surface.status.warning
      : null;
  for (let lobeIndex = 0; lobeIndex < cluster.lobes.length; lobeIndex++) {
    const lobe = cluster.lobes[lobeIndex]!;
    const samples = sampleShrubSurfaceSamples(surface, {
      density: Math.max(0, options.density) * lobe.scale * lobe.scale,
      seed: options.seed ^ Math.imul(lobeIndex + 1, 0x9d7),
      distributionJitter: options.distributionJitter,
      includeTriangleIndices: false,
    });
    for (let sample = 0; sample < samples.count; sample++) {
      let x = samples.anchors[sample * 3]! * lobe.scale + lobe.center[0];
      let y = samples.anchors[sample * 3 + 1]! * lobe.scale + lobe.center[1];
      let z = samples.anchors[sample * 3 + 2]! * lobe.scale + lobe.center[2];
      const nx = samples.normals[sample * 3]!;
      const ny = samples.normals[sample * 3 + 1]!;
      const nz = samples.normals[sample * 3 + 2]!;
      let buried = false;
      if (overlapCulling === 'enabled') {
        for (let other = 0; other < cluster.lobes.length && !buried; other++) {
          if (other === lobeIndex) continue;
          const sibling = cluster.lobes[other]!;
          const siblingPoint: ShrubVec3 = [
            (x - sibling.center[0]) / sibling.scale,
            (y - sibling.center[1]) / sibling.scale,
            (z - sibling.center[2]) / sibling.scale,
          ];
          buried = pointInsideShrubSurface(surface, siblingPoint);
        }
      }
      if (buried) continue;
      const pointiness = Math.max(0, options.pointiness ?? 0) * pokeRandom() ** 2;
      const signedJitter = (pokeRandom() * 2 - 1) * Math.max(0, options.offsetJitter ?? 0);
      const offset = (options.surfaceOffset ?? 0) + signedJitter + pointiness;
      x += nx * offset;
      y += ny * offset;
      z += nz * offset;
      anchors.push(x, y, z);
      normals.push(nx, ny, nz);
      lobeIndices.push(lobeIndex);
    }
  }
  return {
    anchors: Float32Array.from(anchors),
    normals: Float32Array.from(normals),
    lobeIndices: Float32Array.from(lobeIndices),
    count: lobeIndices.length,
    overlapCulling,
    warning,
  };
}

/** Corner sign order shared by every card: (-,-), (+,-), (+,+), (-,+). */
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

interface CollapsedQuadOptions {
  samples: ShrubClusterSamples;
  centerY: number;
  half: number;
  sizeJitter: number;
  rollJitterDegrees: number;
  seed: number;
}

function buildCollapsedQuads(options: CollapsedQuadOptions): ShrubTemplateData {
  const cardCount = options.samples.count;
  const positions = new Float32Array(cardCount * 4 * 3);
  const anchorNormals = new Float32Array(cardCount * 4 * 3);
  const uvs = new Float32Array(cardCount * 4 * 2);
  const corners = new Float32Array(cardCount * 4 * 2);
  const cardRandoms = new Float32Array(cardCount * 4);
  const lobeIndices = new Float32Array(cardCount * 4);
  const indices = new Uint32Array(cardCount * 6);
  const sizeJitter = clamp(options.sizeJitter, 0, 1);
  const rollRadians = Math.max(0, options.rollJitterDegrees) * Math.PI / 180;

  for (let card = 0; card < cardCount; card++) {
    const anchorX = options.samples.anchors[card * 3]!;
    const anchorY = options.samples.anchors[card * 3 + 1]! + options.centerY;
    const anchorZ = options.samples.anchors[card * 3 + 2]!;
    const nx = options.samples.normals[card * 3]!;
    const ny = options.samples.normals[card * 3 + 1]!;
    const nz = options.samples.normals[card * 3 + 2]!;
    const random = cardHash(card, options.seed);
    const sizeRandom = cardHash(card, options.seed ^ 0x3fd1) * 2 - 1;
    const size = options.half * Math.max(0.05, 1 + sizeRandom * sizeJitter);
    const rollRandom = cardHash(card, options.seed ^ 0x2b7d) * 2 - 1;
    const roll = rollRandom * rollRadians;
    const cosRoll = Math.cos(roll);
    const sinRoll = Math.sin(roll);
    for (let vertex = 0; vertex < 4; vertex++) {
      const [su, sv] = CORNERS[vertex]!;
      const vertexIndex = card * 4 + vertex;
      positions.set([anchorX, anchorY, anchorZ], vertexIndex * 3);
      anchorNormals.set([nx, ny, nz], vertexIndex * 3);
      corners[vertexIndex * 2] = (su * cosRoll - sv * sinRoll) * size;
      corners[vertexIndex * 2 + 1] = (su * sinRoll + sv * cosRoll) * size;
      uvs[vertexIndex * 2] = su * 0.5 + 0.5;
      uvs[vertexIndex * 2 + 1] = sv * 0.5 + 0.5;
      cardRandoms[vertexIndex] = random;
      lobeIndices[vertexIndex] = options.samples.lobeIndices[card] ?? 0;
    }
    const base = card * 4;
    const indexBase = card * 6;
    indices.set([base, base + 1, base + 2, base, base + 2, base + 3], indexBase);
  }

  return {
    positions,
    anchorNormals,
    uvs,
    corners,
    cardRandoms,
    lobeIndices,
    indices,
    cardCount,
    overlapCulling: options.samples.overlapCulling,
    warning: options.samples.warning,
  };
}

/** The fuzzy paint-card shell over the cluster's visible union surface. */
export function buildShrubTemplate(
  surface: ShrubSurfaceMesh,
  cluster: ShrubClusterData,
  params: ShrubCardTemplateParams,
): ShrubTemplateData {
  const samples = sampleShrubClusterSurface(surface, cluster, {
    density: params.tuftDensity,
    seed: params.seed ^ 0xdab5,
    distributionJitter: params.distributionJitter,
    pointiness: params.pointiness,
    surfaceOffset: params.surfaceOffset,
    offsetJitter: params.offsetJitter,
  });
  return buildCollapsedQuads({
    samples,
    centerY: Math.max(0, params.centerY),
    half: Math.max(0.02, params.tuftSize) / 2,
    sizeJitter: params.tuftSizeJitter ?? 0,
    rollJitterDegrees: params.cardRollJitterDegrees ?? 0,
    seed: params.seed,
  });
}

/** The highlight-leaf shell, using the same generic surface pipeline. */
export function buildShrubLeafTemplate(
  surface: ShrubSurfaceMesh,
  cluster: ShrubClusterData,
  params: ShrubLeafTemplateParams,
): ShrubTemplateData {
  const samples = sampleShrubClusterSurface(surface, cluster, {
    density: params.leafDensity,
    seed: params.seed ^ 0x1eaf,
    distributionJitter: params.distributionJitter,
    pointiness: Math.max(0, params.pointiness ?? 0) * 0.5,
    surfaceOffset: params.surfaceOffset,
    offsetJitter: params.offsetJitter,
  });
  return buildCollapsedQuads({
    samples,
    centerY: Math.max(0, params.centerY),
    half: Math.max(0.02, params.leafSize) / 2,
    sizeJitter: params.leafSizeJitter ?? 0,
    rollJitterDegrees: params.leafRollJitterDegrees ?? 0,
    seed: params.seed ^ 0x77e1,
  });
}

/**
 * Solid filler for a cluster. Core positions and real source normals are
 * copied per lobe; consumers no longer need an analytic capsule normal.
 */
export function buildShrubClusterCore(
  surface: ShrubSurfaceMesh,
  cluster: ShrubClusterData,
  coreScale: number,
  centerY: number,
  inset = 0,
): {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  lobeIndices: Float32Array;
} {
  const vertexCount = surface.positions.length / 3;
  const lobeCount = cluster.lobes.length;
  const positions = new Float32Array(vertexCount * lobeCount * 3);
  const normals = new Float32Array(vertexCount * lobeCount * 3);
  const lobeIndices = new Float32Array(vertexCount * lobeCount);
  const indices = new Uint32Array(surface.indices.length * lobeCount);
  for (let lobeIndex = 0; lobeIndex < lobeCount; lobeIndex++) {
    const lobe = cluster.lobes[lobeIndex]!;
    const factor = lobe.scale * clamp(coreScale, 0.01, 1);
    const vertexBase = lobeIndex * vertexCount;
    for (let vertex = 0; vertex < vertexCount; vertex++) {
      const target = (vertexBase + vertex) * 3;
      // The world-unit inset tucks the core edge behind the card cloud; on
      // thin hull fins the two walls pass each other, invert, and get
      // backface-culled — exactly the naked-fin fix.
      positions[target] =
        (surface.positions[vertex * 3]! - surface.normals[vertex * 3]! * inset) * factor +
        lobe.center[0];
      positions[target + 1] =
        (surface.positions[vertex * 3 + 1]! - surface.normals[vertex * 3 + 1]! * inset) * factor +
        lobe.center[1] +
        centerY;
      positions[target + 2] =
        (surface.positions[vertex * 3 + 2]! - surface.normals[vertex * 3 + 2]! * inset) * factor +
        lobe.center[2];
      normals.set(surface.normals.subarray(vertex * 3, vertex * 3 + 3), target);
      lobeIndices[vertexBase + vertex] = lobeIndex;
    }
    const indexBase = lobeIndex * surface.indices.length;
    for (let index = 0; index < surface.indices.length; index++) {
      indices[indexBase + index] = surface.indices[index]! + vertexBase;
    }
  }
  return { positions, normals, indices, lobeIndices };
}
