import { describe, expect, it } from 'vitest';
import {
  encodeWavBlob,
  getSpeechChunkFlushReason,
  hasAudibleSignal,
  mergePcmBuffers,
  mergeTranscriptEntries
} from '../../src/lib/audio';

const chunkPolicy = {
  minChunkMs: 1500,
  silenceMs: 1250,
  quietRms: 0.012,
  softMaxMs: 45000,
  hardMaxMs: 120000
};

describe('audio utilities', () => {
  it('merges PCM buffers in order', () => {
    const merged = mergePcmBuffers([new Float32Array([0.1, 0.2]), new Float32Array([0.3])]);
    expect(Array.from(merged)).toEqual([0.10000000149011612, 0.20000000298023224, 0.30000001192092896]);
  });

  it('encodes PCM samples as a WAV blob', async () => {
    const blob = encodeWavBlob(new Float32Array([0, 0.5, -0.5]), 16_000);
    const header = new TextDecoder().decode((await blob.arrayBuffer()).slice(0, 4));
    expect(blob.type).toBe('audio/wav');
    expect(header).toBe('RIFF');
  });

  it('detects audible samples above a threshold', () => {
    expect(hasAudibleSignal(new Float32Array([0, 0.001, -0.001]))).toBe(false);
    expect(hasAudibleSignal(new Float32Array([0.2, -0.2, 0.1]))).toBe(true);
  });

  it('waits for a quiet pause instead of cutting active speech at 10 seconds', () => {
    expect(
      getSpeechChunkFlushReason({
        ...chunkPolicy,
        hasSpeech: true,
        rms: 0.04,
        quietForMs: 0,
        chunkDurationMs: 11000
      })
    ).toBeNull();
  });

  it('flushes speech after a sustained volume drop', () => {
    expect(
      getSpeechChunkFlushReason({
        ...chunkPolicy,
        hasSpeech: true,
        rms: 0.004,
        quietForMs: 1600,
        chunkDurationMs: 3200
      })
    ).toBe('pause');
  });

  it('uses long-chunk limits only at quiet points until the safety cap', () => {
    expect(
      getSpeechChunkFlushReason({
        ...chunkPolicy,
        hasSpeech: true,
        rms: 0.03,
        quietForMs: 0,
        chunkDurationMs: 60000
      })
    ).toBeNull();
    expect(
      getSpeechChunkFlushReason({
        ...chunkPolicy,
        hasSpeech: true,
        rms: 0.004,
        quietForMs: 700,
        chunkDurationMs: 60000
      })
    ).toBe('long-pause');
    expect(
      getSpeechChunkFlushReason({
        ...chunkPolicy,
        hasSpeech: true,
        rms: 0.03,
        quietForMs: 0,
        chunkDurationMs: 125000
      })
    ).toBe('safety');
  });

  it('sorts and dedupes overlapping transcript chunks', () => {
    const merged = mergeTranscriptEntries(
      [{ id: 'late', startMs: 2000, text: 'then cache reads', source: 'deepgram' }],
      [
        { id: 'early', startMs: 1000, text: 'API handles writes', source: 'deepgram' },
        { id: 'dupe', startMs: 1180, text: 'api handles writes', source: 'deepgram' }
      ],
      400
    );
    expect(merged.map((item) => item.id)).toEqual(['early', 'late']);
  });

  it('keeps richer word metadata when duplicate transcript chunks overlap', () => {
    const merged = mergeTranscriptEntries(
      [{ id: 'plain', startMs: 1000, text: 'client talks', source: 'deepgram' }],
      [
        {
          id: 'timed',
          startMs: 1080,
          text: 'client talks',
          source: 'deepgram',
          words: [
            { word: 'client', startMs: 1000, endMs: 1200 },
            { word: 'talks', startMs: 1200, endMs: 1400 }
          ]
        }
      ],
      400
    );

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('plain');
    expect(merged[0].words).toHaveLength(2);
  });
});
