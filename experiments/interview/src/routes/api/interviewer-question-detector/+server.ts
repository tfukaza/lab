import { env } from '$env/dynamic/private';
import { error, json, type RequestHandler } from '@sveltejs/kit';
import type { InterviewPackage, InterviewerMessage, ProblemContext, TimedTranscript } from '$lib/interview';

type DetectorRequest = {
  problemContext?: ProblemContext;
  conversation?: InterviewerMessage[];
  recentTranscripts?: TimedTranscript[];
  session?: InterviewPackage;
};

type DetectorResponse = {
  readiness: 'not_question' | 'wait' | 'ready';
  shouldAsk: boolean;
  question: string;
  sourceTranscriptIds: string[];
  confidence: number;
  reason: string;
};

const detectorSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    readiness: { type: 'string', enum: ['not_question', 'wait', 'ready'] },
    shouldAsk: { type: 'boolean' },
    question: { type: 'string' },
    sourceTranscriptIds: { type: 'array', items: { type: 'string' } },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    reason: { type: 'string' }
  },
  required: ['readiness', 'shouldAsk', 'question', 'sourceTranscriptIds', 'confidence', 'reason']
};

const OPENAI_DETECTOR_TIMEOUT_MS = 20_000;

export const POST: RequestHandler = async ({ request, fetch }) => {
  const payload = (await request.json()) as DetectorRequest;
  const openaiApiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
  const model = env.OPENAI_MODEL || process.env.OPENAI_MODEL || 'gpt-5-mini';

  if (!openaiApiKey) {
    return json({
      configured: false,
      message: 'OPENAI_API_KEY is not configured.',
      shouldAsk: false,
      readiness: 'not_question',
      question: '',
      sourceTranscriptIds: [],
      confidence: 0,
      reason: 'OpenAI is not configured.'
    });
  }

  const recentTranscripts = (payload.recentTranscripts ?? []).slice(-8);
  if (!recentTranscripts.length) {
    return json({
      shouldAsk: false,
      readiness: 'not_question',
      question: '',
      sourceTranscriptIds: [],
      confidence: 0,
      reason: 'No transcript to inspect.'
    });
  }

  let response: Response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: AbortSignal.timeout(OPENAI_DETECTOR_TIMEOUT_MS),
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
              'You are the background question detector for a system design interview simulator.',
              'Decide whether the candidate is asking the AI interviewer a clarification or follow-up question.',
              'Use prior interviewerConversation to interpret short follow-ups such as "what about retries", "should we assume multi-region", or "does that change the database choice".',
              'Set readiness to "wait" when the latest transcript is a preface, self-correction, or incomplete thought such as "actually wait a second", "hold on", "let me think", or an unfinished question.',
              'Set readiness to "not_question" when the transcript is normal explanation, self-talk, or a preface followed by a non-question.',
              'Set readiness to "ready" only when the transcript context contains a complete question that is ready to send to the interviewer.',
              'shouldAsk must be true only when readiness is "ready"; otherwise it must be false and question should be empty.',
              'Do not flag ordinary architecture explanation, self-talk, or rhetorical narration as interviewer questions.',
              'If readiness is "ready", rewrite the latest user question as one concise standalone question while preserving follow-up context.',
              'Use sourceTranscriptIds to identify the transcript chunks containing the question. Return strict JSON only.'
            ].join(' ')
          },
          {
            role: 'user',
            content: JSON.stringify({
              problemContext: payload.problemContext,
              recentConversation: (payload.conversation ?? []).slice(-12),
              recentTranscripts,
              diagramSummary: payload.session?.diagramSummary,
              recentDiagramActions: payload.session?.actions?.slice(-20),
              recentCorrelations: payload.session?.correlationTimeline?.slice(-30)
            })
          }
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'interviewer_question_detection',
            schema: detectorSchema,
            strict: true
          }
        }
      })
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI question detection request failed.';
    throw error(message.includes('timeout') || message.includes('aborted') ? 504 : 502, message);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw error(response.status, readOpenAIError(body));
  }

  try {
    return json(parseStructuredOutput(body));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI returned invalid question detection output.';
    throw error(502, message);
  }
};

function parseStructuredOutput(body: Record<string, unknown>): DetectorResponse {
  if (typeof body.output_text === 'string') {
    return JSON.parse(body.output_text) as DetectorResponse;
  }

  const output = Array.isArray(body.output) ? body.output : [];
  for (const item of output) {
    const content = item && typeof item === 'object' && 'content' in item ? item.content : null;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
        return JSON.parse(part.text) as DetectorResponse;
      }
    }
  }

  throw new Error('No structured question detection output was returned.');
}

function readOpenAIError(body: unknown) {
  const response = body as { error?: { message?: string } };
  return response.error?.message ?? 'OpenAI question detection request failed.';
}
