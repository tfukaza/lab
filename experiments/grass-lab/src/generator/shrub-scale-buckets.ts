/**
 * Shrub card templates cannot change their vertex count per thin instance.
 * Grouping nearby uniform scales lets each group bake the correct number of
 * surface cards while retaining one instanced draw for the group.
 *
 * Adjacent representatives differ by 10% in scale. Nearest-bucket rounding
 * therefore limits the surface-area (scale²) error to roughly 10%.
 */
export const SHRUB_SCALE_BUCKET_RATIO = 1.1;
/**
 * Six density tiers keep scale-area error bounded by the per-instance
 * density ratio while preventing scale jitter from exploding into dozens of
 * material/mesh/shadow groups.
 */
export const MAX_SHRUB_SCALE_BUCKETS = 6;
export const MAX_SHRUB_TEMPLATE_QUADS = 250_000;

export function shrubScaleBucketIndex(scale: number): number {
  const safeScale = Math.max(0.01, Number.isFinite(scale) ? scale : 1);
  return Math.round(Math.log(safeScale) / Math.log(SHRUB_SCALE_BUCKET_RATIO));
}

export function shrubScaleBucketRepresentative(index: number): number {
  return SHRUB_SCALE_BUCKET_RATIO ** Math.round(index);
}

export function shrubScaleAreaError(
  actualScale: number,
  representativeScale: number,
): number {
  const actualArea = Math.max(0.0001, actualScale * actualScale);
  return Math.abs(
    (representativeScale * representativeScale) / actualArea - 1,
  );
}
