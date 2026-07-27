import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const workspaceRoot = fileURLToPath(new URL('../..', import.meta.url));
const snapEngineRoot = fileURLToPath(new URL('../../SnapEngineJS', import.meta.url));

export const snapEngineAliases = {
  '@snap-engine/core/animation': `${snapEngineRoot}/src/animation.ts`,
  '@snap-engine/core/collision': `${snapEngineRoot}/src/collision.ts`,
  '@snap-engine/core/debug': `${snapEngineRoot}/src/debug.ts`,
  '@snap-engine/core': `${snapEngineRoot}/src/index.ts`,
  '@snap-engine/asset-base': `${snapEngineRoot}/assets/asset-base/core/src/index.ts`,
  '@snap-engine/asset-base-svelte': `${snapEngineRoot}/assets/asset-base/svelte/src/index.ts`,
  '@snap-engine/snapline': `${snapEngineRoot}/assets/snapline/core/src/index.ts`,
  '@snap-engine/snapline-svelte': `${snapEngineRoot}/assets/snapline/svelte/src/index.ts`
} as const;

export default defineConfig({
  plugins: [sveltekit()],
  resolve: {
    alias: snapEngineAliases,
    dedupe: ['svelte']
  },
  server: {
    host: '127.0.0.1',
    fs: {
      allow: [workspaceRoot]
    }
  }
});
