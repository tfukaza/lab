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

  // ---- Controlled graph protocol: the doc is the single edge authority ----
  export interface LineRecord {
    id: string;
    fromConnectorId: string;
    toConnectorId: string;
    payload?: unknown;
  }
  export interface ProposedLine {
    id: string;
    fromConnectorId: string;
    toConnectorId: string;
    payload?: unknown;
  }
  export interface LineEndpointUpdate {
    id: string;
    toConnectorId: string;
  }
  export interface LineChangeRequest {
    intent: 'connect' | 'disconnect' | 'replace' | 'reconnect';
    add: readonly ProposedLine[];
    remove: readonly string[];
    update: readonly LineEndpointUpdate[];
  }
  export interface ReconciliationError {
    code: string;
    lineId?: string;
    nodeId?: string;
    connectorId?: string;
    message: string;
  }

  // ---- Connector rules (symmetric limits; line-aware admission) ----
  export type ConnectionLimit = number | 'unlimited';
  export interface ConnectionProposal {
    line: LineMirror;
    source: ConnectorMirror;
    target: ConnectorMirror;
    phase: 'candidate' | 'drop';
  }
  export interface ConnectorRules {
    maxOutgoing: ConnectionLimit;
    maxIncoming: ConnectionLimit;
    reconnect: boolean;
    allowParallel: boolean;
    onFull: 'reject' | 'replace-oldest';
    isValidConnection?: (proposal: ConnectionProposal) => boolean;
  }

  // ---- Geometry observation (SnapLine owns live and settled geometry) ----
  export interface NodeGeometry {
    node: NodeMirror;
    x: number;
    y: number;
    width: number;
    height: number;
  }
  export interface GeometryChangeEvent {
    nodes: readonly NodeGeometry[];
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
    origin: 'gesture' | 'hydration';
  }
  export interface ConnectorDisconnectionEvent extends Omit<ConnectorConnectionEvent, 'origin'> {
    reason: 'gesture' | 'replacement' | 'programmatic' | 'teardown';
  }
  export class NodeMirror {
    readonly nodeId: string;
    element: HTMLElement | null;
    metadata: SnapLineMetadata;
    worldTransform: { x: number; y: number };
    registerDragHandle(element: HTMLElement): () => void;
    remeasureDomGeometry(): void;
  }
  export class ConnectorMirror {
    readonly connectorId: string;
    metadata: SnapLineMetadata;
    readonly outgoingLines: readonly LineMirror[];
    readonly incomingLines: readonly LineMirror[];
    requestDomGeometrySync(): boolean;
  }
  export class LineMirror {
    readonly id: string;
    readonly lineId: string;
    readonly isDeleteRequested: boolean;
    readonly start: ConnectorMirror;
    readonly target: ConnectorMirror | null;
    readonly payload: unknown;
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
  import type {
    ConnectorMirror,
    ConnectorRules,
    GeometryChangeEvent,
    LineChangeRequest,
    LineRecord,
    ReconciliationError,
    SnapLineMetadata,
  } from '@snap-engine/snapline';
  export const Node: Component<
    {
      id?: string;
      className?: string;
      x?: number;
      y?: number;
      metadata?: SnapLineMetadata;
      callbacks?: Record<string, unknown>;
      onGeometryChanged?: (event: GeometryChangeEvent) => void;
      [key: string]: unknown;
    },
    { getNodeObject(): unknown },
    'this'
  >;
  export const Group: Component<{
    id?: string;
    onGeometryChanged?: (event: GeometryChangeEvent) => void;
    [key: string]: unknown;
  }>;
  export const Connector: Component<
    {
      id?: string;
      name: string;
      rules?: Partial<ConnectorRules>;
      metadata?: SnapLineMetadata;
      data?: Record<string, string>;
      [key: string]: unknown;
    },
    { object(): ConnectorMirror },
    'this'
  >;
  export const Line: Component<any>;
  export const Select: Component<any>;
  export const Placement: Component<any>;
  export const ControlledGraph: Component<{
    lines: readonly LineRecord[];
    onLineChangeRequest: (request: LineChangeRequest) => void;
    onDiagnosticsChanged?: (diagnostics: readonly ReconciliationError[]) => void;
  }>;
}

declare module '@snap-engine/asset-base-svelte' {
  import type { Component } from 'svelte';
  export const Engine: Component<any>;
  export const Background: Component<any>;
  export const Camera: Component<any>;
}
