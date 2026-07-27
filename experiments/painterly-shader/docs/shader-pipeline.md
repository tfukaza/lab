# Shader pipeline

This document is the ownership and pass contract for the meadow renderer. Keep
it current whenever a shader, render target, material plugin, or post-process is
added. A pass is not complete until its owner, inputs, output encoding, depth
rule, and position in the frame are recorded here.

## Non-negotiable invariants

- The beauty pass is the authority for visibility. Screen-space material
  effects must never reconstruct visibility from an independently rendered
  approximation of the scene.
- Alpha is coverage unless a target contract explicitly says otherwise. Depth,
  object IDs, and coverage use separate channels or attachments.
- Every pass declares and preserves its color space. Babylon PBR inputs are
  decoded into its scene working space, while the standalone showcase
  Painterly shader deliberately composes its LDR reflection probe in display
  space. Its auxiliary color/emission and screen-space filters therefore use
  that exact same working space; the compositor never silently converts one
  side of the beauty delta.
- A single frame snapshot supplies camera, sun, time, and viewport values.
  Reflection probes and auxiliary targets reuse that snapshot; neither pass
  advances animation independently.
- A pixel-size control is expressed in CSS pixels at the UI boundary, converted
  once to physical target pixels, and then converted to UVs using that pass's
  actual target size.
- Vertex deformation and alpha cutout are shared by beauty, shadow, depth, and
  auxiliary variants. A pass-specific copy is allowed only when a test proves
  equivalent clip/deformation behavior.
- New global shader-store writes go through `ShaderContractRegistry`. Identical
  hot-reload registration is allowed; a conflicting source is an error.

## Frame order

The implemented order is:

1. **Frame update** — capture `FrameUniforms`; update wind, interactions, LOD,
   material state, and any reflection-probe refresh counters.
2. **Reflection probes** — render the scene-owned probe targets that are due for
   refresh. Showcase meshes and their outline clones are excluded from these
   probes.
3. **Painterly auxiliary MRT** — the camera-owned
   `ShowcaseEffectsPipeline.sourceTarget` renders before the camera beauty pass.
   Registered showcase meshes use their auxiliary Painterly material and write
   coverage-weighted color, emission, positive view depth, and object ID.
4. **Beauty** — the normal scene draw renders every opaque and alpha-tested
   object into the input target of camera post-process index zero. A sampleable
   hardware depth-stencil texture on that same target is the authority for
   visibility; there is no independent camera-depth rerender.
5. **Material effects and composite** — the index-zero showcase post-process
   optionally runs full-resolution Kuwahara over color (and emission when bloom
   follows), extracts selective bloom at half resolution, and executes the
   horizontal and vertical depth-aware bloom passes. The final composite keeps
   the beauty color, adds only the visible filtered-color delta, and adds only
   bloom whose propagated depth is visible at the destination.
6. **Global post-processing** — Babylon's `DefaultRenderingPipeline` applies
   the configured depth of field and global bloom to the completed scene.
7. **Global grade and presentation** — `terrainGlobalColorGrade` is forcibly
   attached last and applies brightness, contrast, hue, saturation, and warmth
   before the engine presents the frame.

When the showcase effects are disabled, their source MRT stops refreshing and
the index-zero post-process passes beauty through. Individual Kuwahara and
bloom working passes are skipped when their strengths are zero.

## Shader inventory and ownership

