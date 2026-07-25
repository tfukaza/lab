import path from 'node:path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Snap Line (and the snap-engine packages it depends on) are private,
// source-only workspace packages piloted from the SnapEngineJS submodule on
// the pilot/terrain-lab branch (run `git submodule update --init` after
// cloning). They are aliased to their TypeScript sources and compiled by this
// app's build, mirroring SnapEngineJS/demo/svelte.
const snapEngineRoot = path.resolve(__dirname, 'SnapEngineJS');

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    // A single Svelte runtime: snapline components must not resolve their own copy.
    dedupe: ['svelte'],
    alias: {
      '@snap-engine/core/animation': path.resolve(snapEngineRoot, 'src/animation.ts'),
      '@snap-engine/core/collision': path.resolve(snapEngineRoot, 'src/collision.ts'),
      '@snap-engine/core/debug': path.resolve(snapEngineRoot, 'src/debug.ts'),
      '@snap-engine/core': path.resolve(snapEngineRoot, 'src/index.ts'),
      '@snap-engine/asset-base-svelte': path.resolve(snapEngineRoot, 'assets/asset-base/svelte/src/index.ts'),
      '@snap-engine/asset-base': path.resolve(snapEngineRoot, 'assets/asset-base/core/src/index.ts'),
      '@snap-engine/snapline-svelte': path.resolve(snapEngineRoot, 'assets/snapline/svelte/src/index.ts'),
      '@snap-engine/snapline': path.resolve(snapEngineRoot, 'assets/snapline/core/src/index.ts'),
      '@snap-engine/snapsort-svelte': path.resolve(snapEngineRoot, 'assets/snapsort/svelte/src/index.ts'),
      '@snap-engine/snapsort': path.resolve(snapEngineRoot, 'assets/snapsort/core/src/index.ts'),
    },
  },
  server: {
    fs: { allow: [__dirname, snapEngineRoot] },
  },
  optimizeDeps: {
    exclude: ['@babylonjs/core', '@babylonjs/loaders'],
  },
  build: {
    target: 'es2020',
  },
});
