import {
  createDiagramNode,
  resolveNodeRole,
  type DiagramEdge,
  type DiagramEdgeKind,
  type DiagramNode
} from './diagram/document';
import {
  diagramCatalog,
  quickDiagramKinds,
  type DiagramNodeKind,
  type DiagramNodeRole
} from './diagram/catalog';

export type { DiagramDocument, DiagramEdge, DiagramEdgeKind, DiagramNode, DiagramSelection, DiagramViewport } from './diagram/document';
export type { DiagramCatalogEntry, DiagramNodeCategory, DiagramNodeKind, DiagramNodeRole } from './diagram/catalog';

export type DiagramSummary = {
  nodes: Array<{
    id: string;
    label: string;
    kind: DiagramNodeKind;
    role: DiagramNodeRole;
    position: { x: number; y: number };
  }>;
  edges: Array<{
    id: string;
    label: string;
    kind: DiagramEdgeKind;
    source: string;
    sourceLabel: string;
    target: string;
    targetLabel: string;
    direction: string;
  }>;
};

export type TimedTranscript = {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  source: 'whisper' | 'deepgram' | 'manual';
  words?: Array<{
    word: string;
    startMs: number;
    endMs: number;
    confidence?: number;
    timingSource?: 'provider' | 'estimated';
  }>;
};

export type InterviewAction = {
  id: string;
  atMs: number;
  endMs?: number;
  type: string;
  detail: Record<string, unknown>;
};

export type DiagramSnapshot = {
  id: string;
  atMs: number;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};

export type MouseSample = {
  atMs: number;
  x: number;
  y: number;
  target: string;
};

export type ContextUpdate = {
  id: string;
  atMs: number;
  sourceMessageId: string;
  text: string;
  source: 'question-bank' | 'ai-assumption' | 'user-accepted';
};

export type ProblemContext = {
  questionId?: string;
  originalPrompt: string;
  effectivePrompt: string;
  clarifications: ContextUpdate[];
};

export type CorrelationTimelineEntry = {
  atMs: number;
  kind: 'speech' | 'diagram' | 'correlation';
  summary: string;
  relatedNodeIds?: string[];
  relatedEdgeIds?: string[];
};

export type InterviewPackage = {
  mode: 'interview' | 'test';
  prompt: string;
  questionId?: string;
  problemContext: ProblemContext;
  durationMinutes: number;
  startedAt: string | null;
  endedAt: string | null;
  finalNodes: DiagramNode[];
  finalEdges: DiagramEdge[];
  diagramSummary: DiagramSummary;
  transcripts: TimedTranscript[];
  actions: InterviewAction[];
  snapshots: DiagramSnapshot[];
  mouseSamples: MouseSample[];
  correlationTimeline: CorrelationTimelineEntry[];
};

export type GradeResult = {
  overallScore: number;
  explanationScore: number;
  architectureScore: number;
  tradeoffScore: number;
  executionScore: number;
  verdict: string;
  strengths: string[];
  gaps: string[];
  suggestedDrills: string[];
  interviewerNotes: string;
};

export type SpeechMetrics = {
  transcriptUtteranceCount: number;
  totalWords: number;
  totalSpeakingMs: number;
  transcriptWindowMs: number;
  wordsPerMinute: number | null;
  fillerCount: number;
  fillerRatePerMinute: number | null;
  fillerExamples: Array<{
    phrase: string;
    count: number;
  }>;
  hedgeCount: number;
  hedgeExamples: Array<{
    phrase: string;
    count: number;
  }>;
  longPauseCount: number;
  longestPauseMs: number | null;
  averageUtteranceWords: number | null;
  longestUtteranceWords: number;
  hasWordTimings: boolean;
};

export type SpeechCoachingIssue = {
  area: 'clarity' | 'structure' | 'concision' | 'pacing' | 'filler-words' | 'audience-awareness';
  severity: 'low' | 'medium' | 'high';
  title: string;
  evidence: string;
  recommendation: string;
};

export type SpeechReview = {
  communicationScore: number | null;
  summary: string;
  metrics: SpeechMetrics;
  strengths: string[];
  issues: SpeechCoachingIssue[];
  suggestedDrills: string[];
};

