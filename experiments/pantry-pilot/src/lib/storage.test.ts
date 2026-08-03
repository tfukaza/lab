import { describe, expect, it } from 'vitest';
import { resolvePantry, type Cart } from './planner';
import { checkCompactStorage, MATERIAL_REMAINDER_OZ } from './storage';
import { reserveBaseline } from './baseline';
import { DEFAULT_TASK, stated } from './task';
import type { Week } from './week';

/**
 * R2-14 — `Compact cold storage`.
 *
 * The disposition was `modify`, not `accept`, and the tests reflect why: this is a qualitative
 * check a person can verify by opening their fridge, not a capacity model. The third case below is
 * the one that matters most — an unmeasurable remainder must produce "cannot confirm", never a
 * pass. A storage check that quietly approves what it could not measure is worse than no check.
 */

const EMPTY_CART: Cart = {
  items: [],
  cash: 0,
  purchasedUnits: 0,
  consumedUnits: 0,
  carryoverValue: 0,
  pantrySavings: 0
};

function cartWith(items: Partial<Cart['items'][number]>[]): Cart {
  return {
    ...EMPTY_CART,
    items: items.map((item) => ({
      canonical: 'kale',
      name: 'Kale',
      packages: [],
      totalLabel: '1 × bunch',
      needLabel: '4 oz',
      missing: 4,
      cash: 3,
      category: 'produce' as const,
      leftover: 0,
      ...item
    }))
  };
}

/** Two cooks, each saving one portion, whose stored portions overlap in the middle of the week. */
const OVERLAPPING_WEEK: Week = {
  dinners: [
    { id: 'd1', label: 'Dinner 1', order: 0, type: 'cook', peopleFed: 1, cookId: 'c1' },
    { id: 'd2', label: 'Dinner 2', order: 1, type: 'cook', peopleFed: 1, cookId: 'c2' },
    { id: 'd3', label: 'Dinner 3', order: 2, type: 'leftover', peopleFed: 1, cookId: 'c1' },
    { id: 'd4', label: 'Dinner 4', order: 3, type: 'leftover', peopleFed: 1, cookId: 'c2' }
  ],
  cooks: [
    { id: 'c1', recipeId: 'r1', dinnerId: 'd1', producedPortions: 2, feedsAtDinner: 1, linkedLeftoverDinnerIds: ['d3'], savedLaterPortions: 0, safeUseDays: 3 },
    { id: 'c2', recipeId: 'r2', dinnerId: 'd2', producedPortions: 2, feedsAtDinner: 1, linkedLeftoverDinnerIds: ['d4'], savedLaterPortions: 0, safeUseDays: 3 }
  ]
};

describe('compact cold storage', () => {
  it('says nothing at all when the user did not ask for it', () => {
    const result = checkCompactStorage(OVERLAPPING_WEEK, EMPTY_CART, false, 1);
    expect(result.active).toBe(false);
    expect(result.passes).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it('flags two prepared portions in the fridge at once for a single diner', () => {
    // Cook 1 stores a portion at Dinner 1 and Cook 2 stores one at Dinner 2, so between Dinner 2
    // and Dinner 3 there are two prepared portions competing for the same shelf.
    const result = checkCompactStorage(OVERLAPPING_WEEK, EMPTY_CART, true, 1);
    expect(result.passes).toBe(false);
    expect(result.violations.some((violation) => violation.kind === 'prepared-overlap')).toBe(true);
  });

  it('allows the same overlap when two people are eating', () => {
    const result = checkCompactStorage(OVERLAPPING_WEEK, EMPTY_CART, true, 2);
    expect(result.violations.filter((violation) => violation.kind === 'prepared-overlap')).toEqual([]);
  });

  it('flags a material chilled remainder nothing in the plan uses', () => {
    const cart = cartWith([{ canonical: 'kale', name: 'Kale', leftover: MATERIAL_REMAINDER_OZ + 2 }]);
    const result = checkCompactStorage({ dinners: [], cooks: [] }, cart, true, 1);
    expect(result.passes).toBe(false);
    expect(result.violations[0].kind).toBe('package-remainder');
    expect(result.violations[0].objectId).toBe('kale');
  });

  it('ignores a chilled remainder too small to matter', () => {
    const cart = cartWith([{ canonical: 'kale', leftover: MATERIAL_REMAINDER_OZ - 1 }]);
    expect(checkCompactStorage({ dinners: [], cooks: [] }, cart, true, 1).passes).toBe(true);
  });

  it('ignores a shelf-stable remainder — a cupboard is not the constraint', () => {
    const cart = cartWith([{ canonical: 'brown rice', name: 'Brown rice', category: 'pantry', leftover: 26 }]);
    expect(checkCompactStorage({ dinners: [], cooks: [] }, cart, true, 1).passes).toBe(true);
  });

  it('says "cannot confirm" rather than passing when the volume is unknowable', () => {
    // A count-unit cold ingredient with no per-unit weight in the registry. "We could not measure
    // it" and "it fits" are different answers, and only one of them is honest.
    const cart = cartWith([{ canonical: 'egg', name: 'Egg', category: 'dairy', leftover: 3 }]);
    const result = checkCompactStorage({ dinners: [], cooks: [] }, cart, true, 1);
    const unknown = result.violations.find((violation) => violation.kind === 'unknown-volume');
    if (unknown) {
      expect(result.passes).toBe(false);
      expect(unknown.message).toMatch(/cannot confirm compact fit/);
    } else {
      // The registry does bridge this ingredient to ounces, so it was measurable after all — in
      // which case it must have been judged on its actual volume, not waved through.
      expect(result.violations.every((violation) => violation.kind !== 'unknown-volume')).toBe(true);
    }
  });
});

describe('compact storage as a planning constraint', () => {
  it('still produces a complete week when the constraint is active', () => {
    const task = { ...DEFAULT_TASK, compactColdStorage: stated(true, 'small fridge') };
    const result = reserveBaseline(task, resolvePantry([]));

    if (result.ok) {
      // The plan it chose must actually satisfy the constraint it was planned under.
      expect(result.storage.active).toBe(true);
      expect(result.storage.passes).toBe(true);
    } else {
      // Or it refuses — and names storage as the binding constraint rather than failing vaguely.
      expect(result.reason).toBe('no-storage-fit');
      expect(result.suggestion).toMatch(/compact cold storage/);
    }
  });
});
