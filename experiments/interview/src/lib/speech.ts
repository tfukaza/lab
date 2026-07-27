import type { SpeechMetrics, TimedTranscript } from '$lib/interview';

const LONG_PAUSE_MS = 2_000;
const WORD_PATTERN = /[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?/g;
const WORD_TIMING_RESOLUTION_MS = 100;
const FALLBACK_WORD_DURATION_MS = 350;
const MIN_ESTIMATED_WORD_DURATION_MS = 100;

const fillerPhrases = [
  'um',
  'uh',
  'er',
  'ah',
  'hmm',
  'like',
  'you know',
  'i mean',
  'kind of',
  'sort of',
  'basically',
  'actually',
  'right'
];

const hedgePhrases = [
  'i think',
  'i guess',
  'maybe',
  'probably',
  'roughly',
  'approximately',
  'kind of',
  'sort of',
  'might',
  'could maybe'
];

type TranscriptWord = NonNullable<TimedTranscript['words']>[number];

export function ensureTranscriptWordTimings(entry: TimedTranscript): TimedTranscript {
  if (entry.words?.length) {
    return {
      ...entry,
      words: normalizeProviderWordTimings(entry.words)
    };
  }

  const tokens = extractTimingTokens(entry.text);
  if (!tokens.length) return entry;

  const startMs = roundToTimingResolution(Math.max(0, entry.startMs));
  const rawEndMs =
    entry.endMs > entry.startMs ? entry.endMs : entry.startMs + tokens.length * FALLBACK_WORD_DURATION_MS;
  const endMs = Math.max(
    startMs + tokens.length * MIN_ESTIMATED_WORD_DURATION_MS,
    roundToTimingResolution(rawEndMs)
  );
  const durationMs = endMs - startMs;
  const weights = tokens.map((token) => estimateSyllables(token));
  const totalWeight = weights.reduce((total, weight) => total + weight, 0);

  let previousEndMs = startMs;
  let elapsedWeight = 0;
  const words = tokens.map((word, index) => {
    const wordStartMs = index === 0 ? startMs : previousEndMs;
    elapsedWeight += weights[index];
    const proportionalEndMs =
      index === tokens.length - 1 ? endMs : startMs + (durationMs * elapsedWeight) / totalWeight;
    const wordEndMs = Math.max(
      wordStartMs + MIN_ESTIMATED_WORD_DURATION_MS,
      Math.min(endMs, roundToTimingResolution(proportionalEndMs))
    );
    previousEndMs = wordEndMs;
    return {
      word,
      startMs: wordStartMs,
      endMs: wordEndMs,
      timingSource: 'estimated' as const
    };
  });

  return {
    ...entry,
    endMs: Math.max(entry.endMs, words[words.length - 1]?.endMs ?? entry.endMs),
    words
  };
}

export function calculateSpeechMetrics(transcripts: TimedTranscript[]): SpeechMetrics {
  const sorted = [...transcripts]
    .filter((item) => item.text.trim())
    .sort((left, right) => left.startMs - right.startMs);
  const utteranceWordCounts = sorted.map((item) => countWords(item.text));
  const totalWords = utteranceWordCounts.reduce((total, count) => total + count, 0);
  const totalSpeakingMs = sorted.reduce((total, item) => total + Math.max(0, item.endMs - item.startMs), 0);
  const firstStartMs = sorted[0]?.startMs ?? 0;
  const lastEndMs = sorted.reduce((max, item) => Math.max(max, item.endMs), firstStartMs);
  const transcriptWindowMs = sorted.length ? Math.max(0, lastEndMs - firstStartMs) : 0;
  const text = sorted.map((item) => item.text).join(' ');
  const fillerExamples = countPhraseList(text, fillerPhrases);
  const hedgeExamples = countPhraseList(text, hedgePhrases);
  const fillerCount = sumPhraseCounts(fillerExamples);
  const hedgeCount = sumPhraseCounts(hedgeExamples);
  const wordTimingRange = calculateWordTimingRange(sorted);
  const timingMs = totalSpeakingMs || wordTimingRange;
  const longPauses = calculateLongPauses(sorted);
  const longestPauseMs = longPauses.length ? Math.max(...longPauses) : null;
  const averageUtteranceWords = utteranceWordCounts.length
    ? roundToOneDecimal(totalWords / utteranceWordCounts.length)
    : null;
  const longestUtteranceWords = utteranceWordCounts.length ? Math.max(...utteranceWordCounts) : 0;
  const durationMinutes = timingMs > 0 ? timingMs / 60_000 : 0;

  return {
    transcriptUtteranceCount: sorted.length,
    totalWords,
    totalSpeakingMs,
    transcriptWindowMs,
    wordsPerMinute: durationMinutes > 0 && totalWords > 0 ? Math.round(totalWords / durationMinutes) : null,
    fillerCount,
    fillerRatePerMinute: durationMinutes > 0 ? roundToOneDecimal(fillerCount / durationMinutes) : null,
    fillerExamples,
    hedgeCount,
    hedgeExamples,
    longPauseCount: longPauses.length,
    longestPauseMs,
    averageUtteranceWords,
    longestUtteranceWords,
    hasWordTimings: sorted.some((item) => Boolean(item.words?.length))
  };
}

function countWords(text: string) {
  return tokenize(text).length;
}

function tokenize(text: string) {
  return extractTimingTokens(text).map((token) => token.toLowerCase());
}

function countPhraseList(text: string, phrases: string[]) {
  const tokens = tokenize(text);
  return phrases
    .map((phrase) => ({
      phrase,
      count: countTokenPhrase(tokens, tokenize(phrase))
    }))
    .filter((item) => item.count > 0)
    .sort((left, right) => right.count - left.count || left.phrase.localeCompare(right.phrase));
}

function countTokenPhrase(tokens: string[], phraseTokens: string[]) {
  if (!tokens.length || !phraseTokens.length || phraseTokens.length > tokens.length) return 0;

  let count = 0;
  for (let index = 0; index <= tokens.length - phraseTokens.length; index += 1) {
    const matched = phraseTokens.every((token, phraseIndex) => tokens[index + phraseIndex] === token);
    if (matched) count += 1;
  }
  return count;
}

function sumPhraseCounts(items: Array<{ count: number }>) {
  return items.reduce((total, item) => total + item.count, 0);
}

function calculateLongPauses(transcripts: TimedTranscript[]) {
  const pauses: number[] = [];
  for (let index = 1; index < transcripts.length; index += 1) {
    const previous = transcripts[index - 1];
    const current = transcripts[index];
    const pauseMs = current.startMs - previous.endMs;
    if (pauseMs >= LONG_PAUSE_MS) pauses.push(pauseMs);
  }
  return pauses;
}

function calculateWordTimingRange(transcripts: TimedTranscript[]) {
  const words = transcripts.flatMap((item) => item.words ?? []);
  if (!words.length) return 0;

  const firstStartMs = words.reduce((min, word) => Math.min(min, word.startMs), words[0].startMs);
  const lastEndMs = words.reduce((max, word) => Math.max(max, word.endMs), words[0].endMs);
  return Math.max(0, lastEndMs - firstStartMs);
}

function extractTimingTokens(text: string) {
  return Array.from(text.matchAll(WORD_PATTERN), (match) => match[0]);
}

function normalizeProviderWordTimings(words: TranscriptWord[]): TranscriptWord[] {
  return words
    .filter((word) => word.word.trim() && Number.isFinite(word.startMs) && Number.isFinite(word.endMs))
    .map((word) => ({
      ...word,
      startMs: Math.round(word.startMs),
      endMs: Math.max(Math.round(word.endMs), Math.round(word.startMs) + MIN_ESTIMATED_WORD_DURATION_MS),
      timingSource: word.timingSource ?? 'provider'
    }))
    .sort((left, right) => left.startMs - right.startMs);
}

function estimateSyllables(word: string) {
  const normalized = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!normalized) return 1;
  const candidate = normalized.length > 3 ? normalized.replace(/e$/, '') : normalized;
  return Math.max(1, candidate.match(/[aeiouy]+/g)?.length ?? 1);
}

function roundToTimingResolution(value: number) {
  return Math.round(value / WORD_TIMING_RESOLUTION_MS) * WORD_TIMING_RESOLUTION_MS;
}

function roundToOneDecimal(value: number) {
  return Math.round(value * 10) / 10;
}
