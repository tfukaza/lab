import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import type { Effect } from '@babylonjs/core/Materials/effect.js';
import {
  EffectRenderer,
  EffectWrapper,
} from '@babylonjs/core/Materials/effectRenderer.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import { MultiRenderTarget } from '@babylonjs/core/Materials/Textures/multiRenderTarget.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Observer } from '@babylonjs/core/Misc/observable.js';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess.js';
import type { Scene } from '@babylonjs/core/scene.js';
import {
  SHOWCASE_EFFECTS_BLOOM_BLUR_FRAGMENT,
  SHOWCASE_EFFECTS_BLOOM_EXTRACT_FRAGMENT,
  SHOWCASE_EFFECTS_COMPOSITE_FRAGMENT,
  SHOWCASE_EFFECTS_FULLSCREEN_VERTEX,
  SHOWCASE_EFFECTS_KUWAHARA_FRAGMENT,
} from './showcase-effects-shaders.js';

export {
  SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
  SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_SOURCE_GLSL,
} from './showcase-effects-shaders.js';

export enum ShowcaseSourceAttachment {
  Color = 0,
  Emission = 1,
  Coverage = 2,
  ViewDepth = 3,
  ObjectId = 4,
}

export const SHOWCASE_SOURCE_ATTACHMENT_COUNT = 5;
export const SHOWCASE_BLOOM_SOURCE_ATTACHMENT_COUNT = 2;

export enum ShowcaseBloomSourceAttachment {
  Emission = 0,
  Metadata = 1,
}

export type ShowcaseSourceLayout = 'bloom' | 'full';

export const SHOWCASE_EFFECTS_DEBUG_VIEWS = [
  'final-composite',
  'source-color',
  'source-emission',
  'source-coverage',
  'source-depth',
  'object-id',
  'scene-depth',
  'depth-delta',
  'kuwahara',
  'bloom',
] as const;

export type ShowcaseEffectsDebugView =
  (typeof SHOWCASE_EFFECTS_DEBUG_VIEWS)[number];

export const DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW: ShowcaseEffectsDebugView =
  'final-composite';

export type ShowcaseSceneDepthEncoding = 'view' | 'hardware';

export interface ShowcaseEffectsSettings {
  enabled: boolean;
  finalKuwaharaStrength: number;
  finalKuwaharaRadiusPixels: number;
  selectiveBloomIntensity: number;
  selectiveBloomRadiusPixels: number;
}

export const DEFAULT_SHOWCASE_EFFECTS_SETTINGS: Readonly<ShowcaseEffectsSettings> =
  Object.freeze({
    enabled: true,
    finalKuwaharaStrength: 0,
    finalKuwaharaRadiusPixels: 2,
    selectiveBloomIntensity: 0,
    selectiveBloomRadiusPixels: 4,
  });

export interface ShowcaseEffectsPipelineOptions {
  name?: string;
  camera?: Camera | null;
  attachToCamera?: boolean;
  /**
   * Managed hardware depth requires this compositor to be camera post-process
   * index zero. Its input target is the beauty framebuffer, so every beauty
   * fragment (including custom cutouts/deformation) authors the sampled depth.
   */
  postProcessIndex?: number;
  sourceSamples?: number;
  settings?: Partial<ShowcaseEffectsSettings>;
  /**
   * Optional test/integration depth source. Production should omit this and
   * use the exact hardware depth attached to the first post-process input.
   */
  sceneDepth?: BaseTexture | (() => BaseTexture | null);
  sceneDepthEncoding?: ShowcaseSceneDepthEncoding;
}

export interface ShowcaseSourceRegistrationHooks {
  readonly renderPassId: number;
  readonly target: MultiRenderTarget;
  register(mesh: AbstractMesh, auxiliaryMaterial: Material): () => void;
  unregister(mesh: AbstractMesh): void;
}

interface SourceRegistration {
  mesh: AbstractMesh;
  material: Material;
}

const DEPTH_UNIFORM_NAMES = [
  'uCameraNearFar',
  'uReverseDepth',
  'uSceneDepthEncoding',
  'uHasSceneDepth',
  'uSourceMetadataPacked',
] as const;

const DEPTH_SAMPLER_NAMES = ['uSceneDepth'] as const;

const DEBUG_VIEW_INDEX: Record<ShowcaseEffectsDebugView, number> = {
  'final-composite': 0,
  'source-color': 1,
  'source-emission': 2,
  'source-coverage': 3,
  'source-depth': 4,
  'object-id': 5,
  'scene-depth': 6,
  'depth-delta': 7,
  kuwahara: 8,
  bloom: 9,
};

// Selective bloom is deliberately low-frequency. Keeping its extract and blur
// chain at quarter resolution preserves the full-resolution beauty/source
// depth contract while reducing those three full-screen passes to 1/16th of
// the display pixel count.
const SHOWCASE_BLOOM_RENDER_SCALE = 0.25;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function normalizeSettings(
  settings: Partial<ShowcaseEffectsSettings>,
  previous: ShowcaseEffectsSettings = {
    ...DEFAULT_SHOWCASE_EFFECTS_SETTINGS,
  },
): ShowcaseEffectsSettings {
  return {
    enabled: settings.enabled ?? previous.enabled,
    finalKuwaharaStrength: clamp(
      settings.finalKuwaharaStrength ?? previous.finalKuwaharaStrength,
      0,
      1,
    ),
    finalKuwaharaRadiusPixels: clamp(
      settings.finalKuwaharaRadiusPixels ??
        previous.finalKuwaharaRadiusPixels,
      0.5,
      8,
    ),
    selectiveBloomIntensity: clamp(
      settings.selectiveBloomIntensity ?? previous.selectiveBloomIntensity,
      0,
      8,
    ),
    selectiveBloomRadiusPixels: clamp(
      settings.selectiveBloomRadiusPixels ??
        previous.selectiveBloomRadiusPixels,
      0.5,
      16,
    ),
  };
}

export interface ShowcaseEffectsFilterTargetNeeds {
  color: boolean;
  emission: boolean;
}

/**
 * Full-resolution filter targets are optional storage, not baseline pipeline
 * resources. This pure predicate keeps their allocation and release policy
 * explicit and directly testable.
 */
