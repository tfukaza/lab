import { expect, it } from 'vitest';
import { buildCorrelationTimeline } from '../../src/lib/correlation';
import { createInitialNodes, type TimedTranscript } from '../../src/lib/interview';
import { readWhisperSegments } from '../../src/lib/transcription';

it('uses the diagram label at speech time after a later rename, without substring matches', () => {
  const [node] = createInitialNodes();
  const transcript = (text: string, startMs: number): TimedTranscript =>
    ({ id: text, text, startMs, endMs: startMs + 300, source: 'whisper' });
  const entries = buildCorrelationTimeline([
    transcript('A recap of the design.', 500),
    transcript('The CAP tradeoff.', 1100),
    transcript('The cache stores this.', 6500)
  ], [
    { id: 'rename', type: 'node_updated', atMs: 5000, detail: { id: node.id, label: 'Cache', field: 'label' } }
  ], [
    { id: 'initial', atMs: 0, nodes: [{ ...node, label: 'CAP' }], edges: [] }
  ]);
  expect(entries.filter(({ kind }) => kind === 'speech').map(({ relatedNodeIds }) => relatedNodeIds))
    .toEqual([[], [node.id], [node.id]]);
});

it('keeps the start of a diagram edit and links an edge to its historical endpoints', () => {
  const entries = buildCorrelationTimeline([
    { id: 'segment', startMs: 1000, endMs: 2000, text: 'The cache handles reads.', source: 'whisper' }
  ], [
    { id: 'a', type: 'edge_updated', atMs: 1500, endMs: 2800,
      detail: { id: 'route', field: 'label', source: 'api', sourceLabel: 'API', target: 'cache', targetLabel: 'Cache', direction: 'request from API to Cache' } }
  ], []);
  expect(entries.find(({ kind }) => kind === 'correlation')).toMatchObject({
    atMs: 1000,
    summary: expect.stringContaining('at 1500 ms'),
    relatedEdgeIds: ['route'],
    relatedNodeIds: ['api', 'cache']
  });
});

it('keeps native segment offsets bounded and ignores non-speech tokens', () => {
  expect(readWhisperSegments({ transcription: [
    { text: ' [BLANK_AUDIO]', offsets: { from: 0, to: 110 } },
    { text: ' Then add Redis.', offsets: { from: 300, to: 1230 } },
    { text: ' Handle retries.', offsets: { from: 1220, to: 2100 } },
    { text: ' Beyond the chunk.', offsets: { from: 2100, to: 2200 } }
  ] }, 2000)).toEqual([
    { text: 'Then add Redis.', startMs: 300, endMs: 1230 },
    { text: 'Handle retries.', startMs: 1230, endMs: 2000 }
  ]);
});
