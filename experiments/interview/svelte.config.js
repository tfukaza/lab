import adapter from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

const snapEngineRoot = fileURLToPath(new URL('../../SnapEngineJS', import.meta.url));

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter(),
    alias: {
      '@snap-engine/core': `${snapEngineRoot}/src/index.ts`,
      '@snap-engine/core/*': `${snapEngineRoot}/src/*`,
      '@snap-engine/asset-base': `${snapEngineRoot}/assets/asset-base/core/src/index.ts`,
      '@snap-engine/asset-base-svelte': `${snapEngineRoot}/assets/asset-base/svelte/src/index.ts`,
      '@snap-engine/snapline': `${snapEngineRoot}/assets/snapline/core/src/index.ts`,
      '@snap-engine/snapline-svelte': `${snapEngineRoot}/assets/snapline/svelte/src/index.ts`
    },
    paths: {
      base: '/experiments/interview'
    }
  }
};

export default config;