export function showcaseEffectsFilterTargetNeeds(
  settings: Readonly<ShowcaseEffectsSettings>,
  debugView: ShowcaseEffectsDebugView,
): ShowcaseEffectsFilterTargetNeeds {
  if (!settings.enabled) return { color: false, emission: false };
  const finalFilter = settings.finalKuwaharaStrength > 0.001;
  const bloom =
    settings.selectiveBloomIntensity > 0.001 || debugView === 'bloom';
  return {
    color: finalFilter || debugView === 'kuwahara',
    emission: finalFilter && bloom,
  };
}

/**
 * Full source color is only needed by the final Kuwahara filter and its two
 * color diagnostics. Emission, coverage, depth, object ID, scene depth,
 * depth-delta, and bloom diagnostics all fit the compact bloom layout.
 */
export function showcaseEffectsSourceLayout(
  settings: Readonly<ShowcaseEffectsSettings>,
  debugView: ShowcaseEffectsDebugView,
): ShowcaseSourceLayout {
  return settings.finalKuwaharaStrength > 0.001 ||
    debugView === 'source-color' ||
    debugView === 'kuwahara'
    ? 'full'
    : 'bloom';
}

function renderTextureType(engine: AbstractEngine): number | null {
  const caps = engine.getCaps();
  if (
    caps.textureHalfFloatRender &&
    caps.textureHalfFloatLinearFiltering
  ) {
    return Constants.TEXTURETYPE_HALF_FLOAT;
  }
  if (caps.textureFloatRender && caps.textureFloatLinearFiltering) {
    return Constants.TEXTURETYPE_FLOAT;
  }
  return null;
}

function createEffectWrapper(
  engine: AbstractEngine,
  name: string,
  fragmentShader: string,
  uniforms: readonly string[],
  samplers: readonly string[],
  multiTarget = false,
): EffectWrapper {
  const wrapper = new EffectWrapper({
    name,
    engine,
    vertexShader: SHOWCASE_EFFECTS_FULLSCREEN_VERTEX,
    fragmentShader,
    uniformNames: [...uniforms],
    samplerNames: [...samplers],
    blockCompilation: multiTarget,
  });

  if (multiTarget) {
    wrapper.effect = engine.createEffect(
      {
        vertexSource: SHOWCASE_EFFECTS_FULLSCREEN_VERTEX,
        fragmentSource: fragmentShader,
        spectorName: name,
      },
      {
        attributes: ['position'],
        uniformsNames: [...uniforms],
        samplers: [...samplers],
        defines: '',
        fallbacks: null,
        onCompiled: null,
        onError: null,
        multiTarget: true,
      },
      engine,
    );
  }

  return wrapper;
}

/**
 * Owns the auxiliary painterly render and all material-selective screen-space
 * processing. The main beauty render remains authoritative for visibility:
 * source samples and propagated bloom are rejected against the exact hardware
 * depth attached to the first camera post-process input target.
 */
export class ShowcaseEffectsPipeline {
  readonly supported: boolean;
  readonly unsupportedReason: string | null;
  sourceTarget: MultiRenderTarget | null;
  readonly compositePostProcess: PostProcess | null;

  private readonly scene: Scene;
  private readonly engine: AbstractEngine;
  private readonly name: string;
  private readonly usesExternalSceneDepth: boolean;
  private readonly externalSceneDepth:
    | BaseTexture
    | (() => BaseTexture | null)
    | null;
  private readonly externalSceneDepthEncoding: ShowcaseSceneDepthEncoding;
  private readonly targetType: number | null;
  private readonly preciseDepthType: number | null;
  private readonly sourceSamples: number;
  private readonly registrations = new Map<number, SourceRegistration>();
  private readonly renderer: EffectRenderer | null;
  private filteredColorTarget: RenderTargetTexture | null = null;
  private filteredEmissionTarget: RenderTargetTexture | null = null;
  private readonly bloomTargetA: MultiRenderTarget | null;
  private readonly bloomTargetB: MultiRenderTarget | null;
  private readonly kuwaharaEffect: EffectWrapper | null;
  private readonly emissionKuwaharaEffect: EffectWrapper | null;
  private readonly bloomExtractEffect: EffectWrapper | null;
  private readonly bloomBlurHorizontalEffect: EffectWrapper | null;
  private readonly bloomBlurVerticalEffect: EffectWrapper | null;
  private readonly compositeEffect: EffectWrapper | null;

  private settings: ShowcaseEffectsSettings;
  private sourceLayout: ShowcaseSourceLayout = 'bloom';
  private debugView: ShowcaseEffectsDebugView =
    DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW;
  private requestedCamera: Camera | null = null;
  private requestedPostProcessIndex = 0;
  private attachedCamera: Camera | null = null;
  private width = 1;
  private height = 1;
  private disposed = false;
  private resizePending = false;
  private resizeObserver: Observer<AbstractEngine> | null = null;
  private sceneDepthAvailable = false;
  private lastKuwaharaReady = false;
  private lastEmissionKuwaharaReady = false;
  private lastBloomReady = false;

