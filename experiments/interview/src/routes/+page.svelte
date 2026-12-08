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
  import { encodeWavBlob, joinWavChunks, mergePcmBuffers } from '$lib/audio';
  import { buildLocalTestAssessment } from '$lib/test-assessment';
  import { audioWorkletSource } from '$lib/audio-capture';
  import { buildCorrelationTimeline } from '$lib/correlation';
  import type { TranscriptSegment } from '$lib/transcription';
  import DiagramBoard from '$lib/diagram/DiagramBoard.svelte';
  import type { DiagramBoardEvent } from '$lib/diagram/types';
  import {
    createInitialEdges,
    createInitialNodes,
    createProblemContext,
    drawingTools,
    makeId,
    systemDesignPrompts,
    type DiagramEdge,
    type DiagramNode,
    type DiagramNodeKind,
    type DiagramSummary,
    type DiagramSnapshot,
    type GradeResult,
    type InterviewAction,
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
  const SAMPLE_RATE = 16_000;
  const MIN_CHUNK_SAMPLES = SAMPLE_RATE * 4;
  const MAX_CHUNK_SAMPLES = SAMPLE_RATE * 25;
  const QUIET_SAMPLES = SAMPLE_RATE;
  const SPEECH_RMS = 0.006;
  const TRANSCRIBE_TIMEOUT_MS = 100_000;
  const TRANSCRIPT_READY = 'Transcript will appear here while you speak.';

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
  let durationMinutes = 30;
  let diagramBoard: {
    deleteSelection: () => void;
    insertNode: (kind: DiagramNodeKind) => DiagramNode;
  } | null = null;
  let selectedNodeIds: string[] = nodes[0]?.id ? [nodes[0].id] : [];
  let selectedNodeId: string | null = nodes[0]?.id ?? null;
  let selectedEdgeId: string | null = null;
  let componentSearch = '';
  let showComponentCatalog = false;
  let filteredComponents = [...diagramCatalog];
  let startedAt: Date | null = null;
  let endedAt: Date | null = null;
  let now = 0;
  let actions: InterviewAction[] = [];
  let snapshots: DiagramSnapshot[] = [];
  let mouseSamples: MouseSample[] = [];
  let transcripts: TimedTranscript[] = [];
  let grade: GradeResult | null = null;
  let speechReview: SpeechReview | null = null;
  let testAssessment: TestAssessment | null = null;
  let status = 'Ready';
  let transcriptionStatus = TRANSCRIPT_READY;
  let sessionMode: SessionMode = 'interview';
  let isStartingSession = false;
  let isRecording = false;
  let isGrading = false;
  let mediaStream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let audioSource: MediaStreamAudioSourceNode | null = null;
  let audioProcessor: AudioWorkletNode | null = null;
  let audioSink: GainNode | null = null;
  let sessionStart = 0;
  let audioOriginMs = 0;
  let chunkStartFrame = 0;
  let chunkSamples = 0;
  let quietSamples = 0;
  let firstVoiceSample = -1;
  let lastVoiceSample = 0;
  let pcmChunkBuffers: Float32Array[] = [];
  let recordingChunks: Blob[] = [];
  let confirmAudioStop: (() => void) | undefined;
  let transcriptionQueue = Promise.resolve();
  let transcriptionController: AbortController | undefined;
  let failedChunks = 0;
  let captureError = '';
  let isFinishing = false;
  let isDestroyed = false;
  let draftTimer: number | undefined;
  let audioDebugEntries: AudioDebugEntry[] = [];
  let showAudioDebug = false;
  let transcriptList: HTMLDivElement | null = null;
  let lastAutoScrolledTranscriptCount = 0;
  let tickInterval: number | undefined;
  let snapshotInterval: number | undefined;
  let deadlineTimer: number | undefined;
  let lastMouseAt = 0;
  let transcriptionReady = false;
  let transcriptionMessage = 'Checking local Whisper…';
  let openaiConfigured = false;
  let openaiApiKey = '';
  let openaiModel = 'gpt-5-mini';
  let settingsStatus = '';
  let questions: InterviewQuestion[] = [];
  let appError: string | null = null;
  let selectedQuestion: InterviewQuestion | null = null;
  let showTranscriptDrawer = false;
  let showPromptModal = false;

  $: filteredComponents = searchDiagramCatalog(componentSearch);
  $: selectedQuestion = questions.find((question) => question.id === selectedQuestionId) ?? null;
  $: activePrompt = problemContext.effectivePrompt || customPrompt.trim() || prompt;
  $: elapsedMs = startedAt ? (endedAt ? endedAt.getTime() - startedAt.getTime() : now) : 0;
  $: remainingMs = Math.max(0, durationMinutes * 60_000 - elapsedMs);
  $: if (startedAt && remainingMs === 0 && !endedAt && !isStartingSession) void finishInterview();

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
      now = startedAt ? currentElapsedMs() : 0;
    }, 1000);
  });

  onDestroy(() => {
    if (tickInterval) window.clearInterval(tickInterval);
    if (snapshotInterval) window.clearInterval(snapshotInterval);
    if (draftTimer) window.clearTimeout(draftTimer);
    if (deadlineTimer) window.clearTimeout(deadlineTimer);
    if (typeof window === 'undefined') return;
    window.removeEventListener('error', handleWindowError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    isDestroyed = true;
    transcriptionController?.abort();
    teardownAudioCapture();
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

  function persistDraft() {
    if (!startedAt || endedAt || draftTimer) return;
    draftTimer = window.setTimeout(() => {
      draftTimer = undefined;
      writeDraft();
    }, 1_000);
  }

  function handleDiagramEvent(event: DiagramBoardEvent) {
    if (event.type === 'selection_changed') {
      selectedNodeIds = event.selectedNodeIds;
      selectedNodeId = event.selectedNodeId;
      selectedEdgeId = event.selectedEdgeId;
      const node = nodes.find((item) => item.id === event.selectedNodeId);
      if (node && event.selectedNodeIds.length === 1) logAction('node_selected', nodeActionDetail(node));
      return;
    }
    if (event.type === 'document_replaced') {
      nodes = event.nodes;
      edges = event.edges;
      logAction(event.reason, {
        nodeCount: nodes.length,
        edgeCount: edges.length
      });
      if (startedAt && !endedAt) takeSnapshot(event.reason);
      persistDraft();
      return;
    }

    if (event.type === 'node_created') {
      logAction('node_created', nodeActionDetail(event.node));
      persistDraft();
      return;
    }

    if (event.type === 'node_updated') {
      const node = event.node;
      logAction('node_updated', {
        ...nodeActionDetail(node),
        field: event.field,
        notes: node.notes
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
        logAction('edge_updated', detail);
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
      if (Array.isArray(parsed.finalNodes)) nodes = normalizeRestoredNodes(parsed.finalNodes);
      if (Array.isArray(parsed.finalEdges)) edges = normalizeRestoredEdges(parsed.finalEdges);
      if (parsed.prompt) customPrompt = parsed.prompt;
      selectedQuestionId = parsed.questionId ?? parsed.problemContext?.questionId;
      problemContext = parsed.problemContext ?? createProblemContext((parsed.prompt ?? customPrompt) || prompt, selectedQuestionId);
      transcripts = parsed.transcripts ?? [];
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
    try {
      const response = await fetch(apiPath('/api/settings'));
      if (!response.ok) throw new Error(await readErrorMessage(response));
      await applySettingsStatus(response);
    } catch {
      transcriptionReady = false;
      transcriptionMessage = 'Could not check local Whisper. Reload to try again.';
    }
  }

  async function applySettingsStatus(response: Response) {
    const result = (await response.json()) as {
      transcriptionReady: boolean;
      transcriptionMessage: string;
      openaiConfigured: boolean;
      openaiModel: string;
    };
    transcriptionReady = result.transcriptionReady;
    transcriptionMessage = result.transcriptionMessage;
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
    return normalized;
  }

  function normalizeRestoredEdges(value: unknown): DiagramEdge[] {
    if (!Array.isArray(value)) return createInitialEdges();
    return value
      .map((item) => {
        return normalizeDiagramEdge(item);
      })
      .filter((edge): edge is DiagramEdge => Boolean(edge));
  }

  async function saveSettings() {
    settingsStatus = 'Saving...';
    try {
      const response = await fetch(apiPath('/api/settings'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ openaiApiKey, openaiModel })
      });
      if (!response.ok) throw new Error(await readErrorMessage(response));

      await applySettingsStatus(response);
      openaiApiKey = '';
      settingsStatus = 'Saved to .env';
    } catch (error) {
      settingsStatus = error instanceof Error ? error.message : 'Could not save settings.';
    }
  }

  function openSession(mode: SessionMode, question?: InterviewQuestion) {
    if (isStartingSession || isFinishing || isGrading) return;
    sessionMode = mode;
    selectedQuestionId = question?.id;
    customPrompt = question?.prompt ?? (mode === 'test' ? 'Test mode' : '');
    problemContext = createProblemContext(customPrompt || prompt, selectedQuestionId);
    durationMinutes = question?.durationMinutes ?? (mode === 'test' ? 5 : 30);
    nodes = mode === 'test' ? [] : createInitialNodes();
    edges = mode === 'test' ? [] : createInitialEdges();
    selectedNodeId = nodes[0]?.id ?? null;
    selectedNodeIds = selectedNodeId ? [selectedNodeId] : [];
    selectedEdgeId = null;
    startedAt = null;
    endedAt = null;
    now = 0;
    actions = [];
    snapshots = [];
    mouseSamples = [];
    lastMouseAt = 0;
    transcripts = [];
    audioDebugEntries = [];
    showAudioDebug = false;
    recordingChunks = [];
    failedChunks = 0;
    captureError = '';
    grade = null;
    speechReview = null;
    testAssessment = null;
    appError = null;
    status = mode === 'test' ? 'Setup test ready' : 'Interview ready';
    transcriptionStatus = TRANSCRIPT_READY;
    showTranscriptDrawer = false;
    showPromptModal = true;
    screen = 'interview';
  }

  async function startInterview() {
    if (isStartingSession || !transcriptionReady) return;
    appError = null;
    isStartingSession = true;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone capture needs a supported browser and a local or HTTPS address.');
      }
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
      if (isDestroyed) {
        teardownAudioCapture();
        return;
      }
      await setupAudioCapture(mediaStream);
      if (isDestroyed) return;

      sessionStart = performance.now();
      const context = audioContext!;
      audioOriginMs = -context.currentTime * 1000;
      startedAt = new Date();
      now = 0;
      isRecording = true;
      transcriptionController = new AbortController();
      audioSink?.connect(context.destination);
      showPromptModal = false;
      transcriptionStatus = 'Listening. Speech is transcribed on this computer.';
      status = sessionMode === 'test' ? 'Test running' : 'Interview running';
      logAction('session_started', { mode: sessionMode, questionId: selectedQuestionId });
      takeSnapshot('initial');
      snapshotInterval = window.setInterval(() => takeSnapshot('interval'), 30_000);
      deadlineTimer = window.setTimeout(() => void finishInterview(), durationMinutes * 60_000);
    } catch (error) {
      teardownAudioCapture();
      showError(error instanceof Error && error.name === 'NotAllowedError'
        ? 'Microphone permission was denied. Allow microphone access and try again.'
        : error instanceof Error ? error.message : 'Could not start the microphone.');
    } finally {
      isStartingSession = false;
    }
  }

  async function finishInterview() {
    if (!startedAt || endedAt || isStartingSession || isFinishing) return;
    isFinishing = true;
    appError = null;
    showPromptModal = false;
    showTranscriptDrawer = false;
    const elapsed = Math.min(currentElapsedMs(), durationMinutes * 60_000);
    endedAt = new Date(startedAt.getTime() + elapsed);
    logAction('session_finished', { mode: sessionMode, elapsedMs: elapsed });
    takeSnapshot('final');
    window.clearInterval(snapshotInterval);
    snapshotInterval = undefined;
    window.clearTimeout(deadlineTimer);
    deadlineTimer = undefined;
    window.clearTimeout(draftTimer);
    draftTimer = undefined;
    status = 'Finalizing local transcript';
    try {
      await stopRecording();
      if (isDestroyed) return;
      saveSession();
      if (!isDestroyed) await gradeInterview();
    } finally {
      isFinishing = false;
    }
  }

  function restartTest() {
    openSession('test');
  }

  function retryCurrentSession() {
    openSession(sessionMode, selectedQuestion ?? undefined);
  }

  function returnToLevels() {
    if (isStartingSession || isGrading || isFinishing) return;
    screen = 'menu';
    startedAt = null;
    endedAt = null;
    now = 0;
    status = 'Ready';
    showTranscriptDrawer = false;
    showPromptModal = false;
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

  async function setupAudioCapture(stream: MediaStream) {
    const context = new AudioContext({ sampleRate: SAMPLE_RATE });
    audioContext = context;
    const workletUrl = URL.createObjectURL(new Blob([audioWorkletSource], { type: 'application/javascript' }));
    try {
      await context.audioWorklet.addModule(workletUrl);
      await context.resume();
      if (isDestroyed) return;
    } finally {
      URL.revokeObjectURL(workletUrl);
    }
    audioSource = context.createMediaStreamSource(stream);
    audioProcessor = new AudioWorkletNode(context, 'interview-audio-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
      outputChannelCount: [1]
    });
    audioProcessor.port.onmessage = ({ data }: MessageEvent<{ samples: Float32Array; frame: number } | 'stopped'>) => {
      if (data === 'stopped') confirmAudioStop?.();
      else if (isRecording) receiveAudio(data.samples, data.frame);
    };
    audioProcessor.onprocessorerror = () => {
      captureError = 'Microphone processing stopped unexpectedly.';
      showError(captureError);
      void finishInterview();
    };
    for (const track of stream.getAudioTracks()) {
      track.onended = () => {
        captureError = 'The microphone disconnected during recording.';
        showError(captureError);
        void finishInterview();
      };
    }
    audioSink = context.createGain();
    audioSink.gain.value = 0;
    audioSource.connect(audioProcessor);
    audioProcessor.connect(audioSink);
  }

  function receiveAudio(samples: Float32Array, frame: number) {
    if (chunkSamples) {
      const gap = frame - (chunkStartFrame + chunkSamples);
      if (gap > 0 && gap <= SAMPLE_RATE / 2 && chunkSamples + gap + samples.length <= MAX_CHUNK_SAMPLES) {
        pcmChunkBuffers.push(new Float32Array(gap));
        chunkSamples += gap;
        quietSamples += gap;
      } else if (gap !== 0) {
        flushAudioChunk('capture gap');
      }
    }
    if (!chunkSamples) chunkStartFrame = frame;
    pcmChunkBuffers.push(samples);
    chunkSamples += samples.length;
    const audible = audioRms(samples) > SPEECH_RMS;
    if (audible) {
      if (firstVoiceSample === -1) firstVoiceSample = chunkSamples - samples.length;
      lastVoiceSample = chunkSamples;
      quietSamples = 0;
    } else {
      quietSamples += samples.length;
    }
    if (chunkSamples >= MAX_CHUNK_SAMPLES) flushAudioChunk('time limit');
    else if (firstVoiceSample !== -1 && chunkSamples >= MIN_CHUNK_SAMPLES && quietSamples >= QUIET_SAMPLES) {
      flushAudioChunk('pause');
    }
  }

  function audioRms(samples: Float32Array) {
    let energy = 0;
    for (const sample of samples) energy += sample * sample;
    return Math.sqrt(energy / samples.length);
  }

  async function stopRecording() {
    const port = audioProcessor?.port;
    if (isRecording && port) {
      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => {
          captureError ||= 'The microphone did not confirm the final audio buffer.';
          resolve();
        }, 1_000);
        confirmAudioStop = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        port.postMessage('stop');
      });
      confirmAudioStop = undefined;
      if (!isDestroyed) flushAudioChunk('finish');
    }
    isRecording = false;
    teardownAudioCapture();
    await transcriptionQueue;
    transcriptionStatus = failedChunks
      ? `${failedChunks} audio chunk(s) could not be transcribed. The recording is available for download.`
      : transcripts.length ? 'Local transcription complete.' : 'No speech was recognized.';
  }

  function teardownAudioCapture() {
    audioProcessor?.port.close();
    audioProcessor?.disconnect();
    audioSink?.disconnect();
    audioSource?.disconnect();
    if (audioContext && audioContext.state !== 'closed') void audioContext.close();
    mediaStream?.getTracks().forEach((track) => track.stop());
    audioContext = null;
    audioProcessor = null;
    audioSink = null;
    audioSource = null;
    mediaStream = null;
    pcmChunkBuffers = [];
    chunkSamples = 0;
    quietSamples = 0;
    firstVoiceSample = -1;
    lastVoiceSample = 0;
  }

  function flushAudioChunk(reason: string) {
    if (!chunkSamples) return;
    const startMs = Math.max(0, Math.round(audioOriginMs + chunkStartFrame * 1000 / SAMPLE_RATE));
    const samples = mergePcmBuffers(pcmChunkBuffers);
    recordingChunks = [...recordingChunks, encodeWavBlob(samples, SAMPLE_RATE)];
    if (firstVoiceSample !== -1 && lastVoiceSample - firstVoiceSample >= SAMPLE_RATE / 5) {
      const padding = SAMPLE_RATE / 5;
      const from = Math.max(0, firstVoiceSample - padding);
      const to = Math.min(chunkSamples, lastVoiceSample + padding);
      const speechStartMs = startMs + Math.round(from * 1000 / SAMPLE_RATE);
      const speechEndMs = startMs + Math.round(to * 1000 / SAMPLE_RATE);
      const audio = encodeWavBlob(samples.subarray(from, to), SAMPLE_RATE);
      const debugId = addAudioDebugEntry(speechStartMs, speechEndMs, reason, audio.size, 'queued');
      const signal = transcriptionController!.signal;
      transcriptionQueue = transcriptionQueue.then(() => transcribeChunk(audio, speechStartMs, debugId, signal));
    }
    pcmChunkBuffers = [];
    chunkSamples = 0;
    quietSamples = 0;
    firstVoiceSample = -1;
    lastVoiceSample = 0;
  }

  async function transcribeChunk(audio: Blob, startMs: number, debugId: string, signal: AbortSignal) {
    if (signal.aborted) return;
    try {
      transcriptionStatus = 'Transcribing audio on this computer…';
      updateAudioDebugEntry(debugId, 'transcribing');
      const response = await fetch(apiPath('/api/transcribe'), {
        method: 'POST',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS)]),
        body: audio
      });
      if (!response.ok) throw new Error(await readErrorMessage(response));
      const { segments } = (await response.json()) as { segments: TranscriptSegment[] };
      const limit = endedAt ? currentElapsedMs() : Infinity;
      const entries = segments.flatMap((segment) => {
        const start = startMs + segment.startMs;
        const end = Math.min(limit, startMs + segment.endMs);
        return end > start ? [{
          ...segment,
          id: makeId('whisper'),
          source: 'whisper' as const,
          startMs: start,
          endMs: end
        }] : [];
      });
      transcripts = [...transcripts, ...entries];
      transcriptionStatus = entries.length ? 'Transcript updated.' : 'No speech recognized in the last chunk.';
      updateAudioDebugEntry(debugId, `complete: ${entries.length} segment(s)`);
      persistDraft();
    } catch (error) {
      if (signal.aborted) return;
      const message = error instanceof Error ? error.message : 'Local transcription failed.';
      failedChunks += 1;
      transcriptionStatus = message;
      updateAudioDebugEntry(debugId, `failed: ${message}`);
      showError(`Transcription failed: ${message}`);
    }
  }

  async function gradeInterview() {
    if (isGrading) return;
    isGrading = true;
    appError = null;
    try {
      if (sessionMode === 'test') {
        status = 'Reviewing test session';
        testAssessment = buildLocalTestAssessment(buildSessionPackage());
        saveSession('Setup test complete');
        return;
      }
      status = 'Reviewing interview';
      const messages = (await Promise.all([grade ? null : requestTechnicalGrade(), speechReview ? null : requestSpeechReview()])).filter(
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
    if (!startedAt || (endedAt && type !== 'session_finished' && type !== 'diagram_snapshot')) return;
    const atMs = currentElapsedMs();
    const previous = actions.at(-1);
    const isTextEdit = detail.field === 'label' || detail.field === 'notes';
    if (isTextEdit && previous && previous.type === type &&
        previous.detail.id === detail.id && previous.detail.field === detail.field &&
        atMs - (previous.endMs ?? previous.atMs) < 750) {
      actions[actions.length - 1] = { ...previous, endMs: atMs, detail };
      return;
    }
    actions.push({ id: makeId('action'), atMs, type, detail });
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

  function writeDraft(complete = false) {
    try {
      const session = buildSessionPackage(complete);
      localStorage.setItem('system-design-session', JSON.stringify({ ...session, grade, speechReview, testAssessment }));
      return true;
    } catch {
      showError('This browser could not save the session. Export it to keep a copy.');
      return false;
    }
  }

  function saveSession(nextStatus = 'Saved locally') {
    if (writeDraft(Boolean(endedAt))) status = nextStatus;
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
    if (!recordingChunks.length) return;
    const url = URL.createObjectURL(joinWavChunks(recordingChunks, SAMPLE_RATE));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `interview-audio-${new Date().toISOString()}.wav`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  function buildSessionPackage(includeCorrelations = true): InterviewPackage {
    return {
      mode: sessionMode,
      prompt: activePrompt,
      questionId: selectedQuestionId,
      problemContext,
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
      correlationTimeline: includeCorrelations ? buildCorrelationTimeline(transcripts, actions, snapshots) : []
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
    return Math.max(0, Math.round(endedAt ? endedAt.getTime() - startedAt.getTime() : performance.now() - sessionStart));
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

  function promptPrimaryLabel() {
    if (startedAt) return 'Back to interview';
    if (isStartingSession) return 'Starting microphone…';
    if (sessionMode === 'test') return 'Start setup test';
    return selectedQuestion ? `Start Level ${selectedQuestion.level}` : 'Start interview';
  }

  async function handlePromptPrimaryAction() {
    if (startedAt) {
      showPromptModal = false;
      return;
    }
    await startInterview();
  }

  async function closePromptModal() {
    if (startedAt) {
      showPromptModal = false;
      return;
    }
    await returnToLevels();
  }

  function readinessItems(localReady: boolean, gradingReady: boolean) {
    return [
      { label: 'Local Whisper', value: localReady ? 'Ready' : 'Setup needed', status: localReady ? 'ready' : 'missing' },
      { label: 'AI review', value: gradingReady ? 'Ready' : 'API key needed', status: gradingReady ? 'ready' : 'missing' }
    ];
  }

  function levelFocusItems(question: InterviewQuestion) {
    return question.scoringRubric.slice(0, 3).map((item) => item.name);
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

  function handleWorkspaceShortcut(event: KeyboardEvent) {
    if (
      event.key === '/' &&
      screen === 'interview' && !endedAt && !showPromptModal && !showTranscriptDrawer &&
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
        <p>Talk through the prompt and draw your design. AI reviews your answer when you finish.</p>
      </div>
      <div class="home-actions">
        <button onclick={() => (screen = 'settings')}>
          <Settings size={18} />
          Setup
        </button>
      </div>
    </header>

    <section class="readiness-strip" aria-label="Setup readiness">
      {#each readinessItems(transcriptionReady, openaiConfigured) as item}
        <div class={`readiness-item ${item.status}`}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      {/each}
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
        <button class="primary" onclick={() => openSession('test')} disabled={isStartingSession}>
          <Mic size={17} />
          Run setup test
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
          <button class="primary" onclick={() => openSession('interview', question)} disabled={isStartingSession}>
            <Play size={17} />
            Start Level {question.level}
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
        <button onclick={() => (window.location.href = apiPath('/style-guide'))}>
          <Type size={17} />
          Style guide
        </button>
        <button onclick={() => (window.location.href = apiPath('/chart-test'))}>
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

      <p>{transcriptionMessage} Local transcription on macOS or Linux uses whisper.cpp and an English model file.</p>
      <p class="muted">After the interview, the transcript and diagram are sent to OpenAI for review.</p>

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
        {#each readinessItems(transcriptionReady, openaiConfigured) as item}
          <span class={item.status}>{item.label}: {item.value}</span>
        {/each}
      </div>
    </section>
  </main>
{:else}
  <main class="interview-shell" onpointermove={recordPointer}>
    {#if appError && !showPromptModal && !endedAt}
      <aside class="error-banner" role="alert">
        <div>
          <strong>Error</strong>
          <p>{appError}</p>
        </div>
        <button class="ghost" onclick={() => (appError = null)}>Dismiss</button>
      </aside>
    {/if}

    <header class="interview-topbar" inert={Boolean(endedAt)}>
      <div class="prompt-block">
        <span>{isRecording && !endedAt ? 'Recording locally' : status}</span>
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

    <aside class="tool-strip" data-track="tools" inert={Boolean(endedAt)}>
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

    <div class="diagram-area" data-track="diagram" inert={Boolean(endedAt)}>
      <DiagramBoard
        bind:this={diagramBoard}
        bind:nodes
        bind:edges
        bind:selectedNodeId
        bind:selectedNodeIds
        bind:selectedEdgeId
        ariaLabel="Interview diagram canvas"
        markerPrefix="interview-chart"
        shortcutsEnabled={!showPromptModal && !showTranscriptDrawer && !endedAt}
        onDiagramEvent={handleDiagramEvent}
      />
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
          <div class="mini-list transcript-list" bind:this={transcriptList}>
            {#each transcripts as item (item.id)}
              <p><b>{formatClock(item.startMs)}</b> {item.text}</p>
            {:else}
              <p>No transcript yet.</p>
            {/each}
          </div>
          {#if recordingChunks.length}
            <button onclick={downloadRecording}>
              <Download size={16} />
              Download audio
            </button>
          {/if}
          <div class="debug-tools">
            <button class="ghost debug-toggle" onclick={() => (showAudioDebug = !showAudioDebug)}>
              {showAudioDebug ? 'Hide debug' : 'Debug'}
            </button>
            {#if showAudioDebug}
              <div class="debug-panel">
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
            <button class="ghost icon-button" title={startedAt ? 'Close prompt' : 'Back to levels'} disabled={isStartingSession} onclick={() => void closePromptModal()}>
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

          {#if !startedAt}
            <p>Allow microphone access to begin. You can finish early, or the session will end when the timer runs out.</p>
            {#if sessionMode === 'interview' && !openaiConfigured}
              <p>Set an OpenAI API key in Setup to receive AI feedback.</p>
            {/if}
            {#if !transcriptionReady || appError}
              <p role="status">{appError ?? transcriptionMessage}</p>
            {/if}
          {/if}
          <footer>
            {#if !startedAt}
              <button onclick={() => void closePromptModal()} disabled={isStartingSession}>
                <ArrowLeft size={17} />
                Back to levels
              </button>
            {/if}
            <button class="primary" onclick={() => void handlePromptPrimaryAction()} disabled={isStartingSession || (!startedAt && !transcriptionReady)}>
              <Play size={17} />
              {promptPrimaryLabel()}
            </button>
          </footer>
        </section>
      </div>
    {/if}

    {#if endedAt}
      <div class="review-backdrop">
        <section class="review-modal" aria-label="Session review">
          {#if isFinishing || isGrading}
            <div class="review-loading" role="status">
              <h2>{isGrading ? 'Reviewing the session' : 'Finalizing local transcript'}</h2>
              <p>{isGrading ? 'Checking the diagram and transcript.' : 'Processing the remaining audio before review.'}</p>
            </div>
          {:else}
            {#if captureError || failedChunks}
              <p role="status">{[captureError, failedChunks ? transcriptionStatus : ''].filter(Boolean).join(' ')}</p>
            {/if}
            {#if appError}
              <p role="alert">{appError}</p>
            {/if}
            {#if transcripts.length}
              <details>
                <summary>Read transcript</summary>
                <div class="mini-list transcript-list">
                  {#each transcripts as item (item.id)}
                    <p><b>{formatClock(item.startMs)}</b> {item.text}</p>
                  {/each}
                </div>
              </details>
            {/if}
          {/if}
          {#if !isFinishing && !isGrading && testAssessment}
            <header class="review-title">
              <span>Test review</span>
              <h2>What happened</h2>
            </header>
            {#if testAssessment.gaps.length}
              <ul>
                {#each testAssessment.gaps as gap}<li>{gap}</li>{/each}
              </ul>
            {/if}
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
                {#if recordingChunks.length}
                  <button onclick={downloadRecording}><Download size={17} /> Download audio</button>
                {/if}
                <button onclick={exportSession}><Download size={17} /> Export session</button>
                <button class="primary" onclick={() => void restartTest()}>
                  <Play size={17} />
                  Restart test
                </button>
              </footer>
            {/if}
          {:else if !isFinishing && !isGrading}
            <header class="review-title">
              <span>Interview review</span>
              <h2>{grade || speechReview ? 'System design feedback' : 'Review unavailable'}</h2>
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
              {#if recordingChunks.length}
                <button onclick={downloadRecording}><Download size={17} /> Download audio</button>
              {/if}
              {#if !grade || !speechReview}
                <button onclick={() => void gradeInterview()}>Retry review</button>
              {/if}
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
