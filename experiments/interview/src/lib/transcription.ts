import type { TimedTranscript } from '$lib/interview';

export type TranscriptSegment = Pick<TimedTranscript, 'startMs' | 'endMs' | 'text'>;

export function readWhisperSegments(output: unknown, durationMs: number): TranscriptSegment[] {
  if (!output || typeof output !== 'object' || !('transcription' in output) ||
      !Array.isArray(output.transcription)) {
    throw new Error('Whisper did not return JSON segments.');
  }

  const segments: TranscriptSegment[] = [];
  let previousEnd = 0;
  for (const segment of output.transcription) {
    const text = typeof segment?.text === 'string' ? segment.text.trim() : '';
    if (!text || !text.replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]/g, '').trim()) continue;

    const { from, to } = segment.offsets ?? {};
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    const startMs = Math.max(previousEnd, Math.min(from, durationMs));
    const endMs = Math.min(to, durationMs);
    if (endMs <= startMs) continue;
    segments.push({ startMs, endMs, text });
    previousEnd = endMs;
  }
  return segments;
}