  constructor(scene: Scene, options: ShowcaseEffectsPipelineOptions = {}) {
    this.scene = scene;
    this.engine = scene.getEngine();
    this.name = options.name ?? 'showcase-effects';
    this.settings = normalizeSettings(options.settings ?? {});
    this.externalSceneDepth = options.sceneDepth ?? null;
    this.usesExternalSceneDepth = this.externalSceneDepth !== null;
    this.externalSceneDepthEncoding =
      options.sceneDepthEncoding ?? 'hardware';

    const caps = this.engine.getCaps();
    const requestedSourceSamples = clamp(options.sourceSamples ?? 1, 1, 4);
    const targetType = renderTextureType(this.engine);
    this.targetType = targetType;
    const preciseDepthType = caps.textureFloatRender
      ? Constants.TEXTURETYPE_FLOAT
      : null;
    this.preciseDepthType = preciseDepthType;
    this.sourceSamples = caps.supportFloatTexturesResolve
      ? Math.min(requestedSourceSamples, caps.maxMSAASamples)
      : 1;
    const webGlContext = (
      this.engine as AbstractEngine & { _gl?: WebGL2RenderingContext }
    )._gl;
    const webGLVersion = (
      this.engine as AbstractEngine & { webGLVersion?: number }
    ).webGLVersion;
    const maxColorAttachments =
      webGlContext &&
      webGLVersion !== undefined &&
      webGLVersion >= 2 &&
      typeof webGlContext.MAX_COLOR_ATTACHMENTS === 'number'
      ? (webGlContext.getParameter(
          webGlContext.MAX_COLOR_ATTACHMENTS,
        ) as number)
      : (caps.maxDrawBuffers ?? 0);
    const unsupportedReasons: string[] = [];
    if (webGLVersion !== undefined && webGLVersion < 2) {
      unsupportedReasons.push('WebGL 2 is required');
    }
    if (!caps.drawBuffersExtension) {
      unsupportedReasons.push('multiple render targets are unavailable');
    }
    if ((caps.maxDrawBuffers ?? 0) < SHOWCASE_SOURCE_ATTACHMENT_COUNT) {
      unsupportedReasons.push(
        `${SHOWCASE_SOURCE_ATTACHMENT_COUNT} draw buffers are required`,
      );
    }
    if (maxColorAttachments < SHOWCASE_SOURCE_ATTACHMENT_COUNT) {
      unsupportedReasons.push(
        `${SHOWCASE_SOURCE_ATTACHMENT_COUNT} color attachments are required`,
      );
    }
    if (targetType === null) {
      unsupportedReasons.push('floating-point render targets are unavailable');
    }
    if (preciseDepthType === null) {
      unsupportedReasons.push(
        'float32 render targets are required for 5 mm depth visibility',
      );
    }
    if (!caps.textureFloatLinearFiltering) {
      unsupportedReasons.push(
        'linear float sampling is required for paired coverage and depth',
      );
    }
    if (
      requestedSourceSamples > 1 &&
      !caps.supportFloatTexturesResolve
    ) {
      unsupportedReasons.push(
        'float texture resolve is required for multisampled source coverage',
      );
    }

    this.supported = unsupportedReasons.length === 0;
    this.unsupportedReason = this.supported
      ? null
      : unsupportedReasons.join('; ');

    if (
      !this.supported ||
      targetType === null ||
      preciseDepthType === null
    ) {
      this.sourceTarget = null;
      this.renderer = null;
      this.filteredColorTarget = null;
      this.filteredEmissionTarget = null;
      this.bloomTargetA = null;
      this.bloomTargetB = null;
      this.kuwaharaEffect = null;
      this.emissionKuwaharaEffect = null;
      this.bloomExtractEffect = null;
      this.bloomBlurHorizontalEffect = null;
      this.bloomBlurVerticalEffect = null;
      this.compositeEffect = null;
      this.compositePostProcess = null;
      return;
    }

    this.updateRenderSize();
    this.sourceLayout = showcaseEffectsSourceLayout(
      this.settings,
      this.debugView,
    );
    this.sourceTarget = this.createSourceTarget(this.sourceLayout);

    this.bloomTargetA = this.createBloomTarget(
      `${this.name}-bloom-a`,
      targetType,
      preciseDepthType,
    );
    this.bloomTargetB = this.createBloomTarget(
      `${this.name}-bloom-b`,
      targetType,
      preciseDepthType,
    );

    this.renderer = new EffectRenderer(this.engine);
    this.kuwaharaEffect = createEffectWrapper(
      this.engine,
      `${this.name}-kuwahara-effect`,
      SHOWCASE_EFFECTS_KUWAHARA_FRAGMENT,
      ['uRadiusUv', 'uStrength', ...DEPTH_UNIFORM_NAMES],
      [
        'uSourceColor',
        'uCoverage',
        'uSourceDepth',
        ...DEPTH_SAMPLER_NAMES,
      ],
    );
    this.emissionKuwaharaEffect = createEffectWrapper(
      this.engine,
      `${this.name}-emission-kuwahara-effect`,
      SHOWCASE_EFFECTS_KUWAHARA_FRAGMENT,
      ['uRadiusUv', 'uStrength', ...DEPTH_UNIFORM_NAMES],
      [
        'uSourceColor',
        'uCoverage',
        'uSourceDepth',
        ...DEPTH_SAMPLER_NAMES,
      ],
    );
    this.bloomExtractEffect = createEffectWrapper(
      this.engine,
      `${this.name}-bloom-extract-effect`,
      SHOWCASE_EFFECTS_BLOOM_EXTRACT_FRAGMENT,
      ['uEmissionIsPremultiplied', ...DEPTH_UNIFORM_NAMES],
      [
        'uEmission',
        'uCoverage',
        'uSourceDepth',
        ...DEPTH_SAMPLER_NAMES,
      ],
      true,
    );
    this.bloomBlurHorizontalEffect = createEffectWrapper(
      this.engine,
      `${this.name}-bloom-horizontal-effect`,
      SHOWCASE_EFFECTS_BLOOM_BLUR_FRAGMENT,
      ['uDirectionUv', 'uRadiusPixels', ...DEPTH_UNIFORM_NAMES],
      [
        'uBloomColor',
        'uBloomDepth',
        'uCoverage',
        'uSourceDepth',
        ...DEPTH_SAMPLER_NAMES,
      ],
      true,
    );
    this.bloomBlurVerticalEffect = createEffectWrapper(
      this.engine,
      `${this.name}-bloom-vertical-effect`,
      SHOWCASE_EFFECTS_BLOOM_BLUR_FRAGMENT,
      ['uDirectionUv', 'uRadiusPixels', ...DEPTH_UNIFORM_NAMES],
      [
        'uBloomColor',
        'uBloomDepth',
        'uCoverage',
        'uSourceDepth',
        ...DEPTH_SAMPLER_NAMES,
      ],
      true,
    );
    this.compositeEffect = createEffectWrapper(
      this.engine,
      `${this.name}-composite-effect`,
      SHOWCASE_EFFECTS_COMPOSITE_FRAGMENT,
      [
        'uEnabled',
        'uKuwaharaReady',
        'uBloomReady',
        'uBloomIntensity',
        'uDebugView',
        'uFullSource',
        ...DEPTH_UNIFORM_NAMES,
      ],
      [
        'textureSampler',
        'uSourceColor',
        'uEmission',
        'uCoverage',
        'uSourceDepth',
        'uObjectId',
        'uFilteredColor',
        'uBloomColor',
        'uBloomDepth',
        ...DEPTH_SAMPLER_NAMES,
      ],
    );

    this.bindEffects();
    this.compositePostProcess = new PostProcess(
      `${this.name}-composite`,
      '',
      {
        size: 1,
        engine: this.engine,
        samplingMode: Texture.BILINEAR_SAMPLINGMODE,
        textureType: targetType,
        textureFormat: Constants.TEXTUREFORMAT_RGBA,
        effectWrapper: this.compositeEffect,
      },
    );
    scene.addPostProcess(this.compositePostProcess);
    this.compositePostProcess.onSizeChangedObservable.add(() => {
      this.ensureManagedBeautyDepth(false);
    });
    this.compositePostProcess.onActivateObservable.add(() => {
      // Defensive fallback for the first allocation and context restoration.
      if (this.ensureManagedBeautyDepth(true)) {
        this.resizeTargetsIfNeeded();
      }
    });
    this.compositePostProcess.onApplyObservable.add((effect) => {
      this.renderAndBindComposite(effect);
    });

    this.resizeObserver = this.engine.onResizeObservable.add(() =>
      this.resize(),
    );

    const camera = options.camera ?? scene.activeCamera;
    if (camera && options.attachToCamera !== false) {
      this.attach(camera, options.postProcessIndex ?? 0);
    }
    this.syncEnabledState();
  }

