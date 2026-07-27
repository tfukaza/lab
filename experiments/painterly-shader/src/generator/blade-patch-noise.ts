export const BLADE_NOISE_TYPES = ['perlin', 'fractal', 'voronoi', 'clumps'] as const;
export type BladeNoiseType = (typeof BLADE_NOISE_TYPES)[number];

export function bladeDensityProbability(
  growth: number,
  densityVariation: number,
  densityExponent: number,
): number {
  const shapedGrowth = Math.pow(
    Math.max(0, Math.min(1, growth)),
    Math.max(0.1, densityExponent),
  );
  return 1 - Math.max(0, Math.min(1, densityVariation)) * (1 - shapedGrowth);
}

/**
 * Applies a persistent per-blade stiffness roll to a mapped wind response.
 * Randomness only attenuates: 0 preserves the mapped value, while 1 spans
 * the full range from rigid to that value.
 */
export function bladeWindInfluenceMultiplier(
  mappedInfluence: number,
  randomness: number,
  bladeRandom: number,
): number {
  const influence = Number.isFinite(mappedInfluence)
    ? Math.max(0, Math.min(1, mappedInfluence))
    : 0;
  const spread = Number.isFinite(randomness)
    ? Math.max(0, Math.min(1, randomness))
    : 0;
  const roll = Number.isFinite(bladeRandom)
    ? Math.max(0, Math.min(1, bladeRandom))
    : 0;
  return influence * (1 - spread + spread * roll);
}

/**
 * Converts the vector map's blue channel into an additive blade tilt.
 * Black preserves the authored/default tilt, white adds 90 degrees, and the
 * final orientation is capped at 90 degrees from vertical.
 */
export function bladeTiltRadians(
  defaultTiltRadians: number,
  mapBlue: number,
  jitterRadians = 0,
): number {
  const blue = Math.max(0, Math.min(1, mapBlue));
  const authoredTilt = Math.max(0, defaultTiltRadians + jitterRadians);
  return Math.min(Math.PI / 2, authoredTilt + blue * (Math.PI / 2));
}

export interface BladeTiltPatchSample {
  rgb: readonly [number, number, number];
  directionX: number;
  directionZ: number;
  strength: number;
}

const TILT_CELL_X_SEED_SALT = 0x4cf5ad43;
const TILT_CELL_Z_SEED_SALT = 0x68e31da4;
const TILT_DIRECTION_SEED_SALT = 0x9e3779b9;
const TILT_STRENGTH_SEED_SALT = 0x85ebca6b;
const INV_SQRT_TWO = Math.SQRT1_2;

function fade(value: number): number {
  return value * value * value * (value * (value * 6 - 15) + 10);
}

function mix(a: number, b: number, amount: number): number {
  return a + (b - a) * amount;
}

