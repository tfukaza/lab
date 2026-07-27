import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { normalizeBladeSegments } from './config.js';

export interface BladeGeometrySettings {
  width: number;
  outlineCurvature: number;
  topWidth: number;
  height: number;
  segments: number;
  subdivisionDistribution: number;
  tipDropRatio: number;
  rootColor: string;
  tipColor: string;
}

export interface BladeVertexData {
  positions: number[];
  normals: number[];
  /** Unflattened curved face normals, used only by the specular glint path. */
  specNormals: number[];
  /** Root-to-tip weights shared by wind and interaction deformation. */
  foldWeights: number[];
  /** Integer centerline row for the length-preserving shader bend. */
  rowIndices: number[];
  colors: number[];
  indices: number[];
}

export interface BladeBendProfile {
  segmentLengths: number[];
  segmentAngleWeights: number[];
}

export interface BentBladeRow {
  y: number;
  z: number;
  tangentRadians: number;
}

/**
 * Concentrates deformation near the tip while remaining continuous. The
 * A drop ratio of 0.25 becomes t^4; larger droop lengths involve more of
 * the blade, while zero approaches the old tip-only fold.
 */
export function bladeDroopWeight(normalizedHeight: number, tipDropRatio: number): number {
  const t = Math.max(0, Math.min(1, normalizedHeight));
  const droopLength = Math.max(0.05, Math.min(1, tipDropRatio));
  return Math.pow(t, 1 / droopLength);
}

/**
 * Moves every interior row directly between the tip and its equally spaced
 * position. The root and tip remain fixed at 0 and 1.
 */
export function bladeRowHeightRatio(
  row: number,
  segments: number,
  subdivisionDistribution: number,
): number {
  const segmentCount = normalizeBladeSegments(segments);
  if (row <= 0) return 0;
  if (row >= segmentCount) return 1;
  const u = row / segmentCount;
  const distribution = Math.max(0, Math.min(1, subdivisionDistribution));
  return 1 + (u - 1) * distribution;
}

/** Root-to-tip curve profile; multiplying by the model angle bends every row progressively. */
export function bladeCurveWeight(
  row: number,
  segments: number,
  tipDropRatio: number,
  subdivisionDistribution: number,
): number {
  const segmentCount = normalizeBladeSegments(segments);
  const t = bladeRowHeightRatio(row, segmentCount, subdivisionDistribution);
  return bladeDroopWeight(t, tipDropRatio);
}

export function bladeCurveAngleRadians(
  row: number,
  segments: number,
  tipDropRatio: number,
  tipAngleDegrees: number,
  subdivisionDistribution: number,
): number {
  const tipRadians = (Math.max(0, Math.min(90, tipAngleDegrees)) * Math.PI) / 180;
  return tipRadians * bladeCurveWeight(row, segments, tipDropRatio, subdivisionDistribution);
}

/**
 * Describes the blade as a chain of fixed-length segments. Each segment's
 * tangent receives progressively more of the requested bend toward the tip.
 */
export function buildBladeBendProfile(
  height: number,
  segments: number,
  tipDropRatio: number,
  subdivisionDistribution: number,
): BladeBendProfile {
  const segmentCount = normalizeBladeSegments(segments);
  const authoredHeight = Math.max(0.001, height);
  const segmentLengths: number[] = [];
  const segmentAngleWeights: number[] = [];
  for (let segment = 0; segment < segmentCount; segment++) {
    const lower = bladeRowHeightRatio(segment, segmentCount, subdivisionDistribution);
    const upper = bladeRowHeightRatio(segment + 1, segmentCount, subdivisionDistribution);
    segmentLengths.push(authoredHeight * (upper - lower));
    segmentAngleWeights.push(
      bladeCurveWeight(segment + 1, segmentCount, tipDropRatio, subdivisionDistribution),
    );
  }
  return { segmentLengths, segmentAngleWeights };
}

/**
 * Forward-kinematic centerline used by the node preview and mirrored in GLSL.
 * Segment lengths never change: only each segment's tangent is rotated.
 */
