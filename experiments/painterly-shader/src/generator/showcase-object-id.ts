import {
  SHOWCASE_OBJECT_IDS,
  type ShowcaseObjectId,
} from './showcase-material.js';

export const SHOWCASE_OBJECT_ID_CHANNEL_MAX = 255;

/**
 * Stable normalized object identifier for the painterly auxiliary MRT.
 *
 * The cleared background remains zero. Showcase objects occupy byte values
 * 1..N in the canonical SHOWCASE_OBJECT_IDS order, making the value safe to
 * store in either an 8-bit normalized or floating-point attachment.
 */
export function encodeShowcaseObjectId(objectId: ShowcaseObjectId): number {
  return (
    (SHOWCASE_OBJECT_IDS.indexOf(objectId) + 1) /
    SHOWCASE_OBJECT_ID_CHANNEL_MAX
  );
}
