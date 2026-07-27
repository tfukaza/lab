/**
 * Shared CPU/GLSL depth contract for depth-aware screen-space effects.
 *
 * WebGL exposes hardware depth in [0, 1] after the NDC-to-depth-range mapping.
 * Painterly auxiliary buffers use positive view-space distance in world units,
 * so all visibility decisions are made in that common domain.
 */

export const DEPTH_VISIBILITY_WORLD_TOLERANCE = 0.005;
export const DEPTH_VISIBILITY_COVERAGE_EPSILON = 1e-6;

export interface DepthCameraRange {
  near: number;
  far: number;
  reverseDepth: boolean;
}

export interface CoverageWeightedViewDepth {
  weightedDepth: number;
  coverage: number;
}

function validateCameraRange(range: DepthCameraRange): void {
  if (
    !Number.isFinite(range.near) ||
    !Number.isFinite(range.far) ||
    range.near <= 0 ||
    range.far <= range.near
  ) {
    throw new RangeError(
      `Invalid camera depth range: near=${range.near}, far=${range.far}`,
    );
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Converts a sampled WebGL hardware depth to positive view-space distance.
 *
 * The reciprocal form avoids subtracting two similarly large values near a
 * long far plane. Reverse depth is first converted to the conventional
 * near=0/far=1 direction, then follows the exact same reconstruction.
 */
export function hardwareDepthToViewDepth(
  hardwareDepth: number,
  range: DepthCameraRange,
): number {
  validateCameraRange(range);
  if (!Number.isFinite(hardwareDepth)) {
    throw new RangeError(`Invalid hardware depth: ${hardwareDepth}`);
  }
  const sampledDepth = clamp01(hardwareDepth);
  const canonicalDepth = range.reverseDepth ? 1 - sampledDepth : sampledDepth;
  const reciprocalDepth =
    (1 - canonicalDepth) / range.near + canonicalDepth / range.far;
  return 1 / reciprocalDepth;
}

/**
 * CPU inverse of {@link hardwareDepthToViewDepth}. This is useful for tests,
 * diagnostics, and producing deterministic synthetic depth-buffer fixtures.
 */
export function viewDepthToHardwareDepth(
  viewDepth: number,
  range: DepthCameraRange,
): number {
  validateCameraRange(range);
  if (!Number.isFinite(viewDepth) || viewDepth <= 0) {
    throw new RangeError(`Invalid view depth: ${viewDepth}`);
  }
  const clampedViewDepth = Math.max(range.near, Math.min(range.far, viewDepth));
  const inverseNear = 1 / range.near;
  const canonicalDepth =
    (1 / clampedViewDepth - inverseNear) / (1 / range.far - inverseNear);
  const hardwareDepth = range.reverseDepth
    ? 1 - canonicalDepth
    : canonicalDepth;
  return clamp01(hardwareDepth);
}

/**
 * Returns whether an auxiliary fragment is at, or no more than 5 mm behind,
 * the visible scene surface.
 */
export function isViewDepthVisible(
  sourceViewDepth: number,
  sceneViewDepth: number,
): boolean {
  return (
    Number.isFinite(sourceViewDepth) &&
    Number.isFinite(sceneViewDepth) &&
    sourceViewDepth <= sceneViewDepth + DEPTH_VISIBILITY_WORLD_TOLERANCE
  );
}

/**
 * Reconstructs scene view depth from hardware depth before comparing it with
 * the auxiliary source depth.
 */
export function isViewDepthVisibleAgainstHardwareDepth(
  sourceViewDepth: number,
  sceneHardwareDepth: number,
  range: DepthCameraRange,
): boolean {
  return isViewDepthVisible(
    sourceViewDepth,
    hardwareDepthToViewDepth(sceneHardwareDepth, range),
  );
}

/**
 * Encodes view depth separately from coverage so multisample resolve remains
 * reversible. Store weightedDepth and coverage in independent MRT channels.
 */
export function encodeCoverageWeightedViewDepth(
  viewDepth: number,
  coverage: number,
): CoverageWeightedViewDepth {
  if (!Number.isFinite(viewDepth) || viewDepth < 0) {
    throw new RangeError(`Invalid view depth: ${viewDepth}`);
  }
  if (!Number.isFinite(coverage)) {
    throw new RangeError(`Invalid coverage: ${coverage}`);
  }
  const clampedCoverage = clamp01(coverage);
  return {
    weightedDepth: viewDepth * clampedCoverage,
    coverage: clampedCoverage,
  };
}

/**
 * Reconstructs view depth after weighted-depth and coverage channels have
 * undergone the same multisample resolve. Empty pixels use the supplied
 * fallback (infinity by default) and must still be rejected by coverage.
 */
export function reconstructCoverageWeightedViewDepth(
  weightedDepth: number,
  coverage: number,
  emptyDepth = Number.POSITIVE_INFINITY,
): number {
  if (
    !Number.isFinite(weightedDepth) ||
    !Number.isFinite(coverage) ||
    coverage <= DEPTH_VISIBILITY_COVERAGE_EPSILON
  ) {
    return emptyDepth;
  }
  return weightedDepth / coverage;
}

/**
 * Drop-in GLSL include matching the CPU helpers above. `reverseDepth` is a
 * float uniform (0.0 for conventional depth, 1.0 for reverse depth), which
 * keeps the same shader usable across both engine modes.
 */
export const DEPTH_VISIBILITY_GLSL = /* glsl */ `
const float DEPTH_VISIBILITY_WORLD_TOLERANCE=0.005;
const float DEPTH_VISIBILITY_COVERAGE_EPSILON=0.000001;

float depthVisibilityCanonicalHardwareDepth(float hardwareDepth,float reverseDepth){
  float sampledDepth=clamp(hardwareDepth,0.0,1.0);
  return reverseDepth>0.5?1.0-sampledDepth:sampledDepth;
}

float depthVisibilityHardwareToViewDepth(float hardwareDepth,vec2 cameraNearFar,float reverseDepth){
  float canonicalDepth=depthVisibilityCanonicalHardwareDepth(hardwareDepth,reverseDepth);
  float nearPlane=max(cameraNearFar.x,DEPTH_VISIBILITY_COVERAGE_EPSILON);
  float farPlane=max(cameraNearFar.y,nearPlane+DEPTH_VISIBILITY_COVERAGE_EPSILON);
  float reciprocalDepth=(1.0-canonicalDepth)/nearPlane+canonicalDepth/farPlane;
  return 1.0/reciprocalDepth;
}

bool depthVisibilityIsViewDepthVisible(float sourceViewDepth,float sceneViewDepth){
  return sourceViewDepth<=sceneViewDepth+DEPTH_VISIBILITY_WORLD_TOLERANCE;
}

bool depthVisibilityIsVisibleAgainstHardwareDepth(
  float sourceViewDepth,
  float sceneHardwareDepth,
  vec2 cameraNearFar,
  float reverseDepth
){
  float sceneViewDepth=depthVisibilityHardwareToViewDepth(
    sceneHardwareDepth,
    cameraNearFar,
    reverseDepth
  );
  return depthVisibilityIsViewDepthVisible(sourceViewDepth,sceneViewDepth);
}

vec2 depthVisibilityEncodeCoverageWeightedViewDepth(float viewDepth,float coverage){
  float clampedCoverage=clamp(coverage,0.0,1.0);
  return vec2(viewDepth*clampedCoverage,clampedCoverage);
}

float depthVisibilityReconstructCoverageWeightedViewDepth(
  float weightedDepth,
  float coverage,
  float emptyDepth
){
  return coverage>DEPTH_VISIBILITY_COVERAGE_EPSILON
    ?weightedDepth/coverage
    :emptyDepth;
}
`;