  get sourceRenderPassId(): number | null {
    return this.sourceTarget?.renderPassId ?? null;
  }

  get sourceTextures(): readonly Texture[] {
    return this.sourceTarget?.textures ?? [];
  }

  get currentSettings(): Readonly<ShowcaseEffectsSettings> {
    return this.settings;
  }

  get currentDebugView(): ShowcaseEffectsDebugView {
    return this.debugView;
  }

  /**
   * True only while both the auxiliary MRT and composite post-process are
   * attached to the requested camera. Disabled pipelines retain their camera
   * request so post-process ordering can be restored without reactivating them.
   */
  get isActive(): boolean {
    return this.attachedCamera !== null;
  }

  get registrationHooks(): ShowcaseSourceRegistrationHooks | null {
    if (!this.sourceTarget) return null;
    return {
      renderPassId: this.sourceTarget.renderPassId,
      target: this.sourceTarget,
      register: (mesh, material) => this.registerMesh(mesh, material),
      unregister: (mesh) => this.unregisterMesh(mesh),
    };
  }

  registerMesh(mesh: AbstractMesh, auxiliaryMaterial: Material): () => void {
    if (!this.sourceTarget || this.disposed) return () => {};
    const previous = this.registrations.get(mesh.uniqueId);
    if (!previous) {
      this.sourceTarget.renderList?.push(mesh);
    }
    this.registrations.set(mesh.uniqueId, {
      mesh,
      material: auxiliaryMaterial,
    });
    this.sourceTarget.setMaterialForRendering(mesh, auxiliaryMaterial);
    return () => this.unregisterMesh(mesh);
  }

  unregisterMesh(mesh: AbstractMesh): void {
    if (!this.sourceTarget) return;
    this.registrations.delete(mesh.uniqueId);
    const renderList = this.sourceTarget.renderList;
    if (renderList) {
      const index = renderList.indexOf(mesh);
      if (index >= 0) renderList.splice(index, 1);
    }
    this.sourceTarget.setMaterialForRendering(mesh, undefined);
  }

  setSettings(settings: Partial<ShowcaseEffectsSettings>): void {
    const wasEnabled = this.settings.enabled;
    this.settings = normalizeSettings(settings, this.settings);
    this.syncSourceLayout();
    this.releaseUnusedFilterTargets();
    if (
      this.settings.enabled !== wasEnabled ||
      (this.settings.enabled &&
        !this.attachedCamera &&
        this.requestedCamera !== null)
    ) {
      this.syncEnabledState();
    }
  }

  setEnabled(enabled: boolean): void {
    this.setSettings({ enabled });
  }

  /** Alias that makes the render-lifecycle consequence explicit to callers. */
  setActive(active: boolean): void {
    this.setEnabled(active);
  }

  setDebugView(debugView: ShowcaseEffectsDebugView): void {
    if (debugView === this.debugView) return;
    this.debugView = debugView;
    this.syncSourceLayout();
    this.releaseUnusedFilterTargets();
  }

  attach(camera: Camera, postProcessIndex = 0): boolean {
    if (!this.compositePostProcess || this.disposed) return false;
    if (!this.usesExternalSceneDepth && postProcessIndex !== 0) {
      throw new RangeError(
        'Managed showcase depth requires the composite post-process at camera index 0',
      );
    }
    // Remember the desired camera even while disabled. DefaultRenderingPipeline
    // rebuilds can therefore call attach() to restore ordering without making
    // an inactive showcase pipeline start rendering again.
    this.requestedCamera = camera;
    this.requestedPostProcessIndex = postProcessIndex;
    if (!this.settings.enabled) {
      this.detachActive(true);
      return true;
    }

    // An explicit attach is also an ordering request. Reinsert the PP at the
    // requested index, but keep the source refresh state unchanged.
    this.detachActive(false);
    return this.activateRequestedCamera();
  }

  detach(): void {
    this.requestedCamera = null;
    this.requestedPostProcessIndex = 0;
    this.detachActive(true);
    this.releaseAllFilterTargets();
  }

