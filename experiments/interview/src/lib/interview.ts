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
  source: 'deepgram' | 'manual';
  isInterviewerQuestion?: boolean;
  interviewerQuestionStatus?: 'waiting' | 'pending' | 'answered' | 'failed';
  words?: Array<{
    word: string;
    startMs: number;
    endMs: number;
    confidence?: number;
    timingSource?: 'provider' | 'estimated';
  }>;
};

export type TranscriptQuestionReadiness = {
  status: 'ignore' | 'hold' | 'ready';
  questionText: string;
  sourceIds: string[];
  reason: string;
};

export type InterviewAction = {
  id: string;
  atMs: number;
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

export type InterviewerPersona = 'realistic' | 'tutor' | 'strict';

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

export type InterviewerMessage = {
  id: string;
  atMs: number;
  role: 'user' | 'interviewer';
  persona?: InterviewerPersona;
  text: string;
  contextUpdateIds?: string[];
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
  interviewerPersona: InterviewerPersona;
  interviewerConversation: InterviewerMessage[];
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

export const interviewerPersonas: Array<{ value: InterviewerPersona; label: string }> = [
  { value: 'realistic', label: 'Realistic interviewer' },
  { value: 'tutor', label: 'Helpful tutor' },
  { value: 'strict', label: 'Strict interviewer' }
];

export function createProblemContext(originalPrompt: string, questionId?: string): ProblemContext {
  return {
    questionId,
    originalPrompt,
    effectivePrompt: originalPrompt,
    clarifications: []
  };
}

export function applyContextUpdates(context: ProblemContext, updates: ContextUpdate[]): ProblemContext {
  const existingTexts = new Set(context.clarifications.map((item) => item.text.trim().toLowerCase()));
  const nextUpdates = updates.filter((item) => {
    const normalized = item.text.trim().toLowerCase();
    if (!normalized || existingTexts.has(normalized)) return false;
    existingTexts.add(normalized);
    return true;
  });
  const clarifications = [...context.clarifications, ...nextUpdates];
  return {
    ...context,
    clarifications,
    effectivePrompt: formatEffectivePrompt(context.originalPrompt, clarifications)
  };
}

export function formatEffectivePrompt(originalPrompt: string, clarifications: ContextUpdate[]): string {
  if (!clarifications.length) return originalPrompt;
  return [
    originalPrompt,
    '',
    'Session clarifications and assumptions:',
    ...clarifications.map((item) => `- ${item.text}`)
  ].join('\n');
}

export function isLikelyInterviewerQuestion(text: string, options: { allowFollowUp?: boolean } = {}): boolean {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return false;

  const hasQuestionShape =
    normalized.includes('?') ||
    /^(what|how|why|when|where|can|could|should|would|do|does|did|is|are|am)\b/.test(normalized);
  if (!hasQuestionShape) return false;

  const isDirectInterviewerQuestion =
    /\b(interviewer|clarify|clarification|question)\b/.test(normalized) ||
    /\b(can|could|should)\s+i\s+assume\b/.test(normalized) ||
    /\bare\s+we\s+assuming\b/.test(normalized) ||
    /\bwhat\s+should\s+i\b/.test(normalized) ||
    /\bdo\s+we\s+need\b/.test(normalized) ||
    /\bis\s+it\s+(ok|okay|fine|acceptable)\b/.test(normalized) ||
    /\bcan\s+you\s+(clarify|tell|give)\b/.test(normalized);

  if (isDirectInterviewerQuestion) return true;
  if (!options.allowFollowUp) return false;

  return (
    /^(what|how)\s+about\b/.test(normalized) ||
    /^what\s+if\b/.test(normalized) ||
    /^(and|also)\b.*\?/.test(normalized) ||
    /^(can|could|should|would|do|does|is|are)\b.*\b(this|that|we|i|it)\b/.test(normalized) ||
    /\b(requirement|latency|throughput|availability|consistency|storage|database|cache|queue|region|scale|qps|users|retry|retries|failover)\b.*\?/.test(
      normalized
    )
  );
}

export function assessInterviewerQuestionReadiness(
  entries: Array<Pick<TimedTranscript, 'id' | 'text' | 'startMs' | 'endMs'>>,
  options: { allowFollowUp?: boolean } = {}
): TranscriptQuestionReadiness {
  const recent = entries.filter((entry) => entry.text.trim()).slice(-4);
  const latest = recent.at(-1);
  if (!latest) {
    return { status: 'ignore', questionText: '', sourceIds: [], reason: 'No transcript text.' };
  }

  const latestText = latest.text.trim();
  const combinedText = recent.map((entry) => entry.text.trim()).join(' ');
  const latestSourceIds = [latest.id];
  const combinedSourceIds = recent.map((entry) => entry.id);

  if (isQuestionPreface(latestText)) {
    return {
      status: 'hold',
      questionText: latestText,
      sourceIds: latestSourceIds,
      reason: 'The latest transcript sounds like a preface or self-correction.'
    };
  }

  const latestLikely = isLikelyInterviewerQuestion(latestText, options);
  const combinedLikely = isLikelyInterviewerQuestion(combinedText, options);
  if (!latestLikely && !combinedLikely) {
    return { status: 'ignore', questionText: '', sourceIds: [], reason: 'No interviewer question detected.' };
  }

  const questionText = latestLikely ? latestText : combinedText;
  const sourceIds = latestLikely ? latestSourceIds : combinedSourceIds;
  if (isIncompleteQuestion(questionText)) {
    return {
      status: 'hold',
      questionText,
      sourceIds,
      reason: 'The question appears incomplete and may continue in the next transcript.'
    };
  }

  return {
    status: 'ready',
    questionText,
    sourceIds,
    reason: 'The transcript contains a complete interviewer question.'
  };
}

function isQuestionPreface(text: string) {
  const normalized = normalizeSpeechText(text);
  if (!normalized) return false;
  if (isLikelyInterviewerQuestion(text, { allowFollowUp: true }) && !endsWithContinuation(text)) return false;
  return (
    /^(actually\s+)?(wait|hold on|hang on|one second|just a second|give me a second|wait a second)\b/.test(
      normalized
    ) ||
    /^(let me think|i'?m thinking|i need to think|let'?s see|hmm|uh|um)\b/.test(normalized) ||
    /\b(i'?m not sure|scratch that|actually wait|let me rephrase)\b/.test(normalized)
  );
}

function isIncompleteQuestion(text: string) {
  const normalized = normalizeSpeechText(text);
  if (!normalized) return true;
  if (text.trim().endsWith('?')) return false;
  if (endsWithContinuation(text)) return true;
  if (/\b(can you clarify|can you tell me|could you clarify|should i|should we|do we|are we|is it|what about|what if|what should i)$/.test(normalized)) {
    return true;
  }
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  if (wordCount < 3) return true;
  return false;
}

function endsWithContinuation(text: string) {
  const trimmed = text.trim();
  if (/(\.\.\.)$/.test(trimmed)) return true;
  const normalized = normalizeSpeechText(trimmed);
  return /\b(and|or|but|because|if|whether|with|for|to|the|a|an|this|that|about|of|in|on|at|from|as|like|so)$/.test(
    normalized
  );
}

function normalizeSpeechText(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[?!.,;:]+$/g, '')
    .replace(/\s+/g, ' ');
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
