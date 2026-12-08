import type {
  CorrelationTimelineEntry,
  DiagramSnapshot,
  InterviewAction,
  TimedTranscript
} from '$lib/interview';

const PROXIMITY_MS = 1_200;

function detail(action: InterviewAction, key: string) {
  const value = action.detail[key];
  return typeof value === 'string' ? value : '';
}

function normalized(text: string) {
  return ` ${text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? ''} `;
}

function mentions(text: string, label: string) {
  const name = normalized(label);
  return name.trim().length >= 2 && text.includes(name);
}

function diagramEntry(action: InterviewAction): CorrelationTimelineEntry {
  const id = detail(action, 'id');
  const isEdge = action.type.startsWith('edge_');
  const name = detail(action, 'direction') || detail(action, 'label') || id;
  const field = detail(action, 'field');
  return {
    atMs: action.atMs,
    kind: 'diagram',
    summary: `${action.type.replaceAll('_', ' ')}${field ? ` (${field})` : ''}${name ? `: ${name}` : ''}`,
    relatedNodeIds: isEdge ? [detail(action, 'source'), detail(action, 'target')].filter(Boolean) : id ? [id] : [],
    relatedEdgeIds: isEdge && id ? [id] : []
  };
}

export function buildCorrelationTimeline(
  transcripts: TimedTranscript[],
  actions: InterviewAction[],
  snapshots: DiagramSnapshot[]
): CorrelationTimelineEntry[] {
  const diagramActions = actions
    .filter((action) => /^(node_|edge_|undo$|redo$)/.test(action.type))
    .sort((left, right) => left.atMs - right.atMs);
  const diagramEntries = diagramActions.map(diagramEntry);
  const entries = [...diagramEntries];
  const changes = [
    ...snapshots.map((snapshot) => ({ atMs: snapshot.atMs, snapshot })),
    ...diagramActions.map((action) => ({ atMs: action.endMs ?? action.atMs, action }))
  ].sort((left, right) => left.atMs - right.atMs || Number('snapshot' in left) - Number('snapshot' in right));
  const labels = new Map<string, string>();
  let changeIndex = 0;

  for (const transcript of [...transcripts].sort((left, right) => left.startMs - right.startMs)) {
    const midpoint = (transcript.startMs + transcript.endMs) / 2;
    while (changeIndex < changes.length && changes[changeIndex].atMs <= midpoint) {
      const change = changes[changeIndex++];
      if ('snapshot' in change) {
        labels.clear();
        for (const node of change.snapshot.nodes) labels.set(node.id, node.label);
      } else {
        const { action } = change;
        const id = detail(action, 'id');
        if (action.type === 'node_deleted') labels.delete(id);
        if (id && (action.type === 'node_updated' || action.type === 'node_created')) {
          labels.set(id, detail(action, 'label'));
        }
      }
    }

    const text = normalized(transcript.text);
    // Repeated labels cannot identify a unique node without a nearby diagram action.
    const relatedNodeIds = [...labels].filter(([id, label]) =>
      mentions(text, label) &&
      ![...labels].some(([otherId, other]) => otherId !== id && normalized(other) === normalized(label))
    ).map(([id]) => id);
    entries.push({ atMs: transcript.startMs, kind: 'speech', summary: transcript.text, relatedNodeIds });

    // Legacy manual entries have no measured audio range.
    if (transcript.source === 'manual' || transcript.endMs <= transcript.startMs) continue;

    const nearby = diagramActions.flatMap((action, index) => {
      const distance = Math.max(0, transcript.startMs - (action.endMs ?? action.atMs), action.atMs - transcript.endMs);
      const entry = diagramEntries[index];
      if (distance > PROXIMITY_MS || (!entry.relatedNodeIds?.length && !entry.relatedEdgeIds?.length)) return [];
      const named = [
        detail(action, 'label'), detail(action, 'sourceLabel'), detail(action, 'targetLabel')
      ].some((label) => mentions(text, label)) ||
        entry.relatedNodeIds?.some((id) => relatedNodeIds.includes(id));
      const subjectId = entry.relatedEdgeIds?.[0] ?? entry.relatedNodeIds?.[0];
      const selection = action.type.endsWith('_selected');
      return [{ entry, subjectId, distance, selection, named: Boolean(named) }];
    }).sort((left, right) =>
      Number(right.named) - Number(left.named) || left.distance - right.distance ||
      Number(left.selection) - Number(right.selection) || right.entry.atMs - left.entry.atMs
    );

    const seen = new Set<string | undefined>();
    const named = nearby.filter((candidate) => candidate.named);
    const best = nearby[0];
    const ambiguous = nearby.some((candidate) =>
      candidate.subjectId !== best?.subjectId && candidate.distance - best.distance < 300
    );
    const matches = named.length ? named : best && !ambiguous && !relatedNodeIds.length ? [best] : [];
    for (const match of matches) {
      if (seen.has(match.subjectId)) continue;
      seen.add(match.subjectId);
      entries.push({
        ...match.entry,
        atMs: transcript.startMs,
        kind: 'correlation',
        summary: `${match.named ? 'Mention near' : 'Speech near'} ${match.entry.summary} at ${match.entry.atMs} ms.`
      });
    }
  }

  return entries.sort((left, right) => left.atMs - right.atMs);
}
