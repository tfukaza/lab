import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Scene } from '@babylonjs/core/scene.js';
import {
  FRAME_UNIFORM_LIST,
  FRAME_UNIFORM_NAMES,
  FrameUniforms,
  type FrameUniformTarget,
} from '../src/generator/frame-uniforms.js';
import {
  ShaderContractRegistry,
  fragmentShaderStoreKey,
  validateShaderContract,
  vertexShaderStoreKey,
} from '../src/generator/shader-contract.js';

describe('shader contracts', () => {
  it('registers an identical contract idempotently with Babylon store keys', () => {
    const stores = {
      shaders: {} as Record<string, string>,
      includes: {} as Record<string, string>,
    };
    const registry = new ShaderContractRegistry(stores);
    const contract = {
      name: 'testMaterial',
      owner: 'test',
      vertexSource: 'void main() { gl_Position = vec4(0.0); }',
      fragmentSource: 'void main() { gl_FragColor = vec4(1.0); }',
      attributes: ['position'],
      uniforms: ['worldViewProjection'],
      samplers: ['sourceColor'],
      includes: [
        {
          name: 'testSharedMath',
          owner: 'test',
          source: 'float testValue() { return 1.0; }',
        },
      ],
      color: {
        inputs: { sourceColor: 'linear-hdr' },
        working: 'linear',
        output: 'linear-hdr',
      },
    } as const;

    assert.equal(registry.register(contract), contract);
    assert.equal(registry.register(contract), contract);
    assert.equal(stores.shaders[vertexShaderStoreKey(contract.name)], contract.vertexSource);
    assert.equal(stores.shaders[fragmentShaderStoreKey(contract.name)], contract.fragmentSource);
    assert.equal(stores.includes.testSharedMath, contract.includes[0].source);
    assert.deepEqual(registry.list(), [contract]);
  });

  it('can declare the showcase display-space working contract explicitly', () => {
    assert.deepEqual(
      validateShaderContract({
        name: 'displaySpaceFilter',
        owner: 'showcase effects',
        fragmentSource: 'void main() { gl_FragColor = vec4(1.0); }',
        samplers: ['painterlyColor'],
        color: {
          inputs: { painterlyColor: 'srgb' },
          working: 'display',
          output: 'linear-hdr',
        },
      }),
      [],
    );
  });

  it('rejects invalid resources and conflicting global-store writes', () => {
    const issues = validateShaderContract({
      name: 'not-a-valid-name',
      owner: '',
      fragmentSource: 'void main() {}',
      uniforms: ['duplicate', 'duplicate'],
      samplers: ['declaredSampler'],
      color: {
        inputs: { missingSampler: 'linear-hdr' },
        working: 'linear',
        output: 'linear-hdr',
      },
    });
    assert.ok(issues.some((issue) => issue.includes('valid Babylon shader identifier')));
    assert.ok(issues.some((issue) => issue.includes('owner')));
    assert.ok(issues.some((issue) => issue.includes('Duplicate uniform')));
    assert.ok(issues.some((issue) => issue.includes('not declared as a sampler')));

    const registry = new ShaderContractRegistry({
      shaders: { existingPixelShader: 'old source' },
      includes: {},
    });
    assert.throws(
      () =>
        registry.register({
          name: 'existing',
          owner: 'test',
          fragmentSource: 'new source',
        }),
      /already registered with different source/,
    );
  });
});

describe('shared frame uniforms', () => {
  it('captures one coherent camera/light/viewport snapshot per frame', () => {
    const engine = new NullEngine({
      renderWidth: 640,
      renderHeight: 360,
      textureSize: 512,
      deterministicLockstep: false,
      lockstepMaxSteps: 4,
    });
    const scene = new Scene(engine);
    const camera = new FreeCamera('camera', new Vector3(2, 3, 4), scene);
    camera.minZ = 0.25;
    camera.maxZ = 1200;
    camera.setTarget(Vector3.Zero());
    scene.activeCamera = camera;
    const sun = new DirectionalLight('sun', new Vector3(0, -2, 0), scene);
    sun.diffuse.set(0.8, 0.7, 0.6);
    sun.intensity = 1.5;

    const frame = new FrameUniforms();
    assert.equal(frame.update(scene, { sun, elapsedSeconds: 4 }), true);
    assert.equal(frame.update(scene, { sun, elapsedSeconds: 99 }), false);
    assert.deepEqual(frame.cameraPosition.asArray(), [2, 3, 4]);
    assert.deepEqual(frame.cameraNearFar.asArray(), [0.25, 1200, 4, 1 / 1200]);
    assert.equal(Math.abs(frame.sunDirection.x), 0);
    assert.equal(frame.sunDirection.y, 1);
    assert.equal(Math.abs(frame.sunDirection.z), 0);
    assert.deepEqual(frame.sunColorIntensity.asArray(), [0.8, 0.7, 0.6, 1.5]);
    assert.deepEqual(frame.viewport.asArray(), [640, 360, 1 / 640, 1 / 360]);
    assert.equal(frame.time.x, 4);

    const boundNames: string[] = [];
    const target = {
      setMatrix(name: string): void {
        boundNames.push(name);
      },
      setVector3(name: string): void {
        boundNames.push(name);
      },
      setVector4(name: string): void {
        boundNames.push(name);
      },
    } as unknown as FrameUniformTarget;
    frame.bind(target);
    assert.deepEqual(boundNames, FRAME_UNIFORM_LIST);
    assert.equal(new Set(FRAME_UNIFORM_LIST).size, FRAME_UNIFORM_LIST.length);
    assert.equal(boundNames.includes(FRAME_UNIFORM_NAMES.cssViewport), true);

    scene.dispose();
    engine.dispose();
  });
});
