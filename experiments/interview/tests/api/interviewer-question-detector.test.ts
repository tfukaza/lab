import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../../src/routes/api/interviewer-question-detector/+server';
import { createProblemContext, type TimedTranscript } from '../../src/lib/interview';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

const originalOpenAiKey = process.env.OPENAI_API_KEY;

afterEach(() => {
  process.env.OPENAI_API_KEY = originalOpenAiKey;
  vi.restoreAllMocks();
});

function request(body: unknown) {
  return new Request('http://localhost/api/interviewer-question-detector', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

const recentTranscripts: TimedTranscript[] = [
  {
    id: 't-1',
    startMs: 1000,
    endMs: 2500,
    text: 'What about retries',
    source: 'manual'
  }
];

describe('/api/interviewer-question-detector', () => {
  it('returns configured false when OpenAI is missing', async () => {
    process.env.OPENAI_API_KEY = '';
    const response = await POST({
      request: request({
        problemContext: createProblemContext('Design a URL shortener.'),
        recentTranscripts
      }),
      fetch: vi.fn()
    } as never);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      configured: false,
      readiness: 'not_question',
      shouldAsk: false,
      sourceTranscriptIds: []
    });
  });

  it('parses structured detector output and sends conversation context', async () => {
    process.env.OPENAI_API_KEY = 'test-key';
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          output_text: JSON.stringify({
            readiness: 'ready',
            shouldAsk: true,
            question: 'Should I include retry behavior for failed writes?',
            sourceTranscriptIds: ['t-1'],
            confidence: 0.91,
            reason: 'The candidate asked a short follow-up after an interviewer answer.'
          })
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const response = await POST({
      request: request({
        problemContext: createProblemContext('Design a URL shortener.'),
        conversation: [
          { id: 'm-1', atMs: 100, role: 'user', text: 'Should writes be durable?' },
          { id: 'm-2', atMs: 200, role: 'interviewer', text: 'Yes, assume durability matters.' }
        ],
        recentTranscripts
      }),
      fetch
    } as never);

    expect(fetch).toHaveBeenCalledOnce();
    const fetchBody = JSON.parse(fetch.mock.calls[0][1].body as string);
    expect(fetchBody.input[1].content).toContain('Yes, assume durability matters.');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      readiness: 'ready',
      shouldAsk: true,
      question: 'Should I include retry behavior for failed writes?',
      sourceTranscriptIds: ['t-1']
    });
  });
});
