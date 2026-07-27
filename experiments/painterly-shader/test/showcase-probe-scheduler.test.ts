import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ShowcaseProbeScheduler,
  type ShowcaseProbeCaptureRequest,
  type ShowcaseProbeSchedulerOptions,
} from '../src/generator/showcase-probe-scheduler.js';

const IDS = ['a', 'b', 'c'] as const;
type ObjectId = (typeof IDS)[number];
type CaptureRequest = ShowcaseProbeCaptureRequest<ObjectId>;

function createHarness(options: ShowcaseProbeSchedulerOptions = {}) {
  const ready = new Set<ObjectId>(IDS);
  const requested: CaptureRequest[] = [];
  const cancelled: CaptureRequest[] = [];
  const readinessChecks: ObjectId[] = [];
  const scheduler = new ShowcaseProbeScheduler<ObjectId>(
    IDS,
    {
      isReady(objectId) {
        readinessChecks.push(objectId);
        return ready.has(objectId);
      },
      requestCapture(request) {
        requested.push(request);
      },
      cancelCapture(request) {
        cancelled.push(request);
      },
    },
    options,
  );
  return {
    scheduler,
    ready,
    requested,
    cancelled,
    readinessChecks,
  };
}

function requireRequest(
  request: CaptureRequest | null,
): CaptureRequest {
  if (request === null) throw new Error('Expected a probe capture request.');
  return request;
}