  resize(): void {
    if (this.disposed || !this.sourceTarget) return;
    if (!this.isActive) {
      this.resizePending = true;
      return;
    }
    this.resizeTargetsIfNeeded();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detach();

    if (this.sourceTarget) {
      for (const { mesh } of this.registrations.values()) {
        this.sourceTarget.setMaterialForRendering(mesh, undefined);
      }
    }
    this.registrations.clear();
    if (this.resizeObserver) {
      this.engine.onResizeObservable.remove(this.resizeObserver);
      this.resizeObserver = null;
    }

    if (this.compositePostProcess) {
      this.scene.removePostProcess(this.compositePostProcess);
      this.compositePostProcess.dispose();
    }
    this.kuwaharaEffect?.dispose();
    this.emissionKuwaharaEffect?.dispose();
    this.bloomExtractEffect?.dispose();
    this.bloomBlurHorizontalEffect?.dispose();
    this.bloomBlurVerticalEffect?.dispose();
    // The PostProcess owns (but does not dispose) its externally supplied
    // EffectWrapper, so release it explicitly after disposing the PP.
    this.compositeEffect?.dispose();
    this.renderer?.dispose();
    this.filteredColorTarget?.dispose();
    this.filteredEmissionTarget?.dispose();
    this.bloomTargetA?.dispose();
    this.bloomTargetB?.dispose();
    this.sourceTarget?.dispose();
  }

  private createSourceTarget(
    layout: ShowcaseSourceLayout,
  ): MultiRenderTarget | null {
    if (this.targetType === null || this.preciseDepthType === null) {
      return null;
    }

    const full = layout === 'full';
    const attachmentCount = full
      ? SHOWCASE_SOURCE_ATTACHMENT_COUNT
      : SHOWCASE_BLOOM_SOURCE_ATTACHMENT_COUNT;
    const types = full
      ? [
          this.targetType,
          this.targetType,
          this.targetType,
          this.preciseDepthType,
          this.targetType,
        ]
      : [this.targetType, this.preciseDepthType];
    const formats = full
      ? [
          Constants.TEXTUREFORMAT_RGBA,
          Constants.TEXTUREFORMAT_RGBA,
          Constants.TEXTUREFORMAT_R,
          Constants.TEXTUREFORMAT_R,
          Constants.TEXTUREFORMAT_R,
        ]
      : [
          Constants.TEXTUREFORMAT_RGBA,
          // R = coverage-weighted depth, G = coverage. The weighted object ID
          // occupies alpha on the RGBA16F emission attachment.
          Constants.TEXTUREFORMAT_RG,
        ];
    const target = new MultiRenderTarget(
      `${this.name}-source-${layout}`,
      { width: this.width, height: this.height },
      attachmentCount,
      this.scene,
      {
        generateMipMaps: false,
        generateDepthBuffer: true,
        generateStencilBuffer: false,
        defaultType: this.targetType,
        types,
        formats,
        samplingModes: new Array<number>(attachmentCount).fill(
          Texture.BILINEAR_SAMPLINGMODE,
        ),
        samples: this.sourceSamples,
        drawOnlyOnFirstAttachmentByDefault: false,
      },
      full
        ? ['color', 'emission', 'coverage', 'view-depth', 'object-id']
        : ['emission-object-id', 'depth-coverage'],
    );
    target.clearColor = new Color4(0, 0, 0, 0);
    target.renderList = [];
    target.renderParticles = false;
    target.renderSprites = false;
    target.ignoreCameraViewport = true;
    target.refreshRate = this.attachedCamera
      ? RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME
      : RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    return target;
  }

  private createBloomTarget(
    name: string,
    colorType: number,
    depthType: number,
  ): MultiRenderTarget {
    const size = this.bloomRenderSize();
    const target = new MultiRenderTarget(name, size, 2, this.scene, {
      generateMipMaps: false,
      generateDepthBuffer: false,
      generateStencilBuffer: false,
      defaultType: colorType,
      types: [colorType, depthType],
      formats: [Constants.TEXTUREFORMAT_RGBA, Constants.TEXTUREFORMAT_RG],
      samplingModes: [
        Texture.BILINEAR_SAMPLINGMODE,
        Texture.BILINEAR_SAMPLINGMODE,
      ],
      drawOnlyOnFirstAttachmentByDefault: false,
    });
    target.clearColor = new Color4(0, 0, 0, 0);
    target.noPrePassRenderer = true;
    return target;
  }

  private bloomRenderSize(): { width: number; height: number } {
    return {
      width: Math.max(
        1,
        Math.ceil(this.width * SHOWCASE_BLOOM_RENDER_SCALE),
      ),
      height: Math.max(
        1,
        Math.ceil(this.height * SHOWCASE_BLOOM_RENDER_SCALE),
      ),
    };
  }

  private updateRenderSize(): void {
    this.width = Math.max(1, this.engine.getRenderWidth());
    this.height = Math.max(1, this.engine.getRenderHeight());
  }

  private syncSourceLayout(): void {
    if (this.disposed || !this.supported) return;
    const nextLayout = showcaseEffectsSourceLayout(
      this.settings,
      this.debugView,
    );
    if (nextLayout === this.sourceLayout) return;

    const previousTarget = this.sourceTarget;
    const nextTarget = this.createSourceTarget(nextLayout);
    if (!nextTarget) return;

    const camera = this.attachedCamera;
    const previousIndex =
      camera && previousTarget
        ? camera.customRenderTargets.indexOf(previousTarget)
        : -1;
    if (camera && previousIndex >= 0) {
      camera.customRenderTargets.splice(previousIndex, 1);
    }
    if (previousTarget) {
      previousTarget.activeCamera = null;
      for (const { mesh } of this.registrations.values()) {
        previousTarget.setMaterialForRendering(mesh, undefined);
      }
    }

    this.sourceTarget = nextTarget;
    this.sourceLayout = nextLayout;
    for (const { mesh, material } of this.registrations.values()) {
      nextTarget.renderList?.push(mesh);
      nextTarget.setMaterialForRendering(mesh, material);
    }

    if (camera) {
      nextTarget.activeCamera = camera;
      nextTarget.refreshRate =
        RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;
      const insertionIndex =
        previousIndex >= 0
          ? Math.min(previousIndex, camera.customRenderTargets.length)
          : camera.customRenderTargets.length;
      camera.customRenderTargets.splice(insertionIndex, 0, nextTarget);
    }
    previousTarget?.dispose();
  }

