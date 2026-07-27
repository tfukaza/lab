import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';

// The reflective test subjects, shared by both scene modes: a sphere (curved
// surface — the "car body" stand-in) and a cube (flat faces, hard normals) so
// different kinds of specular surfaces can be compared under the same shader.

export interface TestObjects {
  sphere: Mesh;
  cube: Mesh;
}

export const SPHERE_DIAMETER = 12;
export const CUBE_SIZE = 9;

export function createTestObjects(scene: Scene, groundY: number): TestObjects {
  const sphere = MeshBuilder.CreateSphere(
    'painterly-reflection-test-sphere',
    { diameter: SPHERE_DIAMETER, segments: 64 },
    scene,
  );
  // Slightly above resting height so the ground reflection reads on the underside.
  sphere.position.set(0, groundY + SPHERE_DIAMETER / 2 + 1, 0);

  const cube = MeshBuilder.CreateBox('painterly-reflection-test-cube', { size: CUBE_SIZE }, scene);
  cube.position.set(-14, groundY + CUBE_SIZE / 2, 2);
  // Yawed so its two visible faces catch different reflection content.
  cube.rotation.y = Math.PI / 6;

  return { sphere, cube };
}
