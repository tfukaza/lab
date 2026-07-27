import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh.js';
import { CUBE_SIZE } from '../reflection/test-objects.js';
import type { ShowcaseObjectId } from './showcase-material.js';

export const SHOWCASE_BEVEL_SHAPE = {
  none: 0,
  box: 1,
  cylinder: 2,
} as const;

export interface ShowcaseBevelNormalProfile {
  shape: number;
  halfExtents: readonly [number, number, number];
}

const SPHERE_PROFILE: ShowcaseBevelNormalProfile = {
  shape: SHOWCASE_BEVEL_SHAPE.none,
  halfExtents: [1, 1, 1],
};
const BOX_PROFILE: ShowcaseBevelNormalProfile = {
  shape: SHOWCASE_BEVEL_SHAPE.box,
  halfExtents: [CUBE_SIZE / 2, CUBE_SIZE / 2, CUBE_SIZE / 2],
};
const CYLINDER_PROFILE: ShowcaseBevelNormalProfile = {
  shape: SHOWCASE_BEVEL_SHAPE.cylinder,
  // Babylon cylinders are authored along local Y.
  halfExtents: [4, 6, 4],
};

export function showcaseBevelNormalProfile(
  objectId: ShowcaseObjectId,
): ShowcaseBevelNormalProfile {
  if (objectId === 'specular-cube') return BOX_PROFILE;
  if (objectId.startsWith('specular-cylinder-')) return CYLINDER_PROFILE;
  return SPHERE_PROFILE;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function normalize(vector: readonly [number, number, number]): [number, number, number] {
  const length = Math.hypot(...vector);
  if (length <= 1e-8) return [0, 1, 0];
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

export function proceduralShowcaseEdgeMask(
  objectId: ShowcaseObjectId,
  position: readonly [number, number, number],
  normal: readonly [number, number, number],
  amount: number,
): number {
  const profile = showcaseBevelNormalProfile(objectId);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.none || amount <= 0) return 0;
  const width = Math.max(amount, 1e-4);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.box) {
    let mask = 0;
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(normal[axis]!) >= 0.5) continue;
      const distance = profile.halfExtents[axis]! - Math.abs(position[axis]!);
      mask = Math.max(mask, 1 - smoothstep(0, width, distance));
    }
    return mask;
  }
  const distance =
    Math.abs(normal[1]) > 0.5
      ? profile.halfExtents[0] - Math.hypot(position[0], position[2])
      : profile.halfExtents[1] - Math.abs(position[1]);
  return 1 - smoothstep(0, width, distance);
}

export function steerShowcaseSpecularNormal(
  normal: readonly [number, number, number],
  sunDirection: readonly [number, number, number],
  viewDirection: readonly [number, number, number],
  amount: number,
  edgeMask: number,
): [number, number, number] {
  const base = normalize(normal);
  const halfVector = normalize([
    sunDirection[0] + viewDirection[0],
    sunDirection[1] + viewDirection[1],
    sunDirection[2] + viewDirection[2],
  ]);
  const weight = Math.max(0, Math.min(1, amount * edgeMask));
  return normalize([
    base[0] + (halfVector[0] - base[0]) * weight,
    base[1] + (halfVector[1] - base[1]) * weight,
    base[2] + (halfVector[2] - base[2]) * weight,
  ]);
}

/**
 * CPU twin of the shader's procedural normal field. This is intentionally
 * exported for deterministic tests and editor-side previews; render geometry
 * itself is never rebuilt.
 */
export function proceduralShowcaseNormal(
  objectId: ShowcaseObjectId,
  position: readonly [number, number, number],
  normal: readonly [number, number, number],
  amount: number,
): [number, number, number] {
  const profile = showcaseBevelNormalProfile(objectId);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.none || amount <= 0) {
    return normalize(normal);
  }
  const width = Math.max(amount, 1e-4);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.box) {
    const result: [number, number, number] = [...normal];
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(normal[axis]!) >= 0.5) continue;
      const distance = profile.halfExtents[axis]! - Math.abs(position[axis]!);
      const weight = 1 - smoothstep(0, width, distance);
      result[axis] = result[axis]! + Math.sign(position[axis]!) * weight;
    }
    return normalize(result);
  }

  const radialLength = Math.hypot(position[0], position[2]);
  const radialX = radialLength > 1e-5 ? position[0] / radialLength : 0;
  const radialZ = radialLength > 1e-5 ? position[2] / radialLength : 0;
  if (Math.abs(normal[1]) > 0.5) {
    const rimDistance = profile.halfExtents[0] - radialLength;
    const weight = 1 - smoothstep(0, width, rimDistance);
    return normalize([
      normal[0] + radialX * weight,
      normal[1],
      normal[2] + radialZ * weight,
    ]);
  }
  const capDistance = profile.halfExtents[1] - Math.abs(position[1]);
  const weight = 1 - smoothstep(0, width, capDistance);
  return normalize([
    normal[0],
    normal[1] + Math.sign(position[1]) * weight,
    normal[2],
  ]);
}