  private resizeTargetsIfNeeded(): void {
    if (!this.sourceTarget) return;
    const width = Math.max(1, this.engine.getRenderWidth());
    const height = Math.max(1, this.engine.getRenderHeight());
    if (width === this.width && height === this.height) {
      this.resizePending = false;
      return;
    }

    this.width = width;
    this.height = height;
    this.sourceTarget.resize({ width, height });
    this.filteredColorTarget?.resize({ width, height });
    this.filteredEmissionTarget?.resize({ width, height });
    const bloomSize = this.bloomRenderSize();
    this.bloomTargetA?.resize(bloomSize);
    this.bloomTargetB?.resize(bloomSize);
    this.resizePending = false;
  }

  private syncEnabledState(): void {
    if (this.settings.enabled) {
      if (!this.attachedCamera) this.activateRequestedCamera();
      return;
    }
    this.detachActive(true);
    this.releaseAllFilterTargets();
  }

  private activateRequestedCamera(): boolean {
    const camera = this.requestedCamera;
    if (
      !camera ||
      !this.compositePostProcess ||
      !this.sourceTarget ||
      this.disposed ||
      !this.settings.enabled
    ) {
      return false;
    }

    this.resizeTargetsIfNeeded();
    this.setSourceTargetActive(true);
    camera.attachPostProcess(
      this.compositePostProcess,
      this.requestedPostProcessIndex,
    );
    this.attachedCamera = camera;
    this.sourceTarget.activeCamera = camera;
    if (!camera.customRenderTargets.includes(this.sourceTarget)) {
      // Camera targets are gathered after material-owned targets such as
      // reflection probes, but still complete before the beauty draw.
      camera.customRenderTargets.push(this.sourceTarget);
    }
    return true;
  }

  private detachActive(pauseSource: boolean): void {
    const camera = this.attachedCamera;
    if (camera && this.sourceTarget) {
      const targetIndex = camera.customRenderTargets.indexOf(
        this.sourceTarget,
      );
      if (targetIndex >= 0) {
        camera.customRenderTargets.splice(targetIndex, 1);
      }
      this.sourceTarget.activeCamera = null;
    }
    if (camera && this.compositePostProcess) {
      camera.detachPostProcess(this.compositePostProcess);
    }
    this.attachedCamera = null;
    this.lastKuwaharaReady = false;
    this.lastEmissionKuwaharaReady = false;
    this.lastBloomReady = false;
    if (pauseSource) this.setSourceTargetActive(false);
  }

  private setSourceTargetActive(active: boolean): void {
    if (!this.sourceTarget) return;
    const refreshRate = active
      ? RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME
      : RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    if (this.sourceTarget.refreshRate !== refreshRate) {
      // Babylon's refreshRate setter resets its counter. Assign only at a real
      // lifecycle transition; inactive targets are detached before this call.
      this.sourceTarget.refreshRate = refreshRate;
    }
  }

  private createFullResolutionFilterTarget(
    suffix: string,
  ): RenderTargetTexture | null {
    if (this.targetType === null) return null;
    const target = new RenderTargetTexture(
      `${this.name}-${suffix}`,
      { width: this.width, height: this.height },
      this.scene,
      {
        generateMipMaps: false,
        doNotChangeAspectRatio: true,
        type: this.targetType,
        format: Constants.TEXTUREFORMAT_RGBA,
        samplingMode: Texture.BILINEAR_SAMPLINGMODE,
        generateDepthBuffer: false,
        generateStencilBuffer: false,
      },
    );
    target.noPrePassRenderer = true;
    return target;
  }

  private ensureFilteredColorTarget(): RenderTargetTexture | null {
    this.filteredColorTarget ??=
      this.createFullResolutionFilterTarget('kuwahara');
    return this.filteredColorTarget;
  }

  private ensureFilteredEmissionTarget(): RenderTargetTexture | null {
    this.filteredEmissionTarget ??=
      this.createFullResolutionFilterTarget('emission-kuwahara');
    return this.filteredEmissionTarget;
  }

  private releaseUnusedFilterTargets(): void {
    const needs = showcaseEffectsFilterTargetNeeds(
      this.settings,
      this.debugView,
    );
    if (!needs.color) {
      this.filteredColorTarget?.dispose();
      this.filteredColorTarget = null;
    }
    if (!needs.emission) {
      this.filteredEmissionTarget?.dispose();
      this.filteredEmissionTarget = null;
    }
  }

  private releaseAllFilterTargets(): void {
    this.filteredColorTarget?.dispose();
    this.filteredColorTarget = null;
    this.filteredEmissionTarget?.dispose();
    this.filteredEmissionTarget = null;
  }

  private sourceColorTexture(): Texture | null {
    if (!this.sourceTarget) return null;
    return this.sourceTarget.textures[
      this.sourceLayout === 'full'
        ? ShowcaseSourceAttachment.Color
        : ShowcaseBloomSourceAttachment.Metadata
    ] ?? null;
  }

  private sourceEmissionTexture(): Texture | null {
    if (!this.sourceTarget) return null;
    return this.sourceTarget.textures[
      this.sourceLayout === 'full'
        ? ShowcaseSourceAttachment.Emission
        : ShowcaseBloomSourceAttachment.Emission
    ] ?? null;
  }

  private sourceMetadataTexture(): Texture | null {
    if (!this.sourceTarget) return null;
    return this.sourceTarget.textures[
      this.sourceLayout === 'full'
        ? ShowcaseSourceAttachment.Coverage
        : ShowcaseBloomSourceAttachment.Metadata
    ] ?? null;
  }

  private sourceDepthTexture(): Texture | null {
    if (!this.sourceTarget) return null;
    return this.sourceTarget.textures[
      this.sourceLayout === 'full'
        ? ShowcaseSourceAttachment.ViewDepth
        : ShowcaseBloomSourceAttachment.Metadata
    ] ?? null;
  }

  private sourceObjectIdTexture(): Texture | null {
    if (!this.sourceTarget) return null;
    return this.sourceTarget.textures[
      this.sourceLayout === 'full'
        ? ShowcaseSourceAttachment.ObjectId
        : ShowcaseBloomSourceAttachment.Emission
    ] ?? null;
  }

