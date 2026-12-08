export async function blobToWavBase64(blob: Blob, sampleRate = 16000): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const audioContext = new AudioContext();
  try {
    const decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0));
    const mono = mixToMono(decoded);
    const resampled = resampleLinear(mono, decoded.sampleRate, sampleRate);
    const wav = encodePcm16Wav(resampled, sampleRate);
    return arrayBufferToBase64(wav);
  } finally {
    await audioContext.close();
  }
}

export function mergePcmBuffers(buffers: Float32Array[]): Float32Array {
  const length = buffers.reduce((total, buffer) => total + buffer.length, 0);
  const merged = new Float32Array(length);
  let offset = 0;
  for (const buffer of buffers) {
    merged.set(buffer, offset);
    offset += buffer.length;
  }
  return merged;
}

export function encodeWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const wav = encodePcm16Wav(samples, sampleRate);
  return new Blob([wav], { type: 'audio/wav' });
}

export function hasAudibleSignal(samples: Float32Array, threshold = 0.006): boolean {
  if (!samples.length) return false;
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples.length) > threshold;
}

export type SpeechChunkFlushReason = 'pause' | 'long-pause' | 'safety';

export function getSpeechChunkFlushReason({
  hasSpeech,
  rms,
  quietForMs,
  chunkDurationMs,
  minChunkMs,
  silenceMs,
  quietRms,
  softMaxMs,
  hardMaxMs
}: {
  hasSpeech: boolean;
  rms: number;
  quietForMs: number;
  chunkDurationMs: number;
  minChunkMs: number;
  silenceMs: number;
  quietRms: number;
  softMaxMs: number;
  hardMaxMs: number;
}): SpeechChunkFlushReason | null {
  if (chunkDurationMs >= hardMaxMs) return 'safety';

  if (!hasSpeech) return null;

  const isQuiet = rms <= quietRms;
  if (!isQuiet) return null;

  if (chunkDurationMs >= minChunkMs && quietForMs >= silenceMs) return 'pause';
  if (chunkDurationMs >= softMaxMs && quietForMs >= Math.min(600, silenceMs)) return 'long-pause';

  return null;
}

export function mergeTranscriptEntries<T extends { startMs: number; text: string; source: string }>(
  existing: T[],
  incoming: T[],
  overlapMs = 400
): T[] {
  const merged: T[] = [];
  const seen = new Set<string>();
  for (const item of [...existing, ...incoming].sort((left, right) => left.startMs - right.startMs)) {
    const normalized = normalizeTranscriptText(item.text);
    const nearDuplicateIndex = merged.findIndex(
      (entry) =>
        Math.abs(entry.startMs - item.startMs) <= overlapMs + 250 &&
        normalizeTranscriptText(entry.text) === normalized
    );
    const key = `${item.source}:${item.startMs}:${normalized}`;
    if (!normalized) continue;
    if (nearDuplicateIndex !== -1) {
      merged[nearDuplicateIndex] = mergeRicherTranscriptMetadata(merged[nearDuplicateIndex], item);
      seen.add(key);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

function mergeRicherTranscriptMetadata<T>(existing: T, incoming: T): T {
  const existingWords = readTranscriptWords(existing);
  const incomingWords = readTranscriptWords(incoming);
  if (incomingWords.length <= existingWords.length) return existing;
  return { ...incoming, ...existing, words: incomingWords } as T;
}

function readTranscriptWords(item: unknown): unknown[] {
  if (!item || typeof item !== 'object' || !('words' in item)) return [];
  const words = (item as { words?: unknown }).words;
  return Array.isArray(words) ? words : [];
}

function normalizeTranscriptText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function mixToMono(buffer: AudioBuffer): Float32Array {
  const output = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) {
      output[i] += data[i] / buffer.numberOfChannels;
    }
  }
  return output;
}

function resampleLinear(input: Float32Array, sourceRate: number, targetRate: number): Float32Array {
  if (sourceRate === targetRate) return input;
  const ratio = sourceRate / targetRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i += 1) {
    const sourceIndex = i * ratio;
    const left = Math.floor(sourceIndex);
    const right = Math.min(input.length - 1, left + 1);
    const weight = sourceIndex - left;
    output[i] = input[left] * (1 - weight) + input[right] * weight;
  }

  return output;
}

function encodePcm16Wav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  writeWavHeader(view, sampleRate, dataLength);

  let offset = 44;
  for (const sample of samples) {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

export function joinWavChunks(chunks: Blob[], sampleRate: number): Blob {
  const pcm = chunks.map((chunk) => chunk.slice(44));
  const header = new ArrayBuffer(44);
  writeWavHeader(new DataView(header), sampleRate, pcm.reduce((sum, chunk) => sum + chunk.size, 0));
  return new Blob([header, ...pcm], { type: 'audio/wav' });
}

function writeWavHeader(view: DataView, sampleRate: number, dataLength: number) {
  const bytesPerSample = 2;
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataLength, true);
}

function writeString(view: DataView, offset: number, value: string): void {
  for (let i = 0; i < value.length; i += 1) {
    view.setUint8(offset + i, value.charCodeAt(i));
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}