function smoothstep01(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

export function latticeHash(x: number, z: number, seed: number): number {
  let hash = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495) ^ seed;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function gradientDot(hash: number, x: number, z: number): number {
  switch (hash & 7) {
    case 0:
      return x;
    case 1:
      return -x;
    case 2:
      return z;
    case 3:
      return -z;
    case 4:
      return (x + z) * INV_SQRT_TWO;
    case 5:
      return (x - z) * INV_SQRT_TWO;
    case 6:
      return (-x + z) * INV_SQRT_TWO;
    default:
      return (-x - z) * INV_SQRT_TWO;
  }
}

/** Deterministic single-octave 2D gradient Perlin noise normalized to [0, 1]. */
export function perlinNoise2D(x: number, z: number, seed: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const localX = x - x0;
  const localZ = z - z0;
  const u = fade(localX);
  const v = fade(localZ);
  const lower = mix(
    gradientDot(latticeHash(x0, z0, seed), localX, localZ),
    gradientDot(latticeHash(x0 + 1, z0, seed), localX - 1, localZ),
    u,
  );
  const upper = mix(
    gradientDot(latticeHash(x0, z0 + 1, seed), localX, localZ - 1),
    gradientDot(latticeHash(x0 + 1, z0 + 1, seed), localX - 1, localZ - 1),
    u,
  );
  return Math.max(0, Math.min(1, 0.5 + mix(lower, upper, v) * INV_SQRT_TWO));
}

/**
 * Multi-octave fBM over perlinNoise2D, normalized to [0, 1]. Octaves,
 * lacunarity, and gain are fixed (4 / 2 / 0.5) so the input frequency keeps
 * meaning "largest feature size"; octaves only add detail below it.
 */
export function fbmNoise2D(x: number, z: number, seed: number): number {
  let amplitude = 1;
  let frequency = 1;
  let total = 0;
  let range = 0;
  for (let octave = 0; octave < 4; octave++) {
    const octaveSeed = seed ^ Math.imul(octave + 1, 0x9e3779b9);
    total += perlinNoise2D(x * frequency, z * frequency, octaveSeed) * amplitude;
    range += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return Math.max(0, Math.min(1, total / range));
}

const VORONOI_CELL_X_SEED_SALT = 0x2545f491;
const VORONOI_CELL_Z_SEED_SALT = 0x3c6ef372;
const VORONOI_VALUE_SEED_SALT = 0xc2b2ae35;
const VORONOI_FEATURE_JITTER = 0.85;
const VORONOI_TRANSITION_WIDTH = 0.15;

/**
 * Scalar cellular field: each jittered Voronoi cell owns one random value in
 * [0, 1]; a narrow band blends toward the runner-up cell so plateaus stay
 * readable. Jitter and transition width are fixed, unlike the configurable
 * tilt clump field this mirrors.
 */
export function voronoiNoise2D(x: number, z: number, seed: number): number {
  const baseCellX = Math.floor(x);
  const baseCellZ = Math.floor(z);
  let nearestDistanceSquared = Number.POSITIVE_INFINITY;
  let secondDistanceSquared = Number.POSITIVE_INFINITY;
  let nearestCellX = baseCellX;
  let nearestCellZ = baseCellZ;
  let secondCellX = baseCellX;
  let secondCellZ = baseCellZ;
  for (let offsetZ = -2; offsetZ <= 2; offsetZ++) {
    for (let offsetX = -2; offsetX <= 2; offsetX++) {
      const cellX = baseCellX + offsetX;
      const cellZ = baseCellZ + offsetZ;
      const featureX =
        cellX +
        0.5 +
        (latticeHash(cellX, cellZ, seed ^ VORONOI_CELL_X_SEED_SALT) / 4294967296 - 0.5) * VORONOI_FEATURE_JITTER;
      const featureZ =
        cellZ +
        0.5 +
        (latticeHash(cellX, cellZ, seed ^ VORONOI_CELL_Z_SEED_SALT) / 4294967296 - 0.5) * VORONOI_FEATURE_JITTER;
      const deltaX = x - featureX;
      const deltaZ = z - featureZ;
      const distanceSquared = deltaX * deltaX + deltaZ * deltaZ;
      if (distanceSquared < nearestDistanceSquared) {
        secondDistanceSquared = nearestDistanceSquared;
        secondCellX = nearestCellX;
        secondCellZ = nearestCellZ;
        nearestDistanceSquared = distanceSquared;
        nearestCellX = cellX;
        nearestCellZ = cellZ;
      } else if (distanceSquared < secondDistanceSquared) {
        secondDistanceSquared = distanceSquared;
        secondCellX = cellX;
        secondCellZ = cellZ;
      }
    }
  }
  const nearestValue = latticeHash(nearestCellX, nearestCellZ, seed ^ VORONOI_VALUE_SEED_SALT) / 4294967296;
  const secondValue = latticeHash(secondCellX, secondCellZ, seed ^ VORONOI_VALUE_SEED_SALT) / 4294967296;
  const edgeDistance = Math.max(0, Math.sqrt(secondDistanceSquared) - Math.sqrt(nearestDistanceSquared));
  const nearestWeight = 0.5 + 0.5 * smoothstep01(edgeDistance / VORONOI_TRANSITION_WIDTH);
  return mix(secondValue, nearestValue, nearestWeight);
}

const CLUMP_CELL_X_SEED_SALT = 0x7f4a7c15;
const CLUMP_CELL_Z_SEED_SALT = 0x94d049bb;
const CLUMP_RADIUS_SEED_SALT = 0xbf58476d;
const CLUMP_AMPLITUDE_SEED_SALT = 0x2b2ae353;
const CLUMP_FEATURE_JITTER = 0.85;
const CLUMP_BASE_RADIUS = 0.7;
const CLUMP_RADIUS_VARIATION = 0.3;
const CLUMP_AMPLITUDE_VARIATION = 0.25;
const CLUMP_SMOOTH_UNION = 0.15;

/** Polynomial smooth maximum: blends overlapping caps into one mound. */
function smoothMax(a: number, b: number, width: number): number {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (a - b)) / width));
  return b + (a - b) * h + width * h * (1 - h);
}