  private bindEffects(): void {
    if (
      !this.sourceTarget ||
      !this.kuwaharaEffect ||
      !this.emissionKuwaharaEffect ||
      !this.bloomExtractEffect ||
      !this.bloomBlurHorizontalEffect ||
      !this.bloomBlurVerticalEffect
    ) {
      return;
    }

    this.kuwaharaEffect.onApplyObservable.add(() => {
      const effect = this.kuwaharaEffect!.effect;
      effect.setTexture(
        'uSourceColor',
        this.sourceColorTexture(),
      );
      effect.setTexture(
        'uCoverage',
        this.sourceMetadataTexture(),
      );
      effect.setTexture(
        'uSourceDepth',
        this.sourceDepthTexture(),
      );
      effect.setFloat2(
        'uRadiusUv',
        this.settings.finalKuwaharaRadiusPixels /
          this.displayRenderSize().width,
        this.settings.finalKuwaharaRadiusPixels /
          this.displayRenderSize().height,
      );
      effect.setFloat('uStrength', this.settings.finalKuwaharaStrength);
      this.bindDepth(effect);
    });
    this.emissionKuwaharaEffect.onApplyObservable.add(() => {
      const effect = this.emissionKuwaharaEffect!.effect;
      effect.setTexture(
        'uSourceColor',
        this.sourceEmissionTexture(),
      );
      effect.setTexture(
        'uCoverage',
        this.sourceMetadataTexture(),
      );
      effect.setTexture(
        'uSourceDepth',
        this.sourceDepthTexture(),
      );
      const displaySize = this.displayRenderSize();
      effect.setFloat2(
        'uRadiusUv',
        this.settings.finalKuwaharaRadiusPixels / displaySize.width,
        this.settings.finalKuwaharaRadiusPixels / displaySize.height,
      );
      effect.setFloat('uStrength', this.settings.finalKuwaharaStrength);
      this.bindDepth(effect);
    });

    this.bloomExtractEffect.onApplyObservable.add(() => {
      const effect = this.bloomExtractEffect!.effect;
      effect.setTexture(
        'uEmission',
        this.lastEmissionKuwaharaReady
          ? this.filteredEmissionTarget!
          : this.sourceEmissionTexture(),
      );
      effect.setFloat(
        'uEmissionIsPremultiplied',
        this.lastEmissionKuwaharaReady ? 0 : 1,
      );
      this.bindSourceMetadata(effect);
      this.bindDepth(effect);
    });

    const bindBlur = (
      wrapper: EffectWrapper,
      input: MultiRenderTarget,
      horizontal: boolean,
    ): void => {
      wrapper.onApplyObservable.add(() => {
        const effect = wrapper.effect;
        effect.setTexture('uBloomColor', input.textures[0]!);
        effect.setTexture('uBloomDepth', input.textures[1]!);
        this.bindSourceMetadata(effect);
        const bloomSize = this.bloomRenderSize();
        effect.setFloat2(
          'uDirectionUv',
          horizontal ? 1 / bloomSize.width : 0,
          horizontal ? 0 : 1 / bloomSize.height,
        );
        effect.setFloat(
          'uRadiusPixels',
          this.settings.selectiveBloomRadiusPixels *
            (horizontal
              ? this.width / this.displayRenderSize().width
              : this.height / this.displayRenderSize().height) *
            SHOWCASE_BLOOM_RENDER_SCALE,
        );
        this.bindDepth(effect);
      });
    };
    bindBlur(this.bloomBlurHorizontalEffect, this.bloomTargetA!, true);
    bindBlur(this.bloomBlurVerticalEffect, this.bloomTargetB!, false);
  }

  private bindSourceMetadata(effect: Effect): void {
    if (!this.sourceTarget) return;
    effect.setTexture('uCoverage', this.sourceMetadataTexture());
    effect.setTexture('uSourceDepth', this.sourceDepthTexture());
  }

  private displayRenderSize(): { width: number; height: number } {
    const clientRect = this.engine.getRenderingCanvasClientRect();
    return {
      width: Math.max(clientRect?.width ?? this.width, 1),
      height: Math.max(clientRect?.height ?? this.height, 1),
    };
  }

  private bindDepth(effect: Effect): void {
    const camera = this.attachedCamera ?? this.scene.activeCamera;
    const near = Math.max(camera?.minZ ?? 0.1, 0.000001);
    const far = Math.max(camera?.maxZ ?? 1200, near + 0.000001);
    effect.setFloat2('uCameraNearFar', near, far);
    effect.setFloat(
      'uReverseDepth',
      this.engine.useReverseDepthBuffer ? 1 : 0,
    );
    effect.setFloat(
      'uSceneDepthEncoding',
      this.usesExternalSceneDepth &&
        this.externalSceneDepthEncoding === 'view'
        ? 0
        : 1,
    );
    effect.setFloat(
      'uSourceMetadataPacked',
      this.sourceLayout === 'bloom' ? 1 : 0,
    );

    if (this.usesExternalSceneDepth) {
      const texture =
        typeof this.externalSceneDepth === 'function'
          ? this.externalSceneDepth()
          : this.externalSceneDepth;
      this.sceneDepthAvailable = texture !== null;
      effect.setTexture(
        'uSceneDepth',
        texture ??
          this.sourceMetadataTexture(),
      );
    } else if (!this.prePassIsActive()) {
      const depthTexture =
        this.compositePostProcess?.inputTexture.depthStencilTexture ?? null;
      this.sceneDepthAvailable = depthTexture !== null;
      effect._bindTexture('uSceneDepth', depthTexture);
    } else {
      this.sceneDepthAvailable = false;
      effect.setTexture(
        'uSceneDepth',
        this.sourceMetadataTexture(),
      );
    }
    effect.setFloat('uHasSceneDepth', this.sceneDepthAvailable ? 1 : 0);
  }