| Family | Current implementation | Owner and contract |
| --- | --- | --- |
| Terrain surface | `PainterlyShaderMaterialPlugin` injects procedural texture bombing, fBM, warp, blending, debug views, and PBR parameters into Babylon PBR. | **Terrain material.** Owns ground albedo/ORM/normal sampling and PBR composition. It writes only beauty G-buffer outputs and must not own post-processing. |
| Production foliage | `BladeLightingPlugin` injects authored bend, view-facing width, wind, interaction, transformed normals, two-sided diffuse, GGX glints, and root/tip response into PBR. | **Foliage material.** Owns blade/flower/broadleaf deformation and lighting. Every depth/shadow variant must use the same deformation inputs and frame snapshot. |
| Illustration ground | `IllustrationGroundMaterial` / `illustrationGround`. | **Illustration ground.** Owns procedural normal response, color banding, edge breakup, and prop-shadow sampling. |
| Illustration blades | `IllustrationBladeMaterial` / `illustrationBlade`. | **Illustration foliage.** Owns illustration blade deformation and banded lighting. Production and specimen views use the same program and differ only in placement/inspection state. |
| Shrub shell cards | `ShrubIllustrationMaterial` / `illustrationShrub`. | **Shrub material.** Owns billboard/deformation, density rejection, alpha cutout, tint, banding, rim, and prop shadows. |
| Shrub leaves | `ShrubLeafMaterial` / `illustrationShrubLeaf`. | **Shrub material.** Owns leaf distribution/cutout, deformation, lighting, and prop shadows. |
| Shrub core | `ShrubCoreMaterial` / `illustrationShrubCore`. | **Shrub material.** Owns the opaque interior volume and its band/rim response. |
| Shrub shadow cutout | `ShrubDepthMaterial` / `illustrationShrubDepth` is the standalone base material for `ShadowDepthWrapper`. | **Shadow pipeline only.** It reproduces shrub card deformation, density rejection, and alpha cutout so cards cast shaped shadows. It never supplies camera depth or showcase-composite visibility. |
| Showcase Painterly | `createPainterlyReflectionMaterial` is a standalone shader containing reflection, optional UV base-color texturing, diffuse/specular bands, procedural bevel normals and mask, exaggerated specular, debug views, and source-output modes. | **Showcase material family.** One parameter binder owns beauty and auxiliary variants. Its probe/color composition is deliberately display-space; regular and exaggerated specular emission are working-space data outputs, not independently rendered display layers. |
| Showcase PBR bevel | `ShowcasePbrBevelNormalPlugin`; shared bevel GLSL also feeds the Painterly shader. | **Showcase normal feature.** Procedural normal and edge-mask math has one GLSL source plus the CPU test twin. The sphere remains unaffected by bevel amount. |
| Showcase outline | Inverted-hull `screen-space-outline` material on depth-tested outline clones. | **Scene beauty pipeline.** The expanded back faces render with the scene and therefore use normal hardware depth against terrain and foliage. |
| Final material Kuwahara | Full-resolution `ShowcaseEffectsPipeline` color and emission filter targets driven by `SHOWCASE_EFFECTS_KUWAHARA_FRAGMENT`. | **Showcase effects pipeline.** Every center and neighbor sample is checked against beauty depth; a missing or occluded neighbor repeats the visible center instead of importing background color. |
| Selective bloom | Half-resolution extract plus horizontal/vertical `ShowcaseEffectsPipeline` blur MRTs. | **Showcase effects pipeline.** Regular and exaggerated specular share the emission attachment. Blur taps and the final merge are rejected against beauty depth. |
| Selection | Babylon `HighlightLayer` with the scene stencil buffer. | **Selection effect layer.** Selection remains separate from material filtering and selective bloom. |
| Global grade | `terrainGlobalColorGrade` post-process. | **Presentation pipeline.** Runs once after all scene-space effects and never alters depth/data attachments. |
| Global bloom/DOF | Babylon `DefaultRenderingPipeline`. | **Presentation pipeline.** These affect the completed scene, not material auxiliary buffers. |
| Shadows | Babylon PCF sun shadow plus the cube-only prop shadow sampled by illustration shaders. | **Lighting pipeline.** Shadow casters use the exact visible deformation/cutout. Prop-shadow projection and map size are pass inputs, not frame globals. |
| Sky/environment/reflections | Standard/PBR skybox, environment texture, and per-showcase `ReflectionProbe`. | **Environment pipeline.** Cubemap color is linear while sampled; probe targets render before the auxiliary and beauty passes. |

## Pass and attachment contracts

