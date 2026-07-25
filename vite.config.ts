import path from 'node:path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const root = __dirname;
const grassLabRoot = path.resolve(root, 'experiments/grass-lab');
const snapEngineRoot = path.resolve(root, 'SnapEngineJS');

export default defineConfig({
  plugins: [svelte()],
  publicDir: path.resolve(grassLabRoot, 'public'),
  resolve: {
    dedupe: ['svelte'],
    alias: {
      '@snap-engine/core/animation': path.resolve(snapEngineRoot, 'src/animation.ts'),
      '@snap-engine/core/collision': path.resolve(snapEngineRoot, 'src/collision.ts'),
      '@snap-engine/core/debug': path.resolve(snapEngineRoot, 'src/debug.ts'),
      '@snap-engine/core': path.resolve(snapEngineRoot, 'src/index.ts'),
      '@snap-engine/asset-base-svelte': path.resolve(
        snapEngineRoot,
        'assets/asset-base/svelte/src/index.ts',
      ),
      '@snap-engine/asset-base': path.resolve(
        snapEngineRoot,
        'assets/asset-base/core/src/index.ts',
      ),
      '@snap-engine/snapline-svelte': path.resolve(
        snapEngineRoot,
        'assets/snapline/svelte/src/index.ts',
      ),
      '@snap-engine/snapline': path.resolve(
        snapEngineRoot,
        'assets/snapline/core/src/index.ts',
      ),
      '@snap-engine/snapsort-svelte': path.resolve(
        snapEngineRoot,
        'assets/snapsort/svelte/src/index.ts',
      ),
      '@snap-engine/snapsort': path.resolve(
        snapEngineRoot,
        'assets/snapsort/core/src/index.ts',
      ),
    },
  },
  server: {
    fs: { allow: [root, grassLabRoot, snapEngineRoot] },
  },
  optimizeDeps: {
    exclude: ['@babylonjs/core', '@babylonjs/loaders'],
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      input: {
        home: path.resolve(root, 'index.html'),
        grassLab: path.resolve(grassLabRoot, 'index.html'),
      },
    },
  },
});
