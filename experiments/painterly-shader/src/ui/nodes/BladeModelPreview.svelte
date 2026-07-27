<script lang="ts">
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { LinesMesh } from '@babylonjs/core/Meshes/linesMesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Scene } from '@babylonjs/core/scene.js';
import { onDestroy, onMount } from 'svelte';
import {
  buildBentBladeRows,
  buildBladeBendProfile,
  buildBladeVertexData,
} from '../../generator/blade-geometry.js';
import { normalizeBladeSegments, type OrigamiBladeParams } from '../../generator/config.js';

const WIDTH = 156;
const HEIGHT = 132;

let {
  params,
  label,
  revision,
}: {
  params: OrigamiBladeParams;
  label: string;
  revision: string;
} = $props();

let canvas: HTMLCanvasElement | null = $state(null);
let engine: Engine | null = null;
let scene: Scene | null = null;
let camera: FreeCamera | null = null;
let mesh: LinesMesh | null = null;
let renderFrame: number | null = null;
let renderGeneration = 0;

function renderUntilSettled(): void {
  const generation = ++renderGeneration;
  if (renderFrame !== null) cancelAnimationFrame(renderFrame);
  const draw = (remaining: number): void => {
    if (!scene || generation !== renderGeneration) return;
    scene.render();
    if (remaining > 0) renderFrame = requestAnimationFrame(() => draw(remaining - 1));
    else renderFrame = null;
  };
  draw(12);
}

function rebuild(current: OrigamiBladeParams): void {
  if (!scene || !camera) return;
  mesh?.dispose(false, true);

  const blade = buildBladeVertexData({
    ...current,
    rootColor: '#ffffff',
    tipColor: '#ffffff',
  });
  const positions = [...blade.positions];
  const bendRadians = Math.max(0, Math.min(90, current.tipAngleDegrees)) * Math.PI / 180;
  const bentRows = buildBentBladeRows(
    buildBladeBendProfile(
      current.height,
      current.segments,
      current.tipDropRatio,
      current.subdivisionDistribution,
    ),
    bendRadians,
  );

  // Production reconstructs the same fixed-length segment chain in GLSL.
  // Baking it here keeps this tiny scene representative without loading the
  // terrain material stack.
  for (let vertex = 0; vertex < blade.rowIndices.length; vertex++) {
    const offset = vertex * 3;
    const row = bentRows[blade.rowIndices[vertex]!]!;
    positions[offset + 1] = row.y;
    positions[offset + 2] = row.z;
  }

  const frontFaceVertexCount = (normalizeBladeSegments(current.segments) + 1) * 2;
  const edgeKeys = new Set<string>();
  const lines: Vector3[][] = [];
  const addEdge = (a: number, b: number): void => {
    if (a >= frontFaceVertexCount || b >= frontFaceVertexCount) return;
    const lower = Math.min(a, b);
    const upper = Math.max(a, b);
    const key = `${lower}:${upper}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    lines.push([
      Vector3.FromArray(positions, lower * 3),
      Vector3.FromArray(positions, upper * 3),
    ]);
  };
  for (let index = 0; index < blade.indices.length; index += 3) {
    const a = blade.indices[index]!;
    const b = blade.indices[index + 1]!;
    const c = blade.indices[index + 2]!;
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }
  mesh = MeshBuilder.CreateLineSystem('blade-model-wireframe', { lines }, scene);
  mesh.color = Color3.FromHexString('#a7ca80');
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (let offset = 0; offset < positions.length; offset += 3) {
    minX = Math.min(minX, positions[offset]!);
    minY = Math.min(minY, positions[offset + 1]!);
    minZ = Math.min(minZ, positions[offset + 2]!);
    maxX = Math.max(maxX, positions[offset]!);
    maxY = Math.max(maxY, positions[offset + 1]!);
    maxZ = Math.max(maxZ, positions[offset + 2]!);
  }
  const target = new Vector3(
    (minX + maxX) * 0.5,
    (minY + maxY) * 0.5,
    (minZ + maxZ) * 0.5,
  );
  const extent = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 0.1);
  camera.position.set(
    target.x + extent * 0.8,
    target.y + extent * 0.25,
    target.z - extent * 1.6,
  );
  const aspect = WIDTH / HEIGHT;
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.orthoLeft = -extent * 0.62 * aspect;
  camera.orthoRight = extent * 0.62 * aspect;
  camera.orthoBottom = -extent * 0.62;
  camera.orthoTop = extent * 0.62;
  camera.setTarget(target);
  renderUntilSettled();
}

onMount(() => {
  if (!canvas) return;
  engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: false,
    premultipliedAlpha: false,
  });
  scene = new Scene(engine);
  scene.clearColor = new Color4(0.055, 0.067, 0.052, 1);
  camera = new FreeCamera(
    'blade-model-preview-camera',
    new Vector3(2, 2, -6),
    scene,
  );
  camera.minZ = 0.01;
  scene.activeCamera = camera;
  rebuild(params);
});

$effect(() => {
  revision;
  const current: OrigamiBladeParams = {
    width: params.width,
    outlineCurvature: params.outlineCurvature,
    topWidth: params.topWidth,
    height: params.height,
    segments: params.segments,
    subdivisionDistribution: params.subdivisionDistribution,
    tipAngleDegrees: params.tipAngleDegrees,
    tipDropRatio: params.tipDropRatio,
  };
  rebuild(current);
});

onDestroy(() => {
  renderGeneration++;
  if (renderFrame !== null) cancelAnimationFrame(renderFrame);
  mesh?.dispose(false, true);
  scene?.dispose();
  engine?.dispose();
  mesh = null;
  camera = null;
  scene = null;
  engine = null;
  renderFrame = null;
});
</script>

<canvas
  bind:this={canvas}
  width={WIDTH}
  height={HEIGHT}
  aria-label={`${label} wireframe preview`}
></canvas>

<style>
  canvas {
    width: 156px;
    height: 132px;
    border: 1px solid #30392c;
    border-radius: 4px;
    background: #10130f;
  }
</style>
