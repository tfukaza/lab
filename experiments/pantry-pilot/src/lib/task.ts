/**
 * The dinner task — what the user asked for, before anything is planned.
 *
 * Two things live here and they must not be confused. The RAW statement is whatever the person
 * typed, and it is never discarded or rewritten. The PARSED summary is this product's reading of
 * it, every field of which is editable and carries its own confidence. `candidate-y.md`:
 *
 *   "The raw statement is never discarded. A low-confidence hard constraint remains visible and
 *    cannot silently become a committed fact."
 *
 * Parsing itself lands in Phase 4. What this module fixes now is the vocabulary the planner reasons
 * over, and — deliberately — the fact that none of these field names appear in the interface.
 * `occasion`, `batch`, `produced` and `allocated` are internal words; R2-04 is the finding that
 * making a novice translate them is a barrier to a one-dinner request.
 */

/** Launch scope. Anything outside this stops before generation rather than being clamped into it. */
export const SCOPE = {
  minDinners: 1,
  maxDinners: 7,
  minPeople: 1,
  maxPeople: 4,
  maxCooks: 4
} as const;

/**
 * How sure the parser is about one field.
 *
 * `default` matters as much as the other two: it marks a value the user never stated, which is why
 * leaving the Brief blank is a valid, complete answer rather than an incomplete form.
 */
export type Confidence = 'default' | 'stated' | 'uncertain';

export type TaskField<T> = {
  value: T;
  confidence: Confidence;
  /** The exact words this came from, when it came from words at all. */
  source: string | null;
};

export function stated<T>(value: T, source: string): TaskField<T> {
  return { value, confidence: 'stated', source };
}

export function byDefault<T>(value: T): TaskField<T> {
  return { value, confidence: 'default', source: null };
}

export type HeatConstraint = 'none' | 'not_spicy';

export type TaskSummary = {
  /** Never discarded, never rewritten. Empty when the user left the Brief blank. */
  raw: string;
  dinners: TaskField<number>;
  /** People eating at each dinner. */
  peopleFed: TaskField<number>;
  cookCount: TaskField<number>;
  /** Dinners eaten from a linked earlier cook rather than cooked fresh. */
  leftoverDinners: TaskField<number>;
  /** Portions the user wants kept back with no dinner attached. Never modelled as lunch. */
  savedLaterPortions: TaskField<number>;
  activeMinutesPerCook: TaskField<number>;
  /** What the user is aiming for, delivered. Missing it is not a blocker. */
  targetDelivered: TaskField<number>;
  /** The hard ceiling, delivered. A plan known to exceed it is never recommended. */
  maxDelivered: TaskField<number>;
  heat: TaskField<HeatConstraint>;
  /** Equipment the user has said they do not have. */
  excludedEquipment: TaskField<string[]>;
  compactColdStorage: TaskField<boolean>;
};

/**
 * The default task: five dinners for one person, three cooks, two linked leftover dinners.
 *
 * This is the whole primary journey. `candidate-y.md` requires one activation of `Build my week`
 * against these values to produce a complete plan, and requires that reviewing an accurate summary
 * is not itself a decision — so a user who agrees with all of this has made ZERO decisions and
 * still gets a week.
 */
export const DEFAULT_TASK: TaskSummary = {
  raw: '',
  dinners: byDefault(5),
  peopleFed: byDefault(1),
  cookCount: byDefault(3),
  leftoverDinners: byDefault(2),
  savedLaterPortions: byDefault(0),
  activeMinutesPerCook: byDefault(30),
  targetDelivered: byDefault(70),
  maxDelivered: byDefault(90),
  heat: byDefault('none'),
  excludedEquipment: byDefault([]),
  compactColdStorage: byDefault(false)
};

/**
 * Portions the task actually asks for.
 *
 * Stated as arithmetic rather than a rule of thumb, because every downstream quantity depends on
 * it: each dinner feeds `peopleFed`, and portions explicitly saved for later are additional.
 */
export function requestedPortions(task: TaskSummary): number {
  return task.dinners.value * task.peopleFed.value + task.savedLaterPortions.value;
}

/** Dinners that are cooked fresh rather than eaten from an earlier cook. */
export function cookDinners(task: TaskSummary): number {
  return task.dinners.value - task.leftoverDinners.value;
}

/**
 * A plain-language rendering of the task, using the words the interface uses.
 *
 * The default reads:
 *   `5 dinners · feeds 1 · cook 3 times · 2 leftover dinners · about 30 active minutes ·
 *    aim for $70 delivered · $90 maximum`
 */
export function describeTask(task: TaskSummary): string {
  const parts = [
    `${task.dinners.value} ${task.dinners.value === 1 ? 'dinner' : 'dinners'}`,
    `feeds ${task.peopleFed.value}`,
    task.cookCount.value === 1 ? 'cook once' : `cook ${task.cookCount.value} times`
  ];

  if (task.leftoverDinners.value > 0) {
    parts.push(`${task.leftoverDinners.value} leftover ${task.leftoverDinners.value === 1 ? 'dinner' : 'dinners'}`);
  } else {
    parts.push('no leftovers');
  }
  if (task.savedLaterPortions.value > 0) {
    parts.push(`${task.savedLaterPortions.value} saved for later`);
  }

  parts.push(`about ${task.activeMinutesPerCook.value} active minutes`);
  // The target is an aim and the maximum is a promise, so they are worded differently on purpose.
  parts.push(`aim for $${task.targetDelivered.value} delivered`);
  parts.push(`$${task.maxDelivered.value} maximum`);
  if (task.heat.value === 'not_spicy') parts.push('not spicy');
  if (task.compactColdStorage.value) parts.push('compact cold storage');

  return parts.join(' · ');
}
