// Ambient shim for the snap-engine packages aliased in vite.config.ts.
// Their sibling-checkout sources do not satisfy this project's strict
// compiler flags, so they are kept out of the tsc/svelte-check program and
// typed loosely here; runtime resolution comes from the Vite aliases.
// Import these modules from .svelte files only.

declare module '@snap-engine/snapline-svelte' {
  import type { Component } from 'svelte';
  export const Node: Component<Record<string, unknown>>;
  export const Connector: Component<Record<string, unknown>>;
  export const Line: Component<Record<string, unknown>>;
  export const Select: Component<Record<string, unknown>>;
}

declare module '@snap-engine/snapline' {
  export class NodeComponent {
    constructor(...args: unknown[]);
    element: HTMLElement | null;
    addConnectorObject(connector: ConnectorComponent): void;
    [key: string]: unknown;
  }
  export class ConnectorComponent {
    constructor(engine: unknown, parent: unknown, config: { name: string; maxConnectors?: number; allowDragOut?: boolean });
    element: HTMLElement | null;
    readonly outgoingLines: LineComponent[];
    readonly incomingLines: LineComponent[];
    readonly connectorCallback: {
      onConnectIncoming?: (peer: ConnectorComponent) => void;
      onConnectOutgoing?: (peer: ConnectorComponent) => void;
      onDisconnectIncoming?: (peer: ConnectorComponent) => void;
      onDisconnectOutgoing?: (peer: ConnectorComponent) => void;
    };
    canConnectToConnector(connector: ConnectorComponent): boolean;
    connectToConnector(connector: ConnectorComponent, line: LineComponent | null): boolean;
    deleteLine(index: number): LineComponent | null;
    destroy(): void;
  }
  export class LineComponent {
    readonly id: string;
    /** Inherited from the engine's base object; set once teardown is queued. */
    readonly isDeleteRequested: boolean;
    start: ConnectorComponent;
    target: ConnectorComponent | null;
    worldTransform: { x: number; y: number };
    endWorldX: number;
    endWorldY: number;
    element: HTMLElement | null;
    onRender(callback: () => void): () => void;
  }
  export class RectSelectComponent {
    constructor(...args: unknown[]);
  }
}

declare module '@snap-engine/asset-base-svelte' {
  import type { Component } from 'svelte';
  export const Engine: Component<Record<string, unknown>>;
  export const Background: Component<Record<string, unknown>>;
  export const Camera: Component<Record<string, unknown>>;
}