/**
 * Sphere-cap clump field: every jittered grid cell owns one dome (hemisphere
 * height profile) with a hash-varied radius and peak height; overlaps merge
 * through a smooth union so adjacent clumps read as one mound, not a crease.
 * Worst-case reach (0.5 * jitter + max radius = 1.125 cells) keeps a 3x3
 * neighborhood exhaustive.
 */
export function clumpNoise2D(x: number, z: number, seed: number): number {
  const baseCellX = Math.floor(x);
  const baseCellZ = Math.floor(z);
  let height = 0;
  for (let offsetZ = -1; offsetZ <= 1; offsetZ++) {
    for (let offsetX = -1; offsetX <= 1; offsetX++) {
      const cellX = baseCellX + offsetX;
      const cellZ = baseCellZ + offsetZ;
      const featureX =
        cellX + 0.5 + (latticeHash(cellX, cellZ, seed ^ CLUMP_CELL_X_SEED_SALT) / 4294967296 - 0.5) * CLUMP_FEATURE_JITTER;
      const featureZ =
        cellZ + 0.5 + (latticeHash(cellX, cellZ, seed ^ CLUMP_CELL_Z_SEED_SALT) / 4294967296 - 0.5) * CLUMP_FEATURE_JITTER;
      const radiusRoll = latticeHash(cellX, cellZ, seed ^ CLUMP_RADIUS_SEED_SALT) / 4294967296;
      const radius = CLUMP_BASE_RADIUS * (1 - CLUMP_RADIUS_VARIATION + CLUMP_RADIUS_VARIATION * radiusRoll);
      const deltaX = x - featureX;
      const deltaZ = z - featureZ;
      const normalized = (deltaX * deltaX + deltaZ * deltaZ) / (radius * radius);
      if (normalized >= 1) continue;
      const amplitudeRoll = latticeHash(cellX, cellZ, seed ^ CLUMP_AMPLITUDE_SEED_SALT) / 4294967296;
      const amplitude = 1 - CLUMP_AMPLITUDE_VARIATION + CLUMP_AMPLITUDE_VARIATION * amplitudeRoll;
      height = smoothMax(height, Math.sqrt(1 - normalized) * amplitude, CLUMP_SMOOTH_UNION);
    }
  }
  return Math.max(0, Math.min(1, height));
}

export function scalarNoise2D(type: BladeNoiseType, x: number, z: number, seed: number): number {
  if (type === 'fractal') return fbmNoise2D(x, z, seed);
  if (type === 'voronoi') return voronoiNoise2D(x, z, seed);
  if (type === 'clumps') return clumpNoise2D(x, z, seed);
  return perlinNoise2D(x, z, seed);
}

/**
 * Static cellular RGB clump field for blade orientation. Each jittered
 * Voronoi cell owns one RG direction and B tilt strength; only a narrow band
 * blends toward the runner-up cell, keeping irregular boundaries readable
 * without returning to a continuously flowing field.
 */
