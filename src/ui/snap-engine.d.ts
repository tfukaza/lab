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

declare module '@snap-engine/asset-base-svelte' {
  import type { Component } from 'svelte';
  export const Engine: Component<Record<string, unknown>>;
  export const Background: Component<Record<string, unknown>>;
  export const Camera: Component<Record<string, unknown>>;
}
