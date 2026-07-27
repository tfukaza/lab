import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh.js';
import { TERRAIN_DEBUG_VIEWS, type CompiledMeadow, type TerrainDebugView, shaderVariantKey } from './config.js';

interface PainterlyShaderDefines extends MaterialDefines {
  TERRAIN_LAB_ACTIVE: boolean;
  TERRAIN_LAB_FBM: boolean;
  TERRAIN_LAB_WARP: boolean;
  TERRAIN_LAB_SURFACE_BLEND: boolean;
  TERRAIN_LAB_PROC_GROUND: boolean;
  TERRAIN_LAB_FBM_OCTAVES: number;
}

const EXTERNAL_UNIFORMS = [
  'painterlySeed',
  'painterlyDebugView',
  'painterlyBombingA',
  'painterlyBombingB',
  'painterlyFbmParams',
  'painterlyWarpParams',
  'painterlyBlendParams',
  'painterlySlot0',
  'painterlySlot1',
  'painterlySlot2',
  'painterlySlot3',
  'painterlyTint0',
  'painterlyTint1',
  'painterlyTint2',
  'painterlyTint3',
  'painterlyPbrParams',
];

function hexRgb(value: string): [number, number, number] {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  if (!match) return [1, 1, 1];
  return [
    Number.parseInt(match[1]!, 16) / 255,
    Number.parseInt(match[2]!, 16) / 255,
    Number.parseInt(match[3]!, 16) / 255,
  ];
}

/** Live experiment terrain composition injected into Babylon's regular PBR material. */
export class PainterlyShaderMaterialPlugin extends MaterialPluginBase {
  private config: CompiledMeadow;
  private debugView: TerrainDebugView = 'final';
  private referenceMode = false;
  private variant = '';

  constructor(
    private material: PBRMaterial,
    private sharedDetail: Texture,
    private groundTexture: Texture,
    private bladeDebugTexture: Texture,
    config: CompiledMeadow,
  ) {
    super(
      material,
      'PainterlyShaderComposer',
      176,
      {
        TERRAIN_LAB_ACTIVE: true,
        TERRAIN_LAB_FBM: false,
        TERRAIN_LAB_WARP: false,
        TERRAIN_LAB_SURFACE_BLEND: false,
        TERRAIN_LAB_PROC_GROUND: false,
        TERRAIN_LAB_FBM_OCTAVES: 1,
      },
      true,
      true,
    );
    this.config = structuredClone(config);
    this.variant = shaderVariantKey(config);
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }
  override getClassName(): string {
    return 'PainterlyShaderMaterialPlugin';
  }

  update(
    config: CompiledMeadow,
    debugView: TerrainDebugView,
    referenceMode: boolean,
  ): void {
    const nextVariant = shaderVariantKey(config, referenceMode);
    this.config = structuredClone(config);
    this.debugView = debugView;
    this.referenceMode = referenceMode;
    if (nextVariant !== this.variant) {
      this.variant = nextVariant;
      this.material.markAsDirty(Material.AllDirtyFlag);
    }
  }

  override prepareDefines(defines: MaterialDefines): void {
    const target = defines as PainterlyShaderDefines;
    target.TERRAIN_LAB_ACTIVE = !this.referenceMode;
    target.TERRAIN_LAB_FBM = !this.referenceMode && this.config.stages.fbm;
    target.TERRAIN_LAB_WARP = !this.referenceMode && this.config.stages.warp;
    target.TERRAIN_LAB_SURFACE_BLEND = !this.referenceMode && this.config.stages.surfaceBlend;
    target.TERRAIN_LAB_PROC_GROUND = !this.referenceMode && this.config.groundColorExpr !== null;
    target.TERRAIN_LAB_FBM_OCTAVES = Math.max(1, Math.min(8, Math.round(this.config.fbm.octaves)));
  }

  override prepareDefinesBeforeAttributes(defines: MaterialDefines): void {
    const target = defines as MaterialDefines & { _needUVs: boolean; MAINUV1: boolean };
    target._needUVs = true;
    target.MAINUV1 = true;
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('painterlyDetail', 'painterlyGround', 'painterlyBladeDebug');
  }

  override getActiveTextures(activeTextures: Texture[]): void {
    activeTextures.push(
      this.sharedDetail,
      this.groundTexture,
      this.bladeDebugTexture,
    );
  }