  private renderAndBindComposite(effect: Effect): void {
    if (
      !this.renderer ||
      !this.sourceTarget ||
      !this.bloomTargetA ||
      !this.bloomTargetB ||
      !this.kuwaharaEffect ||
      !this.emissionKuwaharaEffect ||
      !this.bloomExtractEffect ||
      !this.bloomBlurHorizontalEffect ||
      !this.bloomBlurVerticalEffect
    ) {
      return;
    }

    const depthUsable = this.hasUsableSceneDepth();
    const filterTargetNeeds = showcaseEffectsFilterTargetNeeds(
      this.settings,
      this.debugView,
    );
    const wantsKuwahara = depthUsable && filterTargetNeeds.color;
    const wantsBloom =
      this.settings.enabled &&
      depthUsable &&
      (this.settings.selectiveBloomIntensity > 0.001 ||
        this.debugView === 'bloom');

    const filteredColorTarget = wantsKuwahara
      ? this.ensureFilteredColorTarget()
      : null;
    this.lastKuwaharaReady =
      filteredColorTarget !== null && this.kuwaharaEffect.isReady();
    if (this.lastKuwaharaReady && filteredColorTarget) {
      this.renderer.render(this.kuwaharaEffect, filteredColorTarget);
    }

    const filteredEmissionTarget =
      wantsBloom && filterTargetNeeds.emission
        ? this.ensureFilteredEmissionTarget()
        : null;
    this.lastEmissionKuwaharaReady =
      filteredEmissionTarget !== null &&
      this.emissionKuwaharaEffect.isReady();
    if (this.lastEmissionKuwaharaReady && filteredEmissionTarget) {
      // The material's final Kuwahara pass precedes selective bloom, so the
      // regular and exaggerated specular emission follows the same filter.
      this.renderer.render(
        this.emissionKuwaharaEffect,
        filteredEmissionTarget,
      );
    }

    this.lastBloomReady =
      wantsBloom &&
      this.bloomExtractEffect.isReady() &&
      this.bloomBlurHorizontalEffect.isReady() &&
      this.bloomBlurVerticalEffect.isReady();
    if (this.lastBloomReady) {
      this.renderer.render(this.bloomExtractEffect, this.bloomTargetA);
      this.renderer.render(
        this.bloomBlurHorizontalEffect,
        this.bloomTargetB,
      );
      this.renderer.render(this.bloomBlurVerticalEffect, this.bloomTargetA);
    }

    // EffectRenderer binds and unbinds its own RTTs. Restore the target and
    // active effect selected by PostProcessManager before it draws this PP.
    const output = this.compositePostProcess?._outputTexture ?? null;
    if (output) {
      this.engine.bindFramebuffer(output);
    } else {
      this.engine.restoreDefaultFramebuffer();
    }
    this.engine.enableEffect(effect);
    this.engine.setState(false);
    this.engine.setDepthBuffer(false);
    this.engine.setDepthWrite(false);
    this.engine.setAlphaMode(
      this.compositePostProcess?.alphaMode ?? Constants.ALPHA_DISABLE,
    );
    if (this.compositePostProcess) {
      // PostProcess.apply bound beauty before this callback. Auxiliary draws
      // reuse texture units, so explicitly restore the authoritative beauty
      // input after returning to the composite effect.
      effect._bindTexture(
        'textureSampler',
        this.compositePostProcess.inputTexture.texture,
      );
    }

    effect.setTexture('uSourceColor', this.sourceColorTexture());
    effect.setTexture('uEmission', this.sourceEmissionTexture());
    effect.setTexture('uCoverage', this.sourceMetadataTexture());
    effect.setTexture('uSourceDepth', this.sourceDepthTexture());
    effect.setTexture('uObjectId', this.sourceObjectIdTexture());
    effect.setTexture(
      'uFilteredColor',
      this.filteredColorTarget ?? this.sourceColorTexture(),
    );
    effect.setTexture('uBloomColor', this.bloomTargetA.textures[0]!);
    effect.setTexture('uBloomDepth', this.bloomTargetA.textures[1]!);
    this.bindDepth(effect);
    effect.setFloat(
      'uEnabled',
      this.settings.enabled && this.sceneDepthAvailable ? 1 : 0,
    );
    effect.setFloat('uKuwaharaReady', this.lastKuwaharaReady ? 1 : 0);
    effect.setFloat('uBloomReady', this.lastBloomReady ? 1 : 0);
    effect.setFloat(
      'uBloomIntensity',
      this.settings.selectiveBloomIntensity,
    );
    effect.setFloat('uDebugView', DEBUG_VIEW_INDEX[this.debugView]);
    effect.setFloat('uFullSource', this.sourceLayout === 'full' ? 1 : 0);
  }

  /**
   * Creates a raw, nearest-sampled depth-stencil attachment on the first
   * post-process input. Called on resize before Babylon binds the target, with
   * a defensive activation-time repair for context restoration.
   */
  private ensureManagedBeautyDepth(rebindIfCreated: boolean): boolean {
    if (this.usesExternalSceneDepth || !this.compositePostProcess) return false;
    if (this.prePassIsActive()) return false;
    const input = this.compositePostProcess.inputTexture;
    if (input.depthStencilTexture) return false;

    const label = `${this.name}-beauty-depth-stencil`;
    try {
      input.createDepthStencilTexture(
        0,
        false,
        true,
        1,
        Constants.TEXTUREFORMAT_DEPTH24UNORM_STENCIL8,
        label,
      );
    } catch {
      input.createDepthStencilTexture(
        0,
        false,
        true,
        1,
        Constants.TEXTUREFORMAT_DEPTH32FLOAT_STENCIL8,
        label,
      );
    }
    if (rebindIfCreated) {
      this.engine.bindFramebuffer(input);
    }
    return true;
  }

  private prePassIsActive(): boolean {
    return (
      (
        this.scene as Scene & {
          prePassRenderer?: { enabled: boolean } | null;
        }
      ).prePassRenderer?.enabled ?? false
    );
  }

  private hasUsableSceneDepth(): boolean {
    if (this.usesExternalSceneDepth) {
      return (
        (typeof this.externalSceneDepth === 'function'
          ? this.externalSceneDepth()
          : this.externalSceneDepth) !== null
      );
    }
    return (
      !this.prePassIsActive() &&
      this.compositePostProcess?.inputTexture.depthStencilTexture != null
    );
  }
}
