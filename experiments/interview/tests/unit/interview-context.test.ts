import { describe, expect, it } from 'vitest';
import { createProblemContext, inferNodeRole } from '../../src/lib/interview';

describe('interview context', () => {
  it('infers common system design component roles', () => {
    expect(inferNodeRole('Redis cache')).toBe('cache');
    expect(inferNodeRole('Kafka event stream')).toBe('queue');
    expect(inferNodeRole('Postgres metadata store')).toBe('database');
  });

  it('uses the selected question as the effective prompt', () => {
    expect(createProblemContext('Design a news feed.', 'sd-002')).toEqual({
      questionId: 'sd-002',
      originalPrompt: 'Design a news feed.',
      effectivePrompt: 'Design a news feed.',
      clarifications: []
    });
  });
});
