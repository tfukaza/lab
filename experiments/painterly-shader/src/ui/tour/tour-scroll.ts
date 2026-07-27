export interface TourScrollState {
  progress: number;
  fromIndex: number;
  toIndex: number;
  segmentProgress: number;
  cameraProgress: number;
  activeIndex: number;
  veilStrength: number;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const smoothstep = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

export function resolveTourScrollState(
  scrollTop: number,
  viewportHeight: number,
  chapterCount: number,
  reducedMotion = false,
): TourScrollState {
  const lastIndex = Math.max(0, chapterCount - 1);
  const safeHeight = Math.max(1, viewportHeight);
  const progress = Math.max(0, Math.min(lastIndex, scrollTop / safeHeight));
  const fromIndex = Math.min(lastIndex, Math.floor(progress));
  const toIndex = Math.min(lastIndex, fromIndex + 1);
  const segmentProgress = toIndex === fromIndex ? 0 : progress - fromIndex;
  const activeIndex = Math.min(lastIndex, Math.floor(progress + 0.5));
  const checkpointDistance = Math.abs(segmentProgress - 0.5);
  const veilStrength =
    reducedMotion || toIndex === fromIndex
      ? 0
      : smoothstep(1 - checkpointDistance / 0.09);
  return {
    progress,
    fromIndex,
    toIndex,
    segmentProgress,
    cameraProgress: reducedMotion ? (segmentProgress < 0.5 ? 0 : 1) : smoothstep(segmentProgress),
    activeIndex,
    veilStrength,
  };
}
