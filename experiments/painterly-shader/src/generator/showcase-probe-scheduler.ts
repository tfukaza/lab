/**
 * A small, renderer-agnostic scheduler for expensive reflection-probe captures.
 *
 * The scheduler owns no Babylon resources. Its callbacks let the scene perform
 * readiness checks, temporarily arm a render target, and detach an armed target
 * when work is cancelled. A capture stays in flight until the scene reports
 * completion or failure.
 */

export interface ShowcaseProbeCaptureRequest<ObjectId extends string> {
  readonly objectId: ObjectId;
  /** Scene/object revision this capture is intended to represent. */
  readonly revision: number;
  /** Unique request identity used to reject late completion callbacks. */
  readonly token: number;
}

export interface ShowcaseProbeSchedulerCallbacks<ObjectId extends string> {
  /**
   * Return true only when the probe can be captured without Babylon re-arming
   * a render-once target because one of its render-list meshes is not ready.
   */
  isReady(objectId: ObjectId, revision: number): boolean;
  /**
   * Arm exactly this probe for the upcoming render. Call completeCapture()
   * after the target renders, or retryCapture() if arming/rendering fails.
   */
  requestCapture(request: ShowcaseProbeCaptureRequest<ObjectId>): void;
  /**
   * Detach an already armed target. This is called when the scheduler or object
   * becomes inactive while a capture is in flight.
   */
  cancelCapture?(request: ShowcaseProbeCaptureRequest<ObjectId>): void;
}

export interface ShowcaseProbeSchedulerOptions {
  /** Whether tick() may request captures. Defaults to true. */
  enabled?: boolean;
  /**
   * Number of subsequent tick calls suppressed after a capture dispatch.
   * Defaults to 1, guaranteeing at least one capture-free tick.
   */
  captureIntervalTicks?: number;
  /**
   * Maximum number of queued candidates whose readiness may be checked by one
   * tick. Defaults to 1 so loading probes cannot create an unbounded CPU spike.
   */
  maxReadinessChecksPerTick?: number;
  /**
   * Whether every registered object starts dirty. Defaults to true so a probe
   * receives one capture the first time it becomes eligible.
   */
  initiallyDirty?: boolean;
}

export interface ShowcaseProbeSchedulerSnapshot<ObjectId extends string> {
  readonly enabled: boolean;
  readonly revision: number;
  readonly captureIntervalTicks: number;
  readonly maxReadinessChecksPerTick: number;
  readonly ticksUntilCaptureAllowed: number;
  readonly eligible: readonly ObjectId[];
  /** Dirty includes ineligible objects whose work is deferred until eligible. */
  readonly dirty: readonly ObjectId[];
  /** Runnable objects waiting behind the single in-flight capture budget. */
  readonly queued: readonly ObjectId[];
  readonly inFlight: ShowcaseProbeCaptureRequest<ObjectId> | null;
}

export class ShowcaseProbeScheduler<ObjectId extends string> {
  private readonly objectOrder: ObjectId[];
  private readonly objectSet: Set<ObjectId>;
  private readonly eligible = new Set<ObjectId>();
  private readonly desiredRevision = new Map<ObjectId, number>();
  private readonly capturedRevision = new Map<ObjectId, number>();
  private readonly queue: ObjectId[] = [];
  private readonly queued = new Set<ObjectId>();
  private readonly captureIntervalTicksValue: number;
  private readonly maxReadinessChecksPerTickValue: number;
  private enabledValue: boolean;
  private revisionValue = 0;
  private nextToken = 1;
  private ticksUntilCaptureAllowedValue = 0;
  private inFlightValue: ShowcaseProbeCaptureRequest<ObjectId> | null = null;

  constructor(
    objectIds: readonly ObjectId[],
    private readonly callbacks: ShowcaseProbeSchedulerCallbacks<ObjectId>,
    options: ShowcaseProbeSchedulerOptions = {},
  ) {
    this.objectOrder = [...objectIds];
    this.objectSet = new Set(this.objectOrder);
    if (this.objectSet.size !== this.objectOrder.length) {
      throw new Error('Showcase probe object IDs must be unique.');
    }

    this.enabledValue = options.enabled ?? true;
    this.captureIntervalTicksValue = positiveIntegerOption(
      options.captureIntervalTicks,
      1,
      'captureIntervalTicks',
    );
    this.maxReadinessChecksPerTickValue = positiveIntegerOption(
      options.maxReadinessChecksPerTick,
      1,
      'maxReadinessChecksPerTick',
    );
    const initialRevision = options.initiallyDirty === false ? -1 : 0;
    for (const objectId of this.objectOrder) {
      this.desiredRevision.set(objectId, initialRevision);
      this.capturedRevision.set(objectId, -1);
    }
  }

  get enabled(): boolean {
    return this.enabledValue;
  }

  get revision(): number {
    return this.revisionValue;
  }

