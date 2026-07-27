// ---------------------------------------------------------------------------
// Shrub canopy composition (v11): turns the density field's white patches
// into organic vegetation via BRANCH GROWTH. Patches are detected on a
// raster grid; seeds plant across each patch; virtual branches grow from
// every seed toward the light (up + outward) for a few rounds, capped by
// their independently sampled height field; the branch TIPS condense into clumps — nearby tips
// fuse into bigger ones — with a configurable tendency toward ovals aligned
// with their growth direction. The skeleton segments are returned too: the
// future tree milestone skins trunks/branches from the same growth. Pure
// CPU module: deterministic and unit-testable.
// ---------------------------------------------------------------------------

export interface ShrubPatch {
  /** Grid cell indices (row-major) belonging to this patch. */
  cells: number[];
  /** World-space midpoint of the patch footprint. */
  mid: [number, number, number];
  /** Bounding radius of the patch (world units, horizontal). */
  extent: number;
  /** Peak field value inside the patch. */
  peakValue: number;
}

export interface ShrubPlacementSpec {
  /** Ground-plane position (y = vertical offset above the terrain). */
  position: [number, number, number];
  /** Uniform instance scale. */
  scale: number;
  /** Yaw around Y in radians. */
  yaw: number;
  /** Small outward tilt (pitch around the local Z after yaw), radians. */
  tilt: number;
  /** Stack tier (1-based) for round shrubs; ovals always use tier 1. */
  tier: number;
  shape: 'round' | 'oval';
}