describe('showcase reflection-probe scheduler', () => {
  it('requests at most one eligible dirty probe per tick', () => {
    const { scheduler, requested } = createHarness();
    scheduler.setEligibility(IDS);

    assert.deepEqual(scheduler.snapshot().queued, IDS);
    const first = requireRequest(scheduler.tick());
    assert.equal(first.objectId, 'a');
    assert.equal(first.revision, 0);
    assert.equal(requested.length, 1);

    assert.equal(scheduler.tick(), null);
    assert.equal(requested.length, 1);
    assert.equal(scheduler.completeCapture(first), true);

    const second = requireRequest(scheduler.tick());
    assert.equal(second.objectId, 'b');
    assert.equal(requested.length, 2);
    assert.equal(scheduler.completeCapture(second), true);

    assert.equal(scheduler.tick(), null);
    const third = requireRequest(scheduler.tick());
    assert.equal(third.objectId, 'c');
    assert.equal(requested.length, 3);
    assert.equal(scheduler.completeCapture(third), true);
    assert.equal(scheduler.tick(), null);
    assert.deepEqual(scheduler.snapshot().dirty, []);
  });

  it('coalesces repeated invalidations and requeues a newer in-flight revision', () => {
    const { scheduler, requested } = createHarness({
      initiallyDirty: false,
    });
    scheduler.setEligible('a', true);

    assert.equal(scheduler.invalidate('a'), 1);
    assert.equal(scheduler.invalidate('a'), 2);
    assert.equal(scheduler.invalidate('a'), 3);
    assert.deepEqual(scheduler.snapshot().queued, ['a']);

    const stale = requireRequest(scheduler.tick());
    assert.equal(stale.revision, 3);
    assert.equal(scheduler.invalidate('a'), 4);
    assert.deepEqual(scheduler.snapshot().queued, []);
    assert.equal(scheduler.completeCapture(stale), true);
    assert.deepEqual(scheduler.snapshot().queued, ['a']);

    assert.equal(scheduler.tick(), null);
    const current = requireRequest(scheduler.tick());
    assert.equal(current.revision, 4);
    assert.notEqual(current.token, stale.token);
    assert.equal(scheduler.completeCapture(stale), false);
    assert.equal(scheduler.inFlight?.token, current.token);
    assert.equal(scheduler.completeCapture(current), true);
    assert.equal(requested.length, 2);
    assert.deepEqual(scheduler.snapshot().dirty, []);
  });

  it('globally invalidates once and defers ineligible dirty probes', () => {
    const { scheduler } = createHarness({ initiallyDirty: false });
    scheduler.setEligibility(['a', 'c']);

    const revision = scheduler.invalidateAll();
    assert.equal(revision, 1);
    assert.deepEqual(scheduler.snapshot().dirty, IDS);
    assert.deepEqual(scheduler.snapshot().queued, ['a', 'c']);

    const first = requireRequest(scheduler.tick());
    assert.equal(first.objectId, 'a');
    assert.equal(first.revision, revision);
    scheduler.completeCapture(first);

    assert.equal(scheduler.tick(), null);
    const second = requireRequest(scheduler.tick());
    assert.equal(second.objectId, 'c');
    assert.equal(second.revision, revision);
    scheduler.completeCapture(second);

    assert.deepEqual(scheduler.snapshot().dirty, ['b']);
    assert.deepEqual(scheduler.snapshot().queued, []);
    scheduler.setEligible('b', true);
    assert.deepEqual(scheduler.snapshot().queued, ['b']);
    assert.equal(scheduler.tick(), null);
    const deferred = requireRequest(scheduler.tick());
    assert.equal(deferred.objectId, 'b');
    assert.equal(deferred.revision, revision);
  });

  it('cancels armed work and clears its runnable queue while disabled', () => {
    const { scheduler, cancelled } = createHarness();
    scheduler.setEligibility(IDS);
    const active = requireRequest(scheduler.tick());

    scheduler.setEnabled(false);
    assert.equal(scheduler.enabled, false);
    assert.equal(scheduler.inFlight, null);
    assert.deepEqual(cancelled, [active]);
    assert.deepEqual(scheduler.snapshot().queued, []);
    assert.equal(scheduler.completeCapture(active), false);
    assert.equal(scheduler.tick(), null);

    scheduler.invalidateAll();
    assert.deepEqual(scheduler.snapshot().queued, []);
    assert.deepEqual(scheduler.snapshot().dirty, IDS);

    scheduler.setEnabled(true);
    assert.deepEqual(scheduler.snapshot().queued, IDS);
    const restarted = requireRequest(scheduler.tick());
    assert.equal(restarted.objectId, 'a');
    assert.notEqual(restarted.token, active.token);
  });

  it('cancels only the in-flight object when it becomes ineligible', () => {
    const { scheduler, cancelled } = createHarness();
    scheduler.setEligibility(['a', 'b']);
    const active = requireRequest(scheduler.tick());
    assert.equal(active.objectId, 'a');

    scheduler.setEligible('a', false);
    assert.deepEqual(cancelled, [active]);
    assert.equal(scheduler.inFlight, null);
    assert.deepEqual(scheduler.snapshot().queued, ['b']);

    assert.equal(scheduler.tick(), null);
    const next = requireRequest(scheduler.tick());
    assert.equal(next.objectId, 'b');
    scheduler.completeCapture(next);
    assert.deepEqual(scheduler.snapshot().dirty, ['a', 'c']);
  });

  it('checks one candidate by default and rotates blocked probes fairly', () => {
    const { scheduler, ready, readinessChecks, requested } = createHarness();
    scheduler.setEligibility(['a', 'b']);
    ready.delete('a');

    assert.equal(scheduler.tick(), null);
    assert.deepEqual(readinessChecks, ['a']);
    assert.deepEqual(scheduler.snapshot().queued, ['b', 'a']);

    const readyRequest = requireRequest(scheduler.tick());
    assert.equal(readyRequest.objectId, 'b');
    assert.deepEqual(readinessChecks, ['a', 'b']);
    scheduler.completeCapture(readyRequest);

    assert.equal(scheduler.tick(), null);
    assert.deepEqual(readinessChecks, ['a', 'b']);
    assert.equal(scheduler.tick(), null);
    assert.deepEqual(readinessChecks, ['a', 'b', 'a']);
    assert.equal(requested.length, 1);
    assert.deepEqual(scheduler.snapshot().queued, ['a']);

    ready.add('a');
    const unblocked = requireRequest(scheduler.tick());
    assert.equal(unblocked.objectId, 'a');
    assert.equal(requested.length, 2);
  });

  it('caps configured readiness work while preserving queue fairness', () => {
    const {
      scheduler,
      ready,
      readinessChecks,
    } = createHarness({ maxReadinessChecksPerTick: 2 });
    scheduler.setEligibility(IDS);
    ready.clear();
    ready.add('c');

    assert.equal(scheduler.tick(), null);
    assert.deepEqual(readinessChecks, ['a', 'b']);
    assert.deepEqual(scheduler.snapshot().queued, ['c', 'a', 'b']);

    const request = requireRequest(scheduler.tick());
    assert.equal(request.objectId, 'c');
    assert.deepEqual(readinessChecks, ['a', 'b', 'c']);
    assert.deepEqual(scheduler.snapshot().queued, ['a', 'b']);
  });

  it('enforces capture spacing after synchronous completion', () => {
    const requested: CaptureRequest[] = [];
    let scheduler!: ShowcaseProbeScheduler<ObjectId>;
    scheduler = new ShowcaseProbeScheduler<ObjectId>(
      IDS,
      {
        isReady: () => true,
        requestCapture(request) {
          requested.push(request);
          scheduler.completeCapture(request);
        },
      },
      {
        captureIntervalTicks: 3,
        maxReadinessChecksPerTick: 1,
      },
    );
    scheduler.setEligibility(IDS);

    assert.equal(requireRequest(scheduler.tick()).objectId, 'a');
    assert.equal(scheduler.inFlight, null);
    assert.equal(scheduler.ticksUntilCaptureAllowed, 3);
    assert.equal(scheduler.tick(), null);
    assert.equal(scheduler.ticksUntilCaptureAllowed, 2);
    assert.equal(scheduler.tick(), null);
    assert.equal(scheduler.ticksUntilCaptureAllowed, 1);
    assert.equal(scheduler.tick(), null);
    assert.equal(scheduler.ticksUntilCaptureAllowed, 0);
    assert.equal(requireRequest(scheduler.tick()).objectId, 'b');
    assert.deepEqual(
      requested.map((request) => request.objectId),
      ['a', 'b'],
    );
  });

  it('retries failed captures with a new token and ignores late completion', () => {
    const { scheduler } = createHarness();
    scheduler.setEligible('a', true);
    const failed = requireRequest(scheduler.tick());

    assert.equal(scheduler.retryCapture(failed), true);
    assert.deepEqual(scheduler.snapshot().queued, ['a']);
    assert.equal(scheduler.tick(), null);
    const retry = requireRequest(scheduler.tick());
    assert.equal(retry.objectId, 'a');
    assert.equal(retry.revision, failed.revision);
    assert.notEqual(retry.token, failed.token);

    assert.equal(scheduler.completeCapture(failed), false);
    assert.equal(scheduler.completeCapture(retry), true);
    assert.deepEqual(scheduler.snapshot().dirty, ['b', 'c']);
  });

  it('does not dispatch a revision invalidated during its readiness check', () => {
    const requested: CaptureRequest[] = [];
    let invalidateDuringReadiness = true;
    let scheduler!: ShowcaseProbeScheduler<ObjectId>;
    scheduler = new ShowcaseProbeScheduler<ObjectId>(
      IDS,
      {
        isReady(objectId) {
          if (invalidateDuringReadiness) {
            invalidateDuringReadiness = false;
            scheduler.invalidate(objectId);
          }
          return true;
        },
        requestCapture(request) {
          requested.push(request);
        },
      },
      { initiallyDirty: false },
    );
    scheduler.setEligible('a', true);
    scheduler.invalidate('a');

    assert.equal(scheduler.tick(), null);
    assert.equal(requested.length, 0);
    const current = requireRequest(scheduler.tick());
    assert.equal(current.objectId, 'a');
    assert.equal(current.revision, 2);
    assert.equal(requested.length, 1);
  });

  it('clear acknowledges dirty revisions and validates constructor options', () => {
    const { scheduler, cancelled } = createHarness();
    scheduler.setEligibility(IDS);
    const active = requireRequest(scheduler.tick());
    scheduler.clear();

    assert.deepEqual(cancelled, [active]);
    assert.deepEqual(scheduler.snapshot().dirty, []);
    assert.deepEqual(scheduler.snapshot().queued, []);
    assert.equal(scheduler.tick(), null);

    assert.throws(
      () =>
        new ShowcaseProbeScheduler(
          ['duplicate', 'duplicate'],
          {
            isReady: () => true,
            requestCapture: () => {},
          },
        ),
      /must be unique/,
    );
    assert.throws(
      () =>
        new ShowcaseProbeScheduler(
          ['a'],
          {
            isReady: () => true,
            requestCapture: () => {},
          },
          { captureIntervalTicks: 0 },
        ),
      /captureIntervalTicks must be a positive integer/,
    );
    assert.throws(
      () =>
        new ShowcaseProbeScheduler(
          ['a'],
          {
            isReady: () => true,
            requestCapture: () => {},
          },
          { maxReadinessChecksPerTick: 1.5 },
        ),
      /maxReadinessChecksPerTick must be a positive integer/,
    );
  });
});
