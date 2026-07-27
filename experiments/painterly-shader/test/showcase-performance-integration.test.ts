import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

const sceneSource = fs.readFileSync('src/generator/scene.ts', 'utf8');

describe('showcase performance integration', () => {
  it('derives effects work from actual visible painterly meshes', () => {
    assert.match(
      sceneSource,
      /const visiblePainterlyObjectIds = SHOWCASE_OBJECT_IDS\.filter\([\s\S]*?this\.isShowcaseObjectVisible\(objectId\)/,
    );
    assert.match(
      sceneSource,
      /const compositeActive =[\s\S]*?hasVisiblePainterlyAssignment/,
    );
    assert.match(
      sceneSource,
      /if \(usesPainterly && this\.isShowcaseObjectVisible\(objectId\)\)[\s\S]*?registerMesh/,
    );
    assert.match(
      sceneSource,
      /mesh\.setEnabled\(showcaseVisible\)[\s\S]*?this\.applyShowcaseMaterials\(\)/,
    );
  });

  it('keeps the default hidden state free of permanently attached probes', () => {
    const creationStart = sceneSource.indexOf(
      'this.showcaseProbes = {} as Record<ShowcaseObjectId, ReflectionProbe>;',
    );
    const pipelineStart = sceneSource.indexOf(
      'this.showcaseEffectsPipeline = new ShowcaseEffectsPipeline',
      creationStart,
    );
    assert.ok(creationStart >= 0 && pipelineStart > creationStart);
    assert.doesNotMatch(
      sceneSource.slice(creationStart, pipelineStart),
      /customRenderTargets\.push\(probe\.cubeTexture\)/,
    );
    assert.match(
      sceneSource,
      /this\.showcaseProbeScheduler\?\.tick\(\);\s*this\.scene\.render\(\)/,
    );
    assert.doesNotMatch(
      sceneSource,
      /showcaseProbePollsRemaining|showcaseProbeFrame|%\s*30/,
    );
  });

  it('uses bounded event-driven probe invalidation', () => {
    assert.match(
      sceneSource,
      /new ShowcaseProbeScheduler\([\s\S]*?isReady:[\s\S]*?requestCapture:[\s\S]*?cancelCapture:/,
    );
    assert.match(
      sceneSource,
      /setEligibility\(eligible\)[\s\S]*?setEnabled\(eligible\.length > 0\)/,
    );
    assert.match(
      sceneSource,
      /onAfterUnbindObservable\.addOnce\(complete\)/,
    );
    assert.match(
      sceneSource,
      /showcaseProbePendingInvalidations[\s\S]*?invalidateMany\(pending\)/,
    );
  });

  it('uses the low-cost production defaults and keeps full diagnostics available', () => {
    assert.match(sceneSource, /limitDeviceRatio:\s*1\.25/);
    assert.match(sceneSource, /sourceSamples:\s*1/);
    assert.match(
      sceneSource,
      /auxiliaryMode:\s*'bloom-source'/,
    );
    assert.match(
      sceneSource,
      /const needsFullSourceColor =[\s\S]*?'source-color'[\s\S]*?'kuwahara'/,
    );
  });
});