| Resource | Encoding | Required contents and sampling |
| --- | --- | --- |
| Beauty color | Camera working color in a floating-point RGBA post-process input | The normal scene render, unchanged when material effects are inactive. The showcase compositor is camera post-process index zero so this is its `textureSampler`. The standalone Painterly contribution is display-space by design, and its auxiliary source uses the identical shader path. |
| Beauty depth | Raw hardware depth-stencil, nearest sampled | The depth written by the same beauty draw, including terrain, shrub cutouts, wind/deformation, interactions, and selected LOD. The managed attachment prefers `DEPTH24UNORM_STENCIL8` and falls back to `DEPTH32FLOAT_STENCIL8`. Hardware depth is reconstructed with the active camera near/far planes and honors reverse depth. |
| Auxiliary attachment 0: color | Floating-point RGBA; Painterly working RGB × coverage, A = 0 | Finished, unfiltered Painterly material color in the same display-space working representation as its beauty output. Divide RGB by attachment 2 when reading a covered pixel. |
| Auxiliary attachment 1: emission | Floating-point RGBA; Painterly working RGB × coverage, A = 0 | Sum of the regular- and exaggerated-specular bloom contributions after their independent tint and bloom weights. Values may exceed one, but are intentionally in the same working space as the Painterly beauty color. Divide RGB by coverage when a pass needs the unweighted value. |
| Auxiliary attachment 2: coverage | Floating-point R | Fractional Painterly coverage. Clear/background is zero. Coverage is not stored in color alpha. |
| Auxiliary attachment 3: view depth | `R32F`; positive view distance × coverage | Source view depth in world units. Divide by coverage before comparing it with reconstructed beauty depth. Float32 is required to preserve the 5 mm visibility contract. |
| Auxiliary attachment 4: object ID | Floating-point R; normalized ID × coverage | Stable nonzero showcase ID normalized to `[0, 1]`; zero is background. Divide by coverage before decoding. It currently drives diagnostics. |
| Filtered color/emission | Full-resolution floating-point RGBA | The 5 × 5 Kuwahara result. Only source taps visible against beauty depth participate; missing taps repeat the center. Emission is filtered only when Kuwahara and selective bloom are both active. |
| Bloom working color | Half-resolution floating-point RGBA | Visibility-gated emission, then a nine-tap horizontal and vertical Gaussian blur. |
| Bloom working depth | Half-resolution `RG32F` | R stores nearest accepted positive view depth × support; G stores support. Each blur destination rejects contributors behind its beauty depth, and the composite checks the propagated value again. |
| Showcase composite | Floating-point RGBA | Beauty plus `(filtered - source) × coverage` for a visible Painterly center, followed by visible selective bloom. This preserves beauty at antialiased edges rather than replacing it with an auxiliary rerender. |
| Global post/display | Camera post-process output | Optional global depth of field and bloom run after the showcase composite. The final color-grade pass clamps its result to `[0, 1]`; Babylon handles presentation. |

The production auxiliary MRT is full resolution and requests four samples.
Every attachment stores a coverage-weighted value, so fixed-function MSAA
resolve averages covered and cleared samples consistently. Readers recover
color, view depth, or object ID by dividing by the separately resolved
coverage. Color, emission, coverage, object ID, and filter color use linearly
filterable half-float targets when supported and float32 otherwise; auxiliary
view depth and bloom contributor depth always use float32. The source MRT has
its own depth buffer only to select the frontmost showcase fragment within that
pass; that buffer is never used as scene depth.

Painterly showcase materials may optionally sample an sRGB base-color texture
through the mesh's authored UVs. Imported GLBs retain their embedded PBR
base-color texture before the loader material is replaced, and beauty and
auxiliary variants bind the same texture and enable flag. When no texture is
assigned, the shader falls back to the shared solid `baseColor` parameter.
The experimental blue-stripe train is retained only under `source-assets/`;
it is not part of the showcase registry, is never requested at runtime, and
must not be copied into `public/` or a production bundle.

The visibility predicate is:

`sourceViewDepth <= sceneViewDepth + 0.005`

The `0.005` value is five millimetres in the meadow's world/view-distance
units. It is a one-sided tolerance: an auxiliary sample may sit up to 5 mm
behind the reconstructed beauty surface to absorb numeric and rasterization
differences, but a farther sample is rejected. Kuwahara centers and taps, bloom
extraction and taps, and the final composite all use this same predicate.
Comparisons never use raw nonlinear hardware values directly.

## Capability fallback and diagnostics

