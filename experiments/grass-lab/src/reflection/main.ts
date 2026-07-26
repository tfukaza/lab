import GUI from 'lil-gui';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { ReflectionLabScene } from './reflection-scene.js';
import { createMeadowLab, createProbeFor, refreshProbes } from './meadow-scene.js';
import { createTestObjects } from './test-objects.js';
import {
  applyPainterlyParams,
  createPainterlyReflectionMaterial,
  DEFAULT_PAINTERLY_PARAMS,
} from './painterly-material.js';
import { ProxyRig } from './proxies.js';

const canvas = document.getElementById('reflection-lab-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Reflection lab canvas is missing');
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
  let bareLab: ReflectionLabScene | null = null;

  if (sceneMode === 'bare') {
    bareLab = new ReflectionLabScene(targetCanvas);
    scene = bareLab.scene;
    getDeltaSeconds = () => bareLab!.engine.getDeltaTime() / 1000;
    sphere = bareLab.sphere;
    cube = bareLab.cube;
    sphereProbe = bareLab.probe;
    cubeProbe = bareLab.cubeProbe;
  } else {
    const meadow = await createMeadowLab(targetCanvas);
    scene = meadow.lab.scene;
    const lab = meadow.lab;
    getDeltaSeconds = () => lab.engine.getDeltaTime() / 1000;
    groundY = meadow.groundY;
    ({ sphere, cube } = createTestObjects(scene, groundY));
    meadow.addShadowCaster(sphere);
    meadow.addShadowCaster(cube);
    sphereProbe = createProbeFor('reflection-lab-probe', scene, sphere);
    cubeProbe = createProbeFor('reflection-lab-cube-probe', scene, cube);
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
  const pbrBaseline = bareLab ? bareLab.sphere.material : null;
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
  (window as unknown as Record<string, unknown>).__reflectionLab = {
    scene,
    proxyRig,
    sphereProbe,
    cubeProbe,
    spherePainterly,
    cubePainterly,
  };

  const gui = new GUI({ title: `Reflection Lab (${sceneMode})` });

  if (bareLab && pbrBaseline) {
    // A/B against Babylon's ground truth — bare mode only.
    const lab = bareLab;
    const materialSwitch = { material: 'painterly' as 'painterly' | 'pbr-baseline' };
    gui.add(materialSwitch, 'material', ['painterly', 'pbr-baseline']).onChange((value: string) => {
      lab.setSphereMaterial(value === 'painterly' ? spherePainterly : pbrBaseline);
    });
  }

  const paintFolder = gui.addFolder('Paint');
  paintFolder.addColor(params, 'baseColor').onChange(sync);
  paintFolder.add(params, 'f0', 0, 0.2, 0.005).onChange(sync);
  paintFolder.add(params, 'fresnelExponent', 1, 8, 0.1).onChange(sync);

  const lightFolder = gui.addFolder('Light');
  lightFolder.add(params, 'sunAzimuthDegrees', 0, 360, 1).onChange(sync);
  lightFolder.add(params, 'sunElevationDegrees', 0, 90, 1).onChange(sync);
  lightFolder.addColor(params, 'sunColor').onChange(sync);
  lightFolder.addColor(params, 'ambientColor').onChange(sync);
  lightFolder.add(params, 'glossiness', 0, 1, 0.01).onChange(sync);
  lightFolder.add(params, 'specularRoughness', 0, 1, 0.01).onChange(sync);
  lightFolder.add(params, 'reflectionRoughness', 0, 1, 0.01).onChange(sync);

  const reflectionFolder = gui.addFolder('Reflection');
  reflectionFolder
    .add(params, 'viewMode', ['composite', 'raw-reflection', 'stylized-reflection'])
    .onChange(sync);

  const stylizeFolder = gui.addFolder('Stylize');
  stylizeFolder.add(params, 'bandCount', 2, 10, 1).onChange(sync);
  stylizeFolder.add(params, 'bandSoftness', 0, 1, 0.01).onChange(sync);
  stylizeFolder.add(params, 'bandStrength', 0, 1, 0.01).onChange(sync);
  stylizeFolder.add(params, 'kuwahara', 0, 1, 0.01).onChange(sync);
  stylizeFolder.add(params, 'kuwaharaRadius', 0.005, 0.08, 0.001).onChange(sync);
}

void boot(canvas);
