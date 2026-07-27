import illustrationMeadow from './presets/illustration-meadow.json';
import meadow from './presets/meadow.json';
import { GRAPH_DOC_VERSION, type MeadowGraphDoc } from './types.js';

function cloneAuthoredGraph(
  source: { nodeConfig: unknown },
  name: string,
): MeadowGraphDoc {
  const graph = structuredClone(source.nodeConfig) as MeadowGraphDoc;
  if (graph.version !== GRAPH_DOC_VERSION)
    throw new Error(`${name} node preset must use schema v${GRAPH_DOC_VERSION}`);
  return graph;
}

export function createMeadowGraph(): MeadowGraphDoc {
  return cloneAuthoredGraph(meadow, 'Meadow');
}

export function createIllustrationMeadowGraph(): MeadowGraphDoc {
  return cloneAuthoredGraph(illustrationMeadow, 'Illustration Meadow');
}

/** Illustration Meadow is the authored node default used by fresh sessions and Reset All. */
export function createDefaultGraph(): MeadowGraphDoc {
  return createIllustrationMeadowGraph();
}
