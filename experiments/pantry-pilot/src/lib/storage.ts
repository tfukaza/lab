import { getIngredient } from './recipes';
import type { Cart } from './planner';
import type { Week } from './week';
import { allocate } from './week';

/**
 * R2-14: `Compact cold storage` — a qualitative constraint, deliberately not a capacity model.
 *
 * The variety cook wanted the plan to respect a small fridge. The disposition was `modify` rather
 * than `accept` for a specific reason: modelling actual refrigerator litres would demand appliance
 * dimensions at setup and would still produce false precision, since nobody knows how full their
 * fridge already is. So this checks two things a person can verify by looking, and refuses to
 * answer the question it cannot answer.
 *
 *   1. At most one scheduled prepared-food remainder per diner at a time.
 *   2. No unassigned material chilled or frozen package remainder.
 *
 * And the third rule, which is the honest one: unknown material volume is `Unknown—cannot confirm
 * compact fit`. It never becomes "fits".
 */

/** Below this, a leftover package is not worth a person clearing shelf space for. */
export const MATERIAL_REMAINDER_OZ = 4;
export const MATERIAL_REMAINDER_COUNT = 1;

/** Categories that need cold storage. Pantry goods stack in a cupboard and are not the constraint. */
const COLD_CATEGORIES = new Set(['produce', 'meat', 'dairy']);

export type StorageViolation = {
  /** The cook or basket line this anchors to, so the interface can link straight at it. */
  objectId: string;
  kind: 'prepared-overlap' | 'package-remainder' | 'unknown-volume';
  message: string;
};

export type StorageResult = {
  active: boolean;
  passes: boolean;
  violations: StorageViolation[];
  summary: string;
};

/**
 * Whether a leftover package is big enough to occupy real cold space.
 *
 * Count-unit ingredients bridge to ounces through the registry's `eachOunces` where it exists. Where
 * it does not, the volume is genuinely unknown — and that produces an `unknown-volume` violation
 * rather than a pass, because "we could not measure it" and "it fits" are different answers.
 */
function coldRemainderOunces(canonical: string, leftover: number): number | null {
  const definition = getIngredient(canonical);
  if (!COLD_CATEGORIES.has(definition.category)) return 0;
  if (definition.unit === 'oz') return leftover;
  if (definition.eachOunces) return leftover * definition.eachOunces;
  return leftover >= MATERIAL_REMAINDER_COUNT ? null : 0;
}

export function checkCompactStorage(week: Week, cart: Cart, active: boolean, diners: number): StorageResult {
  if (!active) {
    return { active: false, passes: true, violations: [], summary: 'Compact storage: not requested' };
  }

  const violations: StorageViolation[] = [];

  // 1. Prepared-food overlap. Walk the week in order, holding the count of saved portions in the
  //    fridge at each point. More than one per diner at once is the violation.
  const savedByDinnerOrder = new Map<number, number>();
  for (const cook of week.cooks) {
    const ledger = allocate(cook, week);
    const cookDinner = week.dinners.find((dinner) => dinner.id === cook.dinnerId);
    if (!cookDinner) continue;
    // Portions in cold storage from the moment this cook happens.
    const stored = ledger.toLeftovers + ledger.savedLater;
    if (stored <= 0) continue;

    // Every dinner from the cook until the last dinner that eats it holds these portions.
    const lastConsumer = cook.linkedLeftoverDinnerIds
      .map((id) => week.dinners.find((dinner) => dinner.id === id)?.order ?? cookDinner.order)
      .reduce((latest, order) => Math.max(latest, order), cookDinner.order);
    // Saved-later portions have no consuming dinner, so they occupy space for the rest of the week.
    const until = ledger.savedLater > 0 ? week.dinners.length - 1 : lastConsumer;

    for (let order = cookDinner.order; order < until; order += 1) {
      savedByDinnerOrder.set(order, (savedByDinnerOrder.get(order) ?? 0) + stored);
    }
  }

  for (const [order, stored] of [...savedByDinnerOrder].sort((a, b) => a[0] - b[0])) {
    if (stored <= diners) continue;
    const dinner = week.dinners.find((candidate) => candidate.order === order);
    violations.push({
      objectId: dinner?.id ?? `dinner-order-${order}`,
      kind: 'prepared-overlap',
      message: `${stored} prepared portions are in cold storage at ${dinner?.label ?? `dinner ${order + 1}`}, `
        + `more than the ${diners} compact storage allows`
    });
  }

  // 2. Material chilled or frozen package remainder that nothing in the plan will use.
  for (const item of cart.items) {
    if (item.leftover <= 0) continue;
    const ounces = coldRemainderOunces(item.canonical, item.leftover);
    if (ounces === null) {
      violations.push({
        objectId: item.canonical,
        kind: 'unknown-volume',
        message: `${item.name}: ${item.leftover} left over, volume unknown—cannot confirm compact fit`
      });
      continue;
    }
    if (ounces >= MATERIAL_REMAINDER_OZ) {
      violations.push({
        objectId: item.canonical,
        kind: 'package-remainder',
        message: `${item.name}: ${Math.round(ounces * 10) / 10} oz of chilled remainder with no use in this plan`
      });
    }
  }

  return {
    active: true,
    passes: violations.length === 0,
    violations,
    summary: violations.length
      ? `Compact storage: ${violations.length} ${violations.length === 1 ? 'item does' : 'items do'} not fit`
      : 'Compact storage: this plan fits'
  };
}
