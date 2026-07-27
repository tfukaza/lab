import { describe, expect, it } from 'vitest';
import {
  assessInterviewerQuestionReadiness,
  applyContextUpdates,
  createProblemContext,
  formatEffectivePrompt,
  inferNodeRole,
  isLikelyInterviewerQuestion,
  type ContextUpdate
} from '../../src/lib/interview';

describe('interview context', () => {
  it('infers common system design component roles', () => {
    expect(inferNodeRole('Redis cache')).toBe('cache');
    expect(inferNodeRole('Kafka event stream')).toBe('queue');
    expect(inferNodeRole('Postgres metadata store')).toBe('database');
  });

  it('formats effective prompts with session-scoped clarifications', () => {
    const updates: ContextUpdate[] = [
      {
        id: 'ctx-1',
        atMs: 1000,
        sourceMessageId: 'msg-1',
        text: 'Assume 99.9% availability is enough for v1.',
        source: 'ai-assumption'
      }
    ];
    expect(formatEffectivePrompt('Design a URL shortener.', updates)).toContain('Session clarifications and assumptions');
    expect(formatEffectivePrompt('Design a URL shortener.', updates)).toContain('99.9% availability');
  });

  it('applies context updates without duplicating equivalent text', () => {
    const context = createProblemContext('Design a news feed.', 'sd-002');
    const update: ContextUpdate = {
      id: 'ctx-1',
      atMs: 100,
      sourceMessageId: 'msg-1',
      text: 'Assume mobile and web clients.',
      source: 'ai-assumption'
    };
    const next = applyContextUpdates(context, [update, { ...update, id: 'ctx-2' }]);
    expect(next.questionId).toBe('sd-002');
    expect(next.clarifications).toHaveLength(1);
    expect(next.effectivePrompt).toContain('Assume mobile and web clients.');
  });

  it('detects likely spoken interviewer questions', () => {
    expect(isLikelyInterviewerQuestion('Can you clarify the target latency?')).toBe(true);
    expect(isLikelyInterviewerQuestion('Should I assume this needs multi-region availability?')).toBe(true);
    expect(isLikelyInterviewerQuestion('What about retries', { allowFollowUp: true })).toBe(true);
    expect(isLikelyInterviewerQuestion('Does that change the database choice', { allowFollowUp: true })).toBe(true);
    expect(isLikelyInterviewerQuestion('What about retries')).toBe(false);
    expect(isLikelyInterviewerQuestion('The API reads through a cache for low latency.')).toBe(false);
  });

  it('holds question prefaces instead of sending them to the interviewer', () => {
    const readiness = assessInterviewerQuestionReadiness([
      { id: 't-1', startMs: 1000, endMs: 2000, text: 'actually wait a second...' }
    ]);

    expect(readiness.status).toBe('hold');
    expect(readiness.sourceIds).toEqual(['t-1']);
  });

  it('clears a held preface when the following transcript is not a question', () => {
    const readiness = assessInterviewerQuestionReadiness([
      { id: 't-1', startMs: 1000, endMs: 2000, text: 'actually wait a second...' },
      { id: 't-2', startMs: 2500, endMs: 3600, text: 'I can try this idea' }
    ]);

    expect(readiness.status).toBe('ignore');
  });

  it('sends a complete question after a held preface', () => {
    const readiness = assessInterviewerQuestionReadiness([
      { id: 't-1', startMs: 1000, endMs: 2000, text: 'actually wait a second...' },
      { id: 't-2', startMs: 2500, endMs: 4200, text: 'Can you clarify the latency target?' }
    ]);

    expect(readiness.status).toBe('ready');
    expect(readiness.questionText).toBe('Can you clarify the latency target?');
    expect(readiness.sourceIds).toEqual(['t-2']);
  });

  it('holds incomplete interviewer questions until they have enough context', () => {
    expect(
      assessInterviewerQuestionReadiness([{ id: 't-1', startMs: 1000, endMs: 1900, text: 'Can you clarify' }]).status
    ).toBe('hold');
    expect(
      assessInterviewerQuestionReadiness([
        { id: 't-1', startMs: 1000, endMs: 2600, text: 'Can you clarify the latency target?' }
      ]).status
    ).toBe('ready');
  });
});