interface PatchGrid {
  resolution: number;
  cellSize: number;
  /** Clamped field value per cell (row-major). */
  values: Float32Array;
  /** Patch id per cell (-1 = below threshold). */
  patchIds: Int32Array;
  /** Distance to the patch edge per cell, in world units. */
  edgeDistance: Float32Array;
  fieldSize: number;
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

function cellToWorld(grid: PatchGrid, cell: number): [number, number] {
  const column = cell % grid.resolution;
  const row = Math.floor(cell / grid.resolution);
  return [
    -grid.fieldSize / 2 + (column + 0.5) * grid.cellSize,
    -grid.fieldSize / 2 + (row + 0.5) * grid.cellSize,
  ];
}

/**
 * Rasters the field, flood-fills connected bright regions, and computes a
 * two-pass chamfer distance-to-edge for hemisphere fitting.
 */
export function detectShrubPatches(
  sampleField: (x: number, z: number) => number,
  fieldSize: number,
  threshold = 0.05,
  resolution = 96,
): { patches: ShrubPatch[]; grid: PatchGrid } {
  const cellSize = fieldSize / resolution;
  const values = new Float32Array(resolution * resolution);
  const patchIds = new Int32Array(resolution * resolution).fill(-1);
  for (let row = 0; row < resolution; row++) {
    for (let column = 0; column < resolution; column++) {
      const x = -fieldSize / 2 + (column + 0.5) * cellSize;
      const z = -fieldSize / 2 + (row + 0.5) * cellSize;
      values[row * resolution + column] = Math.max(0, Math.min(1, sampleField(x, z)));
    }
  }

  // Flood fill 4-neighbour components above the threshold.
  const patches: ShrubPatch[] = [];
  const stack: number[] = [];
  for (let start = 0; start < values.length; start++) {
    if (values[start]! < threshold || patchIds[start] !== -1) continue;
    const id = patches.length;
    const cells: number[] = [];
    stack.push(start);
    patchIds[start] = id;
    while (stack.length > 0) {
      const cell = stack.pop()!;
      cells.push(cell);
      const column = cell % resolution;
      const row = Math.floor(cell / resolution);
      const neighbours = [
        column > 0 ? cell - 1 : -1,
        column < resolution - 1 ? cell + 1 : -1,
        row > 0 ? cell - resolution : -1,
        row < resolution - 1 ? cell + resolution : -1,
      ];
      for (const neighbour of neighbours) {
        if (neighbour < 0 || patchIds[neighbour] !== -1 || values[neighbour]! < threshold) continue;
        patchIds[neighbour] = id;
        stack.push(neighbour);
      }
    }
    patches.push({ cells, mid: [0, 0, 0], extent: 0, peakValue: 0 });
  }

  // Chamfer distance to the patch edge (in cells, then scaled to world).
  const distance = new Float32Array(values.length);
  for (let cell = 0; cell < values.length; cell++) {
    distance[cell] = patchIds[cell] === -1 ? 0 : Number.MAX_SAFE_INTEGER;
  }
  const relax = (cell: number, from: number, cost: number) => {
    if (from < 0) {
      distance[cell] = Math.min(distance[cell]!, cost);
      return;
    }
    distance[cell] = Math.min(distance[cell]!, distance[from]! + cost);
  };
  for (let row = 0; row < resolution; row++) {
    for (let column = 0; column < resolution; column++) {
      const cell = row * resolution + column;
      if (patchIds[cell] === -1) continue;
      // Outside-the-grid counts as edge.
      relax(cell, column > 0 ? cell - 1 : -1, column > 0 ? 1 : 0.5);
      relax(cell, row > 0 ? cell - resolution : -1, row > 0 ? 1 : 0.5);
    }
  }
  for (let row = resolution - 1; row >= 0; row--) {
    for (let column = resolution - 1; column >= 0; column--) {
      const cell = row * resolution + column;
      if (patchIds[cell] === -1) continue;
      relax(cell, column < resolution - 1 ? cell + 1 : -1, column < resolution - 1 ? 1 : 0.5);
      relax(cell, row < resolution - 1 ? cell + resolution : -1, row < resolution - 1 ? 1 : 0.5);
    }
  }
  const edgeDistance = new Float32Array(values.length);
  for (let cell = 0; cell < values.length; cell++) {
    edgeDistance[cell] = distance[cell]! * cellSize;
  }

  const grid: PatchGrid = { resolution, cellSize, values, patchIds, edgeDistance, fieldSize };

  // Patch stats: mid, extent, peak.
  for (let index = 0; index < patches.length; index++) {
    const patch = patches[index]!;
    let sumX = 0;
    let sumZ = 0;
    for (const cell of patch.cells) {
      const [x, z] = cellToWorld(grid, cell);
      sumX += x;
      sumZ += z;
      patch.peakValue = Math.max(patch.peakValue, grid.values[cell]!);
    }
    const midX = sumX / patch.cells.length;
    const midZ = sumZ / patch.cells.length;
    let extent = grid.cellSize;
    for (const cell of patch.cells) {
      const [x, z] = cellToWorld(grid, cell);
      extent = Math.max(extent, Math.hypot(x - midX, z - midZ));
    }
    patch.mid = [midX, 0, midZ];
    patch.extent = extent;
  }

  return { patches, grid };
}

export interface PlantSeedsOptions {
  /** Minimum world-unit separation between growth seeds. */
  spacing: number;
}

export interface ShrubSeed {
  position: [number, number];
}

/**
 * Plants growth seeds inside a patch: greedy picks of the best cells
 * (bright AND far from the edge), spaced at least `spacing` apart — bigger
 * patches naturally get more seeds. Deterministic (grid order breaks ties).
 */
export function plantPatchSeeds(
  patch: ShrubPatch,
  grid: PatchGrid,
  options: PlantSeedsOptions,
): ShrubSeed[] {
  const spacing = Math.max(0.5, options.spacing);
  const seeds: ShrubSeed[] = [];
  const scored = patch.cells
    .map((cell) => ({ cell, score: grid.values[cell]! * grid.edgeDistance[cell]! }))
    .sort((a, b) => b.score - a.score || a.cell - b.cell);
  for (const { cell, score } of scored) {
    if (seeds.length >= 12 || score <= 0) break;
    const [x, z] = cellToWorld(grid, cell);
    const crowded = seeds.some(
      (seed) => Math.hypot(seed.position[0] - x, seed.position[1] - z) < spacing,
    );
    if (crowded) continue;
    seeds.push({ position: [x, z] });
  }
  if (seeds.length === 0 && patch.cells.length > 0) {
    const [x, z] = cellToWorld(grid, patch.cells[0]!);
    seeds.push({ position: [x, z] });
  }
  return seeds;
}

/**
 * Spatial hash of accepted growth positions, shared across every seed in a
 * patch so branches COMPETE for space (the space-colonization fix for tips
 * piling into the same spot). Cell size = the crowding radius; a candidate
 * is crowded when any accepted point sits within that radius.
 */
export class BranchCrowdIndex {
  private readonly cells = new Map<string, number[]>();

  constructor(readonly radius: number) {}

  private key(x: number, y: number, z: number): string {
    const r = this.radius;
    return `${Math.floor(x / r)}:${Math.floor(y / r)}:${Math.floor(z / r)}`;
  }

