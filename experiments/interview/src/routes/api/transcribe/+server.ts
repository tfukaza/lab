import { error, json, type RequestHandler } from '@sveltejs/kit';
import { MAX_AUDIO_BYTES, transcribeWav, wavDurationMs, whisperStatus } from '$lib/server/whisper';
import { readWhisperSegments } from '$lib/transcription';

let transcribing = false;

export const POST: RequestHandler = async ({ request }) => {
  if (request.headers.get('content-type') !== 'audio/wav') {
    throw error(415, 'Expected a mono 16 kHz WAV recording.');
  }
  const length = Number(request.headers.get('content-length'));
  if (length > MAX_AUDIO_BYTES) throw error(413, 'Recordings must be at most 30 seconds per chunk.');
  if (transcribing) throw error(503, 'Local Whisper is already processing audio. Try again shortly.');
  transcribing = true;

  try {
    const { binary, modelPath, message } = await whisperStatus();
    if (!binary || !modelPath) throw error(503, message);

    const audio = await readAudio(request);
    const durationMs = wavDurationMs(audio);
    if (durationMs === null) throw error(400, 'Expected a mono 16 kHz PCM WAV recording.');

    try {
      const output = await transcribeWav(audio, binary, modelPath, request.signal);
      return json({ segments: readWhisperSegments(output, durationMs) });
    } catch (cause) {
      console.error('Local Whisper failed', cause instanceof Error ? cause.name : 'Unknown error',
        cause && typeof cause === 'object' && 'code' in cause ? cause.code : '');
      throw error(502, 'Local Whisper could not transcribe this chunk. Check the model and server logs.');
    }
  } finally {
    transcribing = false;
  }
};

async function readAudio(request: Request) {
  if (!request.body) throw error(400, 'Audio is required.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > MAX_AUDIO_BYTES) {
      await reader.cancel();
      throw error(413, 'Recordings must be at most 30 seconds per chunk.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, length);
}
