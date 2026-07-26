// TerrainLabScene's pointer picking needs Ray's side effects; the main demo
// gets this transitively through its UI imports, a plain entry must ask.
import '@babylonjs/core/Culling/ray.js';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { TerrainLabScene } from '../generator/scene.js';
import { createTerrainSurface } from '../generator/terrain-displacement.js';
import { createDefaultEnvironment } from '../ui/environment/presets.js';
import { compileGraph } from '../ui/graph/compile.js';
import { loadPresetGraph } from '../ui/graph/presets.js';

// Boots the real illustration meadow (grass, shrubs, painted ground) as the
// reflection lab's environment. Everything here is a READ-ONLY reuse of the
// terrain demo: TerrainLabScene is self-booting (its constructor starts the
// render loop), and the default WorldEditorState already hides the editor
// cube, rusted car, stop sign, and interaction sphere — so omitting those
// constructor args yields a props-free meadow. The node UI and its Svelte
// stores are bypassed entirely: the graph comes straight from the
// illustration-meadow preset, the environment from the cozy preset.

export interface MeadowLab {
  lab: TerrainLabScene;
  /** Terrain height at the world origin, where the test objects sit. */
  groundY: number;
  addShadowCaster(mesh: Mesh): void;
}

export async function createMeadowLab(canvas: HTMLCanvasElement): Promise<MeadowLab> {
  const environment = createDefaultEnvironment();
  const graph = await loadPresetGraph('illustration-meadow');
  if (!graph) throw new Error('Failed to load the illustration-meadow graph preset');
  const { compiled, issues } = compileGraph(graph, environment);
  for (const issue of issues) console.warn('[reflection-lab] graph compile issue:', issue);

  const lab = new TerrainLabScene(canvas, compiled, (message) =>
    console.error('[reflection-lab]', message),
  );

  // The meadow renders against a bare clearColor with no sky mesh. The
  // reflection probes capture actual geometry, so give the scene a skybox
  // (same arena-env box the bare scene builds) — it fills the probes' upper
  // hemisphere AND replaces the page's black void with sky.
  const environmentTexture = lab.scene.environmentTexture as CubeTexture | null;
  if (environmentTexture) {
    const skybox = MeshBuilder.CreateBox('reflection-lab-skybox', { size: 900 }, lab.scene);
    skybox.infiniteDistance = true;
    const skyboxMaterial = new PBRMaterial('reflection-lab-skybox', lab.scene);
    skyboxMaterial.backFaceCulling = false;
    skyboxMaterial.disableLighting = true;
    skyboxMaterial.microSurface = 1;
    const skyboxTexture = environmentTexture.clone();
    skyboxTexture.coordinatesMode = Texture.SKYBOX_MODE;
    skyboxMaterial.reflectionTexture = skyboxTexture;
    skybox.material = skyboxMaterial;
  }

  // Same sampling the scene uses internally for grounded objects.
  const groundY = createTerrainSurface(compiled.groundDisplacement).sampleHeight(0, 0);

  // The constructor frames the meadow composition; reframe onto the test
  // objects at the origin (the "close" preset angles, wider radius).
  lab.camera.setTarget(new Vector3(0, groundY + 6, 0));
  lab.camera.alpha = -Math.PI / 2.3;
  lab.camera.beta = 1.04;
  lab.camera.radius = 60;

  // The meadow's sun + shadow generator are private on TerrainLabScene, but
  // reachable by name — registering our meshes there makes them shadow the
  // grass like any grounded prop.
  const sun = lab.scene.getLightByName('terrain-lab-sun') as DirectionalLight | null;
  const shadowGenerator = (sun?.getShadowGenerator() ?? null) as ShadowGenerator | null;

  return {
    lab,
    groundY,
    addShadowCaster: (mesh) => {
      if (shadowGenerator && typeof shadowGenerator.addShadowCaster === 'function') {
        shadowGenerator.addShadowCaster(mesh);
      }
    },
  };
}

// A render-once ReflectionProbe capturing the scene from a reflective test
// object's center. Call refreshProbes() to re-arm after the scene changes.
// NOTE: Babylon only auto-renders a probe's RTT when an active STANDARD
// material references it — a custom ShaderMaterial doesn't register render
// targets, so the texture must be scheduled explicitly via
// scene.customRenderTargets or it silently stays black.
export function createProbeFor(name: string, scene: Scene, mesh: Mesh): ReflectionProbe {
  const probe = new ReflectionProbe(name, 512, scene);
  probe.attachToMesh(mesh);
  probe.cubeTexture.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  scene.customRenderTargets.push(probe.cubeTexture);
  return probe;
}

// Point every probe at the scene's CURRENT mesh list (minus the reflective
// objects themselves and anything else excluded, e.g. moving proxies that
// would freeze mid-orbit in a render-once capture), then re-render. The
// meadow covers build asynchronously, so this runs on a poll after boot.
export function refreshProbes(
  scene: Scene,
  probes: ReflectionProbe[],
  excluded: AbstractMesh[],
): void {
  const excludedSet = new Set<AbstractMesh>(excluded);
  const renderList = scene.meshes.filter((mesh) => !excludedSet.has(mesh));
  for (const probe of probes) {
    probe.renderList = renderList.slice();
    probe.cubeTexture.resetRefreshCounter();
  }
}
