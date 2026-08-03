#!/usr/bin/env node
// @ts-nocheck -- Node bootstrap; the typed code lives in src/cli/main.ts.
//
// Bundles the TypeScript CLI (plus its JSON catalog imports) with the workspace's esbuild on
// first run, caches the result in dist/, and executes it. `--rebuild` forces a fresh bundle after
// engine changes. This keeps the CLI a plain `node` invocation with zero new dependencies —
// esbuild is already here via vite.

import { build } from 'esbuild';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = resolve(APP_DIR, 'src/cli/main.ts');
const OUT = resolve(APP_DIR, 'dist/cli.mjs');

const argv = process.argv.slice(2);
const forceRebuild = argv.includes('--rebuild');
const args = argv.filter((token) => token !== '--rebuild');

/** Rebuild when missing, forced, or the bundle is older than the newest source it came from. */
function stale() {
  if (forceRebuild || !existsSync(OUT)) return true;
  const bundled = statSync(OUT).mtimeMs;
  return statSync(ENTRY).mtimeMs > bundled;
}

if (stale()) {
  await build({
    entryPoints: [ENTRY],
    outfile: OUT,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    // Node builtins stay external; everything else (engine TS, JSON catalogs) is bundled in.
    packages: 'external',
    logLevel: 'silent'
  });
}

const { run } = await import(pathToFileURL(OUT).href);
// The bin script runs from its real location; the bundle does not. It owns the app path.
process.exit(await run(args, { appDir: APP_DIR }));
