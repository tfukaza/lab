import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { snapEngineAliases } from './vite.config';

export default defineConfig({
  plugins: [sveltekit()],
  resolve: {
    alias: snapEngineAliases,
    dedupe: ['svelte']
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'html']
    }
  }
});