  /**
   * True when any accepted point sits within the radius. `exclude` skips
   * one stored point (a tip's own parent — always one short step behind
   * the candidate, so it must not count as a competitor).
   */
  isCrowded(point: [number, number, number], exclude?: [number, number, number]): boolean {
    const r = this.radius;
    const cx = Math.floor(point[0] / r);
    const cy = Math.floor(point[1] / r);
    const cz = Math.floor(point[2] / r);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = this.cells.get(`${cx + dx}:${cy + dy}:${cz + dz}`);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i += 3) {
            if (
              exclude &&
              Math.abs(bucket[i]! - exclude[0]) < 1e-5 &&
              Math.abs(bucket[i + 1]! - exclude[1]) < 1e-5 &&
              Math.abs(bucket[i + 2]! - exclude[2]) < 1e-5
            ) {
              continue;
            }
            const distance = Math.hypot(
              bucket[i]! - point[0],
              bucket[i + 1]! - point[1],
              bucket[i + 2]! - point[2],
            );
            if (distance < r) return true;
          }
        }
      }
    }
    return false;
  }

  insert(point: [number, number, number]): void {
    const key = this.key(point[0], point[1], point[2]);
    let bucket = this.cells.get(key);
    if (!bucket) {
      bucket = [];
      this.cells.set(key, bucket);
    }
    bucket.push(point[0], point[1], point[2]);
  }
}

export interface BranchGrowthOptions {
  /** Growth rounds; each round every active tip extends and may split. */
  iterations: number;
  /** Cone/variety of growth directions (0 = straight, 1 = wild). */
  spread: number;
  /** Sun-seeking bias: low = sprawling shrub, high = tree-like reach. */
  lift: number;
  /** First segment length; decays ×0.8 per round. */
  stepLength: number;
  /** Resolved world-space ceiling for this seed. */
  heightCap: number;
  /**
   * Ground-hugging tendency (shrub personality): high tips arch over and
   * crawl outward-downward instead of reaching up, and hitting the height
   * cap deflects growth sideways instead of stopping it. 0 = legacy
   * sun-seeking growth (byte-identical output and RNG stream).
   */
  settle?: number | undefined;
  /**
   * Optional shared space-competition index: candidate extensions landing
   * within its radius of any accepted point stop growing (the tip still
   * becomes a canopy tip at its last position). Omit for legacy growth —
   * the RNG stream is identical either way.
   */
  crowding?: BranchCrowdIndex | undefined;
  rng: () => number;
}

export interface BranchSegment {
  from: [number, number, number];
  to: [number, number, number];
  generation: number;
}

export interface BranchTip {
  position: [number, number, number];
  direction: [number, number, number];
  generation: number;
}

export interface BranchSkeleton {
  segments: BranchSegment[];
  tips: BranchTip[];
}

/** Active tip cap: branching halves above 12 and stops at the cap. */
const MAX_ACTIVE_TIPS = 24;

/**
 * Grows a VIRTUAL branch skeleton from a seed toward the light: each round
 * every tip extends along its direction pulled up by `lift` (phototropism)
 * and outward from the seed (light-seeking spread), and may fork. Nothing
 * here renders in v11 — clumps condense on the TIPS — but the returned
 * segments are the future tree trunk/branch skeleton.
 */
