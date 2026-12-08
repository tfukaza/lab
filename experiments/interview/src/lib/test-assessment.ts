import type { InterviewPackage, TestAssessment } from '$lib/interview';

export function buildLocalTestAssessment(session: InterviewPackage): TestAssessment {
  const { diagramSummary, transcripts, correlationTimeline } = session;
  const diagram = diagramSummary.nodes.map((node) => node.label || node.kind);
  const correlations = correlationTimeline.filter((entry) => entry.kind === 'correlation');
  const gaps = [];
  if (!diagram.length) gaps.push('Add a component to check the whiteboard.');
  if (!transcripts.length) gaps.push('No speech was recognized. Check the microphone input and try again.');
  return {
    summary: `The setup test ended with ${diagram.length} diagram component(s) and ${transcripts.length} transcript segment(s).`,
    diagramUnderstanding: [...diagram, ...diagramSummary.edges.map((edge) => edge.direction)],
    transcriptUnderstanding: transcripts.map((item) => item.text),
    correlations: correlations.map((entry) => entry.summary),
    timeline: correlationTimeline.filter((entry) => entry.kind !== 'correlation').map((entry) => entry.summary),
    gaps
  };
}
