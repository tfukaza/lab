<script lang="ts" module>
import { ConnectorComponent } from '@snap-engine/snapline';
import type { PortType } from '../graph/types.js';

// Typed port on top of snapline's connector: connections are only accepted
// between ports of the same type. canConnectToConnector runs on the dragging
// (source) connector for both candidate filtering and the final connect, so
// this subclass is the whole enforcement — no snapline changes needed.
export class TypedConnectorComponent extends ConnectorComponent {
  portType: PortType;
  graphNodeId: string;
  portName: string;

  constructor(
    engine: unknown,
    node: unknown,
    config: { name: string; maxConnectors?: number; allowDragOut?: boolean },
    portType: PortType,
    graphNodeId: string,
  ) {
    super(engine, node, config);
    this.portType = portType;
    this.graphNodeId = graphNodeId;
    this.portName = config.name;
  }

  override canConnectToConnector(connector: ConnectorComponent): boolean {
    return (
      super.canConnectToConnector(connector) &&
      connector instanceof TypedConnectorComponent &&
      connector.portType === this.portType
    );
  }
}

// Session-only lookup used to hydrate persisted edges into snapline lines
// once the connectors have mounted. Keyed by `${graphNodeId}:${portName}`.
export const connectorRegistry = new Map<string, TypedConnectorComponent>();
</script>

<script lang="ts">
import { getContext, onDestroy, onMount } from 'svelte';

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

const engine = getContext<unknown>('engine');
const nodeObject = getContext<{ addConnectorObject(connector: ConnectorComponent): void }>('nodeObject');
const graphNodeId = getContext<string>('graphNodeId');

const connector = new TypedConnectorComponent(engine, nodeObject, { name, maxConnectors, allowDragOut }, portType, graphNodeId);
nodeObject.addConnectorObject(connector);

// Component teardown (unmount, HMR) destroys connectors, which deletes their
// snapline lines and fires the same disconnect callbacks as a user pick-up.
// Those must NOT edit the document — the graph outlives its view. A callback
// counts as user-initiated only while both endpoints are still registered
// (each side deregisters before destroying itself).
function isLive(candidate: TypedConnectorComponent): boolean {
  return connectorRegistry.get(`${candidate.graphNodeId}:${candidate.portName}`) === candidate;
}

connector.connectorCallback.onConnectIncoming = (peer) => {
  if (peer instanceof TypedConnectorComponent) onConnect?.(peer);
};
connector.connectorCallback.onDisconnectIncoming = (peer) => {
  if (peer instanceof TypedConnectorComponent && isLive(connector) && isLive(peer)) onDisconnect?.(peer);
};

let connectorDOM: HTMLDivElement | null = null;

export function object(): TypedConnectorComponent {
  return connector;
}

onMount(() => {
  connector.element = connectorDOM as HTMLElement;
  connectorRegistry.set(`${graphNodeId}:${name}`, connector);
});

onDestroy(() => {
  connectorRegistry.delete(`${graphNodeId}:${name}`);
  connector.destroy();
});
</script>

<div
  bind:this={connectorDOM}
  data-snapline-type="connector"
  data-snapline-name={name}
  data-port-type={portType}
  class={`connector ${allowDragOut ? 'right' : 'left'}`}
></div>

<style>
  .connector {
    width: 13px;
    height: 13px;
    border: 2px solid #dce3d2;
    border-radius: 999px;
    cursor: crosshair;
    pointer-events: auto;
  }
  .connector[data-port-type='layer'] {
    background: #7fb069;
  }
  .connector[data-port-type='field'] {
    background: #8f7fd8;
  }
  .connector[data-port-type='color'] {
    background: #d89a4e;
  }
  .connector[data-port-type='model'] {
    background: #4ec9b0;
  }
  .connector[data-port-type='material'] {
    background: #d86a8a;
  }
  .connector[data-port-type='vector'] {
    background: #d8c24e;
  }
</style>
