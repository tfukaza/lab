import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    viewport: { width: 1280, height: 800 },
    // Headless Chromium defaults to SwiftShader; ANGLE Metal uses the real GPU
    // so Babylon reaches ready in seconds instead of flirting with timeouts.
    launchOptions: { args: ['--use-angle=metal'] },
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4175',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
