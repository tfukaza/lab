import meadow from './presets/meadow.json';
import { GRAPH_DOC_VERSION, type MeadowGraphDoc } from './types.js';

/** Meadow is the single authored node default used by fresh sessions and Reset All. */
export function createDefaultGraph(): MeadowGraphDoc {
  const graph = structuredClone(meadow.nodeConfig) as unknown as MeadowGraphDoc;
  if (graph.version !== GRAPH_DOC_VERSION)
    throw new Error(`Meadow node preset must use schema v${GRAPH_DOC_VERSION}`);
  return graph;
}