export function growBranchSkeleton(
  seedPoint: [number, number],
  options: BranchGrowthOptions,
): BranchSkeleton {
  const { rng } = options;
  const spread = Math.max(0, Math.min(1, options.spread));
  const lift = Math.max(0, Math.min(1, options.lift));
  const iterations = Math.max(1, Math.min(6, Math.round(options.iterations)));
  const heightCap = Math.max(0, options.heightCap);
  if (heightCap <= 1e-6) return { segments: [], tips: [] };
  const settle = Math.max(0, Math.min(1, options.settle ?? 0));
  const budget = heightCap;
  const segments: BranchSegment[] = [];
  interface Active {
    position: [number, number, number];
    direction: [number, number, number];
    generation: number;
  }
  const crowding = options.crowding;
  crowding?.insert([seedPoint[0], 0, seedPoint[1]]);
  const startLean = (rng() - 0.5) * 0.5;
  const startAzimuth = rng() * Math.PI * 2;
  let active: Active[] = [
    {
      position: [seedPoint[0], 0, seedPoint[1]],
      direction: [
        Math.cos(startAzimuth) * Math.sin(Math.abs(startLean)),
        Math.cos(startLean),
        Math.sin(startAzimuth) * Math.sin(Math.abs(startLean)),
      ],
      generation: 0,
    },
  ];
  const stopped: Active[] = [];
  let step = Math.max(0.2, options.stepLength);
  for (let round = 0; round < iterations; round++) {
    const next: Active[] = [];
    for (const tip of active) {
      const forks = (() => {
        if (active.length + next.length >= MAX_ACTIVE_TIPS) return 1;
        const probability = active.length > 12 ? 0.28 : 0.55;
        return rng() < probability ? 2 : 1;
      })();
      for (let fork = 0; fork < forks; fork++) {
        // Outward = horizontally away from the seed (light at the fringe).
        const awayX = tip.position[0] - seedPoint[0];
        const awayZ = tip.position[2] - seedPoint[1];
        const awayLength = Math.hypot(awayX, awayZ);
        const outward: [number, number, number] =
          awayLength > 0.01
            ? [awayX / awayLength, 0, awayZ / awayLength]
            : [Math.cos(rng() * Math.PI * 2), 0, Math.sin(rng() * Math.PI * 2)];
        const jitter = spread * 0.9;
        const direction: [number, number, number] = [
          tip.direction[0] + (rng() * 2 - 1) * jitter + outward[0] * 0.25,
          tip.direction[1] + (rng() * 2 - 1) * jitter * 0.6 + lift,
          tip.direction[2] + (rng() * 2 - 1) * jitter + outward[2] * 0.25,
        ];
        if (settle > 0) {
          // Ground-hugging pull, quadratic in how much of the height budget
          // the tip has spent: young shoots still rise, high ones arch over
          // and crawl outward-downward (fountain/mound silhouette).
          const altitude = Math.min(1, tip.position[1] / budget);
          direction[1] -= settle * 2.2 * altitude * altitude;
        }
        const length = Math.hypot(direction[0], direction[1], direction[2]) || 1;
        direction[0] /= length;
        direction[1] /= length;
        direction[2] /= length;
        const position: [number, number, number] = [
          tip.position[0] + direction[0] * step,
          Math.max(0.1, tip.position[1] + direction[1] * step),
          tip.position[2] + direction[2] * step,
        ];
        if (position[1] > budget) {
          if (settle <= 0) {
            // The canopy cap: this tip has reached its light budget.
            stopped.push({ position: tip.position, direction, generation: tip.generation });
            continue;
          }
          // Can't grow up → grow sideways: keep the horizontal heading with
          // a slight dip (no new rng — `outward` is the straight-up fallback).
          let headingX = direction[0];
          let headingZ = direction[2];
          const horizontal = Math.hypot(headingX, headingZ);
          if (horizontal > 0.01) {
            headingX /= horizontal;
            headingZ /= horizontal;
          } else {
            headingX = outward[0];
            headingZ = outward[2];
          }
          const dip = -0.2 * settle;
          const norm = Math.hypot(headingX, dip, headingZ) || 1;
          direction[0] = headingX / norm;
          direction[1] = dip / norm;
          direction[2] = headingZ / norm;
          position[0] = tip.position[0] + direction[0] * step;
          position[1] = Math.min(budget, Math.max(0.1, tip.position[1] + direction[1] * step));
          position[2] = tip.position[2] + direction[2] * step;
        }
        if (crowding?.isCrowded(position, tip.position)) {
          // Space competition: another branch already claimed this spot.
          stopped.push({ position: tip.position, direction, generation: tip.generation });
          continue;
        }
        crowding?.insert(position);
        segments.push({ from: [...tip.position], to: [...position], generation: round });
        next.push({ position, direction, generation: round + 1 });
      }
    }
    if (next.length === 0) break;
    active = next;
    step *= 0.8;
  }
  const tips: BranchTip[] = [...active, ...stopped].map((tip) => ({
    position: [...tip.position] as [number, number, number],
    direction: [...tip.direction] as [number, number, number],
    generation: tip.generation,
  }));
  return { segments, tips };
}

export interface SkeletonBallSource {
  seedPoint: [number, number];
  segments: BranchSegment[];
}

/**
 * Blob-mode metaball collection: one ball at every skeleton joint instead of
 * only the final tips, so the union hull fills from the ground up (the seed
 * ball at y = 0 anchors each canopy to the terrain). Radius follows the same
 * generation decay as the old per-tip formula; near-coincident joints dedup
 * on a 0.4·baseRadius grid, first-wins (earliest generation = biggest ball).
 * Deterministic. Tips are NOT added — every tip position is already a seed
 * point or a segment endpoint.
 */
export function collectSkeletonBalls(
  sources: readonly SkeletonBallSource[],
  originX: number,
  originZ: number,
  baseRadius: number,
): { center: [number, number, number]; radius: number }[] {
  const radius = Math.max(0.05, baseRadius);
  const cell = 0.4 * radius;
  const seen = new Set<string>();
  const balls: { center: [number, number, number]; radius: number }[] = [];
  const push = (x: number, y: number, z: number, radiusExponent: number): void => {
    const localX = x - originX;
    const localZ = z - originZ;
    const key = `${Math.round(localX / cell)}:${Math.round(y / cell)}:${Math.round(localZ / cell)}`;
    if (seen.has(key)) return;
    seen.add(key);
    balls.push({
      center: [localX, y, localZ],
      radius: radius * Math.max(0.5, Math.min(1, 0.8 ** radiusExponent)),
    });
  };
  for (const source of sources) {
    push(source.seedPoint[0], 0, source.seedPoint[1], 0);
    for (const segment of source.segments) {
      push(segment.to[0], segment.to[1], segment.to[2], segment.generation);
    }
  }
  return balls;
}

