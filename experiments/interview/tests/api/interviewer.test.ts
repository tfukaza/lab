import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../../src/routes/api/interviewer/+server';
import { createProblemContext } from '../../src/lib/interview';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

const originalOpenAiKey = process.env.OPENAI_API_KEY;

afterEach(() => {
  process.env.OPENAI_API_KEY = originalOpenAiKey;
  vi.restoreAllMocks();
});

function request(body: unknown) {
  return new Request('http://localhost/api/interviewer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

describe('/api/interviewer', () => {
  it('returns configured false when OpenAI is missing', async () => {
    process.env.OPENAI_API_KEY = '';
    const response = await POST({
      request: request({
        persona: 'realistic',
        question: 'What is the target latency?',
        problemContext: createProblemContext('Design a URL shortener.')
      }),
      fetch: vi.fn()
    } as never);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      configured: false,
      contextUpdates: []
    });
  });

  it('parses structured OpenAI output', async () => {
    process.env.OPENAI_API_KEY = 'test-key';
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          output_text: JSON.stringify({
            reply: 'Assume p95 redirects under 50 ms.',
            contextUpdates: [{ text: 'Assume p95 redirect latency under 50 ms.', source: 'ai-assumption' }],
            followUpQuestion: ''
          })
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const response = await POST({
      request: request({
        persona: 'strict',
        question: 'What latency should I design for?',
        problemContext: createProblemContext('Design a URL shortener.')
      }),
      fetch
    } as never);

    expect(fetch).toHaveBeenCalledOnce();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      reply: 'Assume p95 redirects under 50 ms.',
      contextUpdates: [{ source: 'ai-assumption' }]
    });
  });
});
