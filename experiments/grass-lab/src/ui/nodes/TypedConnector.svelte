<script lang="ts" module>
import type { ConnectorComponent } from '@snap-engine/snapline';
import type { PortType } from '../graph/types.js';

export interface TypedConnectorMetadata {
  [key: string]: unknown;
  graphNodeId: string;
  portName: string;
  portType: PortType;
}

export type TypedConnectorComponent = ConnectorComponent & {
  readonly metadata: TypedConnectorMetadata;
};

export function connectorMetadata(connector: ConnectorComponent): TypedConnectorMetadata | null {
  const metadata = connector.metadata as Partial<TypedConnectorMetadata>;
  return typeof metadata.graphNodeId === 'string' &&
    typeof metadata.portName === 'string' &&
    typeof metadata.portType === 'string'
    ? (metadata as TypedConnectorMetadata)
    : null;
}
</script>

<script lang="ts">
import type {
  ConnectorCallbacks,
  ConnectorConnectionEvent,
  ConnectorDisconnectionEvent,
} from '@snap-engine/snapline';
import { Connector } from '@snap-engine/snapline-svelte';
import { getContext } from 'svelte';

let {
  name,
  portType,
  maxConnectors = 1,
  allowDragOut = false,
  onConnect = undefined,
  onDisconnect = undefined,
}: {
  name: string;
  portType: PortType;
  maxConnectors?: number;
  allowDragOut?: boolean;
  onConnect?: ((peer: TypedConnectorComponent) => void) | undefined;
  onDisconnect?: ((peer: TypedConnectorComponent) => void) | undefined;
} = $props();

const graphNodeId = getContext<string>('graphNodeId');
const metadata: TypedConnectorMetadata = { graphNodeId, portName: name, portType };

function samePortType({ source, target }: { source: ConnectorComponent; target: ConnectorComponent }): boolean {
  return connectorMetadata(source)?.portType === connectorMetadata(target)?.portType;
}
function connected(event: ConnectorConnectionEvent): void {
  if (event.role === 'target' && event.origin === 'gesture' && connectorMetadata(event.peer)) {
    onConnect?.(event.peer as TypedConnectorComponent);
  }
}
function disconnected(event: ConnectorDisconnectionEvent): void {
  if (
    event.role === 'target' &&
    (event.reason === 'gesture' || event.reason === 'replacement') &&
    connectorMetadata(event.peer)
  ) {
    onDisconnect?.(event.peer as TypedConnectorComponent);
  }
}
const callbacks: ConnectorCallbacks = {
  canConnect: samePortType,
  onConnect: connected,
  onDisconnect: disconnected,
};
let connectorRef: { object(): ConnectorComponent } | null = $state(null);

export function object(): TypedConnectorComponent {
  if (!connectorRef) throw new Error('TypedConnector is not mounted');
  return connectorRef.object() as TypedConnectorComponent;
}
</script>

<Connector bind:this={connectorRef} {name} {maxConnectors} {allowDragOut} {metadata} {callbacks} data={{ 'port-type': portType }} />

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
