import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {
  DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
  DEFAULT_SHOWCASE_EFFECTS_SETTINGS,
  SHOWCASE_BLOOM_SOURCE_ATTACHMENT_COUNT,
  SHOWCASE_EFFECTS_DEBUG_VIEWS,
  SHOWCASE_SOURCE_ATTACHMENT_COUNT,
  ShowcaseEffectsPipeline,
  showcaseEffectsFilterTargetNeeds,
  showcaseEffectsSourceLayout,
} from '../src/generator/showcase-effects-pipeline.js';

interface ResizeSize {
  width: number;
  height: number;
}

function createLifecycleHarness(initialEnabled = false) {
  let renderWidth = 320;
  let renderHeight = 200;
  let refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  let refreshAssignments = 0;
  let postProcessAttachCalls = 0;
  let postProcessDetachCalls = 0;
  const sourceResizes: ResizeSize[] = [];
  const bloomAResizes: ResizeSize[] = [];
  const bloomBResizes: ResizeSize[] = [];
  const attachedPostProcesses: Array<{ postProcess: object; index: number }> =
    [];

  const sourceTarget = {
    activeCamera: null as object | null,
    resize(size: ResizeSize) {
      sourceResizes.push({ ...size });
    },
  } as {
    activeCamera: object | null;
    refreshRate: number;
    resize(size: ResizeSize): void;
  };
  Object.defineProperty(sourceTarget, 'refreshRate', {
    get: () => refreshRate,
    set: (value: number) => {
      refreshRate = value;
      refreshAssignments++;
    },
  });

  const compositePostProcess = {};
  const camera = {
    customRenderTargets: [] as object[],
    attachPostProcess(postProcess: object, index: number) {
      postProcessAttachCalls++;
      attachedPostProcesses.push({ postProcess, index });
    },
    detachPostProcess(postProcess: object) {
      postProcessDetachCalls++;
      const index = attachedPostProcesses.findIndex(
        (entry) => entry.postProcess === postProcess,
      );
      if (index >= 0) attachedPostProcesses.splice(index, 1);
    },
  };
  const pipeline = Object.create(
    ShowcaseEffectsPipeline.prototype,
  ) as ShowcaseEffectsPipeline;
  Object.assign(pipeline as object, {
    settings: {
      ...DEFAULT_SHOWCASE_EFFECTS_SETTINGS,
      enabled: initialEnabled,
    },
    debugView: DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
    requestedCamera: null,
    requestedPostProcessIndex: 0,
    attachedCamera: null,
    sourceTarget,
    compositePostProcess,
    filteredColorTarget: null,
    filteredEmissionTarget: null,
    bloomTargetA: {
      resize(size: ResizeSize) {
        bloomAResizes.push({ ...size });
      },
    },
    bloomTargetB: {
      resize(size: ResizeSize) {
        bloomBResizes.push({ ...size });
      },
    },
    engine: {
      getRenderWidth: () => renderWidth,
      getRenderHeight: () => renderHeight,
    },
    targetType: null,
    width: renderWidth,
    height: renderHeight,
    resizePending: false,
    disposed: false,
    lastKuwaharaReady: false,
    lastEmissionKuwaharaReady: false,
    lastBloomReady: false,
  });

  return {
    pipeline,
    camera,
    sourceTarget,
    compositePostProcess,
    attachedPostProcesses,
    sourceResizes,
    bloomAResizes,
    bloomBResizes,
    setRenderSize(width: number, height: number) {
      renderWidth = width;
      renderHeight = height;
    },
    counters() {
      return {
        refreshAssignments,
        postProcessAttachCalls,
        postProcessDetachCalls,
      };
    },
  };
}

