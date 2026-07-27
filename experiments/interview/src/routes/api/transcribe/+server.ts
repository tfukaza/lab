import { env } from '$env/dynamic/private';
import { DeepgramClient } from '@deepgram/sdk';
import { error, json, type RequestHandler } from '@sveltejs/kit';

type TranscribeRequest = {
  audioBase64?: string;
  mimeType?: string;
  context?: string;
  startedAtMs?: number;
  endedAtMs?: number;
};

export const POST: RequestHandler = async ({ request }) => {
  const payload = await readPayload(request);
  const deepgramApiKey = env.DEEPGRAM_API_KEY || process.env.DEEPGRAM_API_KEY;

  if (!deepgramApiKey) {
    return json({
      configured: false,
      message: 'DEEPGRAM_API_KEY is not configured.',
      text: '',
      startedAtMs: payload.startedAtMs ?? null,
      endedAtMs: payload.endedAtMs ?? null
    });
  }

  if (!payload.audioBase64) {
    throw error(400, 'audioBase64 is required.');
  }

  const client = new DeepgramClient({ apiKey: deepgramApiKey });
  const audio = {
    data: Buffer.from(payload.audioBase64, 'base64'),
    filename: `audio.${extensionForMimeType(payload.mimeType)}`,
    contentType: payload.mimeType ?? 'audio/wav'
  };
  console.info('[transcribe] sending audio', {
    bytes: audio.data.length,
    mimeType: audio.contentType,
    startedAtMs: payload.startedAtMs ?? null,
    endedAtMs: payload.endedAtMs ?? null
  });

  try {
    const response = await client.listen.v1.media.transcribeFile(audio, {
      model: 'nova-3',
      language: 'en',
      smart_format: true,
      punctuate: true,
      utterances: true,
      utt_split: 1.2
    });
    const body = unwrapDeepgramResponse(response);
    console.info('[transcribe] deepgram response', {
      duration: readDeepgramMetadata(body, 'duration'),
      channels: readDeepgramMetadata(body, 'channels'),
      transcriptLength: extractTranscript(body).length,
      utterances: extractUtterances(body, payload.startedAtMs ?? 0).length
    });

    return json({
      text: extractTranscript(body),
      utterances: extractUtterances(body, payload.startedAtMs ?? 0),
      raw: body,
      startedAtMs: payload.startedAtMs ?? null,
      endedAtMs: payload.endedAtMs ?? null
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Deepgram transcription failed.';
    console.warn('[transcribe] failed', message);
    throw error(502, message);
  }
};

async function readPayload(request: Request): Promise<TranscribeRequest> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.includes('multipart/form-data')) {
    return (await request.json()) as TranscribeRequest;
  }

  const form = await request.formData();
  const file = form.get('audio');
  if (!(file instanceof File)) {
    throw error(400, 'multipart audio file is required.');
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = String(form.get('mimeType') ?? file.type) || 'audio/wav';
  return {
    audioBase64: buffer.toString('base64'),
    mimeType,
    context: String(form.get('context') ?? ''),
    startedAtMs: Number(form.get('startedAtMs') ?? 0),
    endedAtMs: Number(form.get('endedAtMs') ?? 0)
  };
}

function extensionForMimeType(mimeType?: string) {
  if (mimeType?.includes('webm')) return 'webm';
  if (mimeType?.includes('ogg')) return 'ogg';
  if (mimeType?.includes('mpeg')) return 'mp3';
  if (mimeType?.includes('aiff')) return 'aiff';
  return 'wav';
}

function unwrapDeepgramResponse(response: unknown) {
  if (response && typeof response === 'object' && 'data' in response) {
    return (response as { data: unknown }).data;
  }
  return response;
}

function extractTranscript(body: unknown): string {
  const response = body as {
    results?: {
      channels?: Array<{
        alternatives?: Array<{
          transcript?: string;
        }>;
      }>;
    };
  };

  return response.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '';
}

function readDeepgramMetadata(body: unknown, key: 'duration' | 'channels') {
  const response = body as {
    metadata?: {
      duration?: number;
      channels?: number;
    };
  };
  return response.metadata?.[key] ?? null;
}

function extractUtterances(body: unknown, chunkStartMs: number) {
  const response = body as {
    results?: {
      utterances?: Array<{
        start?: number;
        end?: number;
        transcript?: string;
        words?: Array<{
          word?: string;
          start?: number;
          end?: number;
          confidence?: number;
        }>;
      }>;
    };
  };

  return (response.results?.utterances ?? [])
    .filter((utterance) => utterance.transcript?.trim())
    .map((utterance) => ({
      startMs: chunkStartMs + Math.round((utterance.start ?? 0) * 1000),
      endMs: chunkStartMs + Math.round((utterance.end ?? utterance.start ?? 0) * 1000),
      text: utterance.transcript?.trim() ?? '',
      words: (utterance.words ?? []).map((word) => ({
        word: word.word ?? '',
        startMs: chunkStartMs + Math.round((word.start ?? 0) * 1000),
        endMs: chunkStartMs + Math.round((word.end ?? word.start ?? 0) * 1000),
        confidence: word.confidence
      }))
    }));
}
