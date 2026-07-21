# Terrain Laboratory

An independent Svelte and Babylon.js client for authoring and profiling Wollosseum's procedural terrain, foliage, and meadow soundscape. The project contains its own source textures, ElevenLabs-generated audio, reference assets, tests, and build configuration; it does not import the game client, simulation, multiplayer, HUD, or production audio code.

## Requirements

- Node.js 20 or newer
- npm
- A sibling checkout of [SnapEngineJS](../SnapEngineJS) on the `pilot/terrain-lab` branch: the node-graph editor (Snap Line) is a private, source-only package aliased from `../SnapEngineJS` in `vite.config.ts`

## Development

```sh
npm install
npm run dev
```

The app is served at the Vite root URL. Production output is written to `dist/` with `npm run build`.

## Verification

```sh
npm run check
npm run test:e2e
```

Playwright's browser binaries must be installed before the end-to-end suite (`npx playwright install chromium`).

The large files under `public/` and `src/assets/terrain/` are runtime inputs copied into this repository so the lab remains self-contained. Meadow audio lives under `public/audio/meadow/`; browsers keep it silent until the first click or keypress because autoplay without a user gesture is blocked.
