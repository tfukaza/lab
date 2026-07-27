# Exist Lab

Exist Lab is Tomoki's collection of web experiments. The repository is an npm
workspace so experiments can share Svelte, graphics libraries, tests, and local
packages while remaining independently buildable.

## Workspace

```text
apps/
  home/                 Exist Lab catalog and landing page
experiments/
  painterly-shader/     Hand-painted object shader experiment
  interview/            AI-assisted mock system-design interviews
SnapEngineJS/           Shared interaction and node-editor packages
```

Every app and experiment owns its own `package.json`, source, tests, and Vite
configuration. The root package orchestrates development and production builds.

## Development

```sh
npm install
npm run dev
```

The catalog is served at `/`; Painterly Shader is served at
`/experiments/painterly-shader/`, and Interview Prep is served at
`/experiments/interview/`. The root development command starts both the catalog
server and Interview Prep's SvelteKit server.

An individual package can also run on its own:

```sh
npm run dev --workspace @exist-lab/painterly-shader
npm run dev --workspace @exist-lab/interview
```

The Painterly Shader standalone command opens its `?dev=true` editor mode;
catalog and production links use the public tour flow.

## Build and verification

```sh
npm run check
npm run test:e2e
npm run build
```

The production build writes the homepage and Painterly Shader to `dist/`.
Interview Prep is currently marked Coming Soon and is excluded from the public
static deployment. It remains a server-backed SvelteKit application and can be
built independently with `npm run build --workspace @exist-lab/interview`.

Set `VITE_SITE_URL` to the deployment origin (for example,
`https://lab.example.com`) so Open Graph, Twitter-card, and canonical metadata
use absolute production URLs. Local builds fall back to
`http://127.0.0.1:5173`.

Regenerate the homepage and Painterly Shader social images after changing their
source thumbnails or branding:

```sh
npm run generate:og
```
