import { describe, expect, it } from 'vitest';
import { ensureTranscriptWordTimings } from '../../src/lib/speech';
import type { TimedTranscript } from '../../src/lib/interview';

function transcript(overrides: Partial<TimedTranscript>): TimedTranscript {
  return {
    id: 't-1',
    startMs: 1000,
    endMs: 3000,
    text: 'client talks to server',
    source: 'manual',
    ...overrides
  };
}

describe('speech timing utilities', () => {
  it('estimates monotonic word timings for chunk-level transcripts', () => {
    const timed = ensureTranscriptWordTimings(transcript({}));

    expect(timed.words?.map((word) => word.word)).toEqual(['client', 'talks', 'to', 'server']);
    expect(timed.words?.[0]).toMatchObject({ startMs: 1000, timingSource: 'estimated' });
    expect(timed.words?.at(-1)?.endMs).toBeLessThanOrEqual(timed.endMs);
    for (let index = 1; index < timed.words!.length; index += 1) {
      expect(timed.words![index].startMs).toBeGreaterThanOrEqual(timed.words![index - 1].endMs);
    }
  });

  it('creates a useful timing window when a manual transcript has no duration', () => {
    const timed = ensureTranscriptWordTimings(transcript({ startMs: 5000, endMs: 5000, text: 'what about retries' }));

    expect(timed.words).toHaveLength(3);
    expect(timed.endMs).toBeGreaterThan(5000);
    expect(timed.words?.every((word) => word.timingSource === 'estimated')).toBe(true);
  });

  it('preserves provider word timings and marks their source', () => {
    const timed = ensureTranscriptWordTimings(
      transcript({
        words: [
          { word: 'server', startMs: 1600, endMs: 1750, confidence: 0.9 },
          { word: 'client', startMs: 1100, endMs: 1300, confidence: 0.8 }
        ]
      })
    );

    expect(timed.words?.map((word) => word.word)).toEqual(['client', 'server']);
    expect(timed.words?.every((word) => word.timingSource === 'provider')).toBe(true);
  });
});