  override hasTexture(texture: Texture): boolean {
    return (
      texture === this.sharedDetail ||
      texture === this.groundTexture ||
      texture === this.bladeDebugTexture
    );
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
    if (!effect || this.referenceMode) return;
    effect.setTexture('painterlyDetail', this.sharedDetail);
    effect.setTexture('painterlyGround', this.groundTexture);
    effect.setTexture('painterlyBladeDebug', this.bladeDebugTexture);
    effect.setFloat('painterlySeed', this.config.seed);
    effect.setFloat('painterlyDebugView', TERRAIN_DEBUG_VIEWS.indexOf(this.debugView));
    effect.setFloat4(
      'painterlyBombingA',
      this.config.bombing.cells,
      this.config.bombing.scaleMin,
      this.config.bombing.scaleMax,
      this.config.bombing.offset,
    );
    effect.setFloat4(
      'painterlyBombingB',
      this.config.bombing.rotation,
      this.config.bombing.mirror,
      this.config.bombing.cellBlend,
      0,
    );
    effect.setFloat4(
      'painterlyFbmParams',
      this.config.fbm.scale,
      this.config.fbm.strength,
      this.config.fbm.lacunarity,
      this.config.fbm.gain,
    );
    effect.setFloat3(
      'painterlyWarpParams',
      this.config.warp.scale,
      this.config.warp.strength,
      this.config.warp.secondaryScale,
    );
    effect.setFloat2('painterlyBlendParams', this.config.blend.macroTint, this.config.blend.edgeBreakup);
    for (let index = 0; index < 4; index++) {
      const slot = this.config.slots[index]!;
      const tint = hexRgb(slot.tint);
      effect.setFloat4(`painterlySlot${index}`, slot.tiling, slot.coverage, slot.threshold, slot.softness);
      effect.setFloat3(`painterlyTint${index}`, tint[0], tint[1], tint[2]);
    }
    effect.setFloat3('painterlyPbrParams', this.config.pbr.baseRoughness, this.config.pbr.ao, this.config.pbr.metallic);
  }

