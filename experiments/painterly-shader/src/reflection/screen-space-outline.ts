import { Material } from '@babylonjs/core/Materials/material.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector2 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';

const VERTEX_SOURCE = /* glsl */ `
precision highp float;

attribute vec3 position;
attribute vec3 normal;

uniform mat4 worldViewProjection;
uniform vec2 uViewportCssSize;
uniform float uThicknessCssPixels;

void main() {
  vec4 clipPosition = worldViewProjection * vec4(position, 1.0);
  vec4 clipNormalEnd = worldViewProjection * vec4(position + normal, 1.0);

  vec2 positionNdc = clipPosition.xy / max(abs(clipPosition.w), 0.000001);
  vec2 normalEndNdc = clipNormalEnd.xy / max(abs(clipNormalEnd.w), 0.000001);
  vec2 normalCss = (normalEndNdc - positionNdc) * uViewportCssSize * 0.5;
  float normalLength = length(normalCss);

  if (normalLength > 0.0001 && uThicknessCssPixels > 0.0) {
    vec2 directionCss = normalCss / normalLength;
    vec2 offsetNdc =
      directionCss * uThicknessCssPixels * 2.0 / max(uViewportCssSize, vec2(1.0));
    clipPosition.xy += offsetNdc * clipPosition.w;
  }

  gl_Position = clipPosition;
}
`;

const FRAGMENT_SOURCE = /* glsl */ `
precision highp float;

uniform vec3 uBorderColor;

void main() {
  gl_FragColor = vec4(uBorderColor, 1.0);
}
`;

export function createScreenSpaceOutlineMaterial(scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    'terrain-showcase-screen-space-outline',
    scene,
    { vertexSource: VERTEX_SOURCE, fragmentSource: FRAGMENT_SOURCE },
    {
      attributes: ['position', 'normal'],
      uniforms: [
        'worldViewProjection',
        'uViewportCssSize',
        'uThicknessCssPixels',
        'uBorderColor',
      ],
    },
  );
  // Inverted hull: draw the expanded back faces, then let the original mesh
  // cover the interior. Only the constant-width silhouette remains visible.
  material.backFaceCulling = true;
  material.sideOrientation = Material.ClockWiseSideOrientation;

  const viewportCssSize = new Vector2(1, 1);
  scene.onBeforeRenderObservable.add(() => {
    const engine = scene.getEngine();
    const rect = engine.getRenderingCanvasClientRect();
    viewportCssSize.set(
      Math.max(rect?.width ?? engine.getRenderWidth(), 1),
      Math.max(rect?.height ?? engine.getRenderHeight(), 1),
    );
    material.setVector2('uViewportCssSize', viewportCssSize);
  });
  return material;
}

export function applyScreenSpaceOutlineParams(
  material: ShaderMaterial,
  color: string,
  thicknessCssPixels: number,
): void {
  material.setColor3('uBorderColor', Color3.FromHexString(color));
  material.setFloat('uThicknessCssPixels', Math.max(0, thicknessCssPixels));
}
