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
  readonly sourceTarget: MultiRenderTarget | null;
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
  private readonly registrations = new Map<number, SourceRegistration>();
  private readonly renderer: EffectRenderer | null;
  private readonly filteredColorTarget: RenderTargetTexture | null;
  private readonly filteredEmissionTarget: RenderTargetTexture | null;
  private readonly bloomTargetA: MultiRenderTarget | null;
  private readonly bloomTargetB: MultiRenderTarget | null;
  private readonly kuwaharaEffect: EffectWrapper | null;
  private readonly emissionKuwaharaEffect: EffectWrapper | null;
  private readonly bloomExtractEffect: EffectWrapper | null;
  private readonly bloomBlurHorizontalEffect: EffectWrapper | null;
  private readonly bloomBlurVerticalEffect: EffectWrapper | null;
  private readonly compositeEffect: EffectWrapper | null;

  private settings: ShowcaseEffectsSettings;
  private debugView: ShowcaseEffectsDebugView =
    DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW;
  private attachedCamera: Camera | null = null;
  private width = 1;
  private height = 1;
  private disposed = false;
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
    const requestedSourceSamples = clamp(options.sourceSamples ?? 4, 1, 4);
    const targetType = renderTextureType(this.engine);
    const preciseDepthType = caps.textureFloatRender
      ? Constants.TEXTURETYPE_FLOAT
      : null;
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
    const samplingModes = new Array<number>(
      SHOWCASE_SOURCE_ATTACHMENT_COUNT,
    ).fill(Texture.BILINEAR_SAMPLINGMODE);
    const types = [
      targetType,
      targetType,
      targetType,
      preciseDepthType,
      targetType,
    ];
    const formats = [
      Constants.TEXTUREFORMAT_RGBA,
      Constants.TEXTUREFORMAT_RGBA,
      Constants.TEXTUREFORMAT_R,
      Constants.TEXTUREFORMAT_R,
      Constants.TEXTUREFORMAT_R,
    ];
    const samples = caps.supportFloatTexturesResolve
      ? Math.min(requestedSourceSamples, caps.maxMSAASamples)
      : 1;

    this.sourceTarget = new MultiRenderTarget(
      `${this.name}-source`,
      { width: this.width, height: this.height },
      SHOWCASE_SOURCE_ATTACHMENT_COUNT,
      scene,
      {
        generateMipMaps: false,
        generateDepthBuffer: true,
        generateStencilBuffer: false,
        defaultType: targetType,
        types,
        formats,
        samplingModes,
        samples,
        drawOnlyOnFirstAttachmentByDefault: false,
      },
      ['color', 'emission', 'coverage', 'view-depth', 'object-id'],
    );
    this.sourceTarget.clearColor = new Color4(0, 0, 0, 0);
    this.sourceTarget.renderList = [];
    this.sourceTarget.renderParticles = false;
    this.sourceTarget.renderSprites = false;
    this.sourceTarget.ignoreCameraViewport = true;
    this.sourceTarget.refreshRate =
      RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;

    this.filteredColorTarget = new RenderTargetTexture(
      `${this.name}-kuwahara`,
      { width: this.width, height: this.height },
      scene,
      {
        generateMipMaps: false,
        doNotChangeAspectRatio: true,
        type: targetType,
        format: Constants.TEXTUREFORMAT_RGBA,
        samplingMode: Texture.BILINEAR_SAMPLINGMODE,
        generateDepthBuffer: false,
        generateStencilBuffer: false,
      },
    );
    this.filteredColorTarget.noPrePassRenderer = true;
    this.filteredEmissionTarget = new RenderTargetTexture(
      `${this.name}-emission-kuwahara`,
      { width: this.width, height: this.height },
      scene,
      {
        generateMipMaps: false,
        doNotChangeAspectRatio: true,
        type: targetType,
        format: Constants.TEXTUREFORMAT_RGBA,
        samplingMode: Texture.BILINEAR_SAMPLINGMODE,
        generateDepthBuffer: false,
        generateStencilBuffer: false,
      },
    );
    this.filteredEmissionTarget.noPrePassRenderer = true;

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
        this.updateRenderSize();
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
    this.updateEnabledState();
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
    this.sourceTarget.resetRefreshCounter();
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
    this.settings = normalizeSettings(settings, this.settings);
    this.updateEnabledState();
  }

  setEnabled(enabled: boolean): void {
    this.setSettings({ enabled });
  }

  setDebugView(debugView: ShowcaseEffectsDebugView): void {
    this.debugView = debugView;
    if (debugView !== DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW) {
      this.sourceTarget?.resetRefreshCounter();
    }
  }

  attach(camera: Camera, postProcessIndex = 0): boolean {
    if (!this.compositePostProcess || this.disposed) return false;
    if (!this.usesExternalSceneDepth && postProcessIndex !== 0) {
      throw new RangeError(
        'Managed showcase depth requires the composite post-process at camera index 0',
      );
    }
    this.detach();
    camera.attachPostProcess(this.compositePostProcess, postProcessIndex);
    this.attachedCamera = camera;
    if (this.sourceTarget) {
      this.sourceTarget.activeCamera = camera;
      if (!camera.customRenderTargets.includes(this.sourceTarget)) {
        // Camera targets are gathered after material-owned targets such as
        // reflection probes, but still complete before the beauty draw.
        camera.customRenderTargets.push(this.sourceTarget);
      }
    }
    return true;
  }

  detach(): void {
    if (this.attachedCamera && this.sourceTarget) {
      const targetIndex = this.attachedCamera.customRenderTargets.indexOf(
        this.sourceTarget,
      );
      if (targetIndex >= 0) {
        this.attachedCamera.customRenderTargets.splice(targetIndex, 1);
      }
    }
    if (this.attachedCamera && this.compositePostProcess) {
      this.attachedCamera.detachPostProcess(this.compositePostProcess);
    }
    this.attachedCamera = null;
  }

  resize(): void {
    if (this.disposed || !this.sourceTarget) return;
    this.updateRenderSize();
    this.sourceTarget.resize({ width: this.width, height: this.height });
    this.filteredColorTarget?.resize({
      width: this.width,
      height: this.height,
    });
    this.filteredEmissionTarget?.resize({
      width: this.width,
      height: this.height,
    });
    const halfSize = this.halfRenderSize();
    this.bloomTargetA?.resize(halfSize);
    this.bloomTargetB?.resize(halfSize);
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

  private createBloomTarget(
    name: string,
    colorType: number,
    depthType: number,
  ): MultiRenderTarget {
    const size = this.halfRenderSize();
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

  private halfRenderSize(): { width: number; height: number } {
    return {
      width: Math.max(1, Math.ceil(this.width * 0.5)),
      height: Math.max(1, Math.ceil(this.height * 0.5)),
    };
  }

  private updateRenderSize(): void {
    this.width = Math.max(1, this.engine.getRenderWidth());
    this.height = Math.max(1, this.engine.getRenderHeight());
  }

  private updateEnabledState(): void {
    if (!this.sourceTarget) return;
    this.sourceTarget.refreshRate = this.settings.enabled
      ? RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME
      : RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    if (this.settings.enabled) this.sourceTarget.resetRefreshCounter();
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
        this.sourceTarget!.textures[ShowcaseSourceAttachment.Color]!,
      );
      effect.setTexture(
        'uCoverage',
        this.sourceTarget!.textures[ShowcaseSourceAttachment.Coverage]!,
      );
      effect.setTexture(
        'uSourceDepth',
        this.sourceTarget!.textures[ShowcaseSourceAttachment.ViewDepth]!,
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
        this.sourceTarget!.textures[ShowcaseSourceAttachment.Emission]!,
      );
      effect.setTexture(
        'uCoverage',
        this.sourceTarget!.textures[ShowcaseSourceAttachment.Coverage]!,
      );
      effect.setTexture(
        'uSourceDepth',
        this.sourceTarget!.textures[ShowcaseSourceAttachment.ViewDepth]!,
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
          : this.sourceTarget!.textures[ShowcaseSourceAttachment.Emission]!,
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
        const halfSize = this.halfRenderSize();
        effect.setFloat2(
          'uDirectionUv',
          horizontal ? 1 / halfSize.width : 0,
          horizontal ? 0 : 1 / halfSize.height,
        );
        effect.setFloat(
          'uRadiusPixels',
          this.settings.selectiveBloomRadiusPixels *
            (horizontal
              ? this.width / this.displayRenderSize().width
              : this.height / this.displayRenderSize().height) *
            0.5,
        );
        this.bindDepth(effect);
      });
    };
    bindBlur(this.bloomBlurHorizontalEffect, this.bloomTargetA!, true);
    bindBlur(this.bloomBlurVerticalEffect, this.bloomTargetB!, false);
  }

  private bindSourceMetadata(effect: Effect): void {
    if (!this.sourceTarget) return;
    effect.setTexture(
      'uCoverage',
      this.sourceTarget.textures[ShowcaseSourceAttachment.Coverage]!,
    );
    effect.setTexture(
      'uSourceDepth',
      this.sourceTarget.textures[ShowcaseSourceAttachment.ViewDepth]!,
    );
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

    if (this.usesExternalSceneDepth) {
      const texture =
        typeof this.externalSceneDepth === 'function'
          ? this.externalSceneDepth()
          : this.externalSceneDepth;
      this.sceneDepthAvailable = texture !== null;
      effect.setTexture(
        'uSceneDepth',
        texture ??
          this.sourceTarget?.textures[ShowcaseSourceAttachment.Coverage] ??
          null,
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
        this.sourceTarget?.textures[ShowcaseSourceAttachment.Coverage] ??
          null,
      );
    }
    effect.setFloat('uHasSceneDepth', this.sceneDepthAvailable ? 1 : 0);
  }

  private renderAndBindComposite(effect: Effect): void {
    if (
      !this.renderer ||
      !this.sourceTarget ||
      !this.filteredColorTarget ||
      !this.filteredEmissionTarget ||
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
    const wantsKuwahara =
      this.settings.enabled &&
      depthUsable &&
      (this.settings.finalKuwaharaStrength > 0.001 ||
        this.debugView === 'kuwahara');
    const wantsBloom =
      this.settings.enabled &&
      depthUsable &&
      (this.settings.selectiveBloomIntensity > 0.001 ||
        this.debugView === 'bloom');

    this.lastKuwaharaReady =
      wantsKuwahara && this.kuwaharaEffect.isReady();
    if (this.lastKuwaharaReady) {
      this.renderer.render(this.kuwaharaEffect, this.filteredColorTarget);
    }

    this.lastEmissionKuwaharaReady =
      wantsBloom &&
      this.settings.finalKuwaharaStrength > 0.001 &&
      this.emissionKuwaharaEffect.isReady();
    if (this.lastEmissionKuwaharaReady) {
      // The material's final Kuwahara pass precedes selective bloom, so the
      // regular and exaggerated specular emission follows the same filter.
      this.renderer.render(
        this.emissionKuwaharaEffect,
        this.filteredEmissionTarget,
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

    effect.setTexture(
      'uSourceColor',
      this.sourceTarget.textures[ShowcaseSourceAttachment.Color]!,
    );
    effect.setTexture(
      'uEmission',
      this.sourceTarget.textures[ShowcaseSourceAttachment.Emission]!,
    );
    effect.setTexture(
      'uCoverage',
      this.sourceTarget.textures[ShowcaseSourceAttachment.Coverage]!,
    );
    effect.setTexture(
      'uSourceDepth',
      this.sourceTarget.textures[ShowcaseSourceAttachment.ViewDepth]!,
    );
    effect.setTexture(
      'uObjectId',
      this.sourceTarget.textures[ShowcaseSourceAttachment.ObjectId]!,
    );
    effect.setTexture('uFilteredColor', this.filteredColorTarget);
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
