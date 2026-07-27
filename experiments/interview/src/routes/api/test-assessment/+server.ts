import { env } from '$env/dynamic/private';
import { error, json, type RequestHandler } from '@sveltejs/kit';
import type { InterviewPackage, TestAssessment } from '$lib/interview';

const assessmentSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    summary: { type: 'string' },
    timeline: { type: 'array', items: { type: 'string' } },
    diagramUnderstanding: { type: 'array', items: { type: 'string' } },
    transcriptUnderstanding: { type: 'array', items: { type: 'string' } },
    correlations: { type: 'array', items: { type: 'string' } },
    gaps: { type: 'array', items: { type: 'string' } }
  },
  required: [
    'summary',
    'timeline',
    'diagramUnderstanding',
    'transcriptUnderstanding',
    'correlations',
    'gaps'
  ]
};

const OPENAI_REVIEW_TIMEOUT_MS = 60_000;

export const POST: RequestHandler = async ({ request, fetch }) => {
  const session = (await request.json()) as InterviewPackage;
  const openaiApiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
  const model = env.OPENAI_MODEL || process.env.OPENAI_MODEL || 'gpt-5-mini';

  if (!openaiApiKey) {
    throw error(400, 'OPENAI_API_KEY is not configured.');
  }

  let response: Response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: AbortSignal.timeout(OPENAI_REVIEW_TIMEOUT_MS),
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
              'You are a test observer for a system-design practice tool. Do not grade the candidate.',
              'Your job is to explain what the user actually did and said, not to summarize the logging pipeline.',
              'In the summary field, write a detailed narrative of the session in 3-6 sentences: what the user drew or labeled, how they changed the diagram, what backend concepts they appeared to be representing, what they explained verbally, and whether the speech matched the diagram.',
              'Use problemContext and interviewerConversation to understand session-scoped clarifications, but do not confuse AI interviewer replies with user speech.',
              'Use correlationTimeline as deterministic evidence that links speech and diagram actions before relying on inference.',
              'Avoid generic phrases like "captured three nodes" unless the count matters to understanding the user behavior. Prefer concrete descriptions such as "the user created an API gateway box, added a cache, connected it toward the database, and said the cache was meant to reduce read latency."',
              'Use the diagramSummary field when available. It includes human-readable node labels, inferred roles, edge labels, edge styles such as arrow/double-arrow/plain line/dotted arrow, and direction sentences such as "arrow from API to Cache"; use those details when explaining what the user drew.',
              'Use the timeline, diagramUnderstanding, transcriptUnderstanding, and correlations fields for supporting details. Be concrete and mention uncertainty when evidence is incomplete.'
            ].join(' ')
          },
          {
            role: 'user',
            content: JSON.stringify(session)
          }
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'test_session_assessment',
            schema: assessmentSchema,
            strict: true
          }
        }
      })
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI test assessment request failed.';
    throw error(message.includes('timeout') || message.includes('aborted') ? 504 : 502, message);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw error(response.status, readOpenAIError(body));
  }

  try {
    return json(parseStructuredOutput(body));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI returned invalid test assessment output.';
    throw error(502, message);
  }
};

function parseStructuredOutput(body: Record<string, unknown>): TestAssessment {
  if (typeof body.output_text === 'string') {
    return JSON.parse(body.output_text) as TestAssessment;
  }

  const output = Array.isArray(body.output) ? body.output : [];
  for (const item of output) {
    const content = item && typeof item === 'object' && 'content' in item ? item.content : null;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
        return JSON.parse(part.text) as TestAssessment;
      }
    }
  }

  throw new Error('No structured test assessment was returned.');
}

function readOpenAIError(body: unknown) {
  const response = body as { error?: { message?: string } };
  return response.error?.message ?? 'OpenAI test assessment failed.';
}