export function buildBentBladeRows(
  profile: BladeBendProfile,
  bendRadians: number,
): BentBladeRow[] {
  const rows: BentBladeRow[] = [{ y: 0, z: 0, tangentRadians: 0 }];
  let y = 0;
  let z = 0;
  for (let segment = 0; segment < profile.segmentLengths.length; segment++) {
    const tangentRadians = bendRadians * profile.segmentAngleWeights[segment]!;
    const length = profile.segmentLengths[segment]!;
    y += Math.cos(tangentRadians) * length;
    z += Math.sin(tangentRadians) * length;
    rows.push({ y, z, tangentRadians });
  }
  return rows;
}

/**
 * Continuous root-to-tip superellipse profile. Curvature 0 is an exact linear
 * taper (a trapezoid); curvature 1 is an elliptical side outline.
 */
export function bladeRowWidth(
  row: number,
  segments: number,
  width: number,
  outlineCurvature: number,
  topWidth: number,
  subdivisionDistribution: number,
): number {
  const segmentCount = normalizeBladeSegments(segments);
  const rootWidth = Math.max(0.001, width);
  const tipWidth = Math.min(rootWidth, Math.max(0.001, topWidth));
  if (row <= 0) return rootWidth;
  if (row >= segmentCount) return tipWidth;
  const t = bladeRowHeightRatio(row, segmentCount, subdivisionDistribution);
  const curvature = Math.max(0, Math.min(1, outlineCurvature));
  const exponent = 1 + curvature;
  const profile = Math.pow(Math.max(0, 1 - Math.pow(t, exponent)), 1 / exponent);
  return tipWidth + (rootWidth - tipWidth) * profile;
}

/** Builds a vertically segmented, two-sided ribbon without relying on instance scale. */
export function buildBladeVertexData(settings: BladeGeometrySettings): BladeVertexData {
  const width = Math.max(0.001, settings.width);
  const height = Math.max(0.001, settings.height);
  const topWidth = Math.min(width, Math.max(0.001, settings.topWidth));
  const segments = normalizeBladeSegments(settings.segments);
  const root = Color3.FromHexString(settings.rootColor).toLinearSpace();
  const tip = Color3.FromHexString(settings.tipColor).toLinearSpace();
  const positions: number[] = [];
  const normals: number[] = [];
  const specNormals: number[] = [];
  const foldWeights: number[] = [];
  const rowIndices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rowCount = segments + 1;

  // Vertices are duplicated for the reverse face so culling can stay enabled
  // and each visible side keeps an exactly opposite surface normal. The local
  // ribbon starts in XY, so its front/back normals are -Z/+Z. The vertex
  // shader rotates these by the actual segment tangent after bending; adding a
  // second authored normal curve here would double-bend the top normal away
  // from the mesh and produce false grazing highlights.
  for (let face = 0; face < 2; face++) {
    const faceMultiplier = face === 0 ? 1 : -1;
    const faceOffset = face * rowCount * 2;
    for (let row = 0; row < rowCount; row++) {
      const t = bladeRowHeightRatio(row, segments, settings.subdivisionDistribution);
      const halfWidth = bladeRowWidth(
        row,
        segments,
        width,
        settings.outlineCurvature,
        topWidth,
        settings.subdivisionDistribution,
      ) * 0.5;
      const color = Color3.Lerp(root, tip, t);
      const deformationWeight = bladeDroopWeight(t, settings.tipDropRatio);

      for (const side of [-1, 1]) {
        positions.push(side * halfWidth, height * t, 0);
        specNormals.push(0, 0, -faceMultiplier);
        normals.push(0, 0, -faceMultiplier);
        foldWeights.push(deformationWeight);
        rowIndices.push(row);
        colors.push(color.r, color.g, color.b, 1);
      }
    }

    for (let row = 0; row < segments; row++) {
      const lowerLeft = faceOffset + row * 2;
      const lowerRight = lowerLeft + 1;
      const upperLeft = lowerLeft + 2;
      const upperRight = lowerLeft + 3;
      if (face === 0) {
        indices.push(lowerLeft, lowerRight, upperRight, lowerLeft, upperRight, upperLeft);
      } else {
        indices.push(lowerLeft, upperRight, lowerRight, lowerLeft, upperLeft, upperRight);
      }
    }
  }

  return { positions, normals, specNormals, foldWeights, rowIndices, colors, indices };
}