`ShowcaseEffectsPipeline` enables its auxiliary/composite path only when the
engine reports all of the following:

- WebGL 2 and at least five draw buffers/color attachments.
- Renderable, linearly filterable floating-point color targets.
- Renderable float32 targets for view depth.
- Multisampled floating-point resolve when the requested source sample count is
  greater than one.

If any requirement is missing, `supported` is false, `unsupportedReason`
contains the capability failures, and the source/effect/composite targets are
not created. The normal beauty materials still render. The managed path also
bypasses material filtering and selective bloom while Babylon's prepass is
active, because it cannot replace that prepass target with its own sampleable
beauty depth-stencil attachment.

The showcase debug selector exposes these views:

| View | Shows |
| --- | --- |
| `final-composite` | Normal beauty plus enabled material effects. |
| `source-color` | Coverage-reconstructed auxiliary Painterly color. |
| `source-emission` | Coverage-reconstructed regular + exaggerated specular emission. |
| `source-coverage` | Resolved auxiliary coverage. |
| `source-depth` | Coverage-reconstructed positive source view depth, normalized by camera far. |
| `object-id` | Decoded auxiliary object ID as a stable false color. |
| `scene-depth` | Reconstructed beauty view depth, normalized by camera far. |
| `depth-delta` | Green when source depth satisfies the 0.005 tolerance; red when it is occluded. |
| `kuwahara` | Full-resolution filtered color target. |
| `bloom` | Final half-resolution selective-bloom color target. |

While composite mode has at least one Painterly assignment, selecting a
non-final debug view keeps the source target active even when the corresponding
artistic strength is zero. The `kuwahara` and `bloom` selections also force
their working passes so those targets contain current data.

## Shared frame contract

`FrameUniforms` is updated once using `scene.getFrameId()` and exposes:

| Uniform | Meaning |
| --- | --- |
| `uFrameView`, `uFrameProjection`, `uFrameViewProjection` | Matrices captured from the active camera at the frame boundary. |
| `uFrameCameraPosition` | World-space camera position. |
| `uFrameCameraNearFar` | Near, far, reciprocal near, reciprocal far. |
| `uFrameSunDirection` | Normalized world-space direction from fragment toward the sun; this is the negation of Babylon `DirectionalLight.direction`. |
| `uFrameSunColorIntensity` | Linear diffuse RGB and nonnegative intensity. |
| `uFrameViewport` | Physical render width/height and their reciprocals. |
| `uFrameCssViewport` | CSS width/height and physical-pixels-per-CSS-pixel scale. |
| `uFrameTime` | Elapsed seconds, delta seconds, frame ID, reserved. |

Pass-local values—target texel size, filter radius, attachment indices, shadow
matrices, probe camera, object ID, material parameters, and textures—remain
owned by the pass or material binder. A reflection-probe camera can override
camera matrices for that draw, but it must not mutate the main frame snapshot.

## Registration, changes, and verification

New application shader programs declare a `ShaderProgramContract` with an
owner, source stages, attributes, uniforms, samplers, optional includes, and a
color-I/O contract whose working space is `linear`, `display`, or `data`. Call
`ShaderContractRegistry.register` through the
shared `shaderContracts` instance; use its `registerInclude` method for a
standalone reusable include. Do not write new sources directly into Babylon's
global shader stores. Identical registration remains safe during Vite hot
reload, while a conflicting contract or source throws immediately.
Babylon-generated PBR programs remain owned by Babylon, while each plugin
documents its injected hook names and external resources.

Every shader change must pass:

- Typecheck and production build.
- Contract tests for registration collisions and declared resource names.
- Real WebGL compilation for each affected define/pass variant.
- Deterministic screenshots covering submerged geometry, grazing ground,
  foreground/background shrub cards and leaves, wind phases, LOD changes, DPR
  1/2, and filter-only/bloom-only/combined effects.
- A debug-view inspection of beauty depth, auxiliary coverage/depth, depth
  delta, object ID, bloom source/depth, and final composite when visibility or
  compositing changes.
- A p95 GPU-time comparison; a shader-pipeline change may regress no more than
  10% from the recorded 60 Hz baseline.
