<script lang="ts">
  import { base } from '$app/paths';
  import {
    ArrowLeft,
    Download,
    KeyRound,
    Mic,
    Play,
    Save,
    Settings,
    Square,
    Type,
    X
  } from '@lucide/svelte';
  import { onDestroy, onMount } from 'svelte';
  import {
    encodeWavBlob,
    getSpeechChunkFlushReason,
    hasAudibleSignal,
    mergePcmBuffers,
    mergeTranscriptEntries
  } from '$lib/audio';
  import DiagramBoard from '$lib/diagram/DiagramBoard.svelte';
  import type { DiagramBoardEvent } from '$lib/diagram/types';
  import { ensureTranscriptWordTimings } from '$lib/speech';
  import {
    assessInterviewerQuestionReadiness,
    applyContextUpdates,
    createInitialEdges,
    createInitialNodes,
    createProblemContext,
    drawingTools,
    interviewerPersonas,
    makeId,
    systemDesignPrompts,
    type ContextUpdate,
    type CorrelationTimelineEntry,
    type DiagramEdge,
    type DiagramNode,
    type DiagramNodeKind,
    type DiagramSummary,
    type DiagramSnapshot,
    type GradeResult,
    type InterviewAction,
    type InterviewerMessage,
    type InterviewerPersona,
    type InterviewQuestion,
    type InterviewPackage,
    type MouseSample,
    type ProblemContext,
    type SpeechReview,
    type TestAssessment,
    type TimedTranscript
  } from '$lib/interview';
  import { diagramCatalog, searchDiagramCatalog } from '$lib/diagram/catalog';
  import {
    normalizeDiagramEdge,
    normalizeDiagramNode,
    resolveNodeRole
  } from '$lib/diagram/document';

  type Screen = 'menu' | 'settings' | 'interview';
  type SessionMode = 'interview' | 'test';
  type AudioDebugEntry = {
    id: string;
    atMs: number;
    range: string;
    reason: string;
    size: number;
    status: string;
  };
  type PillFeedEntry = {
    id: string;
    atMs: number;
    kind: 'audio' | 'transcript' | 'ai' | 'question' | 'system';
    text: string;
  };
  type ActionSubject = {
    key: string;
    summary: string;
    relatedNodeIds?: string[];
    relatedEdgeIds?: string[];
  };

  const AUDIO_MIN_CHUNK_MS = 1_500;
  const AUDIO_SOFT_MAX_CHUNK_MS = 45_000;
  const AUDIO_HARD_MAX_CHUNK_MS = 120_000;
  const AUDIO_SILENCE_MS = 1_250;
  const AUDIO_SPEECH_RMS = 0.025;
  const AUDIO_QUIET_RMS = 0.012;
  const AUDIO_OVERLAP_MS = 400;
  const AUDIO_MAX_RETAINED_SECONDS = 20 * 60;
  const TRANSCRIBE_TIMEOUT_MS = 35_000;
  const PILL_FEED_LIMIT = 5;
  const AUDIO_WORKLET_SOURCE = `
    class InterviewAudioCaptureProcessor extends AudioWorkletProcessor {
      process(inputs, outputs) {
        const input = inputs[0] && inputs[0][0];
        const output = outputs[0] && outputs[0][0];

        if (output) output.fill(0);

        if (input && input.length) {
          const copy = new Float32Array(input);
          this.port.postMessage(copy, [copy.buffer]);
        }

        return true;
      }
    }

    registerProcessor('interview-audio-capture', InterviewAudioCaptureProcessor);
  `;

  const apiPath = (path: string) => `${base}${path}`;

  function focusOnMount(element: HTMLInputElement) {
    requestAnimationFrame(() => element.focus());
  }

  let screen: Screen = 'menu';
  let nodes: DiagramNode[] = createInitialNodes();
  let edges: DiagramEdge[] = createInitialEdges();
  let prompt = systemDesignPrompts[0];
  let customPrompt = '';
  let selectedQuestionId: string | undefined;
  let problemContext: ProblemContext = createProblemContext(prompt);
  let interviewerPersona: InterviewerPersona = 'realistic';
  let interviewerMessages: InterviewerMessage[] = [];
  let pendingInterviewerQuestion = '';
  let isInterviewerThinking = false;
  let durationMinutes = 45;
  let diagramBoard: {
    deleteSelection: () => void;
    insertNode: (kind: DiagramNodeKind) => DiagramNode;
    fitView: () => void;
  } | null = null;
  let selectedNodeIds: string[] = nodes[0]?.id ? [nodes[0].id] : [];
  let selectedNodeId: string | null = nodes[0]?.id ?? null;
  let selectedEdgeId: string | null = null;
  let componentSearch = '';
  let showComponentCatalog = false;
  let filteredComponents = [...diagramCatalog];
  let startedAt: Date | null = null;
  let endedAt: Date | null = null;
  let now = Date.now();
  let actions: InterviewAction[] = [];
  let snapshots: DiagramSnapshot[] = [];
  let mouseSamples: MouseSample[] = [];
  let transcripts: TimedTranscript[] = [];
  let manualTranscript = '';
  let grade: GradeResult | null = null;
  let speechReview: SpeechReview | null = null;
  let testAssessment: TestAssessment | null = null;
  let status = 'Ready';
  let transcriptionStatus = 'Transcript will appear here while you speak.';
  let sessionMode: SessionMode = 'interview';
  let isStartingSession = false;
  let startingSessionKey: string | null = null;
  let isRecording = false;
  let isGrading = false;
  let mediaStream: MediaStream | null = null;
  let preparedMediaStream: MediaStream | null = null;
  let micPermissionStatus = 'Microphone permission is required before starting.';
  let isPreparingMic = false;
  let audioContext: AudioContext | null = null;
  let audioSource: MediaStreamAudioSourceNode | null = null;
  let audioProcessor: AudioWorkletNode | null = null;
  let audioSink: GainNode | null = null;
  let silenceCheckInterval: number | undefined;
  let lastVoiceAt = 0;
  let lastFlushAt = 0;
  let audioChunkStartedAtMs = 0;
  let audioChunkStartedSample = 0;
  let audioCapturedSamples = 0;
  let retainedRecordingSamples = 0;
  let audioSampleRate = 48_000;
  let hasSpeechInChunk = false;
  let micBars = [0.18, 0.28, 0.2, 0.24, 0.16];
  let pcmChunkBuffers: Float32Array[] = [];
  let fullRecordingBuffers: Float32Array[] = [];
  let audioDebugEntries: AudioDebugEntry[] = [];
  let showAudioDebug = false;
  let transcriptList: HTMLDivElement | null = null;
  let lastAutoScrolledTranscriptCount = 0;
  let pendingTranscriptions = new Set<Promise<void>>();
  let tickInterval: number | undefined;
  let snapshotInterval: number | undefined;
  let lastMouseAt = 0;
  let pendingNodeEditTimers = new Map<string, number>();
  let pendingEdgeEditTimers = new Map<string, number>();
  let autoInterviewerQuestionKeys = new Set<string>();
  let queuedInterviewerQuestions: Array<{ text: string; transcriptId: string }> = [];
  let pendingQuestionDetectionTimer: number | undefined;
  let isDetectingTranscriptQuestion = false;
  let lastTranscriptDetectionSignature = '';
  let pillFeedEntries: PillFeedEntry[] = [];
  let dismissedAiBubbleMessageId: string | null = null;

  let deepgramConfigured = false;
  let openaiConfigured = false;
  let deepgramApiKey = '';
  let openaiApiKey = '';
  let openaiModel = 'gpt-5-mini';
  let settingsStatus = '';
  let questions: InterviewQuestion[] = [];
  let appError: string | null = null;
  let selectedQuestion: InterviewQuestion | null = null;
  let showInterviewerPanel = false;
  let showTranscriptDrawer = false;
  let showPromptModal = false;
  let latestInterviewerMessage: InterviewerMessage | null = null;
  let currentInterviewerPillLabel = 'Ask interviewer';
  let displayedPillFeedItems: PillFeedEntry[] = [];
  let pillFeedAnimationKey = 0;
  let aiDotClass = 'ready';
  let latestAiBubble: InterviewerMessage | null = null;

  $: selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  $: selectedEdge = edges.find((edge) => edge.id === selectedEdgeId) ?? null;
  $: filteredComponents = searchDiagramCatalog(componentSearch);
  $: selectedQuestion = questions.find((question) => question.id === selectedQuestionId) ?? null;
  $: activePrompt = problemContext.effectivePrompt || customPrompt.trim() || prompt;
  $: elapsedMs = startedAt ? (endedAt ? endedAt.getTime() : now) - startedAt.getTime() : 0;
  $: remainingMs = Math.max(0, durationMinutes * 60_000 - elapsedMs);
  $: latestInterviewerMessage = interviewerMessages[interviewerMessages.length - 1] ?? null;
  $: currentInterviewerPillLabel = !openaiConfigured
    ? 'Interviewer unavailable'
    : isInterviewerThinking
      ? 'Interviewer answering'
      : isDetectingTranscriptQuestion
        ? 'Checking question'
        : latestInterviewerMessage?.role === 'interviewer'
          ? 'Interviewer answered'
          : isRecording
            ? 'Listening'
            : 'Ask interviewer';
  $: displayedPillFeedItems = pillFeedEntries.length
    ? pillFeedEntries
    : [
        {
          id: 'pill-empty',
          atMs: 0,
          kind: openaiConfigured ? ('system' as const) : ('ai' as const),
          text: openaiConfigured ? 'Ready' : 'AI unavailable'
        }
      ];
  $: aiDotClass = !openaiConfigured
    ? 'unavailable'
    : isInterviewerThinking
      ? 'thinking'
      : isDetectingTranscriptQuestion
        ? 'checking'
        : queuedInterviewerQuestions.length
          ? 'queued'
          : 'ready';
  $: latestAiBubble =
    [...interviewerMessages].reverse().find((message) => message.role === 'interviewer' && message.id !== dismissedAiBubbleMessageId) ??
    null;

  $: if (transcriptList && transcripts.length !== lastAutoScrolledTranscriptCount) {
    lastAutoScrolledTranscriptCount = transcripts.length;
    requestAnimationFrame(() => {
      if (transcriptList) transcriptList.scrollTop = transcriptList.scrollHeight;
    });
  }

  onMount(() => {
    restoreSession();
    void loadSettingsStatus();
    void loadQuestions();
    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    tickInterval = window.setInterval(() => {
      now = Date.now();
    }, 1000);
  });

  onDestroy(() => {
    if (tickInterval) window.clearInterval(tickInterval);
    if (snapshotInterval) window.clearInterval(snapshotInterval);
    if (pendingQuestionDetectionTimer) window.clearTimeout(pendingQuestionDetectionTimer);
    for (const timer of pendingNodeEditTimers.values()) window.clearTimeout(timer);
    for (const timer of pendingEdgeEditTimers.values()) window.clearTimeout(timer);
    window.removeEventListener('error', handleWindowError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    void stopRecording();
  });

  function handleWindowError(event: ErrorEvent) {
    showError(event.message || 'Browser error.');
  }

  function handleUnhandledRejection(event: PromiseRejectionEvent) {
    showError(event.reason instanceof Error ? event.reason.message : String(event.reason ?? 'Unhandled browser error.'));
  }

  function showError(message: string) {
    appError = message;
  }

  function resetInterviewerQuestionPipeline() {
    autoInterviewerQuestionKeys = new Set();
    queuedInterviewerQuestions = [];
    lastTranscriptDetectionSignature = '';
    isDetectingTranscriptQuestion = false;
    if (pendingQuestionDetectionTimer) {
      window.clearTimeout(pendingQuestionDetectionTimer);
      pendingQuestionDetectionTimer = undefined;
    }
  }

  function resetPillFeedback(initialText?: string) {
    pillFeedEntries = [];
    dismissedAiBubbleMessageId = null;
    if (initialText) addPillFeed('system', initialText);
  }

  function addPillFeed(kind: PillFeedEntry['kind'], text: string) {
    const compact = compactPillText(text);
    if (!compact) return;
    const latest = pillFeedEntries[pillFeedEntries.length - 1];
    const entry: PillFeedEntry = {
      id: makeId('pill'),
      atMs: currentElapsedMs(),
      kind,
      text: compact
    };
    if (latest?.kind === kind && latest.text === compact) {
      pillFeedEntries = [...pillFeedEntries.slice(0, -1), { ...latest, atMs: entry.atMs }];
      return;
    }
    pillFeedEntries = [...pillFeedEntries, entry].slice(-PILL_FEED_LIMIT);
    pillFeedAnimationKey += 1;
  }

  function compactPillText(text: string, maxLength = 92) {
    const firstLine = text
      .split(/\r?\n/)
      .find((line) => line.trim())
      ?.trim();
    const normalized = (firstLine ?? text).replace(/\s+/g, ' ').trim();
    if (normalized.length <= maxLength) return normalized;
    return `${normalized.slice(0, maxLength - 3).trimEnd()}...`;
  }

  function logNodeEdit(detail: Record<string, unknown>) {
    const id = typeof detail.id === 'string' ? detail.id : makeId('node-edit');
    const existing = pendingNodeEditTimers.get(id);
    if (existing) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      pendingNodeEditTimers.delete(id);
      logAction('node_updated', detail);
    }, 1_200);
    pendingNodeEditTimers.set(id, timer);
  }

  function logEdgeEdit(detail: Record<string, unknown>) {
    const id = typeof detail.id === 'string' ? detail.id : makeId('edge-edit');
    const existing = pendingEdgeEditTimers.get(id);
    if (existing) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      pendingEdgeEditTimers.delete(id);
      logAction('edge_updated', detail);
    }, 700);
    pendingEdgeEditTimers.set(id, timer);
  }

  function persistDraft() {
    localStorage.setItem('system-design-session', JSON.stringify({ ...buildSessionPackage(), grade, speechReview, testAssessment }));
  }

  function handleDiagramEvent(event: DiagramBoardEvent) {
    if (event.type === 'selection_changed') {
      selectedNodeIds = event.selectedNodeIds;
      selectedNodeId = event.selectedNodeId;
      selectedEdgeId = event.selectedEdgeId;
      return;
    }
    if (event.type === 'document_replaced') {
      nodes = event.nodes;
      edges = event.edges;
      logAction(event.reason, {
        nodeCount: nodes.length,
        edgeCount: edges.length
      });
      persistDraft();
      return;
    }

    if (event.type === 'node_selected' || event.type === 'node_drag_sample') {
      logAction(event.type, nodeActionDetail(event.node));
      if (event.type === 'node_selected') persistDraft();
      return;
    }

    if (event.type === 'node_created') {
      logAction('node_created', nodeActionDetail(event.node));
      persistDraft();
      return;
    }

    if (event.type === 'node_updated') {
      const node = event.node;
      nodes = nodes.map((item) => (item.id === node.id ? node : item));
      logNodeEdit({
        id: node.id,
        field: event.field,
        label: node.label,
        notes: node.notes,
        kind: node.kind,
        role: resolveNodeRole(node),
        position: { x: Math.round(node.x), y: Math.round(node.y) }
      });
      persistDraft();
      return;
    }

    if (event.type === 'node_deleted') {
      logAction('node_deleted', {
        id: event.node.id,
        label: event.node.label,
        removedEdges: event.removedEdges.map((edge) => edgeDescription(edge, [event.node, ...nodes]))
      });
      persistDraft();
      return;
    }

    if (event.type === 'edge_created') {
      logAction('edge_created', {
        id: event.edge.id,
        ...edgeDescription(event.edge)
      });
      persistDraft();
      return;
    }

    if (event.type === 'edge_updated') {
      const detail = {
        id: event.edge.id,
        field: event.field,
        ...edgeDescription(event.edge)
      };
      if (event.field === 'label') {
        logEdgeEdit(detail);
      } else {
        logAction(event.field === 'kind' ? 'edge_kind_updated' : 'edge_direction_flipped', detail);
      }
      persistDraft();
      return;
    }

    if (event.type === 'edge_deleted') {
      logAction('edge_deleted', { id: event.edge.id, ...edgeDescription(event.edge) });
      persistDraft();
      return;
    }

    if (event.type === 'edge_selected') {
      logAction('edge_selected', { id: event.edge.id, ...edgeDescription(event.edge) });
      persistDraft();
    }
  }

  function restoreSession() {
    const saved = localStorage.getItem('system-design-session');
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as Partial<InterviewPackage> & {
        grade?: GradeResult;
        speechReview?: SpeechReview;
        testAssessment?: TestAssessment;
        prompt?: string;
      };
      if (parsed.finalNodes?.length) nodes = normalizeRestoredNodes(parsed.finalNodes);
      if (parsed.finalEdges?.length) edges = normalizeRestoredEdges(parsed.finalEdges);
      if (parsed.prompt) customPrompt = parsed.prompt;
      selectedQuestionId = parsed.questionId ?? parsed.problemContext?.questionId;
      problemContext = parsed.problemContext ?? createProblemContext((parsed.prompt ?? customPrompt) || prompt, selectedQuestionId);
      interviewerPersona = parsed.interviewerPersona ?? 'realistic';
      interviewerMessages = parsed.interviewerConversation ?? [];
      transcripts = (parsed.transcripts ?? []).map((entry) => ensureTranscriptWordTimings(entry));
      actions = parsed.actions ?? [];
      snapshots = parsed.snapshots ?? [];
      mouseSamples = parsed.mouseSamples ?? [];
      grade = parsed.grade ?? null;
      speechReview = parsed.speechReview ?? null;
      testAssessment = parsed.testAssessment ?? null;
      status = 'Restored local draft';
    } catch {
      status = 'Could not restore saved draft';
    }
  }

  async function loadSettingsStatus() {
    const response = await fetch(apiPath('/api/settings'));
    if (!response.ok) return;
    const result = (await response.json()) as {
      deepgramConfigured: boolean;
      openaiConfigured: boolean;
      openaiModel: string;
    };
    deepgramConfigured = result.deepgramConfigured;
    openaiConfigured = result.openaiConfigured;
    openaiModel = result.openaiModel || openaiModel;
  }

  async function loadQuestions() {
    const response = await fetch(apiPath('/api/questions'));
    if (!response.ok) return;
    const result = (await response.json()) as { questions: InterviewQuestion[] };
    questions = result.questions;
  }

  function normalizeRestoredNodes(value: unknown): DiagramNode[] {
    if (!Array.isArray(value)) return createInitialNodes();
    const normalized = value.map(normalizeDiagramNode).filter((node): node is DiagramNode => Boolean(node));
    return normalized.length ? normalized : createInitialNodes();
  }

  function normalizeRestoredEdges(value: unknown): DiagramEdge[] {
    if (!Array.isArray(value)) return createInitialEdges();
    return value
      .map((item) => {
        return normalizeDiagramEdge(item);
      })
      .filter((edge): edge is DiagramEdge => Boolean(edge));
  }

  function readString(value: unknown) {
    return typeof value === 'string' ? value : '';
  }

  async function saveSettings() {
    settingsStatus = 'Saving...';
    const response = await fetch(apiPath('/api/settings'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deepgramApiKey,
        openaiApiKey,
        openaiModel
      })
    });

    if (!response.ok) {
      settingsStatus = await readErrorMessage(response);
      return;
    }

    const result = (await response.json()) as {
      deepgramConfigured: boolean;
      openaiConfigured: boolean;
      openaiModel: string;
    };
    deepgramConfigured = result.deepgramConfigured;
    openaiConfigured = result.openaiConfigured;
    openaiModel = result.openaiModel || openaiModel;
    deepgramApiKey = '';
    openaiApiKey = '';
    settingsStatus = 'Saved to .env';
  }

  async function openInterview(mode: SessionMode) {
    if (isStartingSession) return;
    await stopRecording();
    if (snapshotInterval) window.clearInterval(snapshotInterval);
    sessionMode = mode;
    if (mode === 'test') {
      customPrompt = 'Test mode';
      selectedQuestionId = undefined;
      problemContext = createProblemContext('Test mode');
      interviewerMessages = [];
      resetInterviewerQuestionPipeline();
      nodes = [];
      edges = [];
      selectedNodeId = null;
      selectedEdgeId = null;
      durationMinutes = 5;
    } else if (customPrompt === 'Test mode') {
      customPrompt = '';
      selectedQuestionId = undefined;
      problemContext = createProblemContext(prompt);
      interviewerMessages = [];
      resetInterviewerQuestionPipeline();
      nodes = createInitialNodes();
      edges = createInitialEdges();
      selectedNodeId = nodes[0]?.id ?? null;
      selectedEdgeId = null;
      durationMinutes = 45;
    }
    startedAt = null;
    endedAt = null;
    now = Date.now();
    actions = [];
    snapshots = [];
    mouseSamples = [];
    transcripts = [];
    audioDebugEntries = [];
    showAudioDebug = false;
    pcmChunkBuffers = [];
    fullRecordingBuffers = [];
    audioChunkStartedSample = 0;
    audioCapturedSamples = 0;
    retainedRecordingSamples = 0;
    manualTranscript = '';
    grade = null;
    speechReview = null;
    testAssessment = null;
    status = mode === 'test' ? 'Setup test ready' : 'Interview ready';
    resetPillFeedback(mode === 'test' ? 'Setup test ready' : 'Interview ready');
    micPermissionStatus = deepgramConfigured
      ? 'Microphone permission will be requested when the session starts.'
      : 'Deepgram key missing, transcript disabled.';
    transcriptionStatus = 'Transcript will appear here while you speak.';
    showInterviewerPanel = false;
    showTranscriptDrawer = false;
    showPromptModal = true;
    screen = 'interview';
  }

  async function openQuestion(question: InterviewQuestion) {
    if (isStartingSession) return;
    await stopRecording();
    if (snapshotInterval) window.clearInterval(snapshotInterval);
    sessionMode = 'interview';
    selectedQuestionId = question.id;
    customPrompt = question.prompt;
    problemContext = createProblemContext(question.prompt, question.id);
    interviewerMessages = [];
    resetInterviewerQuestionPipeline();
    pendingInterviewerQuestion = '';
    durationMinutes = question.durationMinutes;
    nodes = createInitialNodes();
    edges = createInitialEdges();
    selectedNodeId = nodes[0]?.id ?? null;
    selectedEdgeId = null;
    startedAt = null;
    endedAt = null;
    now = Date.now();
    actions = [];
    snapshots = [];
    mouseSamples = [];
    transcripts = [];
    audioDebugEntries = [];
    showAudioDebug = false;
    pcmChunkBuffers = [];
    fullRecordingBuffers = [];
    audioChunkStartedSample = 0;
    audioCapturedSamples = 0;
    retainedRecordingSamples = 0;
    manualTranscript = '';
    grade = null;
    speechReview = null;
    testAssessment = null;
    status = `Level ${question.level} ready`;
    resetPillFeedback(`Level ${question.level} ready`);
    micPermissionStatus = deepgramConfigured
      ? 'Microphone permission will be requested when the session starts.'
      : 'Deepgram key missing, transcript disabled.';
    transcriptionStatus = 'Transcript will appear here while you speak.';
    showInterviewerPanel = false;
    showTranscriptDrawer = false;
    showPromptModal = true;
    screen = 'interview';
  }

  async function startInterview(startKey = 'session') {
    appError = null;
    isStartingSession = true;
    startingSessionKey = startKey;

    startedAt = new Date();
    now = startedAt.getTime();
    endedAt = null;
    showPromptModal = false;

    if (deepgramConfigured && !preparedMediaStream) await prepareMicrophone();

    grade = null;
    speechReview = null;
    testAssessment = null;
    actions = [];
    snapshots = [];
    mouseSamples = [];
    transcripts = [];
    resetInterviewerQuestionPipeline();
    resetPillFeedback(deepgramConfigured ? 'Starting voice capture' : 'Voice capture off');
    audioDebugEntries = [];
    showAudioDebug = false;
    pcmChunkBuffers = [];
    fullRecordingBuffers = [];
    audioChunkStartedSample = 0;
    audioCapturedSamples = 0;
      retainedRecordingSamples = 0;
      transcriptionStatus = deepgramConfigured
        ? preparedMediaStream
          ? 'Listening. Audio sends after a pause.'
          : 'Microphone unavailable, transcript disabled.'
        : 'Deepgram key missing, transcript disabled.';
    status = sessionMode === 'test' ? 'Test running' : 'Interview running';
    screen = 'interview';
    showInterviewerPanel = false;
    showTranscriptDrawer = false;
    addPillFeed(deepgramConfigured && preparedMediaStream ? 'audio' : 'system', deepgramConfigured && preparedMediaStream ? 'Recording audio' : 'Voice capture off');
    logAction('session_started', {
      mode: sessionMode,
      prompt: activePrompt,
      durationMinutes,
      questionId: selectedQuestionId
    });
    takeSnapshot('initial');

    if (snapshotInterval) window.clearInterval(snapshotInterval);
    snapshotInterval = window.setInterval(() => takeSnapshot('interval'), 15_000);
    if (preparedMediaStream) {
      await startRecording();
    } else {
      status =
        sessionMode === 'test'
          ? 'Test running without voice capture'
          : 'Interview running without voice capture';
    }
    isStartingSession = false;
    startingSessionKey = null;
  }

  async function prepareMicrophone() {
    if (preparedMediaStream || isPreparingMic || !deepgramConfigured) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      micPermissionStatus = 'Microphone unavailable in this browser.';
      return;
    }

    isPreparingMic = true;
    micPermissionStatus = 'Requesting microphone permission...';
    try {
      preparedMediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micPermissionStatus = 'Microphone ready.';
    } catch {
      micPermissionStatus = 'Microphone permission was not granted.';
    } finally {
      isPreparingMic = false;
    }
  }

  async function finishInterview() {
    appError = null;
    showInterviewerPanel = false;
    showTranscriptDrawer = false;
    endedAt = new Date();
    logAction('session_finished', { mode: sessionMode, elapsedMs: currentElapsedMs() });
    takeSnapshot('final');
    if (snapshotInterval) window.clearInterval(snapshotInterval);
    await stopRecording();
    saveSession('Saved locally');
    await gradeInterview();
  }

  function resetBoard() {
    nodes = createInitialNodes();
    edges = createInitialEdges();
    selectedNodeId = nodes[0]?.id ?? null;
    selectedEdgeId = null;
    grade = null;
    speechReview = null;
    status = 'Board reset';
    logAction('board_reset', {});
  }

  async function restartTest() {
    await stopRecording();
    nodes = [];
    edges = [];
    selectedNodeId = null;
    selectedEdgeId = null;
    startedAt = null;
    endedAt = null;
    now = Date.now();
    actions = [];
    snapshots = [];
    mouseSamples = [];
    transcripts = [];
    audioDebugEntries = [];
    showAudioDebug = false;
    pcmChunkBuffers = [];
    fullRecordingBuffers = [];
    audioChunkStartedSample = 0;
    audioCapturedSamples = 0;
    retainedRecordingSamples = 0;
    transcriptionStatus = 'Transcript will appear here while you speak.';
    manualTranscript = '';
    selectedQuestionId = undefined;
    problemContext = createProblemContext('Test mode');
    interviewerMessages = [];
    resetInterviewerQuestionPipeline();
    resetPillFeedback('Setup test ready');
    pendingInterviewerQuestion = '';
    grade = null;
    speechReview = null;
    testAssessment = null;
    status = 'Ready';
    if (snapshotInterval) window.clearInterval(snapshotInterval);
    await openInterview('test');
  }

  async function retryCurrentSession() {
    if (sessionMode === 'test') {
      await restartTest();
      return;
    }

    if (selectedQuestion) {
      await openQuestion(selectedQuestion);
      return;
    }

    await openInterview('interview');
  }

  async function returnToLevels() {
    await stopRecording();
    if (snapshotInterval) window.clearInterval(snapshotInterval);
    screen = 'menu';
    startedAt = null;
    endedAt = null;
    now = Date.now();
    status = 'Ready';
    showInterviewerPanel = false;
    showTranscriptDrawer = false;
    showPromptModal = false;
    isStartingSession = false;
    startingSessionKey = null;
  }

  function addNode(kind: DiagramNodeKind) {
    diagramBoard?.insertNode(kind);
    showComponentCatalog = false;
    componentSearch = '';
  }

  function nodeActionDetail(node: DiagramNode) {
    return {
      id: node.id,
      label: node.label,
      kind: node.kind,
      role: resolveNodeRole(node),
      position: { x: Math.round(node.x), y: Math.round(node.y) }
    };
  }

  function edgeDescription(edge: DiagramEdge | undefined, nodeList = nodes) {
    if (!edge) return {};
    const source = nodeList.find((node) => node.id === edge.source);
    const target = nodeList.find((node) => node.id === edge.target);
    const sourceLabel = nodeDisplayName(source);
    const targetLabel = nodeDisplayName(target);
    return {
      source: edge.source,
      sourceLabel,
      target: edge.target,
      targetLabel,
      label: edge.label,
      kind: edge.kind,
      direction: describeEdgeDirection(edge, sourceLabel, targetLabel)
    };
  }

  function buildDiagramSummary(): DiagramSummary {
    return {
      nodes: nodes.map((node) => ({
        id: node.id,
        label: node.label,
        kind: node.kind,
        role: resolveNodeRole(node),
        position: { x: Math.round(node.x), y: Math.round(node.y) }
      })),
      edges: edges.map((edge) => {
        const description = edgeDescription(edge) as {
          sourceLabel: string;
          targetLabel: string;
          direction: string;
        };
        return {
          id: edge.id,
          label: edge.label,
          kind: edge.kind,
          source: edge.source,
          sourceLabel: description.sourceLabel,
          target: edge.target,
          targetLabel: description.targetLabel,
          direction: description.direction
        };
      })
    };
  }

  function describeEdgeDirection(edge: DiagramEdge, sourceLabel: string, targetLabel: string) {
    if (edge.kind === 'association') return `association connecting ${sourceLabel} and ${targetLabel}`;
    if (edge.kind === 'bidirectional') return `bidirectional request between ${sourceLabel} and ${targetLabel}`;
    if (edge.kind === 'event') return `event from ${sourceLabel} to ${targetLabel}`;
    if (edge.kind === 'replication') return `replication from ${sourceLabel} to ${targetLabel}`;
    return `request from ${sourceLabel} to ${targetLabel}`;
  }

  function nodeDisplayName(node: DiagramNode | undefined) {
    if (!node) return 'missing node';
    return node.label.trim() || `${node.kind} ${node.id}`;
  }

  async function startRecording() {
    if (!deepgramConfigured) {
      status = `${sessionMode === 'test' ? 'Test' : 'Interview'} running. Deepgram key missing, transcript disabled.`;
      transcriptionStatus = 'Deepgram key missing, transcript disabled.';
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      status = 'Interview running. Microphone unavailable.';
      transcriptionStatus = 'Microphone unavailable.';
      return;
    }

    try {
      mediaStream = preparedMediaStream ?? (await navigator.mediaDevices.getUserMedia({ audio: true }));
      preparedMediaStream = null;
      await setupAudioCapture(mediaStream);
      isRecording = true;
      transcriptionStatus = 'Listening. Audio sends after a pause.';
      addPillFeed('audio', 'Recording audio; waiting for pause');
      logAction('voice_recording_started', {});

      lastVoiceAt = Date.now();
      lastFlushAt = Date.now();
      audioChunkStartedAtMs = currentElapsedMs();
      audioChunkStartedSample = 0;
      audioCapturedSamples = 0;
      retainedRecordingSamples = 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Microphone permission was not granted.';
      showError(`Recording failed: ${message}`);
      transcriptionStatus = message;
      addPillFeed('audio', `Recording failed: ${message}`);
    }
  }

  async function stopRecording() {
    const wasRecording = isRecording;
    if (wasRecording) {
      transcriptionStatus = 'Finalizing audio before review...';
      isRecording = false;
      flushAudioChunk('stop', true);
    }
    teardownAudioCapture();
    mediaStream?.getTracks().forEach((track) => track.stop());
    mediaStream = null;
    preparedMediaStream?.getTracks().forEach((track) => track.stop());
    preparedMediaStream = null;
    await Promise.allSettled([...pendingTranscriptions]);
    if (wasRecording) logAction('voice_recording_stopped', {});
  }

  function queueTranscription(blob: Blob, startedAtMs: number, endedAtMs: number, debugId?: string) {
    const task = transcribeChunk(blob, startedAtMs, endedAtMs, debugId).finally(() => pendingTranscriptions.delete(task));
    pendingTranscriptions.add(task);
  }

  async function setupAudioCapture(stream: MediaStream) {
    teardownAudioCapture();
    audioContext = new AudioContext();
    const workletUrl = URL.createObjectURL(new Blob([AUDIO_WORKLET_SOURCE], { type: 'application/javascript' }));
    try {
      await audioContext.audioWorklet.addModule(workletUrl);
    } finally {
      URL.revokeObjectURL(workletUrl);
    }
    audioSampleRate = audioContext.sampleRate;
    audioSource = audioContext.createMediaStreamSource(stream);
    audioProcessor = new AudioWorkletNode(audioContext, 'interview-audio-capture', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1]
    });
    audioProcessor.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (!isRecording) return;
      const copy = event.data;
      pcmChunkBuffers.push(copy);
      appendRecordingBuffer(copy);
      audioCapturedSamples += copy.length;
    };
    audioSink = audioContext.createGain();
    audioSink.gain.value = 0;
    audioSource.connect(audioProcessor);
    audioProcessor.connect(audioSink);
    audioSink.connect(audioContext.destination);

    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    audioSource.connect(analyser);

    const samples = new Uint8Array(analyser.fftSize);
    silenceCheckInterval = window.setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) {
        const centered = sample - 128;
        sum += centered * centered;
      }
      const rms = Math.sqrt(sum / samples.length) / 128;
      const current = Date.now();
      const level = Math.min(1, rms * 16);
      micBars = [0.7, 1, 0.82, 0.56, 0.38].map((weight, index) => {
        const motion = level > 0.08 ? Math.sin(current / 90 + index * 1.7) * 0.08 : 0;
        return Math.max(0.12, Math.min(1, level * weight + motion));
      });

      if (rms > AUDIO_SPEECH_RMS) {
        lastVoiceAt = current;
      }
      if (rms > AUDIO_QUIET_RMS) {
        hasSpeechInChunk = true;
      }

      const quietFor = current - lastVoiceAt;
      const sinceFlush = current - lastFlushAt;
      if (!isRecording) return;
      const flushReason = getSpeechChunkFlushReason({
        hasSpeech: hasSpeechInChunk,
        rms,
        quietForMs: quietFor,
        chunkDurationMs: sinceFlush,
        minChunkMs: AUDIO_MIN_CHUNK_MS,
        silenceMs: AUDIO_SILENCE_MS,
        quietRms: AUDIO_QUIET_RMS,
        softMaxMs: AUDIO_SOFT_MAX_CHUNK_MS,
        hardMaxMs: AUDIO_HARD_MAX_CHUNK_MS
      });
      if (flushReason) flushAudioChunk(flushReason);
    }, 300);
  }

  function teardownAudioCapture() {
    if (silenceCheckInterval) window.clearInterval(silenceCheckInterval);
    silenceCheckInterval = undefined;
    audioProcessor?.port.close();
    audioProcessor?.disconnect();
    audioProcessor = null;
    audioSink?.disconnect();
    audioSink = null;
    audioSource?.disconnect();
    audioSource = null;
    void audioContext?.close();
    audioContext = null;
    micBars = [0.18, 0.28, 0.2, 0.24, 0.16];
  }

  function flushAudioChunk(reason: string, force = false) {
    if (!pcmChunkBuffers.length) return;
    const samples = mergePcmBuffers(pcmChunkBuffers);
    const startedAtMs = sampleToMs(audioChunkStartedSample);
    const endedSample = audioChunkStartedSample + samples.length;
    const endedAtMs = sampleToMs(endedSample);
    const durationMs = Math.round((samples.length / audioSampleRate) * 1000);
    lastFlushAt = Date.now();
    const shouldSend = hasSpeechInChunk || (force && hasAudibleSignal(samples));

    if (!shouldSend || durationMs < 250) {
      pcmChunkBuffers = [];
      hasSpeechInChunk = false;
      audioChunkStartedAtMs = endedAtMs;
      audioChunkStartedSample = endedSample;
      transcriptionStatus = 'Listening. No speech detected in the latest capture window.';
      addAudioDebugEntry(startedAtMs, endedAtMs, reason, 0, 'skipped: no speech');
      return;
    }

    const wavBlob = encodeWavBlob(samples, audioSampleRate);
    const debugId = addAudioDebugEntry(startedAtMs, endedAtMs, reason, wavBlob.size, 'sending');
    addPillFeed('audio', 'Audio queued for transcription');
    queueTranscription(wavBlob, startedAtMs, endedAtMs, debugId);
    console.info('[audio] sending chunk', {
      reason,
      startedAtMs,
      endedAtMs,
      durationMs,
      sampleRate: audioSampleRate,
      bytes: wavBlob.size
    });

    const overlapSamples = Math.min(samples.length, Math.round(audioSampleRate * (AUDIO_OVERLAP_MS / 1000)));
    pcmChunkBuffers = overlapSamples ? [samples.slice(samples.length - overlapSamples)] : [];
    hasSpeechInChunk = false;
    audioChunkStartedSample = Math.max(0, endedSample - overlapSamples);
    audioChunkStartedAtMs = sampleToMs(audioChunkStartedSample);
    transcriptionStatus = 'Transcribing latest audio...';
  }

  function sampleToMs(sample: number) {
    return Math.round((sample / audioSampleRate) * 1000);
  }

  async function transcribeChunk(blob: Blob, startedAtMs: number, endedAtMs: number, debugId?: string) {
    try {
      transcriptionStatus = 'Transcribing latest audio...';
      addPillFeed('audio', 'Transcribing audio');
      const form = new FormData();
      form.append('audio', blob, `chunk-${startedAtMs}-${endedAtMs}.wav`);
      form.append('mimeType', blob.type || 'audio/wav');
      form.append('context', activePrompt);
      form.append('startedAtMs', String(startedAtMs));
      form.append('endedAtMs', String(endedAtMs));
      const response = await fetch(apiPath('/api/transcribe'), {
        method: 'POST',
        signal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS),
        body: form
      });

      if (!response.ok) {
        const message = await readErrorMessage(response);
        status = `Transcription skipped: ${message}`;
        showError(`Transcription failed: ${message}`);
        updateAudioDebugEntry(debugId, `failed: ${message}`);
        addPillFeed('audio', `Transcription failed: ${message}`);
        console.warn('[audio] transcription failed', { startedAtMs, endedAtMs, message });
        return;
      }

      const result = (await response.json()) as {
        text: string;
        startedAtMs: number;
        endedAtMs: number;
        utterances?: Array<{
          startMs: number;
          endMs: number;
          text: string;
          words?: Array<{
            word: string;
            startMs: number;
            endMs: number;
            confidence?: number;
          }>;
        }>;
        configured?: boolean;
        message?: string;
      };
      if (result.configured === false) {
        status = `Transcription skipped: ${result.message}`;
        transcriptionStatus = result.message ?? 'Transcription skipped.';
        updateAudioDebugEntry(debugId, `skipped: ${result.message ?? 'not configured'}`);
        addPillFeed('audio', result.message ?? 'Transcription skipped');
        return;
      }
      if (result.utterances?.length) {
        ingestTranscriptEntries(
          result.utterances.map((utterance) => ({
            id: makeId('deepgram'),
            startMs: utterance.startMs,
            endMs: utterance.endMs,
            text: utterance.text,
            source: 'deepgram' as const,
            words: utterance.words
          }))
        );
        logAction('transcript_added', { source: 'deepgram', utterances: result.utterances.length });
        for (const utterance of result.utterances.slice(-PILL_FEED_LIMIT)) {
          addPillFeed('transcript', utterance.text);
        }
        transcriptionStatus = 'Transcript updated with timestamps.';
        updateAudioDebugEntry(debugId, `ok: ${result.utterances.length} utterance(s)`);
      } else if (result.text.trim()) {
        ingestTranscriptEntries([
          {
            id: makeId('deepgram'),
            startMs: result.startedAtMs ?? startedAtMs,
            endMs: result.endedAtMs ?? currentElapsedMs(),
            text: result.text.trim(),
            source: 'deepgram'
          }
        ]);
        logAction('transcript_added', { source: 'deepgram' });
        addPillFeed('transcript', result.text.trim());
        transcriptionStatus = 'Transcript updated.';
        updateAudioDebugEntry(debugId, 'ok: transcript text');
      } else {
        transcriptionStatus = 'Listening. No speech recognized in the last chunk.';
        updateAudioDebugEntry(debugId, 'ok: no speech recognized');
      }
    } catch (error) {
      status = error instanceof Error ? error.message : 'Transcription failed';
      transcriptionStatus = status;
      showError(`Transcription failed: ${status}`);
      updateAudioDebugEntry(debugId, `failed: ${status}`);
      addPillFeed('audio', `Transcription failed: ${status}`);
      console.warn('[audio] transcription error', { startedAtMs, endedAtMs, error });
    }
  }

  function ingestTranscriptEntries(entries: TimedTranscript[]) {
    const annotated = entries.map((entry) => ensureTranscriptWordTimings(entry));
    transcripts = mergeTranscriptEntries(transcripts, annotated);
    evaluateTranscriptQuestionReadiness();
    scheduleTranscriptQuestionDetection();
  }

  function evaluateTranscriptQuestionReadiness() {
    const readiness = assessInterviewerQuestionReadiness(transcripts.slice(-4), {
      allowFollowUp: hasInterviewerConversation()
    });

    if (readiness.status === 'ignore') {
      clearWaitingTranscriptQuestions();
      return;
    }

    const sourceIds = new Set(readiness.sourceIds);
    if (readiness.status === 'hold') {
      markTranscriptQuestionSources(sourceIds, readiness.sourceIds.at(-1), 'waiting');
      addPillFeed('question', 'Waiting for complete question');
      return;
    }

    const key = transcriptQuestionKey(readiness.questionText);
    if (autoInterviewerQuestionKeys.has(key)) return;
    autoInterviewerQuestionKeys.add(key);
    const sourceTranscriptId = readiness.sourceIds.at(-1);
    markTranscriptQuestionSources(sourceIds, sourceTranscriptId, 'pending');
    addPillFeed('question', `Question ready: ${readiness.questionText}`);
    void askInterviewer(readiness.questionText, sourceTranscriptId);
  }

  function hasInterviewerConversation() {
    return interviewerMessages.some((message) => message.role === 'interviewer');
  }

  function scheduleTranscriptQuestionDetection() {
    if (!openaiConfigured || !transcripts.length) return;
    if (pendingQuestionDetectionTimer) window.clearTimeout(pendingQuestionDetectionTimer);
    pendingQuestionDetectionTimer = window.setTimeout(() => {
      pendingQuestionDetectionTimer = undefined;
      void detectTranscriptQuestion();
    }, 1_200);
  }

  async function detectTranscriptQuestion() {
    if (isDetectingTranscriptQuestion || !openaiConfigured || !transcripts.length) return;
    const recentTranscripts = transcripts.slice(-6);
    const signature = [
      ...recentTranscripts.map((entry) => `${entry.id}:${entry.text}:${entry.interviewerQuestionStatus ?? ''}`),
      ...interviewerMessages.slice(-4).map((message) => `${message.role}:${message.text}`)
    ].join('|');
    if (signature === lastTranscriptDetectionSignature) return;
    lastTranscriptDetectionSignature = signature;
    isDetectingTranscriptQuestion = true;
    addPillFeed('question', 'Checking for interviewer question');

    try {
      const response = await fetch(apiPath('/api/interviewer-question-detector'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemContext,
          conversation: interviewerMessages,
          recentTranscripts,
          session: buildSessionPackage()
        })
      });
      if (!response.ok) return;

      const result = (await response.json()) as {
        configured?: boolean;
        readiness?: 'not_question' | 'wait' | 'ready';
        shouldAsk?: boolean;
        question?: string;
        sourceTranscriptIds?: string[];
      };
      if (result.configured === false) return;
      const sourceIds = new Set(result.sourceTranscriptIds ?? []);
      const sourceTranscriptId = result.sourceTranscriptIds?.at(-1) ?? recentTranscripts.at(-1)?.id;
      const readiness = result.readiness ?? (result.shouldAsk ? 'ready' : 'not_question');

      if (readiness === 'wait') {
        markTranscriptQuestionSources(sourceIds, sourceTranscriptId, 'waiting');
        addPillFeed('question', 'Waiting for complete question');
        return;
      }

      if (readiness === 'not_question') {
        clearWaitingTranscriptQuestions();
        return;
      }

      const question = result.question?.trim() ?? '';
      if (!result.shouldAsk || !question) return;

      const candidateTranscripts = recentTranscripts.filter((entry) => sourceIds.has(entry.id));
      const localReadiness = assessInterviewerQuestionReadiness(
        candidateTranscripts.length ? candidateTranscripts : recentTranscripts.slice(-4),
        { allowFollowUp: true }
      );
      if (localReadiness.status === 'hold') {
        const waitingIds = new Set(localReadiness.sourceIds.length ? localReadiness.sourceIds : [...sourceIds]);
        markTranscriptQuestionSources(waitingIds, sourceTranscriptId, 'waiting');
        addPillFeed('question', 'Waiting for complete question');
        return;
      }
      if (localReadiness.status === 'ignore') {
        clearWaitingTranscriptQuestions();
        return;
      }

      const alreadyHandledSource = transcripts.some(
        (entry) =>
          sourceIds.has(entry.id) &&
          (entry.interviewerQuestionStatus === 'pending' ||
            entry.interviewerQuestionStatus === 'answered' ||
            entry.interviewerQuestionStatus === 'failed')
      );
      const key = transcriptQuestionKey(question);
      if (alreadyHandledSource || autoInterviewerQuestionKeys.has(key)) return;

      autoInterviewerQuestionKeys.add(key);
      markTranscriptQuestionSources(sourceIds, sourceTranscriptId, 'pending');
      addPillFeed('question', `Question detected: ${question}`);
      void askInterviewer(question, sourceTranscriptId);
    } catch {
      // Detection is opportunistic; local question rules still handle obvious cases.
    } finally {
      isDetectingTranscriptQuestion = false;
    }
  }

  function markTranscriptQuestionSources(
    sourceIds: Set<string>,
    fallbackId?: string,
    status: TimedTranscript['interviewerQuestionStatus'] = 'pending'
  ) {
    transcripts = transcripts.map((entry) => {
      if (!sourceIds.has(entry.id) && entry.id !== fallbackId) return entry;
      const currentStatus = entry.interviewerQuestionStatus;
      const nextStatus =
        currentStatus === 'answered' || currentStatus === 'failed' ? currentStatus : status;
      return {
        ...entry,
        isInterviewerQuestion: true,
        interviewerQuestionStatus: nextStatus
      };
    });
  }

  function clearWaitingTranscriptQuestions() {
    transcripts = transcripts.map((entry) => {
      if (entry.interviewerQuestionStatus !== 'waiting') return entry;
      return {
        ...entry,
        isInterviewerQuestion: false,
        interviewerQuestionStatus: undefined
      };
    });
  }

  function transcriptQuestionKey(text: string) {
    return text.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function updateTranscriptQuestionStatus(id: string | undefined, status: TimedTranscript['interviewerQuestionStatus']) {
    if (!id) return;
    transcripts = transcripts.map((entry) => (entry.id === id ? { ...entry, interviewerQuestionStatus: status } : entry));
  }

  function addManualTranscript() {
    const text = manualTranscript.trim();
    if (!text) return;
    ingestTranscriptEntries([
      {
        id: makeId('manual'),
        startMs: currentElapsedMs(),
        endMs: currentElapsedMs(),
        text,
        source: 'manual'
      }
    ]);
    manualTranscript = '';
    transcriptionStatus = 'Debug transcript added.';
    addPillFeed('transcript', text);
    logAction('transcript_added', { source: 'manual' });
  }

  async function askInterviewer(questionText = pendingInterviewerQuestion, sourceTranscriptId?: string) {
    const text = questionText.trim();
    if (!text) return;
    if (isInterviewerThinking) {
      if (sourceTranscriptId) queuedInterviewerQuestions = [...queuedInterviewerQuestions, { text, transcriptId: sourceTranscriptId }];
      addPillFeed('ai', 'Queued for AI interviewer');
      return;
    }

    const userMessage: InterviewerMessage = {
      id: makeId('interviewer-user'),
      atMs: currentElapsedMs(),
      role: 'user',
      persona: interviewerPersona,
      text
    };
    interviewerMessages = [...interviewerMessages, userMessage];
    if (!sourceTranscriptId) pendingInterviewerQuestion = '';
    isInterviewerThinking = true;
    updateTranscriptQuestionStatus(sourceTranscriptId, 'pending');
    addPillFeed('ai', `Sending to AI: ${text}`);
    logAction('interviewer_question_asked', { persona: interviewerPersona, text });

    try {
      const response = await fetch(apiPath('/api/interviewer'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: interviewerPersona,
          question: text,
          problemContext,
          conversation: interviewerMessages,
          session: buildSessionPackage()
        })
      });

      if (!response.ok) {
        const message = await readErrorMessage(response);
        updateTranscriptQuestionStatus(sourceTranscriptId, 'failed');
        addPillFeed('ai', 'AI interviewer failed');
        showError(`Interviewer unavailable: ${message}`);
        return;
      }

      const result = (await response.json()) as {
        configured?: boolean;
        message?: string;
        reply?: string;
        contextUpdates?: Array<{ text: string; source: ContextUpdate['source'] }>;
      };

      const replyText = result.configured === false ? (result.message ?? 'OPENAI_API_KEY is not configured.') : (result.reply ?? '');
      const answerStatus: TimedTranscript['interviewerQuestionStatus'] = result.configured === false ? 'failed' : 'answered';
      const replyId = makeId('interviewer-ai');
      const updates = (result.contextUpdates ?? []).map((update) => ({
        id: makeId('context'),
        atMs: currentElapsedMs(),
        sourceMessageId: replyId,
        text: update.text,
        source: update.source
      }));
      if (updates.length) {
        problemContext = applyContextUpdates(problemContext, updates);
      }
      interviewerMessages = [
        ...interviewerMessages,
        {
          id: replyId,
          atMs: currentElapsedMs(),
          role: 'interviewer',
          persona: interviewerPersona,
          text: replyText || 'No interviewer response was returned.',
          contextUpdateIds: updates.map((update) => update.id)
        }
      ];
      dismissedAiBubbleMessageId = null;
      addPillFeed('ai', `AI answered: ${replyText || 'No interviewer response was returned.'}`);
      logAction('interviewer_answered', {
        persona: interviewerPersona,
        contextUpdates: updates.map((update) => update.text)
      });
      updateTranscriptQuestionStatus(sourceTranscriptId, answerStatus);
      persistDraft();
    } catch (error) {
      updateTranscriptQuestionStatus(sourceTranscriptId, 'failed');
      addPillFeed('ai', 'AI interviewer failed');
      showError(error instanceof Error ? error.message : 'Interviewer request failed');
    } finally {
      isInterviewerThinking = false;
      const next = queuedInterviewerQuestions[0];
      if (next) {
        queuedInterviewerQuestions = queuedInterviewerQuestions.slice(1);
        void askInterviewer(next.text, next.transcriptId);
      }
    }
  }

  async function gradeInterview() {
    isGrading = true;
    if (sessionMode === 'test') {
      await assessTestSession();
      isGrading = false;
      return;
    }

    status = 'Reviewing interview';
    try {
      const messages = (await Promise.all([requestTechnicalGrade(), requestSpeechReview()])).filter(
        (message): message is string => Boolean(message)
      );
      if (messages.length) showError(`Review incomplete: ${messages.join(' ')}`);
      saveSession(grade || speechReview ? 'Review complete' : 'Interview saved');
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Grading failed');
    } finally {
      isGrading = false;
    }
  }

  async function requestTechnicalGrade(): Promise<string | null> {
    try {
      const response = await fetch(apiPath('/api/grade'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSessionPackage())
      });

      if (!response.ok) {
        const message = await readErrorMessage(response);
        return `Technical grading unavailable: ${message}`;
      }

      const result = (await response.json()) as GradeResult & { configured?: boolean; message?: string };
      if (result.configured === false) {
        return `Technical grading unavailable: ${result.message}`;
      }

      grade = result;
      return null;
    } catch (error) {
      return error instanceof Error ? `Technical grading failed: ${error.message}` : 'Technical grading failed.';
    }
  }

  async function requestSpeechReview(): Promise<string | null> {
    try {
      const response = await fetch(apiPath('/api/speech-review'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSessionPackage())
      });

      if (!response.ok) {
        const message = await readErrorMessage(response);
        return `Speech coaching unavailable: ${message}`;
      }

      const result = (await response.json()) as SpeechReview & { configured?: boolean; message?: string };
      if (result.configured === false) {
        return `Speech coaching unavailable: ${result.message}`;
      }

      speechReview = result;
      return null;
    } catch (error) {
      return error instanceof Error ? `Speech coaching failed: ${error.message}` : 'Speech coaching failed.';
    }
  }

  async function assessTestSession() {
    appError = null;
    status = 'Reviewing test session';
    try {
      const response = await fetch(apiPath('/api/test-assessment'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSessionPackage())
      });

      if (!response.ok) {
        const message = await readErrorMessage(response);
        showError(`Test review unavailable: ${message}`);
        saveSession('Test session saved');
        return;
      }

      const result = (await response.json()) as TestAssessment & { configured?: boolean; message?: string };
      testAssessment = result;
      saveSession(result.configured === false ? `Test reviewed locally: ${result.message}` : 'Test review complete');
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Test review failed');
      saveSession('Test session saved');
    }
  }

  function takeSnapshot(reason: string) {
    snapshots = [
      ...snapshots,
      {
        id: makeId('snapshot'),
        atMs: currentElapsedMs(),
        nodes: structuredClone(nodes),
        edges: structuredClone(edges)
      }
    ];
    logAction('diagram_snapshot', { reason });
  }

  function logAction(type: string, detail: Record<string, unknown>) {
    actions = [
      ...actions,
      {
        id: makeId('action'),
        atMs: currentElapsedMs(),
        type,
        detail
      }
    ].slice(-500);
  }

  function recordPointer(event: PointerEvent) {
    if (!startedAt || endedAt) return;
    const at = Date.now();
    if (at - lastMouseAt < 2_500) return;
    lastMouseAt = at;
    const target = event.target instanceof HTMLElement ? event.target.closest('[data-track]')?.getAttribute('data-track') : '';
    mouseSamples = [
      ...mouseSamples,
      {
        atMs: currentElapsedMs(),
        x: Math.round(event.clientX),
        y: Math.round(event.clientY),
        target: target ?? ''
      }
    ].slice(-700);
  }

  function saveSession(nextStatus = 'Saved locally') {
    localStorage.setItem('system-design-session', JSON.stringify({ ...buildSessionPackage(), grade, speechReview, testAssessment }));
    status = nextStatus;
  }

  function exportSession() {
    const blob = new Blob([JSON.stringify({ ...buildSessionPackage(), grade, speechReview, testAssessment }, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `system-design-session-${new Date().toISOString()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    logAction('session_exported', {});
  }

  function downloadRecording() {
    const samples = mergePcmBuffers(fullRecordingBuffers);
    if (!samples.length) {
      transcriptionStatus = 'No recorded audio is available yet.';
      return;
    }
    const blob = encodeWavBlob(samples, audioSampleRate);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `interview-audio-${new Date().toISOString()}.wav`;
    anchor.click();
    URL.revokeObjectURL(url);
    logAction('audio_recording_exported', {
      sampleRate: audioSampleRate,
      durationMs: Math.round((samples.length / audioSampleRate) * 1000),
      bytes: blob.size
    });
  }

  function buildCorrelationTimeline(): CorrelationTimelineEntry[] {
    const entries: CorrelationTimelineEntry[] = [];
    const timedTranscripts = transcripts.map((transcript) => ensureTranscriptWordTimings(transcript));

    for (const transcript of timedTranscripts) {
      const text = transcript.text.toLowerCase();
      const relatedNodes = nodes.filter((node) => node.label && text.includes(node.label.toLowerCase()));
      entries.push({
        atMs: transcript.startMs,
        kind: 'speech',
        summary: transcript.text,
        relatedNodeIds: relatedNodes.map((node) => node.id)
      });
    }

    for (const action of actions) {
      if (!action.type.startsWith('node_') && !action.type.startsWith('edge_')) continue;
      entries.push({
        atMs: action.atMs,
        kind: 'diagram',
        summary: `${action.type}: ${JSON.stringify(action.detail)}`,
        relatedNodeIds: typeof action.detail.id === 'string' && action.type.startsWith('node_') ? [action.detail.id] : undefined,
        relatedEdgeIds: typeof action.detail.id === 'string' && action.type.startsWith('edge_') ? [action.detail.id] : undefined
      });
    }

    entries.push(...buildWordActionCorrelations(timedTranscripts));

    return entries.sort((left, right) => left.atMs - right.atMs).slice(-300);
  }

  function buildWordActionCorrelations(timedTranscripts: TimedTranscript[]): CorrelationTimelineEntry[] {
    const relevantActions = actions
      .filter((action) =>
        [
          'node_selected',
          'node_drag_sample',
          'node_updated',
          'node_created',
          'edge_selected',
          'edge_created',
          'edge_updated',
          'edge_style_updated',
          'edge_direction_flipped'
        ].includes(action.type)
      )
      .sort((left, right) => left.atMs - right.atMs);
    if (!relevantActions.length) return [];

    const correlations: CorrelationTimelineEntry[] = [];
    let group: {
      atMs: number;
      endMs: number;
      words: string[];
      subjectKey: string;
      actionSummary: string;
      relatedNodeIds?: string[];
      relatedEdgeIds?: string[];
    } | null = null;

    for (const transcript of timedTranscripts) {
      for (const word of transcript.words ?? []) {
        const midpoint = word.startMs + (word.endMs - word.startMs) / 2;
        const action = findInteractionActionForWord(midpoint, relevantActions);
        const subject = action ? actionSubject(action) : null;
        if (!subject) {
          if (group) correlations.push(flushWordActionGroup(group));
          group = null;
          continue;
        }

        if (group && group.subjectKey === subject.key && word.startMs - group.endMs <= 700) {
          group.words.push(word.word);
          group.endMs = word.endMs;
          continue;
        }

        if (group) correlations.push(flushWordActionGroup(group));
        group = {
          atMs: word.startMs,
          endMs: word.endMs,
          words: [word.word],
          subjectKey: subject.key,
          actionSummary: subject.summary,
          relatedNodeIds: subject.relatedNodeIds,
          relatedEdgeIds: subject.relatedEdgeIds
        };
      }
    }

    if (group) correlations.push(flushWordActionGroup(group));
    return correlations;
  }

  function findInteractionActionForWord(wordAtMs: number, relevantActions: InterviewAction[]) {
    let best: { action: InterviewAction; score: number } | null = null;
    for (const action of relevantActions) {
      const ageMs = wordAtMs - action.atMs;
      const windowBeforeMs = action.type === 'node_drag_sample' ? 1_200 : 500;
      const windowAfterMs = action.type === 'node_selected' || action.type === 'edge_selected' ? 3_500 : 1_500;
      if (ageMs < -windowBeforeMs || ageMs > windowAfterMs) continue;
      const score = Math.abs(ageMs) - (action.type === 'node_drag_sample' ? 500 : 0);
      if (!best || score < best.score) best = { action, score };
    }
    return best?.action ?? null;
  }

  function actionSubject(action: InterviewAction): ActionSubject | null {
    const id = typeof action.detail.id === 'string' ? action.detail.id : '';
    if (!id) return null;

    if (action.type.startsWith('node_')) {
      const label = readDetailString(action.detail, 'label') || id;
      const position = readDetailPosition(action.detail);
      const verb =
        action.type === 'node_selected'
          ? 'selecting'
          : action.type === 'node_drag_sample'
            ? 'moving'
            : action.type === 'node_created'
              ? 'creating'
              : 'updating';
      return {
        key: `node:${id}`,
        summary: `${verb} ${label}${position ? ` near (${position.x}, ${position.y})` : ''}`,
        relatedNodeIds: [id]
      };
    }

    if (action.type.startsWith('edge_')) {
      return {
        key: `edge:${id}`,
        summary: `${action.type.replaceAll('_', ' ')} ${readDetailString(action.detail, 'direction') || id}`,
        relatedEdgeIds: [id]
      };
    }

    return null;
  }

  function flushWordActionGroup(group: {
    atMs: number;
    words: string[];
    actionSummary: string;
    relatedNodeIds?: string[];
    relatedEdgeIds?: string[];
  }): CorrelationTimelineEntry {
    const phrase = group.words.join(' ').slice(0, 120);
    return {
      atMs: group.atMs,
      kind: 'correlation',
      summary: `Words "${phrase}" aligned with ${group.actionSummary}.`,
      relatedNodeIds: group.relatedNodeIds,
      relatedEdgeIds: group.relatedEdgeIds
    };
  }

  function readDetailString(detail: Record<string, unknown>, key: string) {
    const value = detail[key];
    return typeof value === 'string' ? value : '';
  }

  function readDetailPosition(detail: Record<string, unknown>) {
    const value = detail.position;
    if (!value || typeof value !== 'object') return null;
    const position = value as { x?: unknown; y?: unknown };
    if (typeof position.x !== 'number' || typeof position.y !== 'number') return null;
    return { x: position.x, y: position.y };
  }

  function buildSessionPackage(): InterviewPackage {
    return {
      mode: sessionMode,
      prompt: activePrompt,
      questionId: selectedQuestionId,
      problemContext,
      interviewerPersona,
      interviewerConversation: interviewerMessages,
      durationMinutes,
      startedAt: startedAt?.toISOString() ?? null,
      endedAt: endedAt?.toISOString() ?? null,
      finalNodes: nodes,
      finalEdges: edges,
      diagramSummary: buildDiagramSummary(),
      transcripts,
      actions,
      snapshots,
      mouseSamples,
      correlationTimeline: buildCorrelationTimeline()
    };
  }

  function formatClock(ms: number) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60)
      .toString()
      .padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  function currentElapsedMs() {
    if (!startedAt) return 0;
    const end = endedAt?.getTime() ?? Date.now();
    return Math.max(0, end - startedAt.getTime());
  }

  async function readErrorMessage(response: Response) {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as { message?: string; error?: string };
      return parsed.message ?? parsed.error ?? text;
    } catch {
      return text;
    }
  }

  function formatScore(value: number | null | undefined) {
    return typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value)) : '--';
  }

  function formatMetric(value: number | null | undefined, suffix = '') {
    return typeof value === 'number' && Number.isFinite(value) ? `${value}${suffix}` : '--';
  }

  function formatDuration(ms: number | null | undefined) {
    if (typeof ms !== 'number' || !Number.isFinite(ms)) return '--';
    return `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)}s`;
  }

  function formatPhraseExamples(items: Array<{ phrase: string; count: number }>) {
    if (!items.length) return 'None detected';
    return items
      .slice(0, 4)
      .map((item) => `${item.phrase} (${item.count})`)
      .join(', ');
  }

  function speechMetricItems(review: SpeechReview) {
    const metrics = review.metrics;
    return [
      {
        label: 'Words',
        value: formatMetric(metrics.totalWords)
      },
      {
        label: 'Pace',
        value: formatMetric(metrics.wordsPerMinute, ' wpm')
      },
      {
        label: 'Fillers',
        value: formatMetric(metrics.fillerCount),
        detail: `${formatMetric(metrics.fillerRatePerMinute, '/min')} · ${formatPhraseExamples(metrics.fillerExamples)}`
      },
      {
        label: 'Hedges',
        value: formatMetric(metrics.hedgeCount),
        detail: formatPhraseExamples(metrics.hedgeExamples)
      },
      {
        label: 'Long pauses',
        value: formatMetric(metrics.longPauseCount),
        detail: `Longest ${formatDuration(metrics.longestPauseMs)}`
      },
      {
        label: 'Utterance size',
        value: formatMetric(metrics.averageUtteranceWords, ' avg words'),
        detail: `Longest ${metrics.longestUtteranceWords} words`
      }
    ];
  }

  function promptTitle() {
    if (sessionMode === 'test') return 'Mic & whiteboard check';
    return selectedQuestion ? `Level ${selectedQuestion.level}: ${selectedQuestion.title}` : 'Interview prompt';
  }

  function promptMetaItems() {
    if (sessionMode === 'test') return ['Setup test', `${durationMinutes} min`, 'Audio + diagram'];
    if (!selectedQuestion) return [`${durationMinutes} min`];
    return [
      `${selectedQuestion.durationMinutes} min`,
      selectedQuestion.difficulty,
      selectedQuestion.category.replace('-', ' ')
    ];
  }

  function promptRequirements() {
    if (sessionMode === 'test') {
      return [
        'Confirm the whiteboard tools are working.',
        'Say a few sentences so the transcript pipeline can be checked.',
        'Draw or edit at least one component before ending the test.'
      ];
    }
    return selectedQuestion?.requirements?.length ? selectedQuestion.requirements : [activePrompt];
  }

  function promptRubricItems() {
    if (sessionMode === 'test') {
      return [
        { name: 'Audio capture', expectations: ['Voice input can be detected and reviewed.'] },
        { name: 'Whiteboard actions', expectations: ['Diagram interactions are recorded for review.'] }
      ];
    }
    return (
      selectedQuestion?.scoringRubric.slice(0, 4).map((item) => ({
        name: item.name,
        expectations: item.expectations
      })) ?? []
    );
  }

  function sessionStartKey() {
    if (sessionMode === 'test') return 'test';
    return selectedQuestionId ? `level-${selectedQuestionId}` : 'session';
  }

  function promptPrimaryLabel() {
    if (startedAt) return 'Back to interview';
    if (isStartingSession) return 'Starting...';
    if (sessionMode === 'test') return 'Start setup test';
    return selectedQuestion ? `Start Level ${selectedQuestion.level}` : 'Start interview';
  }

  async function handlePromptPrimaryAction() {
    if (startedAt) {
      showPromptModal = false;
      return;
    }
    await startInterview(sessionStartKey());
  }

  async function closePromptModal() {
    if (startedAt) {
      showPromptModal = false;
      return;
    }
    await returnToLevels();
  }

  function readinessItems() {
    return [
      {
        label: 'OpenAI',
        value: openaiConfigured ? 'Ready' : 'Missing',
        status: openaiConfigured ? 'ready' : 'missing'
      },
      {
        label: 'Deepgram',
        value: deepgramConfigured ? 'Ready' : 'Missing',
        status: deepgramConfigured ? 'ready' : 'missing'
      },
      {
        label: 'Microphone',
        value: preparedMediaStream ? 'Ready' : deepgramConfigured ? 'Ask on start' : 'Voice off',
        status: preparedMediaStream ? 'ready' : deepgramConfigured ? 'pending' : 'missing'
      }
    ];
  }

  function levelFocusItems(question: InterviewQuestion) {
    return question.scoringRubric.slice(0, 3).map((item) => item.name);
  }

  function levelStartLabel(question: InterviewQuestion) {
    if (startingSessionKey === `level-${question.id}`) return 'Starting...';
    return `Start Level ${question.level}`;
  }

  function latestTranscriptText() {
    const latest = transcripts[transcripts.length - 1];
    return latest?.text ?? 'No transcript yet.';
  }

  function addAudioDebugEntry(startMs: number, endMs: number, reason: string, size: number, status: string) {
    const id = makeId('audio');
    audioDebugEntries = [
      {
        id,
        atMs: currentElapsedMs(),
        range: `${formatClock(startMs)}-${formatClock(endMs)}`,
        reason,
        size,
        status
      },
      ...audioDebugEntries
    ].slice(0, 8);
    return id;
  }

  function updateAudioDebugEntry(id: string | undefined, status: string) {
    if (!id) return;
    audioDebugEntries = audioDebugEntries.map((entry) => (entry.id === id ? { ...entry, status } : entry));
  }

  function appendRecordingBuffer(buffer: Float32Array) {
    fullRecordingBuffers.push(buffer);
    retainedRecordingSamples += buffer.length;
    const maxSamples = audioSampleRate * AUDIO_MAX_RETAINED_SECONDS;
    while (retainedRecordingSamples > maxSamples && fullRecordingBuffers.length > 1) {
      const removed = fullRecordingBuffers.shift();
      retainedRecordingSamples -= removed?.length ?? 0;
    }
  }

  function handleWorkspaceShortcut(event: KeyboardEvent) {
    if (
      event.key === '/' &&
      screen === 'interview' &&
      !(event.target instanceof HTMLElement && event.target.closest('input, textarea'))
    ) {
      event.preventDefault();
      showComponentCatalog = true;
    }
  }

</script>

<svelte:window onkeydown={handleWorkspaceShortcut} />

<svelte:head>
  <title>System Design Interview Trainer</title>
</svelte:head>

{#if screen === 'menu'}
  <main class="home-screen">
    <header class="home-header">
      <div>
        <span class="eyebrow">System design practice</span>
        <h1>Choose your interview</h1>
      </div>
      <div class="home-actions">
        <button onclick={() => (screen = 'settings')}>
          <Settings size={18} />
          Setup
        </button>
      </div>
    </header>

    <section class="readiness-strip" aria-label="Setup readiness">
      {#each readinessItems() as item}
        <div class={`readiness-item ${item.status}`}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      {/each}
      <label class="persona-menu-control">
        <span>Interviewer</span>
        <select bind:value={interviewerPersona} aria-label="Interviewer persona">
          {#each interviewerPersonas as persona}
            <option value={persona.value}>{persona.label}</option>
          {/each}
        </select>
      </label>
      <button class="primary" onclick={() => (screen = 'settings')}>
        <KeyRound size={17} />
        Set up services
      </button>
    </section>

    <section class="level-board" aria-label="Interview levels">
      <article class="level-card setup-level">
        <div class="level-card-top">
          <span>Setup Test</span>
          <strong>5 min</strong>
        </div>
        <h2>Mic & whiteboard check</h2>
        <p>Run a short session before a real level.</p>
        <ul class="level-tags">
          <li>Audio</li>
          <li>Diagram</li>
          <li>Review</li>
        </ul>
        <button class="primary" onclick={() => void openInterview('test')} disabled={isStartingSession}>
          <Mic size={17} />
          {startingSessionKey === 'test' ? 'Starting...' : 'Run setup test'}
        </button>
      </article>

      {#each questions as question}
        <article class="level-card">
          <div class="level-card-top">
            <span>Level {question.level}</span>
            <strong>{question.durationMinutes} min</strong>
          </div>
          <h2>{question.title}</h2>
          <p>{question.prompt}</p>
          <div class="level-meta">
            <span>{question.difficulty}</span>
            <span>{question.category.replace('-', ' ')}</span>
          </div>
          <ul class="level-tags">
            {#each levelFocusItems(question) as item}
              <li>{item}</li>
            {/each}
          </ul>
          <button class="primary" onclick={() => void openQuestion(question)} disabled={isStartingSession}>
            <Play size={17} />
            {levelStartLabel(question)}
          </button>
        </article>
      {:else}
        <section class="empty-levels">
          <h2>No levels found</h2>
          <p>Question files are loaded from `content/questions`.</p>
        </section>
      {/each}
    </section>

    <details class="developer-tools">
      <summary>Developer tools</summary>
      <div class="developer-tool-actions">
        <button onclick={() => (window.location.href = '/style-guide')}>
          <Type size={17} />
          Style guide
        </button>
        <button onclick={() => (window.location.href = '/chart-test')}>
          <Square size={17} />
          Charting test
        </button>
      </div>
    </details>
  </main>
{:else if screen === 'settings'}
  <main class="settings-screen">
    <section class="settings-panel">
      <button class="ghost" onclick={() => (screen = 'menu')}>
        <ArrowLeft size={18} />
        Back
      </button>
      <h1>Settings</h1>
      <p class="muted">Keys are written to the local `.env` file and are ignored by git.</p>

      <label>
        Deepgram API key
        <input
          bind:value={deepgramApiKey}
          type="password"
          autocomplete="off"
          placeholder={deepgramConfigured ? 'Saved' : 'Not saved'}
        />
      </label>
      <label>
        OpenAI API key
        <input bind:value={openaiApiKey} type="password" autocomplete="off" placeholder={openaiConfigured ? 'Saved' : 'Not saved'} />
      </label>
      <label>
        OpenAI model
        <input bind:value={openaiModel} autocomplete="off" />
      </label>

      <button class="primary" onclick={saveSettings}>
        <Save size={18} />
        Save settings
      </button>
      {#if settingsStatus}
        <p class="settings-status">{settingsStatus}</p>
      {/if}
      <div class="settings-readiness">
        {#each readinessItems() as item}
          <span class={item.status}>{item.label}: {item.value}</span>
        {/each}
      </div>
    </section>
  </main>
{:else}
  <main class="interview-shell" onpointermove={recordPointer}>
    {#if appError}
      <aside class="error-banner" role="alert">
        <div>
          <strong>Error</strong>
          <p>{appError}</p>
        </div>
        <button class="ghost" onclick={() => (appError = null)}>Dismiss</button>
      </aside>
    {/if}

    <header class="interview-topbar">
      <div class="prompt-block">
        <span>{isRecording ? 'Voice capture on' : status}</span>
        <h1>{sessionMode === 'test' ? 'Test mode' : activePrompt}</h1>
      </div>
      <div class="interview-actions">
        <strong>{formatClock(remainingMs)}</strong>
        <button onclick={() => (showPromptModal = true)}>
          <Type size={17} />
          View prompt
        </button>
        <button onclick={finishInterview} disabled={!startedAt || Boolean(endedAt) || isGrading}>
          <Save size={17} />
          {sessionMode === 'test' ? 'End test' : 'Finish'}
        </button>
        <button title="Save locally" onclick={() => saveSession()}>
          <Save size={18} />
        </button>
        <button title="Open transcript" onclick={() => (showTranscriptDrawer = true)}>
          <Mic size={18} />
        </button>
        <button title="Export session JSON" onclick={exportSession}>
          <Download size={18} />
        </button>
      </div>
    </header>

    <aside class="tool-strip" data-track="tools">
      <div class="tool-section">
        <h2>Drawing</h2>
        {#each drawingTools as item}
          <button class="tool-button" onclick={() => addNode(item.kind)}>
            {#if item.kind === 'text'}
              <Type size={16} />
            {:else}
              <Square size={16} />
            {/if}
            {item.label}
          </button>
        {/each}
        <button class="tool-button" onclick={() => (showComponentCatalog = !showComponentCatalog)}>
          <Square size={16} />
          More
        </button>
        {#if showComponentCatalog}
          <div class="component-catalog">
            <input
              aria-label="Search architecture components"
              placeholder="Search components…"
              bind:value={componentSearch}
              use:focusOnMount
            />
            <div class="component-catalog-list">
              {#each filteredComponents as item (item.kind)}
                <button onclick={() => addNode(item.kind)}>
                  <span>{item.label}</span>
                  <small>{item.category}</small>
                </button>
              {/each}
            </div>
          </div>
        {/if}
        <button class="tool-button" onclick={() => diagramBoard?.deleteSelection()} disabled={!selectedNodeId && !selectedEdgeId}>
          Delete selected
        </button>
      </div>
    </aside>

    <div class="diagram-area" data-track="diagram">
      <DiagramBoard
        bind:this={diagramBoard}
        bind:nodes
        bind:edges
        bind:selectedNodeId
        bind:selectedNodeIds
        bind:selectedEdgeId
        ariaLabel="Interview diagram canvas"
        markerPrefix="interview-chart"
        onDiagramEvent={handleDiagramEvent}
      />
    </div>

    <div class="interviewer-float" data-track="interviewer">
      {#if showInterviewerPanel}
        <section class="interviewer-popover">
          <header>
            <div>
              <span>Interviewer</span>
              <h2>{currentInterviewerPillLabel}</h2>
            </div>
            <button class="ghost icon-button" title="Close interviewer" onclick={() => (showInterviewerPanel = false)}>
              <X size={17} />
            </button>
          </header>
          {#if problemContext.clarifications.length}
            <div class="problem-context-list">
              <h3>Session context</h3>
              {#each problemContext.clarifications as update}
                <p><b>{update.source === 'ai-assumption' ? 'Assumption' : 'Clarification'}</b> {update.text}</p>
              {/each}
            </div>
          {/if}
          <div class="mini-list interviewer-list">
            {#each interviewerMessages as message}
              <p class:interviewer-reply={message.role === 'interviewer'}>
                <b>{message.role === 'user' ? 'You' : 'AI'}</b> {message.text}
              </p>
            {:else}
              <p>No interviewer conversation yet.</p>
            {/each}
          </div>
          <div class="interviewer-actions">
            <button class="ghost" onclick={() => (showTranscriptDrawer = true)}>
              <Mic size={16} />
              Transcript
            </button>
          </div>
        </section>
      {/if}

      {#if !showInterviewerPanel}
        {#if latestAiBubble}
          <section class="ai-answer-bubble" role="status" aria-live="polite">
            <button class="ai-answer-content" onclick={() => (showInterviewerPanel = true)}>
              <span>AI</span>
              <p>{latestAiBubble.text}</p>
            </button>
            <button
              class="ghost icon-button"
              title="Dismiss AI answer"
              onclick={() => (dismissedAiBubbleMessageId = latestAiBubble?.id ?? null)}
            >
              <X size={15} />
            </button>
          </section>
        {/if}
      {/if}

      <button
        class="interviewer-pill"
        aria-label="Open interviewer"
        title="Open interviewer"
        onclick={() => (showInterviewerPanel = !showInterviewerPanel)}
      >
        <span class="pill-feed" aria-live="polite">
          {#key pillFeedAnimationKey}
            <span class="pill-feed-track">
              {#each displayedPillFeedItems as item (item.id)}
                <span class={`pill-feed-row ${item.kind}`}>
                  {item.text}
                </span>
              {/each}
            </span>
          {/key}
        </span>
        {#if isRecording}
          <span class="recording-wave pill-wave" aria-label="Microphone input level">
            {#each micBars as level}
              <span style={`--level: ${level}`}></span>
            {/each}
          </span>
        {/if}
        {#if queuedInterviewerQuestions.length}
          <strong>{queuedInterviewerQuestions.length}</strong>
        {/if}
      </button>
    </div>

    {#if showTranscriptDrawer}
      <div class="drawer-backdrop">
        <aside class="transcript-drawer" data-track="transcript">
          <header>
            <div>
              <span>Voice capture</span>
              <h2>Transcript</h2>
            </div>
            <button class="ghost icon-button" title="Close transcript" onclick={() => (showTranscriptDrawer = false)}>
              <X size={18} />
            </button>
          </header>
          <p class="transcript-status">{transcriptionStatus}</p>
          <section class="latest-transcript">
            <span>Latest</span>
            <p>{latestTranscriptText()}</p>
          </section>
          <div class="mini-list transcript-list" bind:this={transcriptList}>
            {#each transcripts as item (item.id)}
              <p class:interviewer-question={item.isInterviewerQuestion}>
                <b>{formatClock(item.startMs)}</b> {item.text}
                {#if item.isInterviewerQuestion}
                  <span class={`question-status ${item.interviewerQuestionStatus ?? 'pending'}`}>
                    {item.interviewerQuestionStatus === 'answered'
                      ? 'AI answered'
                      : item.interviewerQuestionStatus === 'failed'
                        ? 'AI failed'
                        : item.interviewerQuestionStatus === 'waiting'
                          ? 'Waiting'
                          : 'Asked AI'}
                  </span>
                {/if}
              </p>
            {:else}
              <p>No transcript yet.</p>
            {/each}
          </div>
          <div class="debug-tools">
            <button class="ghost debug-toggle" onclick={() => (showAudioDebug = !showAudioDebug)}>
              {showAudioDebug ? 'Hide debug' : 'Debug'}
            </button>
            {#if showAudioDebug}
              <div class="debug-panel">
                <textarea bind:value={manualTranscript} rows="4" placeholder="Debug transcript, no microphone needed"></textarea>
                <button onclick={addManualTranscript}>Add fake transcript</button>
                <button onclick={downloadRecording} disabled={!fullRecordingBuffers.length}>
                  <Download size={16} />
                  Download audio
                </button>
                {#if audioDebugEntries.length}
                  <div class="audio-debug">
                    <h3>Audio chunks</h3>
                    {#each audioDebugEntries as entry}
                      <p>
                        <b>{entry.range}</b>
                        <span>{entry.reason} · {Math.round(entry.size / 1024)} KB · {entry.status}</span>
                      </p>
                    {/each}
                  </div>
                {/if}
              </div>
            {/if}
          </div>
        </aside>
      </div>
    {/if}

    {#if showPromptModal}
      <div class="prompt-modal-backdrop">
        <section class="prompt-modal" aria-label="Interview prompt">
          <header>
            <div>
              <span>{startedAt ? 'Current prompt' : 'Before you start'}</span>
              <h2>{promptTitle()}</h2>
            </div>
            <button class="ghost icon-button" title={startedAt ? 'Close prompt' : 'Back to levels'} onclick={() => void closePromptModal()}>
              <X size={18} />
            </button>
          </header>

          <div class="prompt-meta-row">
            {#each promptMetaItems() as item}
              <span>{item}</span>
            {/each}
          </div>

          <section class="prompt-brief">
            <h3>Prompt</h3>
            <p>{sessionMode === 'test' ? 'Run a short calibration session before a real interview.' : activePrompt}</p>
          </section>

          <section class="prompt-checklist">
            <h3>What to cover</h3>
            <ul>
              {#each promptRequirements() as item}
                <li>{item}</li>
              {/each}
            </ul>
          </section>

          {#if promptRubricItems().length}
            <section class="prompt-rubric">
              <h3>Review focus</h3>
              <div>
                {#each promptRubricItems() as item}
                  <article>
                    <strong>{item.name}</strong>
                    <p>{item.expectations.join(' / ')}</p>
                  </article>
                {/each}
              </div>
            </section>
          {/if}

          <footer>
            {#if !startedAt}
              <button onclick={() => void closePromptModal()}>
                <ArrowLeft size={17} />
                Back to levels
              </button>
            {/if}
            <button class="primary" onclick={() => void handlePromptPrimaryAction()} disabled={isStartingSession}>
              <Play size={17} />
              {promptPrimaryLabel()}
            </button>
          </footer>
        </section>
      </div>
    {/if}

    {#if isGrading || testAssessment || grade || speechReview}
      <div class="review-backdrop">
        <section class="review-modal">
          {#if isGrading}
            <div class="review-loading">
              <div class="ascii-loader" aria-hidden="true">
                <pre class="ascii-frame ascii-frame-a">{`+------------------------------+
| review packet  [#.....]      |
| diagram  -> speech -> rubric |
+------------------------------+`}</pre>
                <pre class="ascii-frame ascii-frame-b">{`+------------------------------+
| review packet  [###...]      |
| diagram --> speech -> rubric |
+------------------------------+`}</pre>
                <pre class="ascii-frame ascii-frame-c">{`+------------------------------+
| review packet  [#####.]      |
| diagram -> speech --> rubric |
+------------------------------+`}</pre>
                <pre class="ascii-frame ascii-frame-d">{`+------------------------------+
| review packet  [######]      |
| diagram -> speech -> rubric  |
+------------------------------+`}</pre>
                <div class="ascii-meters">
                  <span>diagram scan</span>
                  <span>speech pass</span>
                  <span>rubric check</span>
                </div>
              </div>
              <h2>Reviewing the {sessionMode === 'test' ? 'test' : 'interview'}</h2>
              <p>
                {sessionMode === 'test'
                  ? 'Checking the whiteboard, transcript, actions, and timing.'
                  : 'Checking the system design answer and communication feedback.'}
              </p>
            </div>
          {:else if testAssessment}
            <header class="review-title">
              <span>Test review</span>
              <h2>What happened</h2>
            </header>
            <p class="review-summary">{testAssessment.summary}</p>
            <div class="review-grid">
              <section>
                <h3>What was drawn</h3>
                <ul>
                  {#each testAssessment.diagramUnderstanding as item}
                    <li>{item}</li>
                  {/each}
                </ul>
              </section>
              <section>
                <h3>What was said</h3>
                <ul>
                  {#each testAssessment.transcriptUnderstanding as item}
                    <li>{item}</li>
                  {/each}
                </ul>
              </section>
              <section>
                <h3>Correlations</h3>
                <ul>
                  {#each testAssessment.correlations as item}
                    <li>{item}</li>
                  {/each}
                </ul>
              </section>
              <section>
                <h3>Timeline</h3>
                <ul>
                  {#each testAssessment.timeline.slice(0, 8) as item}
                    <li>{item}</li>
                  {/each}
                </ul>
              </section>
            </div>
            {#if sessionMode === 'test'}
              <footer class="review-footer">
                <button onclick={() => void returnToLevels()}>
                  <ArrowLeft size={17} />
                  Back to levels
                </button>
                <button class="primary" onclick={() => void restartTest()}>
                  <Play size={17} />
                  Restart test
                </button>
              </footer>
            {/if}
          {:else}
            <header class="review-title">
              <span>Interview review</span>
              <h2>System design feedback</h2>
            </header>

            <div class="review-score-row">
              {#if grade}
                <article class="score-card">
                  <span>Technical</span>
                  <strong>{formatScore(grade.overallScore)}</strong>
                  <p>Overall interview score</p>
                </article>
              {/if}
              {#if speechReview}
                <article class="score-card">
                  <span>Communication</span>
                  <strong>{formatScore(speechReview.communicationScore)}</strong>
                  <p>{speechReview.communicationScore === null ? 'No transcript captured' : 'Speech coach score'}</p>
                </article>
              {/if}
            </div>

            {#if grade}
              <p class="review-summary">{grade.verdict}</p>
              <div class="review-grid">
                <section>
                  <h3>Technical strengths</h3>
                  <ul>
                    {#each grade.strengths as item}
                      <li>{item}</li>
                    {:else}
                      <li>No strengths were returned.</li>
                    {/each}
                  </ul>
                </section>
                <section>
                  <h3>Technical gaps</h3>
                  <ul>
                    {#each grade.gaps as item}
                      <li>{item}</li>
                    {:else}
                      <li>No gaps were returned.</li>
                    {/each}
                  </ul>
                </section>
                <section>
                  <h3>Suggested drills</h3>
                  <ul>
                    {#each grade.suggestedDrills as item}
                      <li>{item}</li>
                    {:else}
                      <li>No drills were returned.</li>
                    {/each}
                  </ul>
                </section>
                <section>
                  <h3>Interviewer notes</h3>
                  <p>{grade.interviewerNotes}</p>
                </section>
              </div>
            {/if}

            {#if speechReview}
              <section class="speech-review-section">
                <header class="section-heading">
                  <span>Speech coach</span>
                  <h3>Communication review</h3>
                </header>
                <p class="review-summary">{speechReview.summary}</p>
                <div class="metric-grid">
                  {#each speechMetricItems(speechReview) as metric}
                    <article class="metric-chip">
                      <span>{metric.label}</span>
                      <strong>{metric.value}</strong>
                      {#if metric.detail}
                        <p>{metric.detail}</p>
                      {/if}
                    </article>
                  {/each}
                </div>
                <div class="review-grid">
                  <section>
                    <h3>Communication strengths</h3>
                    <ul>
                      {#each speechReview.strengths as item}
                        <li>{item}</li>
                      {:else}
                        <li>No communication strengths were returned.</li>
                      {/each}
                    </ul>
                  </section>
                  <section>
                    <h3>Coaching issues</h3>
                    <div class="issue-list">
                      {#each speechReview.issues as issue}
                        <article class="issue-card">
                          <div>
                            <span class={`severity ${issue.severity}`}>{issue.severity}</span>
                            <strong>{issue.title}</strong>
                          </div>
                          <p>{issue.evidence}</p>
                          <p>{issue.recommendation}</p>
                        </article>
                      {:else}
                        <p>No communication issues were returned.</p>
                      {/each}
                    </div>
                  </section>
                  <section>
                    <h3>Speech drills</h3>
                    <ul>
                      {#each speechReview.suggestedDrills as item}
                        <li>{item}</li>
                      {:else}
                        <li>No speech drills were returned.</li>
                      {/each}
                    </ul>
                  </section>
                  <section>
                    <h3>Timing source</h3>
                    <p>
                      {speechReview.metrics.hasWordTimings
                        ? 'Metrics used transcript word timings when available.'
                        : 'Metrics used transcript utterance timings.'}
                    </p>
                  </section>
                </div>
              </section>
            {/if}
            <footer class="review-footer">
              <button onclick={() => void returnToLevels()}>
                <ArrowLeft size={17} />
                Back to levels
              </button>
              <button onclick={exportSession}>
                <Download size={17} />
                Export session
              </button>
              <button class="primary" onclick={() => void retryCurrentSession()}>
                <Play size={17} />
                {sessionMode === 'test' ? 'Restart test' : 'Retry level'}
              </button>
            </footer>
          {/if}
        </section>
      </div>
    {/if}
  </main>
{/if}