export interface MergeTipsOptions {
  /** Tips closer than this fuse into one clump; 0 disables fusion. */
  mergeRadius: number;
  /** 0 = round blobs, 1 = strongly oval, aligned outward with the growth. */
  ovalTendency: number;
  baseRadius: number;
  clusterLobes: number;
  canopyHeight: number;
  rng: () => number;
}

/**
 * Condenses branch tips into clump placements: nearby tips fuse into one
 * bigger clump (its long axis following the fused growth direction), lone
 * tips become small clumps. The oval tendency sweeps the whole result from
 * round blobs to outward-shooting ovals.
 */
export function mergeTipsIntoClumps(
  tips: BranchTip[],
  options: MergeTipsOptions,
): ShrubPlacementSpec[] {
  const mergeRadius = Math.max(0, options.mergeRadius);
  const baseRadius = Math.max(0.05, options.baseRadius);
  const lobes = Math.max(1, Math.round(options.clusterLobes));
  const ovalTendency = Math.max(0, Math.min(1, options.ovalTendency));
  const consumed = new Array<boolean>(tips.length).fill(false);
  const placements: ShrubPlacementSpec[] = [];
  for (let index = 0; index < tips.length; index++) {
    if (consumed[index]) continue;
    const group = [tips[index]!];
    consumed[index] = true;
    for (let other = index + 1; other < tips.length; other++) {
      if (consumed[other]) continue;
      const near = group.some(
        (member) =>
          Math.hypot(
            member.position[0] - tips[other]!.position[0],
            member.position[1] - tips[other]!.position[1],
            member.position[2] - tips[other]!.position[2],
          ) < mergeRadius,
      );
      if (!near) continue;
      group.push(tips[other]!);
      consumed[other] = true;
    }
    // Fused center + mean growth direction + spatial extent.
    const center: [number, number, number] = [0, 0, 0];
    const direction: [number, number, number] = [0, 0, 0];
    for (const tip of group) {
      center[0] += tip.position[0] / group.length;
      center[1] += tip.position[1] / group.length;
      center[2] += tip.position[2] / group.length;
      direction[0] += tip.direction[0];
      direction[1] += tip.direction[1];
      direction[2] += tip.direction[2];
    }
    const directionLength = Math.hypot(direction[0], direction[1], direction[2]);
    if (directionLength > 0.001) {
      direction[0] /= directionLength;
      direction[1] /= directionLength;
      direction[2] /= directionLength;
    } else {
      direction[0] = 0;
      direction[1] = 1;
      direction[2] = 0;
    }
    let extent = 0;
    for (const tip of group) {
      extent = Math.max(
        extent,
        Math.hypot(
          tip.position[0] - center[0],
          tip.position[1] - center[1],
          tip.position[2] - center[2],
        ),
      );
    }
    const scale = Math.max(
      0.25,
      (baseRadius * 0.5 + extent * 0.3 + group.length * baseRadius * 0.12) / baseRadius,
    );
    const horizontal = Math.hypot(direction[0], direction[2]);
    // Ovals when the tendency (weighted by growth directionality) beats a
    // seeded roll — the knob sweeps round blobs to all-oval canopies.
    const ovalness = ovalTendency * Math.max(horizontal, extent > baseRadius ? 0.7 : 0.35);
    const isOval = options.rng() < ovalness;
    const clumpHeight = scale * baseRadius;
    placements.push({
      position: center,
      scale,
      yaw: horizontal > 0.02 ? Math.atan2(direction[2], direction[0]) : options.rng() * Math.PI * 2,
      // The roll about local Z lifts the oval's long +X axis toward the
      // growth direction's elevation — clumps shoot outward and upward.
      tilt: isOval
        ? Math.max(-0.9, Math.min(0.9, Math.atan2(direction[1], Math.max(0.001, horizontal)) * ovalTendency))
        : 0,
      tier: Math.max(1, Math.min(lobes, Math.ceil((clumpHeight / Math.max(0.2, options.canopyHeight)) * lobes))),
      shape: isOval ? 'oval' : 'round',
    });
  }
  return placements;
}
