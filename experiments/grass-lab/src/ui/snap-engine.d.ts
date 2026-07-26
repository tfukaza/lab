declare module '@snap-engine/core' {
  export class Engine {
    global: {
      data: unknown;
      getEngineObjectTable(engine: unknown): Record<string, unknown>;
    };
  }
}

declare module '@snap-engine/snapline' {
  import type { Engine } from '@snap-engine/core';

  export type SnapLineMetadata = Record<string, unknown>;
  export interface EdgeEndpoint {
    node: string;
    port: string;
  }
  export interface EdgeLike {
    from: EdgeEndpoint;
    to: EdgeEndpoint;
  }
  export interface EdgeConnectIntentEvent {
    from: EdgeEndpoint;
    to: EdgeEndpoint;
    source: ConnectorMirror;
    target: ConnectorMirror;
    origin: 'gesture';
  }
  export interface EdgeDisconnectIntentEvent {
    from: EdgeEndpoint;
    to: EdgeEndpoint;
    source: ConnectorMirror;
    target: ConnectorMirror;
    reason: 'gesture' | 'replacement';
  }
  export interface NodePosition {
    node: NodeMirror;
    x: number;
    y: number;
  }
  export interface NodeDragCommitEvent {
    node: NodeMirror;
    pointerId: number;
    position: { x: number; y: number };
    nodes: NodePosition[];
  }
  export interface NodeResizeEvent {
    node: NodeMirror;
    handle: ResizeHandle | null;
    x: number;
    y: number;
    width: number;
    height: number;
  }
  export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
  export interface GroupMembershipEvent {
    group: NodeMirror;
    added: readonly NodeMirror[];
    removed: readonly NodeMirror[];
    members: readonly NodeMirror[];
  }
  export interface ConnectorConnectionEvent {
    source: ConnectorMirror;
    target: ConnectorMirror;
    connector: ConnectorMirror;
    peer: ConnectorMirror;
    line: LineMirror;
    role: 'source' | 'target';
    origin: 'gesture' | 'programmatic';
  }
  export interface ConnectorDisconnectionEvent extends Omit<ConnectorConnectionEvent, 'origin'> {
    reason: 'gesture' | 'replacement' | 'programmatic' | 'teardown';
  }
  export interface ConnectorCallbacks {
    canConnect?: (event: { source: ConnectorMirror; target: ConnectorMirror }) => boolean;
    onConnect?: (event: ConnectorConnectionEvent) => void;
    onDisconnect?: (event: ConnectorDisconnectionEvent) => void;
    [key: string]: unknown;
  }
  export class NodeMirror {
    element: HTMLElement | null;
    metadata: SnapLineMetadata;
    worldTransform: { x: number; y: number };
    registerDragHandle(element: HTMLElement): () => void;
    remeasureDomGeometry(): void;
  }
  export class ConnectorMirror {
    metadata: SnapLineMetadata;
    outgoingLines: LineMirror[];
    incomingLines: LineMirror[];
    requestDomGeometrySync(): boolean;
    connectToConnector(options: {
      target: ConnectorMirror;
      line?: LineMirror | null;
      origin?: 'gesture' | 'programmatic';
    }): boolean;
    deleteLine(index: number, reason?: string): LineMirror | null;
  }
  export class LineMirror {
    id: string;
    isDeleteRequested: boolean;
    start: ConnectorMirror;
    target: ConnectorMirror | null;
  }
  export interface PlacementSnapshot<T> {
    active: boolean;
    payload: T | null;
    position: { x: number; y: number } | null;
    size: { width: number; height: number } | null;
    allowed: boolean;
  }
  export class PlacementController<T> {
    constructor(config: {
      screenToWorld(screen: { x: number; y: number }): { x: number; y: number } | null;
      callbacks?: {
        canPlace?: (event: {
          originalEvent?: PointerEvent;
          payload: T;
          screen: { x: number; y: number };
          position: { x: number; y: number };
        }) => boolean;
        onCommit?: (event: { payload: T; position: { x: number; y: number } }) => void;
        onChange?: (snapshot: PlacementSnapshot<T>) => void;
      };
    });
    snapshot: PlacementSnapshot<T>;
    begin(
      payload: T,
      size: { width: number; height: number },
      options?: { screen?: { x: number; y: number } },
    ): void;
    cancel(reason?: string, event?: Event): boolean;
  }
  export function getConnectors(engine: Engine): readonly ConnectorMirror[];
  export function getSelectedNodes(engine: Engine): readonly NodeMirror[];
}

declare module '@snap-engine/snapsort' {
  export type ItemId = string | number;
  export class Item {
    readonly resolvedItemId: ItemId;
    readonly metadata: Record<string, unknown>;
  }
  export class Container {}
  export interface ItemMoveEvent {
    itemId: ItemId;
    to: { index: number };
  }
  export interface VisualGeometryInvalidationEvent {
    root: Container;
    items: readonly Item[];
    reasons: readonly ('drag' | 'ghost' | 'animation' | 'settle')[];
  }
}

declare module '@snap-engine/snapsort-svelte' {
  import type { Component } from 'svelte';
  export const Container: Component<any>;
  export const Item: Component<any>;
  export const Handle: Component<any>;
}

declare module '@snap-engine/snapline-svelte' {
  import type { Component } from 'svelte';
  import type { ConnectorMirror } from '@snap-engine/snapline';
  export const Node: Component<any>;
  export const Group: Component<any>;
  export const Connector: Component<
    any,
    { object(): ConnectorMirror },
    'this'
  >;
  export const Line: Component<any>;
  export const Select: Component<any>;
  export const Placement: Component<any>;
  export const EdgeSync: Component<{
    edges: readonly import('@snap-engine/snapline').EdgeLike[];
    identity: (
      connector: ConnectorMirror,
    ) => import('@snap-engine/snapline').EdgeEndpoint | null;
    onEdgeConnect?: (
      event: import('@snap-engine/snapline').EdgeConnectIntentEvent,
    ) => void;
    onEdgeDisconnect?: (
      event: import('@snap-engine/snapline').EdgeDisconnectIntentEvent,
    ) => void;
  }>;
}

declare module '@snap-engine/asset-base-svelte' {
  import type { Component } from 'svelte';
  export const Engine: Component<any>;
  export const Background: Component<any>;
  export const Camera: Component<any>;
}
