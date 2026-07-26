<script lang="ts" module>
import type { ConnectorMirror } from '@snap-engine/snapline';
import type { PortType } from '../graph/types.js';

export interface TypedConnectorMetadata {
  [key: string]: unknown;
  graphNodeId: string;
  portName: string;
  portType: PortType;
}

export type TypedConnectorMirror = ConnectorMirror & {
  readonly metadata: TypedConnectorMetadata;
};

export function connectorMetadata(connector: ConnectorMirror): TypedConnectorMetadata | null {
  const metadata = connector.metadata as Partial<TypedConnectorMetadata>;
  return typeof metadata.graphNodeId === 'string' &&
    typeof metadata.portName === 'string' &&
    typeof metadata.portType === 'string'
    ? (metadata as TypedConnectorMetadata)
    : null;
}
</script>

<script lang="ts">
import type { ConnectionProposal, ConnectorRules } from '@snap-engine/snapline';
import { Connector } from '@snap-engine/snapline-svelte';
import { getContext } from 'svelte';

let {
  name,
  portType,
  maxConnectors = 1,
  allowDragOut = false,
}: {
  name: string;
  portType: PortType;
  maxConnectors?: number;
  allowDragOut?: boolean;
} = $props();

const graphNodeId = getContext<string>('graphNodeId');
const metadata: TypedConnectorMetadata = { graphNodeId, portName: name, portType };

// Port typing is a line-aware admission rule; the doc<->line reconciliation
// is owned by the ControlledGraph mounted in NodeCanvasPane. The legacy
// maxConnectors/allowDragOut props map onto symmetric rules: outputs are
// source-only, inputs are target-only with replace-oldest capacity.
function samePortType({ source, target }: ConnectionProposal): boolean {
  return connectorMetadata(source)?.portType === connectorMetadata(target)?.portType;
}
const rules: Partial<ConnectorRules> = {
  maxOutgoing: allowDragOut ? 'unlimited' : 0,
  maxIncoming: allowDragOut ? 0 : maxConnectors === -1 ? 'unlimited' : maxConnectors,
  onFull: 'replace-oldest',
  isValidConnection: samePortType,
};
let connectorRef: { object(): ConnectorMirror } | null = $state(null);

export function object(): TypedConnectorMirror {
  if (!connectorRef) throw new Error('TypedConnector is not mounted');
  return connectorRef.object() as TypedConnectorMirror;
}
</script>

<Connector bind:this={connectorRef} id={`${graphNodeId}:${name}`} {name} {rules} {metadata} data={{ 'port-type': portType }} />

<style>
  :global(.connector) {
    width: 13px;
    height: 13px;
    border: 2px solid #dce3d2;
    border-radius: 999px;
    cursor: crosshair;
    pointer-events: auto;
  }
  :global(.connector.left) {
    position: relative;
    left: -18px;
  }
  :global(.connector.right) {
    position: relative;
    right: -18px;
  }
  :global(.connector[data-port-type='layer']) { background: #7fb069; }
  :global(.connector[data-port-type='field']) { background: #8f7fd8; }
  :global(.connector[data-port-type='color']) { background: #d89a4e; }
  :global(.connector[data-port-type='model']) { background: #4ec9b0; }
  :global(.connector[data-port-type='material']) { background: #d86a8a; }
  :global(.connector[data-port-type='vector']) { background: #d8c24e; }
  :global(.connector[data-port-type='surface']) { background: #58a6d8; }
</style>