  get captureIntervalTicks(): number {
    return this.captureIntervalTicksValue;
  }

  get maxReadinessChecksPerTick(): number {
    return this.maxReadinessChecksPerTickValue;
  }

  get ticksUntilCaptureAllowed(): number {
    return this.ticksUntilCaptureAllowedValue;
  }

  get inFlight(): ShowcaseProbeCaptureRequest<ObjectId> | null {
    return this.inFlightValue;
  }

  /**
   * Hidden/disabled state cancels an armed target and clears runnable work.
   * Dirty revisions are retained, so stale eligible probes are queued again
   * when the scheduler is re-enabled.
   */
  setEnabled(enabled: boolean): void {
    if (enabled === this.enabledValue) return;
    this.enabledValue = enabled;
    if (!enabled) {
      this.ticksUntilCaptureAllowedValue = 0;
      this.clearQueue();
      this.cancelInFlight();
      return;
    }
    this.enqueueAllRunnable();
  }

  /**
   * Eligibility should reflect actual visibility and whether the object's
   * active material samples its probe.
   */
  setEligible(objectId: ObjectId, eligible: boolean): void {
    this.assertKnown(objectId);
    if (eligible) {
      if (this.eligible.has(objectId)) return;
      this.eligible.add(objectId);
      this.enqueueIfRunnable(objectId);
      return;
    }

    if (!this.eligible.delete(objectId)) return;
    this.removeFromQueue(objectId);
    if (this.inFlightValue?.objectId === objectId) this.cancelInFlight();
  }

  /** Reconcile all object eligibility in canonical registration order. */
  setEligibility(eligibleIds: Iterable<ObjectId>): void {
    const next = new Set(eligibleIds);
    for (const objectId of next) this.assertKnown(objectId);
    for (const objectId of this.objectOrder) {
      this.setEligible(objectId, next.has(objectId));
    }
  }

  /**
   * Mark one probe dirty. Repeated invalidations coalesce into one queue entry,
   * while the desired revision advances to protect against stale completion.
   */
  invalidate(objectId: ObjectId): number {
    return this.invalidateMany([objectId]);
  }

  /** Mark a group dirty at one shared revision. */
  invalidateMany(objectIds: Iterable<ObjectId>): number {
    const ids = this.uniqueKnownIds(objectIds);
    if (ids.length === 0) return this.revisionValue;
    const revision = ++this.revisionValue;
    for (const objectId of ids) {
      this.desiredRevision.set(objectId, revision);
      this.enqueueIfRunnable(objectId);
    }
    return revision;
  }

  /** Mark every registered probe dirty at one shared scene revision. */
  invalidateAll(): number {
    return this.invalidateMany(this.objectOrder);
  }

  /**
   * Request at most one capture. Dispatch spacing is measured in tick calls,
   * including ticks made while the previous capture remains in flight.
   * Not-ready candidates rotate to the back of the queue fairly, and no more
   * than maxReadinessChecksPerTick candidates are checked in one call.
   */
  tick(): ShowcaseProbeCaptureRequest<ObjectId> | null {
    if (!this.enabledValue) return null;
    if (this.ticksUntilCaptureAllowedValue > 0) {
      this.ticksUntilCaptureAllowedValue--;
      return null;
    }
    if (this.inFlightValue || this.queue.length === 0) {
      return null;
    }

    const candidates = this.queue.length;
    let readinessChecks = 0;
    for (
      let index = 0;
      index < candidates &&
      readinessChecks < this.maxReadinessChecksPerTickValue;
      index++
    ) {
      const objectId = this.dequeue();
      if (objectId === undefined || !this.isRunnable(objectId)) continue;
      const revision = this.desiredRevision.get(objectId);
      if (revision === undefined) continue;

      readinessChecks++;
      let ready: boolean;
      try {
        ready = this.callbacks.isReady(objectId, revision);
      } catch (error) {
        this.enqueueIfRunnable(objectId);
        throw error;
      }

      // Readiness callbacks may themselves observe a newer scene revision.
      if (this.desiredRevision.get(objectId) !== revision) {
        this.enqueueIfRunnable(objectId);
        continue;
      }
      if (!ready) {
        this.enqueueIfRunnable(objectId);
        continue;
      }

      const request: ShowcaseProbeCaptureRequest<ObjectId> = {
        objectId,
        revision,
        token: this.nextToken++,
      };
      this.inFlightValue = request;
      this.ticksUntilCaptureAllowedValue = this.captureIntervalTicksValue;
      try {
        this.callbacks.requestCapture(request);
      } catch (error) {
        this.ticksUntilCaptureAllowedValue = 0;
        if (this.sameRequest(this.inFlightValue, request)) {
          this.inFlightValue = null;
          this.enqueueIfRunnable(objectId);
        }
        throw error;
      }
      return request;
    }
    return null;
  }

