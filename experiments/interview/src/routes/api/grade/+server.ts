import { env } from '$env/dynamic/private';
import { error, json, type RequestHandler } from '@sveltejs/kit';
import type { GradeResult, InterviewPackage } from '$lib/interview';

const gradeSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    overallScore: { type: 'number', minimum: 0, maximum: 100 },
    explanationScore: { type: 'number', minimum: 0, maximum: 100 },
    architectureScore: { type: 'number', minimum: 0, maximum: 100 },
    tradeoffScore: { type: 'number', minimum: 0, maximum: 100 },
    executionScore: { type: 'number', minimum: 0, maximum: 100 },
    verdict: { type: 'string' },
    strengths: { type: 'array', items: { type: 'string' } },
    gaps: { type: 'array', items: { type: 'string' } },
    suggestedDrills: { type: 'array', items: { type: 'string' } },
    interviewerNotes: { type: 'string' }
  },
  required: [
    'overallScore',
    'explanationScore',
    'architectureScore',
    'tradeoffScore',
    'executionScore',
    'verdict',
    'strengths',
    'gaps',
    'suggestedDrills',
    'interviewerNotes'
  ]
};

const OPENAI_GRADE_TIMEOUT_MS = 30_000;

export const POST: RequestHandler = async ({ request, fetch }) => {
  const openaiApiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
  const model = env.OPENAI_MODEL || process.env.OPENAI_MODEL || 'gpt-5-mini';

  if (!openaiApiKey) {
    return json({
      configured: false,
      message: 'OPENAI_API_KEY is not configured.'
    });
  }

  const interview = (await request.json()) as InterviewPackage;

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    signal: AbortSignal.timeout(OPENAI_GRADE_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${openaiApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      input: [
        {
          role: 'system',
          content:
            'You are a senior backend system design interviewer. Grade the candidate using the prompt, candidate transcript, final diagram, and diagram history. Use arrow direction and line type as evidence for intended flow. Correlation entries provide timing hints. A phrase occurring near a diagram edit alone does not establish what the candidate meant. Treat missing or unclear speech as missing evidence. Reward concrete requirements, capacity math, APIs, storage choices, reliability, consistency, observability, tradeoffs, and clear communication.'
        },
        {
          role: 'user',
          content: JSON.stringify({
            prompt: interview.problemContext?.effectivePrompt ?? interview.prompt,
            durationMinutes: interview.durationMinutes,
            diagramSummary: interview.diagramSummary,
            candidateTranscript: interview.transcripts.map(({ startMs, endMs, text }) => ({ startMs, endMs, text })),
            diagramHistory: interview.correlationTimeline.filter((entry) => entry.kind !== 'speech')
          })
        }
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'system_design_grade',
          schema: gradeSchema,
          strict: true
        }
      }
    })
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw error(response.status, body?.error?.message ?? 'OpenAI grading failed.');
  }

  const grade = parseStructuredOutput(body);
  return json(grade);
};

function parseStructuredOutput(body: Record<string, unknown>): GradeResult {
  if (typeof body.output_text === 'string') {
    return JSON.parse(body.output_text) as GradeResult;
  }

  const output = Array.isArray(body.output) ? body.output : [];
  for (const item of output) {
    const content = item && typeof item === 'object' && 'content' in item ? item.content : null;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
        return JSON.parse(part.text) as GradeResult;
      }
    }
  }

  throw new Error('No structured grade was returned.');
}
