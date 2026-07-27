import type { ShrubPlacementParams } from './config.js';

export type ShrubLodLevel = 'near' | 'mid' | 'far' | 'culled';

export const SHRUB_AUTOMATIC_LOD_PIXELS = Object.freeze({
  full: 24,
  reduced: 8,
  cull: 2,
});

export const SHRUB_LOD_CARD_RATIO: Readonly<Record<ShrubLodLevel, number>> =
  Object.freeze({
    near: 1,
    mid: 0.5,
    far: 0,
    culled: 0,
  });

export const SHRUB_LOD_LEAF_RATIO: Readonly<Record<ShrubLodLevel, number>> =
  Object.freeze({
    near: 1,
    mid: 0.25,
    far: 0,
    culled: 0,
  });

const HYSTERESIS = 0.2;
const QUALITY_ORDER: Readonly<Record<ShrubLodLevel, number>> = Object.freeze({
  near: 0,
  mid: 1,
  far: 2,
  culled: 3,
});

function thresholds(
  settings: Pick<
    ShrubPlacementParams,
    'lodMode' | 'fullDetailPixels' | 'reducedDetailPixels' | 'cullBelowPixels'
  >,
): { full: number; reduced: number; cull: number } {
  if (settings.lodMode !== 'custom') return SHRUB_AUTOMATIC_LOD_PIXELS;
  const cull = Math.max(0, settings.cullBelowPixels);
  const reduced = Math.max(cull, settings.reducedDetailPixels);
  return {
    full: Math.max(reduced, settings.fullDetailPixels),
    reduced,
    cull,
  };
}

function rawLevel(
  projectedDiameterPixels: number,
  boundaries: { full: number; reduced: number; cull: number },
): ShrubLodLevel {
  if (projectedDiameterPixels >= boundaries.full) return 'near';
  if (projectedDiameterPixels >= boundaries.reduced) return 'mid';
  if (projectedDiameterPixels >= boundaries.cull) return 'far';
  return 'culled';
}

/**
 * Classifies a shrub by projected diameter. The optional previous level adds
 * symmetric hysteresis so a camera resting on a threshold does not make
 * instance buffers churn.
 */
export function classifyShrubLod(
  projectedDiameterPixels: number,
  settings: Pick<
    ShrubPlacementParams,
    | 'lodMode'
    | 'lodBias'
    | 'fullDetailPixels'
    | 'reducedDetailPixels'
    | 'cullBelowPixels'
  >,
  previous?: ShrubLodLevel,
): ShrubLodLevel {
  if (settings.lodMode === 'full') return 'near';
  const boundaries = thresholds(settings);
  const biasedPixels =
    Math.max(0, Number.isFinite(projectedDiameterPixels) ? projectedDiameterPixels : 0) *
    Math.max(0.01, Number.isFinite(settings.lodBias) ? settings.lodBias : 1);
  const desired = rawLevel(biasedPixels, boundaries);
  if (!previous || desired === previous) return desired;

  const desiredOrder = QUALITY_ORDER[desired];
  const previousOrder = QUALITY_ORDER[previous];
  if (desiredOrder > previousOrder) {
    const downgradeBoundary =
      previous === 'near'
        ? boundaries.full
        : previous === 'mid'
          ? boundaries.reduced
          : boundaries.cull;
    return biasedPixels < downgradeBoundary * (1 - HYSTERESIS) ? desired : previous;
  }

  const upgradeBoundary =
    desired === 'near'
      ? boundaries.full
      : desired === 'mid'
        ? boundaries.reduced
        : boundaries.cull;
  return biasedPixels > upgradeBoundary * (1 + HYSTERESIS) ? desired : previous;
}

/** Perspective projection for a conservative world-space bounding sphere. */
export function projectedSphereDiameterPixels(
  radius: number,
  distance: number,
  verticalFovRadians: number,
  renderHeight: number,
): number {
  const safeRadius = Math.max(0, radius);
  const safeDistance = Math.max(0.0001, distance);
  const halfFov = Math.max(0.001, Math.min(Math.PI / 2 - 0.001, verticalFovRadians / 2));
  return (safeRadius * Math.max(1, renderHeight)) / (safeDistance * Math.tan(halfFov));
}