  /**
   * Mark the active request captured. A newer invalidation that arrived while
   * it was in flight remains dirty and is queued for another bounded capture.
   */
  completeCapture(request: ShowcaseProbeCaptureRequest<ObjectId>): boolean {
    if (!this.sameRequest(this.inFlightValue, request)) return false;
    this.inFlightValue = null;
    const captured = this.capturedRevision.get(request.objectId) ?? -1;
    this.capturedRevision.set(
      request.objectId,
      Math.max(captured, request.revision),
    );
    this.enqueueIfRunnable(request.objectId);
    return true;
  }

  /** Requeue the active request without advancing its captured revision. */
  retryCapture(request: ShowcaseProbeCaptureRequest<ObjectId>): boolean {
    if (!this.sameRequest(this.inFlightValue, request)) return false;
    this.inFlightValue = null;
    this.enqueueIfRunnable(request.objectId);
    return true;
  }

  /**
   * Cancel all runnable/in-flight work and acknowledge current dirty revisions.
   * Use setEnabled(false) instead when hidden work should remain stale and be
   * captured after visibility returns.
   */
  clear(): void {
    this.ticksUntilCaptureAllowedValue = 0;
    this.clearQueue();
    this.cancelInFlight();
    for (const objectId of this.objectOrder) {
      this.capturedRevision.set(
        objectId,
        this.desiredRevision.get(objectId) ?? -1,
      );
    }
  }

  isDirty(objectId: ObjectId): boolean {
    this.assertKnown(objectId);
    return this.isDirtyKnown(objectId);
  }

  snapshot(): ShowcaseProbeSchedulerSnapshot<ObjectId> {
    return {
      enabled: this.enabledValue,
      revision: this.revisionValue,
      captureIntervalTicks: this.captureIntervalTicksValue,
      maxReadinessChecksPerTick: this.maxReadinessChecksPerTickValue,
      ticksUntilCaptureAllowed: this.ticksUntilCaptureAllowedValue,
      eligible: this.objectOrder.filter((objectId) =>
        this.eligible.has(objectId),
      ),
      dirty: this.objectOrder.filter((objectId) =>
        this.isDirtyKnown(objectId),
      ),
      queued: [...this.queue],
      inFlight: this.inFlightValue
        ? { ...this.inFlightValue }
        : null,
    };
  }

  private assertKnown(objectId: ObjectId): void {
    if (!this.objectSet.has(objectId)) {
      throw new Error(`Unknown showcase probe object ID: ${objectId}`);
    }
  }

  private uniqueKnownIds(objectIds: Iterable<ObjectId>): ObjectId[] {
    const ids: ObjectId[] = [];
    const seen = new Set<ObjectId>();
    for (const objectId of objectIds) {
      this.assertKnown(objectId);
      if (seen.has(objectId)) continue;
      seen.add(objectId);
      ids.push(objectId);
    }
    return ids;
  }

  private isDirtyKnown(objectId: ObjectId): boolean {
    return (
      (this.desiredRevision.get(objectId) ?? -1) >
      (this.capturedRevision.get(objectId) ?? -1)
    );
  }

  private isRunnable(objectId: ObjectId): boolean {
    return (
      this.enabledValue &&
      this.eligible.has(objectId) &&
      this.isDirtyKnown(objectId)
    );
  }

  private enqueueIfRunnable(objectId: ObjectId): void {
    if (
      !this.isRunnable(objectId) ||
      this.queued.has(objectId) ||
      this.inFlightValue?.objectId === objectId
    ) {
      return;
    }
    this.queue.push(objectId);
    this.queued.add(objectId);
  }

  private enqueueAllRunnable(): void {
    for (const objectId of this.objectOrder) {
      this.enqueueIfRunnable(objectId);
    }
  }

  private dequeue(): ObjectId | undefined {
    const objectId = this.queue.shift();
    if (objectId !== undefined) this.queued.delete(objectId);
    return objectId;
  }

  private removeFromQueue(objectId: ObjectId): void {
    if (!this.queued.delete(objectId)) return;
    const index = this.queue.indexOf(objectId);
    if (index >= 0) this.queue.splice(index, 1);
  }

  private clearQueue(): void {
    this.queue.length = 0;
    this.queued.clear();
  }

  private cancelInFlight(): void {
    const request = this.inFlightValue;
    if (!request) return;
    this.inFlightValue = null;
    this.callbacks.cancelCapture?.(request);
  }

  private sameRequest(
    left: ShowcaseProbeCaptureRequest<ObjectId> | null,
    right: ShowcaseProbeCaptureRequest<ObjectId>,
  ): boolean {
    return (
      left?.token === right.token &&
      left.objectId === right.objectId &&
      left.revision === right.revision
    );
  }
}

function positiveIntegerOption(
  value: number | undefined,
  fallback: number,
  name: string,
): number {
  const resolved = value ?? fallback;
  if (!Number.isInteger(resolved) || resolved <= 0) {
    throw new RangeError(`${name} must be a positive integer.`);
  }
  return resolved;
}
