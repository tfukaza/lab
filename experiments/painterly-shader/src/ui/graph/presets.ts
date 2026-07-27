import meadow from './presets/meadow.json';
import illustrationMeadow from './presets/illustration-meadow.json';
import { validateGraph } from './persist.js';
import type { NodePresetDocument } from '../environment/types.js';
import type { MeadowGraphDoc } from './types.js';

export interface NodePreset {
  id: string;
  name: string;
}

export const NODE_PRESETS: readonly NodePreset[] = [
  { id: 'illustration-meadow', name: 'Illustration Meadow' },
  { id: 'meadow', name: 'Meadow' },
];

function presetDocument(source: unknown): NodePresetDocument | null {
  if (typeof source !== 'object' || source === null) return null;
  const candidate = source as { formatVersion?: unknown; nodeConfig?: unknown };
  if (candidate.formatVersion !== 1) return null;
  const nodeConfig = validateGraph(structuredClone(candidate.nodeConfig));
  return nodeConfig ? { formatVersion: 1, nodeConfig } : null;
}

export async function loadNodePreset(id: string): Promise<NodePresetDocument | null> {
  if (id === 'meadow') return presetDocument(meadow);
  if (id === 'illustration-meadow') return presetDocument(illustrationMeadow);
  return null;
}

export async function loadPresetGraph(id: string): Promise<MeadowGraphDoc | null> {
  return (await loadNodePreset(id))?.nodeConfig ?? null;
}
