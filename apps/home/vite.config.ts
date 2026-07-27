import path from 'node:path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { socialMetadataPlugin } from '../../build/social-metadata.js';

const repositoryRoot = path.resolve(__dirname, '../..');

export default defineConfig(({ mode }) => ({
  plugins: [
    socialMetadataPlugin({
      mode,
      repositoryRoot,
      localOrigin: 'http://127.0.0.1:5173',
    }),
    svelte(),
  ],
  build: {
    outDir: path.resolve(__dirname, '../../dist'),
    emptyOutDir: true,
    target: 'es2020',
  },
}));
