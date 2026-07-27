import { env } from '$env/dynamic/private';
import { error, json, type RequestHandler } from '@sveltejs/kit';
import type { InterviewPackage, InterviewerMessage, InterviewerPersona, ProblemContext } from '$lib/interview';

type InterviewerRequest = {
  persona?: InterviewerPersona;
  question?: string;
  problemContext?: ProblemContext;
  conversation?: InterviewerMessage[];
  session?: InterviewPackage;
};

type InterviewerResponse = {
  reply: string;
  contextUpdates: Array<{
    text: string;
    source: 'question-bank' | 'ai-assumption';
  }>;
  followUpQuestion: string;
};

const interviewerSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    reply: { type: 'string' },
    contextUpdates: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string' },
          source: { type: 'string', enum: ['question-bank', 'ai-assumption'] }
        },
        required: ['text', 'source']
      }
    },
    followUpQuestion: { type: 'string' }
  },
  required: ['reply', 'contextUpdates', 'followUpQuestion']
};

const OPENAI_INTERVIEWER_TIMEOUT_MS = 30_000;

export const POST: RequestHandler = async ({ request, fetch }) => {
  const payload = (await request.json()) as InterviewerRequest;
  const openaiApiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
  const model = env.OPENAI_MODEL || process.env.OPENAI_MODEL || 'gpt-5-mini';

  if (!payload.question?.trim()) {
    throw error(400, 'question is required.');
  }

  if (!openaiApiKey) {
    return json({
      configured: false,
      message: 'OPENAI_API_KEY is not configured.',
      reply: '',
      contextUpdates: [],
      followUpQuestion: ''
    });
  }

  let response: Response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: AbortSignal.timeout(OPENAI_INTERVIEWER_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        input: [
          {
            role: 'system',
            content: buildSystemPrompt(payload.persona ?? 'realistic')
          },
          {
            role: 'user',
            content: JSON.stringify({
              question: payload.question,
              problemContext: payload.problemContext,
              recentConversation: (payload.conversation ?? []).slice(-12),
              diagramSummary: payload.session?.diagramSummary,
              recentTranscript: payload.session?.transcripts?.slice(-8)
            })
          }
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'interviewer_reply',
            schema: interviewerSchema,
            strict: true
          }
        }
      })
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI interviewer request failed.';
    throw error(message.includes('timeout') || message.includes('aborted') ? 504 : 502, message);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw error(response.status, readOpenAIError(body));
  }

  try {
    return json(parseStructuredOutput(body));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI returned invalid interviewer output.';
    throw error(502, message);
  }
};

function buildSystemPrompt(persona: InterviewerPersona): string {
  const base = [
    'You are the AI interviewer in a backend system design interview simulator.',
    'Answer the candidate question directly and concisely.',
    'Use recentConversation to interpret follow-up questions; short questions like "what about retries" or "does that change the database choice" refer to the prior interviewer exchange and session context.',
    'If the original prompt lacks a product detail needed to proceed, invent a reasonable interview-style assumption and include it in contextUpdates with source "ai-assumption".',
    'If the detail is already present in the problem context, answer from that context and include no duplicate context update.',
    'Do not solve the architecture for the candidate unless the selected persona explicitly calls for tutoring.',
    'Return strict JSON only.'
  ];

  if (persona === 'tutor') {
    return [
      ...base,
      'Persona: helpful tutor. You may explain concepts and give gentle direction, but still avoid dumping a full solution.'
    ].join(' ');
  }

  if (persona === 'strict') {
    return [
      ...base,
      'Persona: strict interviewer. Keep answers terse, prefer probing follow-up questions, and avoid hints.'
    ].join(' ');
  }

  return [
    ...base,
    'Persona: realistic interviewer. Answer clarifying questions naturally, provide bounded assumptions, and nudge only when the candidate is blocked.'
  ].join(' ');
}

function parseStructuredOutput(body: Record<string, unknown>): InterviewerResponse {
  if (typeof body.output_text === 'string') {
    return JSON.parse(body.output_text) as InterviewerResponse;
  }

  const output = Array.isArray(body.output) ? body.output : [];
  for (const item of output) {
    const content = item && typeof item === 'object' && 'content' in item ? item.content : null;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
        return JSON.parse(part.text) as InterviewerResponse;
      }
    }
  }

  throw new Error('No structured interviewer response was returned.');
}

function readOpenAIError(body: unknown) {
  const response = body as { error?: { message?: string } };
  return response.error?.message ?? 'OpenAI interviewer request failed.';
}
