import GUI from 'lil-gui';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { ReflectionTestScene } from './reflection-scene.js';
import { createMeadowTestScene, createProbeFor, refreshProbes } from './meadow-scene.js';
import { createTestObjects } from './test-objects.js';
import {
  applyPainterlyParams,
  createPainterlyReflectionMaterial,
  DEFAULT_PAINTERLY_PARAMS,
  VIEW_MODES,
  type PainterlyParams,
} from './painterly-material.js';
import { ProxyRig } from './proxies.js';

const canvas = document.getElementById('painterly-reflection-test-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Painterly reflection test canvas is missing');
}

// Default environment is the real illustration meadow; ?scene=bare keeps the
// original minimal scene for isolated shader work.
const sceneMode =
  new URLSearchParams(window.location.search).get('scene') === 'bare' ? 'bare' : 'meadow';

async function boot(targetCanvas: HTMLCanvasElement): Promise<void> {
  let scene: Scene;
  let getDeltaSeconds: () => number;
  let sphere: Mesh;
  let cube: Mesh;
  let sphereProbe: ReflectionProbe;
  let cubeProbe: ReflectionProbe;
  let groundY = 0;
  let bareTest: ReflectionTestScene | null = null;

  if (sceneMode === 'bare') {
    bareTest = new ReflectionTestScene(targetCanvas);
    scene = bareTest.scene;
    getDeltaSeconds = () => bareTest!.engine.getDeltaTime() / 1000;
    sphere = bareTest.sphere;
    cube = bareTest.cube;
    sphereProbe = bareTest.probe;
    cubeProbe = bareTest.cubeProbe;
  } else {
    const meadow = await createMeadowTestScene(targetCanvas);
    scene = meadow.painterlyScene.scene;
    const painterlyScene = meadow.painterlyScene;
    getDeltaSeconds = () => painterlyScene.engine.getDeltaTime() / 1000;
    groundY = meadow.groundY;
    ({ sphere, cube } = createTestObjects(scene, groundY));
    meadow.addShadowCaster(sphere);
    meadow.addShadowCaster(cube);
    sphereProbe = createProbeFor('painterly-reflection-test-probe', scene, sphere);
    cubeProbe = createProbeFor('painterly-reflection-test-cube-probe', scene, cube);
  }

  // Moving proxy objects. NOT captured by the render-once probes (a frozen
  // snapshot of a moving object reads as a bug); dynamic reflections are a
  // later problem.
  const proxyRig = new ProxyRig(scene, groundY);
  scene.onBeforeRenderObservable.add(() => {
    proxyRig.update(getDeltaSeconds());
  });

  // The bare scene boots with the stock PBR + probe material on the sphere;
  // keep it as a ground-truth baseline. Default is the painterly shader.
  const pbrBaseline = bareTest ? bareTest.sphere.material : null;
  const spherePainterly = createPainterlyReflectionMaterial(scene, sphereProbe.cubeTexture);
  const cubePainterly = createPainterlyReflectionMaterial(scene, cubeProbe.cubeTexture);
  const params = { ...DEFAULT_PAINTERLY_PARAMS };
  const sync = () => {
    applyPainterlyParams(spherePainterly, params);
    applyPainterlyParams(cubePainterly, params);
  };
  sync();
  sphere.material = spherePainterly;
  cube.material = cubePainterly;

  if (sceneMode === 'meadow') {
    // The meadow covers (grass, shrubs) build asynchronously after boot, so
    // re-point and re-render the probes on a poll for the first ~20s; after
    // that they stay frozen (static scene).
    const excluded = [sphere, cube, ...proxyRig.meshes];
    let pollsLeft = 40;
    let frameCount = 0;
    scene.onBeforeRenderObservable.add(() => {
      if (pollsLeft > 0 && ++frameCount % 30 === 0) {
        pollsLeft--;
        refreshProbes(scene, [sphereProbe, cubeProbe], excluded);
      }
    });
  }

  // Dev-console handle for poking at the live scene.
  (window as unknown as Record<string, unknown>).__painterlyShaderReflectionTest = {
    scene,
    proxyRig,
    sphereProbe,
    cubeProbe,
    spherePainterly,
    cubePainterly,
    params,
  };

  const gui = new GUI({ title: `Painterly Shader · Reflection Test (${sceneMode})` });

  if (bareTest && pbrBaseline) {
    // A/B against Babylon's ground truth — bare mode only.
    const lab = bareTest;
    const materialSwitch = { material: 'painterly' as 'painterly' | 'pbr-baseline' };
    gui.add(materialSwitch, 'material', ['painterly', 'pbr-baseline']).onChange((value: string) => {
      lab.setSphereMaterial(value === 'painterly' ? spherePainterly : pbrBaseline);
    });
  }

  const paintFolder = gui.addFolder('Paint');
  paintFolder.addColor(params, 'baseColor').onChange(sync);
  paintFolder.add(params, 'f0', 0, 0.2, 0.005).onChange(sync);
  paintFolder.add(params, 'fresnelExponent', 1, 8, 0.1).onChange(sync);
  paintFolder.add(params, 'fresnelEnabled').onChange(sync);
  paintFolder.add(params, 'flatReflectivity', 0, 1, 0.01).onChange(sync);

  const lightFolder = gui.addFolder('Light');
  lightFolder.add(params, 'sunAzimuthDegrees', 0, 360, 1).onChange(sync);
  lightFolder.add(params, 'sunElevationDegrees', 0, 90, 1).onChange(sync);
  lightFolder.addColor(params, 'ambientColor').onChange(sync);
  lightFolder.add(params, 'glossiness', 0, 1, 0.01).onChange(sync);
  lightFolder.add(params, 'diffuseStrength', 0, 2, 0.01).onChange(sync);
  lightFolder.add(params, 'bandWobble', 0, 0.5, 0.005).onChange(sync);
  lightFolder.add(params, 'bandWobbleScale', 1, 20, 0.5).onChange(sync);
  lightFolder.add(params, 'specularRoughness', 0, 1, 0.01).onChange(sync);
  lightFolder.add(params, 'specularBands', 2, 8, 1).onChange(sync);
  lightFolder.add(params, 'specularBandSoftness', 0, 1, 0.01).onChange(sync);
  lightFolder.add(params, 'diffuseBands', 2, 8, 1).onChange(sync);
  lightFolder.add(params, 'diffuseBandSoftness', 0, 1, 0.01).onChange(sync);
  lightFolder.add(params, 'reflectionRoughness', 0, 1, 0.01).onChange(sync);

  // Lighting color ramps: band values pick a position along these gradients.
  // Stops are evenly spaced; only the first `stops` colors are used.
  const diffuseRampFolder = gui.addFolder('Diffuse Ramp');
  diffuseRampFolder.add(params, 'diffuseRampStops', 2, 6, 1).onChange(sync);
  diffuseRampFolder.addColor(params, 'diffuseStop0').onChange(sync);
  diffuseRampFolder.addColor(params, 'diffuseStop1').onChange(sync);
  diffuseRampFolder.addColor(params, 'diffuseStop2').onChange(sync);
  diffuseRampFolder.addColor(params, 'diffuseStop3').onChange(sync);
  diffuseRampFolder.addColor(params, 'diffuseStop4').onChange(sync);
  diffuseRampFolder.addColor(params, 'diffuseStop5').onChange(sync);

  const specularRampFolder = gui.addFolder('Specular Ramp');
  specularRampFolder.add(params, 'specularRampStops', 2, 6, 1).onChange(sync);
  specularRampFolder.addColor(params, 'specularStop0').onChange(sync);
  specularRampFolder.addColor(params, 'specularStop1').onChange(sync);
  specularRampFolder.addColor(params, 'specularStop2').onChange(sync);
  specularRampFolder.addColor(params, 'specularStop3').onChange(sync);
  specularRampFolder.addColor(params, 'specularStop4').onChange(sync);
  specularRampFolder.addColor(params, 'specularStop5').onChange(sync);

  const reflectionFolder = gui.addFolder('Reflection');
  reflectionFolder.add(params, 'viewMode', [...VIEW_MODES]).onChange(sync);

  const stylizeFolder = gui.addFolder('Stylize');
  stylizeFolder.add(params, 'bandCount', 2, 10, 1).onChange(sync);
  stylizeFolder.add(params, 'bandSoftness', 0, 1, 0.01).onChange(sync);
  stylizeFolder.add(params, 'bandStrength', 0, 1, 0.01).onChange(sync);
  stylizeFolder.add(params, 'kuwahara', 0, 1, 0.01).onChange(sync);
  stylizeFolder.add(params, 'kuwaharaRadius', 0.005, 0.08, 0.001).onChange(sync);
  stylizeFolder.add(params, 'lightingKuwahara', 0, 1, 0.01).onChange(sync);
  stylizeFolder.add(params, 'lightingKuwaharaRadius', 0.005, 0.08, 0.001).onChange(sync);

  // Serialize by enumerating the canonical key list so the output ALWAYS
  // contains every current param (stable order, defaults backfilled) — a
  // plain stringify of the live object can silently drop newly added fields
  // if the page is stale.
  const serializeConfig = (): string => {
    const out: Record<string, unknown> = {};
    const source = params as Record<string, unknown>;
    const defaults = DEFAULT_PAINTERLY_PARAMS as unknown as Record<string, unknown>;
    for (const key of Object.keys(DEFAULT_PAINTERLY_PARAMS)) {
      out[key] = source[key] ?? defaults[key];
    }
    return JSON.stringify(out, null, 2);
  };

  // Config save/load: the whole params object as a JSON file.
  const configActions = {
    saveConfig: () => {
      const blob = new Blob([serializeConfig()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'painterly-reflection-test-config.json';
      anchor.click();
      URL.revokeObjectURL(url);
    },
    loadConfig: () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const loaded = JSON.parse(await file.text()) as Partial<PainterlyParams>;
          // Copy only known keys with matching types so a stale or foreign
          // JSON can't corrupt the params object.
          for (const key of Object.keys(params) as (keyof PainterlyParams)[]) {
            const value = loaded[key];
            if (value !== undefined && typeof value === typeof params[key]) {
              (params as Record<string, unknown>)[key] = value;
            }
          }
          sync();
          for (const controller of gui.controllersRecursive()) controller.updateDisplay();
        } catch (error) {
          console.error('[painterly-reflection-test] failed to load config:', error);
        }
      };
      input.click();
    },
  };
  gui.add(configActions, 'saveConfig');
  gui.add(configActions, 'loadConfig');
  gui.add(
    {
      copyConfig: () => {
        const json = serializeConfig();
        navigator.clipboard.writeText(json).then(
          () => console.info('[painterly-reflection-test] config copied to clipboard'),
          () => console.log(json),
        );
      },
    },
    'copyConfig',
  );
}

void boot(canvas);