describe('showcase effects lifecycle', () => {
  it('keeps disabled attach requests dormant and changes refresh rate only on transitions', () => {
    const harness = createLifecycleHarness(false);
    const { pipeline, camera, sourceTarget, attachedPostProcesses } = harness;

    assert.equal(pipeline.attach(camera as never, 0), true);
    assert.equal(pipeline.isActive, false);
    assert.deepEqual(camera.customRenderTargets, []);
    assert.deepEqual(attachedPostProcesses, []);
    assert.equal(harness.counters().refreshAssignments, 0);

    pipeline.setActive(true);
    assert.equal(pipeline.isActive, true);
    assert.deepEqual(camera.customRenderTargets, [sourceTarget]);
    assert.deepEqual(attachedPostProcesses, [
      { postProcess: harness.compositePostProcess, index: 0 },
    ]);
    assert.equal(
      sourceTarget.refreshRate,
      RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME,
    );
    assert.equal(harness.counters().refreshAssignments, 1);

    pipeline.setSettings({ selectiveBloomIntensity: 2 });
    pipeline.setActive(true);
    assert.equal(harness.counters().refreshAssignments, 1);

    // Explicit attach remains an ordering operation while active, but does not
    // reset the every-frame source counter.
    pipeline.attach(camera as never, 0);
    assert.equal(harness.counters().postProcessAttachCalls, 2);
    assert.equal(harness.counters().postProcessDetachCalls, 1);
    assert.equal(harness.counters().refreshAssignments, 1);
    assert.deepEqual(camera.customRenderTargets, [sourceTarget]);

    pipeline.setActive(false);
    assert.equal(pipeline.isActive, false);
    assert.deepEqual(camera.customRenderTargets, []);
    assert.deepEqual(attachedPostProcesses, []);
    assert.equal(
      sourceTarget.refreshRate,
      RenderTargetTexture.REFRESHRATE_RENDER_ONCE,
    );
    assert.equal(harness.counters().refreshAssignments, 2);

    pipeline.setActive(false);
    pipeline.attach(camera as never, 0);
    assert.equal(harness.counters().refreshAssignments, 2);
    assert.equal(harness.counters().postProcessAttachCalls, 2);
    assert.deepEqual(camera.customRenderTargets, []);
    assert.deepEqual(attachedPostProcesses, []);
  });

  it('defers render-target resize work until an inactive pipeline is reactivated', () => {
    const harness = createLifecycleHarness(false);
    const { pipeline } = harness;
    pipeline.attach(harness.camera as never, 0);

    harness.setRenderSize(641, 401);
    pipeline.resize();
    assert.deepEqual(harness.sourceResizes, []);
    assert.deepEqual(harness.bloomAResizes, []);
    assert.deepEqual(harness.bloomBResizes, []);

    pipeline.setActive(true);
    assert.deepEqual(harness.sourceResizes, [{ width: 641, height: 401 }]);
    assert.deepEqual(harness.bloomAResizes, [{ width: 161, height: 101 }]);
    assert.deepEqual(harness.bloomBResizes, [{ width: 161, height: 101 }]);

    pipeline.resize();
    assert.equal(harness.sourceResizes.length, 1);
    assert.equal(harness.bloomAResizes.length, 1);
    assert.equal(harness.bloomBResizes.length, 1);

    pipeline.setActive(false);
    harness.setRenderSize(800, 600);
    pipeline.resize();
    assert.equal(harness.sourceResizes.length, 1);

    pipeline.setActive(true);
    assert.deepEqual(harness.sourceResizes.at(-1), {
      width: 800,
      height: 600,
    });
    assert.deepEqual(harness.bloomAResizes.at(-1), {
      width: 200,
      height: 150,
    });
  });

  it('allocates full-resolution filter storage only for active filter paths', () => {
    const enabled = {
      ...DEFAULT_SHOWCASE_EFFECTS_SETTINGS,
      enabled: true,
    };
    assert.deepEqual(
      showcaseEffectsFilterTargetNeeds(
        enabled,
        DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
      ),
      { color: false, emission: false },
    );
    assert.deepEqual(
      showcaseEffectsFilterTargetNeeds(
        { ...enabled, selectiveBloomIntensity: 1 },
        DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
      ),
      { color: false, emission: false },
    );
    assert.deepEqual(
      showcaseEffectsFilterTargetNeeds(
        { ...enabled, finalKuwaharaStrength: 1 },
        DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
      ),
      { color: true, emission: false },
    );
    assert.deepEqual(
      showcaseEffectsFilterTargetNeeds(
        {
          ...enabled,
          finalKuwaharaStrength: 1,
          selectiveBloomIntensity: 1,
        },
        DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
      ),
      { color: true, emission: true },
    );
    assert.deepEqual(
      showcaseEffectsFilterTargetNeeds(enabled, 'kuwahara'),
      { color: true, emission: false },
    );
    assert.deepEqual(
      showcaseEffectsFilterTargetNeeds(
        {
          ...enabled,
          finalKuwaharaStrength: 1,
          selectiveBloomIntensity: 1,
          enabled: false,
        },
        'kuwahara',
      ),
      { color: false, emission: false },
    );
  });

  it('uses two source attachments except when source color is required', () => {
    const bloomSettings = {
      ...DEFAULT_SHOWCASE_EFFECTS_SETTINGS,
      enabled: true,
      selectiveBloomIntensity: 1,
    };
    assert.equal(SHOWCASE_BLOOM_SOURCE_ATTACHMENT_COUNT, 2);
    assert.equal(SHOWCASE_SOURCE_ATTACHMENT_COUNT, 5);
    for (const debugView of SHOWCASE_EFFECTS_DEBUG_VIEWS) {
      const expected =
        debugView === 'source-color' || debugView === 'kuwahara'
          ? 'full'
          : 'bloom';
      assert.equal(
        showcaseEffectsSourceLayout(bloomSettings, debugView),
        expected,
        debugView,
      );
    }
    assert.equal(
      showcaseEffectsSourceLayout(
        { ...bloomSettings, finalKuwaharaStrength: 0.001 },
        DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
      ),
      'bloom',
    );
    assert.equal(
      showcaseEffectsSourceLayout(
        { ...bloomSettings, finalKuwaharaStrength: 0.0011 },
        DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
      ),
      'full',
    );
  });

  it('replaces an active source target in place and reapplies registrations', () => {
    const mesh = { uniqueId: 17 };
    const material = {};
    const assigned: Array<{ mesh: object; material: object | undefined }> = [];
    const createTarget = (textureCount: number) => ({
      activeCamera: null as object | null,
      refreshRate: RenderTargetTexture.REFRESHRATE_RENDER_ONCE,
      renderList: [] as object[],
      textures: new Array(textureCount).fill({}),
      disposeCalls: 0,
      setMaterialForRendering(
        targetMesh: object,
        targetMaterial: object | undefined,
      ) {
        assigned.push({ mesh: targetMesh, material: targetMaterial });
      },
      dispose() {
        this.disposeCalls++;
      },
    });
    const compactTarget = createTarget(2);
    const fullTarget = createTarget(5);
    const camera = {
      customRenderTargets: [compactTarget],
    };
    compactTarget.activeCamera = camera;

    const pipeline = Object.create(
      ShowcaseEffectsPipeline.prototype,
    ) as ShowcaseEffectsPipeline;
    Object.assign(pipeline as object, {
      supported: true,
      disposed: false,
      sourceLayout: 'bloom',
      sourceTarget: compactTarget,
      attachedCamera: camera,
      settings: {
        ...DEFAULT_SHOWCASE_EFFECTS_SETTINGS,
        enabled: true,
      },
      debugView: DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
      filteredColorTarget: null,
      filteredEmissionTarget: null,
      registrations: new Map([
        [mesh.uniqueId, { mesh, material }],
      ]),
      createSourceTarget: (layout: string) => {
        assert.equal(layout, 'full');
        return fullTarget;
      },
    });

    pipeline.setDebugView('source-color');

    assert.deepEqual(camera.customRenderTargets, [fullTarget]);
    assert.equal(compactTarget.activeCamera, null);
    assert.equal(compactTarget.disposeCalls, 1);
    assert.equal(fullTarget.activeCamera, camera);
    assert.equal(
      fullTarget.refreshRate,
      RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME,
    );
    assert.deepEqual(fullTarget.renderList, [mesh]);
    assert.deepEqual(assigned, [
      { mesh, material: undefined },
      { mesh, material },
    ]);
    assert.equal(pipeline.sourceTextures.length, 5);
    assert.equal(pipeline.isActive, true);
  });

  it('defaults source MSAA to one sample and demand-creates filter targets', () => {
    const source = fs.readFileSync(
      'src/generator/showcase-effects-pipeline.ts',
      'utf8',
    );
    assert.match(source, /options\.sourceSamples \?\? 1/);
    assert.match(source, /SHOWCASE_BLOOM_RENDER_SCALE = 0\.25/);
    assert.match(
      source,
      /Math\.ceil\(this\.width \* SHOWCASE_BLOOM_RENDER_SCALE\)/,
    );
    const constructor = source.slice(
      source.indexOf('  constructor('),
      source.indexOf('  get sourceRenderPassId'),
    );
    assert.doesNotMatch(
      constructor,
      /filtered(?:Color|Emission)Target\s*=\s*new RenderTargetTexture/,
    );
    assert.match(
      source,
      /wantsKuwahara[\s\S]*?ensureFilteredColorTarget\(\)/,
    );
    assert.match(
      source,
      /filterTargetNeeds\.emission[\s\S]*?ensureFilteredEmissionTarget\(\)/,
    );
  });
});
