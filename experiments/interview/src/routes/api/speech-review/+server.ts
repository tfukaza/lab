import { env } from '$env/dynamic/private';
import { error, json, type RequestHandler } from '@sveltejs/kit';
import type { InterviewPackage, SpeechReview } from '$lib/interview';
import { calculateSpeechMetrics } from '$lib/speech';

type SpeechCoachOutput = Omit<SpeechReview, 'metrics'> & {
  communicationScore: number;
};

const speechReviewSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    communicationScore: { type: 'number', minimum: 0, maximum: 100 },
    summary: { type: 'string' },
    strengths: { type: 'array', items: { type: 'string' } },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          area: {
            type: 'string',
            enum: ['clarity', 'structure', 'concision', 'pacing', 'filler-words', 'audience-awareness']
          },
          severity: { type: 'string', enum: ['low', 'medium', 'high'] },
          title: { type: 'string' },
          evidence: { type: 'string' },
          recommendation: { type: 'string' }
        },
        required: ['area', 'severity', 'title', 'evidence', 'recommendation']
      }
    },
    suggestedDrills: { type: 'array', items: { type: 'string' } }
  },
  required: ['communicationScore', 'summary', 'strengths', 'issues', 'suggestedDrills']
};

const OPENAI_SPEECH_REVIEW_TIMEOUT_MS = 45_000;

export const POST: RequestHandler = async ({ request, fetch }) => {
  const session = (await request.json()) as InterviewPackage;
  const metrics = calculateSpeechMetrics(session.transcripts ?? []);

  if (!metrics.totalWords) {
    return json(buildEmptyTranscriptReview(metrics));
  }

  const openaiApiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
  const model = env.OPENAI_MODEL || process.env.OPENAI_MODEL || 'gpt-5-mini';

  if (!openaiApiKey) {
    return json({
      configured: false,
      message: 'OPENAI_API_KEY is not configured.'
    });
  }

  let response: Response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: AbortSignal.timeout(OPENAI_SPEECH_REVIEW_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        input: [
          {
            role: 'system',
            content: [
              'You are a communication coach for software engineering system design interviews.',
              'Evaluate only how the candidate communicated; do not grade architecture correctness.',
              'Use the deterministic speechMetrics as fixed facts and do not contradict their counts, rates, or pause measurements.',
              'Assess clarity, structure, pacing, concision, audience awareness, filler words, and roundabout explanations.',
              'Base evidence only on the candidateTranscript and speechMetrics. The interviewerConversation is context only and must not be treated as candidate speech.',
              'Return concise, specific coaching that helps the candidate improve in a future interview.'
            ].join(' ')
          },
          {
            role: 'user',
            content: JSON.stringify({
              prompt: session.problemContext?.effectivePrompt ?? session.prompt,
              durationMinutes: session.durationMinutes,
              speechMetrics: metrics,
              candidateTranscript: (session.transcripts ?? []).map((item) => ({
                startMs: item.startMs,
                endMs: item.endMs,
                text: item.text
              })),
              interviewerConversation: (session.interviewerConversation ?? []).slice(-8)
            })
          }
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'speech_review',
            schema: speechReviewSchema,
            strict: true
          }
        }
      })
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI speech review request failed.';
    throw error(message.includes('timeout') || message.includes('aborted') ? 504 : 502, message);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw error(response.status, readOpenAIError(body));
  }

  try {
    const output = parseStructuredOutput(body);
    return json({
      ...output,
      metrics
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI returned invalid speech review output.';
    throw error(502, message);
  }
};

function buildEmptyTranscriptReview(metrics: SpeechReview['metrics']): SpeechReview {
  return {
    communicationScore: null,
    summary: 'No candidate transcript was captured, so communication coaching is unavailable for this session.',
    metrics,
    strengths: [],
    issues: [],
    suggestedDrills: ['Run a short test-mode recording first to confirm microphone transcription is working.']
  };
}

function parseStructuredOutput(body: Record<string, unknown>): SpeechCoachOutput {
  if (typeof body.output_text === 'string') {
    return JSON.parse(body.output_text) as SpeechCoachOutput;
  }

  const output = Array.isArray(body.output) ? body.output : [];
  for (const item of output) {
    const content = item && typeof item === 'object' && 'content' in item ? item.content : null;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
        return JSON.parse(part.text) as SpeechCoachOutput;
      }
    }
  }

  throw new Error('No structured speech review was returned.');
}

function readOpenAIError(body: unknown) {
  const response = body as { error?: { message?: string } };
  return response.error?.message ?? 'OpenAI speech review failed.';
}