export const SHOWCASE_BEVEL_NORMAL_GLSL = /* glsl */ `
float showcaseProceduralEdgeMask(vec3 localPosition,vec3 localNormal,float amount,float shape,vec3 halfExtents){
  vec3 baseNormal=normalize(localNormal);
  if(shape<0.5||amount<=0.0001)return 0.0;
  float width=max(amount,0.0001);
  if(shape<1.5){
    vec3 edgeDistance=halfExtents-abs(localPosition);
    vec3 edgeWeight=vec3(1.0)-smoothstep(vec3(0.0),vec3(width),edgeDistance);
    vec3 primaryAxis=step(vec3(0.5),abs(baseNormal));
    vec3 adjacentWeight=edgeWeight*(vec3(1.0)-primaryAxis);
    return max(adjacentWeight.x,max(adjacentWeight.y,adjacentWeight.z));
  }
  float edgeDistance=abs(baseNormal.y)>0.5
    ?halfExtents.x-length(localPosition.xz)
    :halfExtents.y-abs(localPosition.y);
  return 1.0-smoothstep(0.0,width,edgeDistance);
}

vec3 showcaseProceduralNormal(vec3 localPosition,vec3 localNormal,float amount,float shape,vec3 halfExtents){
  vec3 baseNormal=normalize(localNormal);
  if(shape<0.5||amount<=0.0001)return baseNormal;
  float width=max(amount,0.0001);
  if(shape<1.5){
    vec3 edgeDistance=halfExtents-abs(localPosition);
    vec3 edgeWeight=vec3(1.0)-smoothstep(vec3(0.0),vec3(width),edgeDistance);
    vec3 primaryAxis=step(vec3(0.5),abs(baseNormal));
    vec3 adjacentNormal=sign(localPosition)*edgeWeight*(vec3(1.0)-primaryAxis);
    return normalize(baseNormal+adjacentNormal);
  }
  float radialLength=length(localPosition.xz);
  vec2 radialDirection=radialLength>0.0001?localPosition.xz/radialLength:vec2(0.0);
  if(abs(baseNormal.y)>0.5){
    float rimDistance=halfExtents.x-radialLength;
    float edgeWeight=1.0-smoothstep(0.0,width,rimDistance);
    return normalize(baseNormal+vec3(radialDirection.x*edgeWeight,0.0,radialDirection.y*edgeWeight));
  }
  float capDistance=halfExtents.y-abs(localPosition.y);
  float edgeWeight=1.0-smoothstep(0.0,width,capDistance);
  return normalize(baseNormal+vec3(0.0,sign(localPosition.y)*edgeWeight,0.0));
}
`;

const EXTERNAL_UNIFORMS = [
  'showcaseBevelAmount',
  'showcaseBevelShape',
  'showcaseBevelHalfExtents',
  'showcaseBevelWorld',
];

/**
 * Injects the same analytic, normal-map-like edge rounding into Babylon's PBR
 * material. Shape and transform are bound per submesh so one PBR material can
 * still be shared by every showcase object.
 */
export class ShowcasePbrBevelNormalPlugin extends MaterialPluginBase {
  private amount = 0;

  constructor(material: PBRMaterial) {
    super(material, 'ShowcaseBevelNormal', 178, {}, true, true);
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override getClassName(): string {
    return 'ShowcasePbrBevelNormalPlugin';
  }

  setAmount(amount: number): void {
    this.amount = Math.max(0, amount);
  }

  override getUniforms(): { externalUniforms?: string[] } {
    return { externalUniforms: EXTERNAL_UNIFORMS };
  }

  override bindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    const effect = subMesh.effect;
    if (!effect) return;
    const meshName = subMesh.getMesh().name;
    const objectId = meshName.endsWith('sphere')
      ? 'specular-sphere'
      : meshName.endsWith('cube')
        ? 'specular-cube'
        : meshName.endsWith('cylinder-horizontal')
          ? 'specular-cylinder-horizontal'
          : meshName.endsWith('cylinder-vertical')
            ? 'specular-cylinder-vertical'
            : 'specular-blue-stripe-silver';
    const profile = showcaseBevelNormalProfile(objectId);
    effect.setFloat('showcaseBevelAmount', this.amount);
    effect.setFloat('showcaseBevelShape', profile.shape);
    effect.setFloat3(
      'showcaseBevelHalfExtents',
      profile.halfExtents[0],
      profile.halfExtents[1],
      profile.halfExtents[2],
    );
    effect.setMatrix('showcaseBevelWorld', subMesh.getMesh().getWorldMatrix());
  }

  override getCustomCode(
    shaderType: string,
    shaderLanguage = ShaderLanguage.GLSL,
  ): Record<string, string> | null {
    if (shaderLanguage !== ShaderLanguage.GLSL) return null;
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS:
          'varying vec3 vShowcaseLocalPosition;varying vec3 vShowcaseLocalNormal;',
        CUSTOM_VERTEX_MAIN_END:
          'vShowcaseLocalPosition=positionUpdated;vShowcaseLocalNormal=normalUpdated;',
      };
    }
    if (shaderType === 'fragment') {
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: `
varying vec3 vShowcaseLocalPosition;varying vec3 vShowcaseLocalNormal;
uniform float showcaseBevelAmount;uniform float showcaseBevelShape;
uniform vec3 showcaseBevelHalfExtents;uniform mat4 showcaseBevelWorld;
${SHOWCASE_BEVEL_NORMAL_GLSL}`,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
normalW=normalize(mat3(showcaseBevelWorld)*showcaseProceduralNormal(
  vShowcaseLocalPosition,
  vShowcaseLocalNormal,
  showcaseBevelAmount,
  showcaseBevelShape,
  showcaseBevelHalfExtents
));`,
      };
    }
    return null;
  }
}
