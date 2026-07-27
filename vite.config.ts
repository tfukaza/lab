import path from 'node:path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { socialMetadataPlugin } from './build/social-metadata.js';

const root = __dirname;
const painterlyShaderRoot = path.resolve(root, 'experiments/painterly-shader');
const snapEngineRoot = path.resolve(root, 'SnapEngineJS');

export default defineConfig(({ mode }) => ({
  plugins: [
    socialMetadataPlugin({
      mode,
      repositoryRoot: root,
      localOrigin: 'http://127.0.0.1:5173',
    }),
    svelte(),
  ],
  publicDir: path.resolve(painterlyShaderRoot, 'public'),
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
    fs: { allow: [root, painterlyShaderRoot, snapEngineRoot] },
    proxy: {
      '/experiments/interview': {
        target: 'http://127.0.0.1:5175',
        changeOrigin: true,
      },
    },
  },
  optimizeDeps: {
    exclude: ['@babylonjs/core', '@babylonjs/loaders'],
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      input: {
        home: path.resolve(root, 'index.html'),
        painterlyShader: path.resolve(painterlyShaderRoot, 'index.html'),
      },
    },
  },
}));
