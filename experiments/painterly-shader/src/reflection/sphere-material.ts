import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import type { Scene } from '@babylonjs/core/scene.js';

// Baseline material for the reflection sphere: Babylon's stock PBR specular
// path, fed by the scene's reflection probe so both the ground and the sky
// show up in the reflection. Painted-reflection experiments should live as
// sibling factories here and swap in via ReflectionTestScene.setSphereMaterial.
export function createSpecularPbrMaterial(scene: Scene, probe: ReflectionProbe): PBRMaterial {
  const material = new PBRMaterial('reflection-sphere', scene);
  material.metallic = 1;
  // The probe cube is not prefiltered, so roughness beyond ~0.3 aliases badly.
  material.roughness = 0.15;
  material.albedoColor = new Color3(0.9, 0.9, 0.92);
  material.reflectionTexture = probe.cubeTexture;
  return material;
}