export function sampleBladeTiltPatch(
  x: number,
  z: number,
  seed: number,
  patchSize: number,
  cellJitter: number,
  transitionWidth: number,
  noiseType: BladeNoiseType = 'voronoi',
  directionIntensity = 1,
  directionRotationDegrees = 0,
  strengthBaseline = 0.5,
  strengthJitter = 0.5,
  externalStrengthSource?: number,
): BladeTiltPatchSample {
  const safePatchSize = Math.max(0.001, patchSize);
  const sampleX = x / safePatchSize;
  const sampleZ = z / safePatchSize;
  const safeDirectionIntensity = Math.max(0, Math.min(1, directionIntensity));
  const rotation = (directionRotationDegrees * Math.PI) / 180;
  const encode = (sourceAngle: number, internalStrengthSource: number): BladeTiltPatchSample => {
    // Scale the shortest angular displacement from the rotation baseline;
    // unlike scaling encoded RG, this produces a real, continuous reduction
    // in directional variation all the way down to a uniform field.
    const sourceDelta = Math.atan2(Math.sin(sourceAngle), Math.cos(sourceAngle));
    const angle = rotation + sourceDelta * safeDirectionIntensity;
    const directionX = Math.sin(angle);
    const directionZ = Math.cos(angle);
    const sourceStrength = externalStrengthSource ?? internalStrengthSource;
    const strength = Math.max(0, Math.min(1, strengthBaseline + (sourceStrength * 2 - 1) * strengthJitter));
    return {
      rgb: [directionX * 0.5 + 0.5, directionZ * 0.5 + 0.5, strength],
      directionX,
      directionZ,
      strength,
    };
  };

  if (noiseType !== 'voronoi') {
    // Smooth scalar noise becomes a flow map via its local gradient. Perlin
    // gives broad coherent turns; fractal adds smaller directional detail.
    const epsilon = 0.015625;
    const left = scalarNoise2D(noiseType, sampleX - epsilon, sampleZ, seed);
    const right = scalarNoise2D(noiseType, sampleX + epsilon, sampleZ, seed);
    const down = scalarNoise2D(noiseType, sampleX, sampleZ - epsilon, seed);
    const up = scalarNoise2D(noiseType, sampleX, sampleZ + epsilon, seed);
    const gradientX = right - left;
    const gradientZ = up - down;
    const gradientLength = Math.hypot(gradientX, gradientZ);
    const sourceAngle =
      gradientLength > 1e-9
        ? Math.atan2(gradientX / gradientLength, gradientZ / gradientLength)
        : (latticeHash(Math.floor(sampleX), Math.floor(sampleZ), seed ^ TILT_DIRECTION_SEED_SALT) / 4294967296) *
          Math.PI *
          2;
    return encode(sourceAngle, scalarNoise2D(noiseType, sampleX, sampleZ, seed ^ TILT_STRENGTH_SEED_SALT));
  }

  const baseCellX = Math.floor(sampleX);
  const baseCellZ = Math.floor(sampleZ);
  let nearestDistanceSquared = Number.POSITIVE_INFINITY;
  let secondDistanceSquared = Number.POSITIVE_INFINITY;
  let nearestCellX = baseCellX;
  let nearestCellZ = baseCellZ;
  let secondCellX = baseCellX;
  let secondCellZ = baseCellZ;

  const safeCellJitter = Math.max(0, Math.min(1, cellJitter));
  // A 5×5 neighborhood remains correct across the full configurable feature
  // jitter range, including points that may reach a cell edge at value 1.
  for (let offsetZ = -2; offsetZ <= 2; offsetZ++) {
    for (let offsetX = -2; offsetX <= 2; offsetX++) {
      const cellX = baseCellX + offsetX;
      const cellZ = baseCellZ + offsetZ;
      const featureX =
        cellX + 0.5 + (latticeHash(cellX, cellZ, seed ^ TILT_CELL_X_SEED_SALT) / 4294967296 - 0.5) * safeCellJitter;
      const featureZ =
        cellZ + 0.5 + (latticeHash(cellX, cellZ, seed ^ TILT_CELL_Z_SEED_SALT) / 4294967296 - 0.5) * safeCellJitter;
      const deltaX = sampleX - featureX;
      const deltaZ = sampleZ - featureZ;
      const distanceSquared = deltaX * deltaX + deltaZ * deltaZ;
      if (distanceSquared < nearestDistanceSquared) {
        secondDistanceSquared = nearestDistanceSquared;
        secondCellX = nearestCellX;
        secondCellZ = nearestCellZ;
        nearestDistanceSquared = distanceSquared;
        nearestCellX = cellX;
        nearestCellZ = cellZ;
      } else if (distanceSquared < secondDistanceSquared) {
        secondDistanceSquared = distanceSquared;
        secondCellX = cellX;
        secondCellZ = cellZ;
      }
    }
  }

  const nearestAngle =
    (latticeHash(nearestCellX, nearestCellZ, seed ^ TILT_DIRECTION_SEED_SALT) / 4294967296) * Math.PI * 2;
  const secondAngle =
    (latticeHash(secondCellX, secondCellZ, seed ^ TILT_DIRECTION_SEED_SALT) / 4294967296) * Math.PI * 2;
  const edgeDistance = Math.max(0, Math.sqrt(secondDistanceSquared) - Math.sqrt(nearestDistanceSquared));
  const nearestWeight =
    transitionWidth <= 0 ? 1 : 0.5 + 0.5 * smoothstep01(edgeDistance / Math.max(0.0001, transitionWidth));
  const shortestAngleDelta = Math.atan2(Math.sin(nearestAngle - secondAngle), Math.cos(nearestAngle - secondAngle));
  const angle = secondAngle + shortestAngleDelta * nearestWeight;
  const nearestStrength =
    latticeHash(nearestCellX, nearestCellZ, seed ^ TILT_STRENGTH_SEED_SALT) / 4294967296;
  const secondStrength =
    latticeHash(secondCellX, secondCellZ, seed ^ TILT_STRENGTH_SEED_SALT) / 4294967296;
  return encode(angle, mix(secondStrength, nearestStrength, nearestWeight));
}
