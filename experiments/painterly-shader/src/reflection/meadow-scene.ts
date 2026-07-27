// PainterlyShaderScene's pointer picking needs Ray's side effects; the main demo
// gets this transitively through its UI imports, a plain entry must ask.
import '@babylonjs/core/Culling/ray.js';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { PainterlyShaderScene } from '../generator/scene.js';
import { createDefaultEnvironment } from '../ui/environment/presets.js';
import { compileGraph } from '../ui/graph/compile.js';
import { loadPresetGraph } from '../ui/graph/presets.js';

// Boots the real illustration meadow (grass, shrubs, painted ground) as the
// reflection test's environment. Everything here is a READ-ONLY reuse of the
// main experiment: PainterlyShaderScene is self-booting (its constructor starts the
// render loop), and the default WorldEditorState already hides the editor
// cube, rusted car, stop sign, and interaction sphere — so omitting those
// constructor args yields a props-free meadow. The node UI and its Svelte
// stores are bypassed entirely: the graph comes straight from the
// illustration-meadow preset, the environment from the cozy preset.

export interface MeadowTestScene {
  painterlyScene: PainterlyShaderScene;
  /** Terrain height at the world origin, where the test objects sit. */
  groundY: number;
  addShadowCaster(mesh: Mesh): void;
}

export async function createMeadowTestScene(canvas: HTMLCanvasElement): Promise<MeadowTestScene> {
  const environment = createDefaultEnvironment();
  const graph = await loadPresetGraph('illustration-meadow');
  if (!graph) throw new Error('Failed to load the illustration-meadow graph preset');
  const { compiled, issues } = compileGraph(graph, environment);
  for (const issue of issues) console.warn('[painterly-reflection-test] graph compile issue:', issue);

  const painterlyScene = new PainterlyShaderScene(
    canvas,
    compiled,
    (message) => console.error('[painterly-reflection-test]', message),
    { showcaseEnabled: false },
  );

  // Same sampling the scene uses internally for grounded objects.
  const groundY = 0;

  // The constructor frames the meadow composition; reframe onto the test
  // objects at the origin (the "close" preset angles, wider radius).
  painterlyScene.camera.setTarget(new Vector3(0, groundY + 6, 0));
  painterlyScene.camera.alpha = -Math.PI / 2.3;
  painterlyScene.camera.beta = 1.04;
  painterlyScene.camera.radius = 60;

  // The meadow's sun + shadow generator are private on PainterlyShaderScene, but
  // reachable by name — registering our meshes there makes them shadow the
  // grass like any grounded prop.
  const sun = painterlyScene.scene.getLightByName('painterly-shader-sun') as DirectionalLight | null;
  const shadowGenerator = (sun?.getShadowGenerator() ?? null) as ShadowGenerator | null;

  return {
    painterlyScene,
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
