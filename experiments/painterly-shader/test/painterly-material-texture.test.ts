import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import { Scene } from '@babylonjs/core/scene.js';
import { createPainterlyReflectionMaterial } from '../src/reflection/painterly-material.js';

describe('painterly reflection material textures', () => {
  it('binds a distinct 2D fallback beside the reflection cubemap', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const probe = new ReflectionProbe('test-reflection-probe', 1, scene);
    const reflection = probe.cubeTexture;
    const material = createPainterlyReflectionMaterial(scene, reflection);

    const activeTextures = material.getActiveTextures();
    assert.equal(activeTextures.includes(reflection), true);
    const baseColorFallback = activeTextures.find(
      (texture) => texture !== reflection,
    );
    assert.ok(baseColorFallback);
    assert.equal(baseColorFallback.name, 'painterly-base-color-fallback');
    assert.equal(baseColorFallback.getSize().width, 1);
    assert.equal(baseColorFallback.getSize().height, 1);

    material.dispose();
    probe.dispose();
    scene.dispose();
    engine.dispose();
  });
});
