export interface FlowerDiscVertexData {
  positions: number[];
  normals: number[];
  indices: number[];
}

export interface FlowerHeadOptions {
  radius: number;
  coneDepth: number;
  centerRadius: number;
  centerLift: number;
  petalNormalStrength: number;
  centerNormalStrength: number;
  segments?: number;
}

export interface FlowerHeadVertexData {
  positions: number[];
  normals: number[];
  specNormals: number[];
  colors: number[];
  uvs: number[];
  indices: number[];
  foldWeights: number[];
}

// Each island's footprint maps into its half of UV space with an inset so
// bilinear samples near the island edge never bleed across the u=0.5 seam.
const ISLAND_INSET = 0.9;

export interface FlowerDiscOptions {
  radius: number;
  segments?: number;
  normalStrength: number;
  profile: 'cone' | 'bump';
  coneDepth?: number;
}

function normalizedNormal(x: number, y: number, z: number): readonly [number, number, number] {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/**
 * Builds an octagonal disc. Cone profiles lower the shared center and use
 * radial vertex normals, producing real silhouette depth with smooth light
 * interpolation; bump profiles retain their authored normal-only volume.
 */
export function buildFlowerDiscVertexData(options: FlowerDiscOptions): FlowerDiscVertexData {
  const segments = Math.max(3, Math.round(options.segments ?? 8));
  const radius = Math.max(0.001, options.radius);
  const strength = Math.max(0, options.normalStrength);
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let segment = 0; segment < segments; segment++) {
    const angle0 = (segment / segments) * Math.PI * 2;
    const angle1 = ((segment + 1) / segments) * Math.PI * 2;
    const base = positions.length / 3;
    const coneDepth = options.profile === 'cone' ? Math.max(0, options.coneDepth ?? 0) : 0;
    positions.push(0, -coneDepth, 0, Math.cos(angle1) * radius, 0, Math.sin(angle1) * radius, Math.cos(angle0) * radius, 0, Math.sin(angle0) * radius);

    if (options.profile === 'cone') {
      const slope = (coneDepth / radius) * strength;
      const rim1 = normalizedNormal(-Math.cos(angle1) * slope, 1, -Math.sin(angle1) * slope);
      const rim0 = normalizedNormal(-Math.cos(angle0) * slope, 1, -Math.sin(angle0) * slope);
      normals.push(0, 1, 0, ...rim1, ...rim0);
    } else {
      const rim0 = normalizedNormal(Math.cos(angle1) * strength, 0.45, Math.sin(angle1) * strength);
      const rim1 = normalizedNormal(Math.cos(angle0) * strength, 0.45, Math.sin(angle0) * strength);
      normals.push(0, 1, 0, ...rim0, ...rim1);
    }
    // Babylon's left-handed front-face convention needs the opposite winding
    // from the right-handed geometric normal for this XZ-plane disc.
    indices.push(base, base + 2, base + 1);
  }

  return { positions, normals, indices };
}

/**
 * The whole flower head as ONE mesh with two UV islands: the cone-profile
 * petal cone unwraps into the left half of UV space, while the bump-profile
 * center disc rests just above that cone in the right half. Color comes from a baked
 * region texture sampled through these UVs, so the head renders in a single
 * draw with the same vertex-stream shape as the broadleaf.
 */
export function buildFlowerHeadVertexData(options: FlowerHeadOptions): FlowerHeadVertexData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const foldWeights: number[] = [];

  const appendDisc = (disc: FlowerDiscVertexData, discRadius: number, y: number, uCenter: number): void => {
    const base = positions.length / 3;
    for (let vertex = 0; vertex < disc.positions.length / 3; vertex++) {
      const x = disc.positions[vertex * 3]!;
      const z = disc.positions[vertex * 3 + 2]!;
      positions.push(x, disc.positions[vertex * 3 + 1]! + y, z);
      uvs.push(uCenter + (x / discRadius) * 0.25 * ISLAND_INSET, 0.5 + (z / discRadius) * 0.5 * ISLAND_INSET);
      colors.push(1, 1, 1, 1);
      foldWeights.push(0);
    }
    normals.push(...disc.normals);
    indices.push(...disc.indices.map((index) => index + base));
  };

  const petalRadius = Math.max(0.001, options.radius);
  const centerRadius = Math.max(0.001, Math.min(options.radius, options.centerRadius));
  appendDisc(
    buildFlowerDiscVertexData({
      radius: petalRadius,
      segments: options.segments ?? 8,
      normalStrength: options.petalNormalStrength,
      profile: 'cone',
      coneDepth: options.coneDepth,
    }),
    petalRadius,
    0,
    0.25,
  );
  // Seat the colored center on the petal cone at its outer radius instead of
  // leaving it below the sloped surface when the cone's apex is lowered.
  const coneDepth = Math.max(0, options.coneDepth);
  const centerConeY = -coneDepth + coneDepth * (centerRadius / petalRadius);
  appendDisc(
    buildFlowerDiscVertexData({
      radius: centerRadius,
      segments: options.segments ?? 8,
      normalStrength: options.centerNormalStrength,
      profile: 'bump',
    }),
    centerRadius,
    centerConeY + options.centerLift,
    0.75,
  );

  return { positions, normals, specNormals: [...normals], colors, uvs, indices, foldWeights };
}