  override getCustomCode(shaderType: string, shaderLanguage = ShaderLanguage.GLSL): Record<string, string> | null {
    if (shaderLanguage !== ShaderLanguage.GLSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef TERRAIN_LAB_ACTIVE
uniform sampler2D painterlyDetail;uniform sampler2D painterlyGround;uniform sampler2D painterlyBladeDebug;
uniform float painterlySeed;uniform float painterlyDebugView;
uniform vec4 painterlyBombingA;uniform vec4 painterlyBombingB;
uniform vec4 painterlyFbmParams;uniform vec3 painterlyWarpParams;uniform vec2 painterlyBlendParams;
uniform vec4 painterlySlot0;uniform vec4 painterlySlot1;uniform vec4 painterlySlot2;uniform vec4 painterlySlot3;
uniform vec3 painterlyTint0;uniform vec3 painterlyTint1;uniform vec3 painterlyTint2;uniform vec3 painterlyTint3;uniform vec3 painterlyPbrParams;
vec3 painterlyDebugOutput=vec3(0.0);float painterlyDebugOverride=0.0;

vec2 painterlyHash22(vec2 p,float salt){
  p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));
  return fract(sin(p+salt+painterlySeed*0.017)*43758.5453123);
}
float painterlyValueNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  float a=painterlyHash22(i,17.0).x,b=painterlyHash22(i+vec2(1.0,0.0),17.0).x;
  float c=painterlyHash22(i+vec2(0.0,1.0),17.0).x,d=painterlyHash22(i+vec2(1.0),17.0).x;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float painterlyFbmNoise(vec2 p){
  float sum=0.0,amplitude=0.5,normalizer=0.0;
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;p*=painterlyFbmParams.z;amplitude*=painterlyFbmParams.w;
#if TERRAIN_LAB_FBM_OCTAVES > 1
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;p*=painterlyFbmParams.z;amplitude*=painterlyFbmParams.w;
#endif
#if TERRAIN_LAB_FBM_OCTAVES > 2
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;p*=painterlyFbmParams.z;amplitude*=painterlyFbmParams.w;
#endif
#if TERRAIN_LAB_FBM_OCTAVES > 3
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;p*=painterlyFbmParams.z;amplitude*=painterlyFbmParams.w;
#endif
#if TERRAIN_LAB_FBM_OCTAVES > 4
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;p*=painterlyFbmParams.z;amplitude*=painterlyFbmParams.w;
#endif
#if TERRAIN_LAB_FBM_OCTAVES > 5
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;p*=painterlyFbmParams.z;amplitude*=painterlyFbmParams.w;
#endif
#if TERRAIN_LAB_FBM_OCTAVES > 6
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;p*=painterlyFbmParams.z;amplitude*=painterlyFbmParams.w;
#endif
#if TERRAIN_LAB_FBM_OCTAVES > 7
  sum+=painterlyValueNoise(p)*amplitude;normalizer+=amplitude;
#endif
  return sum/max(normalizer,0.0001);
}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef TERRAIN_LAB_ACTIVE
vec2 painterlyUv=vAlbedoUV;float procedural=0.5;float secondary=0.5;
#ifdef TERRAIN_LAB_FBM
procedural=painterlyFbmNoise(painterlyUv*painterlyFbmParams.x);
secondary=painterlyFbmNoise(painterlyUv*painterlyFbmParams.x*1.73+vec2(23.4,9.1));
#endif
#ifdef TERRAIN_LAB_WARP
vec2 warpVector=vec2(painterlyValueNoise(painterlyUv*painterlyWarpParams.x),painterlyValueNoise(painterlyUv*painterlyWarpParams.x*painterlyWarpParams.z+19.7))-0.5;
painterlyUv+=warpVector*painterlyWarpParams.y;
#endif
vec3 slot0=painterlyTint0;vec3 slot1=painterlyTint1;vec3 slot2=painterlyTint2;vec3 slot3=painterlyTint3;
vec4 weights=vec4(1.0,0.0,0.0,0.0);
#ifdef TERRAIN_LAB_SURFACE_BLEND
float edge=(painterlyValueNoise(painterlyUv*painterlyFbmParams.x*3.1+41.0)-0.5)*painterlyBlendParams.y;
weights.y=smoothstep(painterlySlot1.z-painterlySlot1.w,painterlySlot1.z+painterlySlot1.w,procedural+edge)*painterlySlot1.y;
weights.z=smoothstep(painterlySlot2.z-painterlySlot2.w,painterlySlot2.z+painterlySlot2.w,secondary-edge)*painterlySlot2.y;
weights.w=smoothstep(painterlySlot3.z-painterlySlot3.w,painterlySlot3.z+painterlySlot3.w,(procedural+secondary)*0.5+edge)*painterlySlot3.y;
weights.x=max(0.04,1.0-max(max(weights.y,weights.z),weights.w));weights/=max(dot(weights,vec4(1.0)),0.0001);
#endif
vec3 composed=slot0*weights.x+slot1*weights.y+slot2*weights.z+slot3*weights.w;
#ifdef TERRAIN_LAB_PROC_GROUND
// CPU-generated procedural ground replaces the image-slot composition. The
// texture is sampled after the warp offset so Domain warp still applies, and
// FBM variation plus the detail/PBR stages continue to layer on top.
composed=pow(max(texture2D(painterlyGround,painterlyUv).rgb,vec3(0.0)),vec3(2.2));
#endif
float variation=1.0;
#ifdef TERRAIN_LAB_FBM
variation+=(procedural-0.5)*painterlyFbmParams.y;
#endif
composed*=mix(1.0,variation,painterlyBlendParams.x+0.45);
surfaceAlbedo=clamp(composed,0.0,1.0);
if(painterlyDebugView==1.0){painterlyDebugOutput=surfaceAlbedo;painterlyDebugOverride=1.0;}
else if(painterlyDebugView==2.0){painterlyDebugOutput=vec3(procedural);painterlyDebugOverride=1.0;}
else if(painterlyDebugView==3.0){painterlyDebugOutput=vec3(fract(painterlyUv),0.0);painterlyDebugOverride=1.0;}
else if(painterlyDebugView>=4.0&&painterlyDebugView<=7.0){
  float index=painterlyDebugView-4.0;painterlyDebugOutput=vec3(index==0.0?weights.x:index==1.0?weights.y:index==2.0?weights.z:weights.w);painterlyDebugOverride=1.0;
}else if(painterlyDebugView==8.0){painterlyDebugOutput=texture2D(painterlyDetail,painterlyUv*32.0).rgb;painterlyDebugOverride=1.0;}
else if(painterlyDebugView==9.0){painterlyDebugOutput=normalW*0.5+0.5;painterlyDebugOverride=1.0;}
else if(painterlyDebugView==10.0){painterlyDebugOutput=vec3(painterlyPbrParams.x);painterlyDebugOverride=1.0;}
else if(painterlyDebugView==11.0){painterlyDebugOutput=vec3(painterlyPbrParams.y);painterlyDebugOverride=1.0;}
// Blade noise fields are CPU-baked into painterlyBladeDebug; the raw vAlbedoUV (not
// the warped painterlyUv) keeps the overlay aligned with actual blade placement.
else if(painterlyDebugView>=12.0&&painterlyDebugView<=13.0){painterlyDebugOutput=texture2D(painterlyBladeDebug,vAlbedoUV).rgb;painterlyDebugOverride=1.0;}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
#ifdef TERRAIN_LAB_ACTIVE
if(painterlyDebugOverride>0.5)finalColor=vec4(painterlyDebugOutput,1.0);
#endif`,
    };
  }
}
