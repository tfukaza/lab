# Painterly Shader

Painterly Shader asks: “How do you render objects as if they were painted by
hand?” It is an independent Svelte and Babylon.js environment for authoring
painterly materials and testing them against procedural terrain, foliage,
lighting, interaction, and meadow sound.

From the repository root:

```sh
npm run dev --workspace @exist-lab/painterly-shader
npm run check --workspace @exist-lab/painterly-shader
npm run test:e2e --workspace @exist-lab/painterly-shader
```

The ordinary route opens the public loading and tour flow. Add `?dev=true` to
open the vertical editor directly; the standalone development command above
opens that dev URL automatically. An explicit `view=horizontal|preview|vertical`
query can override the dev layout.

The experiment uses the sibling `SnapEngineJS/` workspace as shared source for
its node editor and interaction primitives.
