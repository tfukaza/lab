import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { EquiRectangularCubeTexture } from '@babylonjs/core/Materials/Textures/equiRectangularCubeTexture.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import { Scene } from '@babylonjs/core/scene.js';
import { MEADOW_SKYBOX_CATALOG } from '../generator/skybox.js';
import { createSpecularPbrMaterial } from './sphere-material.js';
import { createTestObjects, SPHERE_DIAMETER } from './test-objects.js';

// Lighting values lifted from the meadow's "cozy" environment preset
// (src/ui/environment/presets/cozy.json) so the two scenes read the same.
const AMBIENT_INTENSITY = 0.15;
const AMBIENT_COLOR = '#b8f3ff';
const SUN_INTENSITY = 2.21;
const SUN_COLOR = '#fffce5';
const SUN_AZIMUTH_DEGREES = 293;
const SUN_ELEVATION_DEGREES = 63;
// The meadow runs skylight at 0.07 — tuned for the painted grass, but it
// renders specular reflections nearly black, so this test uses full intensity.
const ENVIRONMENT_INTENSITY = 1.0;

// Meadow's default ground color (src/ui/graph/compile.ts).
const GROUND_COLOR = '#2f542b';

export class ReflectionTestScene {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: ArcRotateCamera;
  readonly environmentTexture: EquiRectangularCubeTexture;
  readonly sphere: Mesh;
  readonly cube: Mesh;
  readonly probe: ReflectionProbe;
  readonly cubeProbe: ReflectionProbe;

  private readonly resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true }, true);
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.055, 0.067, 0.052, 1);
    const environmentTexture = new EquiRectangularCubeTexture(
      MEADOW_SKYBOX_CATALOG['deep-blue'].url,
      this.scene,
      512,
      false,
      false,
      null,
      null,
      false,
      64,
    );
    this.scene.environmentTexture = environmentTexture;
    this.environmentTexture = environmentTexture;
    this.scene.environmentIntensity = ENVIRONMENT_INTENSITY;
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType =
      ImageProcessingConfiguration.TONEMAPPING_ACES;

    const camera = new ArcRotateCamera(
      'painterly-reflection-test-camera',
      -Math.PI / 2.3,
      1.04,
      42,
      new Vector3(0, SPHERE_DIAMETER / 2, 0),
      this.scene,
    );
    camera.lowerRadiusLimit = 8;
    camera.upperRadiusLimit = 520;
    camera.lowerBetaLimit = 0.06;
    camera.upperBetaLimit = Math.PI / 2 - 0.015;
    camera.wheelPrecision = 1.8;
    camera.panningSensibility = 75;
    camera.attachControl(canvas, true);
    this.camera = camera;

    const ambient = new HemisphericLight('painterly-reflection-test-ambient', new Vector3(0, 1, 0), this.scene);
    ambient.intensity = AMBIENT_INTENSITY;
    ambient.diffuse = Color3.FromHexString(AMBIENT_COLOR).toLinearSpace();
    ambient.groundColor = new Color3(0.12, 0.13, 0.1);

    const sun = new DirectionalLight('painterly-reflection-test-sun', new Vector3(0, -1, 0), this.scene);
    sun.intensity = SUN_INTENSITY;
    sun.diffuse = Color3.FromHexString(SUN_COLOR).toLinearSpace();
    sun.specular = sun.diffuse;
    const azimuth = (SUN_AZIMUTH_DEGREES * Math.PI) / 180;
    const elevation = (SUN_ELEVATION_DEGREES * Math.PI) / 180;
    sun.direction.set(
      -Math.cos(elevation) * Math.cos(azimuth),
      -Math.sin(elevation),
      -Math.cos(elevation) * Math.sin(azimuth),
    );
    sun.position.copyFrom(sun.direction.scale(-180));
    sun.shadowFrustumSize = 300;
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 400;
    const shadowGenerator = new ShadowGenerator(2048, sun, true);
    shadowGenerator.filter = ShadowGenerator.FILTER_PCF;
    shadowGenerator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadowGenerator.bias = 0.0005;
    shadowGenerator.normalBias = 0.02;
    shadowGenerator.setDarkness(0);

    // The visible panorama is also the probe's radiance source, keeping the
    // reflected horizon consistent with the meadow background.
    const skybox = MeshBuilder.CreateBox('painterly-reflection-test-skybox', { size: 900 }, this.scene);
    skybox.infiniteDistance = true;
    const skyboxMaterial = new PBRMaterial('painterly-reflection-test-skybox', this.scene);
    skyboxMaterial.backFaceCulling = false;
    skyboxMaterial.disableLighting = true;
    skyboxMaterial.microSurface = 1;
    const skyboxTexture = environmentTexture.clone();
    skyboxTexture.coordinatesMode = Texture.SKYBOX_MODE;
    skyboxMaterial.reflectionTexture = skyboxTexture;
    skybox.material = skyboxMaterial;

    const ground = MeshBuilder.CreateGround(
      'painterly-reflection-test-ground',
      { width: 256, height: 256, subdivisions: 4 },
      this.scene,
    );
    const groundMaterial = new PBRMaterial('painterly-reflection-test-ground', this.scene);
    groundMaterial.albedoColor = Color3.FromHexString(GROUND_COLOR).toLinearSpace();
    groundMaterial.metallic = 0;
    groundMaterial.roughness = 0.95;
    ground.material = groundMaterial;
    ground.receiveShadows = true;

    const { sphere, cube } = createTestObjects(this.scene, 0);
    this.sphere = sphere;
    this.cube = cube;
    shadowGenerator.addShadowCaster(this.sphere);
    shadowGenerator.addShadowCaster(this.cube);

    this.probe = new ReflectionProbe('painterly-reflection-test-probe', 512, this.scene);
    this.probe.attachToMesh(this.sphere);
    // Never the sphere itself — it must not feed back into its own reflection.
    this.probe.renderList?.push(ground, skybox);
    // The scene is static; re-render on demand via refreshProbe(). Switch to a
    // continuous refresh rate once animated content shows up in reflections.
    this.probe.cubeTexture.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;

    // The cube gets its own probe so its reflections aren't parallax-broken
    // by borrowing the sphere's capture point.
    this.cubeProbe = new ReflectionProbe('painterly-reflection-test-cube-probe', 512, this.scene);
    this.cubeProbe.attachToMesh(this.cube);
    this.cubeProbe.renderList?.push(ground, skybox);
    this.cubeProbe.cubeTexture.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    // Babylon only auto-renders probe RTTs referenced by active STANDARD
    // materials; the painterly ShaderMaterial doesn't register its textures,
    // so schedule both probes explicitly.
    this.scene.customRenderTargets.push(this.probe.cubeTexture, this.cubeProbe.cubeTexture);

    this.sphere.material = createSpecularPbrMaterial(this.scene, this.probe);

    this.engine.runRenderLoop(() => this.scene.render());
    this.resizeObserver = new ResizeObserver(() => this.engine.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
  }

  // Does not dispose the previous material — the caller owns material
  // lifetimes so the GUI can A/B swap between live materials.
  setSphereMaterial(material: Material): void {
    this.sphere.material = material;
    this.refreshProbe();
  }

  refreshProbe(): void {
    this.probe.cubeTexture.resetRefreshCounter();
    this.cubeProbe.cubeTexture.resetRefreshCounter();
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}