export type TestAssessment = {
  summary: string;
  timeline: string[];
  diagramUnderstanding: string[];
  transcriptUnderstanding: string[];
  correlations: string[];
  gaps: string[];
};

export type InterviewQuestion = {
  id: string;
  level: number;
  slug: string;
  title: string;
  category: 'system-design' | 'coding';
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  durationMinutes: number;
  prompt: string;
  requirements: string[];
  referenceAnswer: {
    overview: string;
    architecture: string[];
    dataModel?: string[];
    apiDesign?: string[];
    scaling?: string[];
    reliability?: string[];
    tradeoffs: string[];
  };
  criteria: {
    goodAnswer: string[];
    badAnswer: string[];
  };
  scoringRubric: Array<{
    name: string;
    weight: number;
    expectations: string[];
  }>;
};

export const systemDesignPrompts = [
  'Design a URL shortening service for 100M monthly active users.',
  'Design a news feed system for a social network.',
  'Design a real-time collaborative document editor.',
  'Design a notification delivery platform for email, push, and SMS.',
  'Design a video upload, processing, and playback service.',
  'Design a rate limiter for a large public API.'
];

export const drawingTools = quickDiagramKinds.map((kind) => {
  const item = diagramCatalog.find((candidate) => candidate.kind === kind)!;
  return { kind, label: item.label, icon: item.icon };
});

export function createProblemContext(originalPrompt: string, questionId?: string): ProblemContext {
  return {
    questionId,
    originalPrompt,
    effectivePrompt: originalPrompt,
    clarifications: []
  };
}

export function inferNodeRole(label: string, notes = ''): DiagramNodeRole {
  return resolveNodeRole({
    kind: 'generic-box',
    label,
    notes
  });
}

export function createInitialNodes(): DiagramNode[] {
  return [
    createDiagramNode('client', 'client-1', 80, 140, {
      label: 'Web / Mobile Clients',
      notes: 'Users create and read shortened links.',
      width: 190,
      height: 104
    }),
    createDiagramNode('api-gateway', 'api-1', 390, 130, {
      label: 'Public API',
      notes: 'Authentication, validation, idempotency, rate limits.',
      width: 190,
      height: 104
    }),
    createDiagramNode('sql-database', 'data-1', 720, 145, {
      label: 'URL Metadata DB',
      notes: 'Short code to destination URL mapping.',
      width: 190,
      height: 104
    })
  ];
}

export function createInitialEdges(): DiagramEdge[] {
  return [
    {
      id: 'client-1-api-1',
      source: 'client-1',
      target: 'api-1',
      label: 'HTTPS',
      kind: 'request'
    },
    {
      id: 'api-1-data-1',
      source: 'api-1',
      target: 'data-1',
      label: 'read/write',
      kind: 'bidirectional'
    }
  ];
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const readableIdWords = {
  first: [
    'amber',
    'brave',
    'calm',
    'clear',
    'fresh',
    'gentle',
    'happy',
    'honest',
    'kind',
    'light',
    'lucky',
    'quiet',
    'quick',
    'steady',
    'sunny',
    'wise'
  ],
  second: [
    'apple',
    'bridge',
    'cloud',
    'field',
    'garden',
    'harbor',
    'market',
    'meadow',
    'river',
    'stone',
    'street',
    'tower',
    'valley',
    'window',
    'forest',
    'spring'
  ],
  third: [
    'basket',
    'circle',
    'door',
    'flower',
    'house',
    'island',
    'lantern',
    'maple',
    'paper',
    'path',
    'signal',
    'silver',
    'table',
    'thread',
    'water',
    'wheel'
  ]
};

export function makeReadableDiagramId(existingIds: Iterable<string> = []): string {
  const existing = new Set(existingIds);
  const { first, second, third } = readableIdWords;

  for (let attempt = 0; attempt < 200; attempt += 1) {
    const id = [
      first[Math.floor(Math.random() * first.length)],
      second[Math.floor(Math.random() * second.length)],
      third[Math.floor(Math.random() * third.length)]
    ].join('-');
    if (!existing.has(id)) return id;
  }

  return makeId('diagram');
}
