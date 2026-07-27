import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  SHOWCASE_OBJECT_IDS,
} from '../src/generator/showcase-material.js';
import {
  SHOWCASE_OBJECT_ID_CHANNEL_MAX,
  encodeShowcaseObjectId,
} from '../src/generator/showcase-object-id.js';
import {
  SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
  SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_SOURCE_GLSL,
} from '../src/generator/showcase-effects-shaders.js';

const materialSource = fs.readFileSync(
  'src/reflection/painterly-material.ts',
  'utf8',
);

function sourceBetween(startMarker: string, endMarker: string): string {
  const start = materialSource.indexOf(startMarker);
  const end = materialSource.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0, `missing source marker: ${startMarker}`);
  assert.ok(end > start, `missing source marker: ${endMarker}`);
  return materialSource.slice(start, end);
}

describe('painterly auxiliary MRT contract', () => {
  it('declares and writes exactly five MRT attachments', () => {
    const attachmentIndices = [
      ...SHOWCASE_EFFECTS_SOURCE_GLSL.matchAll(/gl_FragData\[(\d+)]/g),
    ].map((match) => Number(match[1]));
    assert.deepEqual(
      [...new Set(attachmentIndices)].sort((left, right) => left - right),
      [0, 1, 2, 3, 4],
    );
    assert.match(
      materialSource,
      /auxiliaryMode === 'full'[\s\S]*?\['PAINTERLY_AUXILIARY']/,
    );
    assert.match(
      SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
      /layout\(location=0\) out highp vec4 glFragData\[5\]/,
    );
    assert.match(
      materialSource,
      /#ifdef PAINTERLY_AUXILIARY_BLOOM_SOURCE\s*\$\{SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL\}\s*#elif defined\(PAINTERLY_AUXILIARY\)\s*\$\{SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL\}\s*#endif/,
    );
  });

  it('offers a compact two-attachment bloom source while preserving the full legacy option', () => {
    assert.match(
      materialSource,
      /export type PainterlyAuxiliaryMode = 'full' \| 'bloom-source';/,
    );
    assert.match(
      materialSource,
      /options\.auxiliaryMode \?\? \(options\.auxiliary \? 'full' : null\)/,
    );
    assert.match(
      materialSource,
      /auxiliaryMode === 'bloom-source'[\s\S]*?\['PAINTERLY_AUXILIARY', 'PAINTERLY_AUXILIARY_BLOOM_SOURCE']/,
    );
    assert.match(
      SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL,
      /layout\(location=0\) out highp vec4 glFragData\[2\]/,
    );
    const compactAttachmentIndices = [
      ...SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL.matchAll(
        /gl_FragData\[(\d+)]/g,
      ),
    ].map((match) => Number(match[1]));
    assert.deepEqual(
      [...new Set(compactAttachmentIndices)].sort(
        (left, right) => left - right,
      ),
      [0, 1],
    );
    assert.match(
      SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
      /gl_FragData\[0]\s*=\s*vec4\([\s\S]*?selectiveBloomEmission[\s\S]*?weightedObjectId/,
    );
    assert.match(
      SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
      /gl_FragData\[1]\s*=\s*vec4\([\s\S]*?positiveViewDepth[\s\S]*?safeCoverage/,
    );
  });

  it('keeps color, emission, coverage, view depth, and object id in separate targets', () => {
    assert.match(
      materialSource,
      /selectiveBloomEmission\s*=\s*vec3\(0\.0\)/,
    );
    assert.match(
      materialSource,
      /vec3 painterlySelectiveBloomEmission\([\s\S]*?return regularSpecular \* uRegularSpecularBloom[\s\S]*?exaggeratedSpecular \* uExaggeratedSpecularBloom/,
    );
    assert.match(
      materialSource,
      /showcaseWriteEffectsSource\(\s*painterlyColor\.rgb,\s*selectiveBloomEmission,\s*painterlyColor\.a,\s*vViewDepth,\s*uObjectId\s*\)/,
    );
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[0]\s*=\s*vec4\(max\(finalColor/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[1]\s*=\s*vec4\(max\(selectiveBloomEmission/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[2]\s*=\s*vec4\(safeCoverage/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[3]\s*=\s*vec4\(max\(positiveViewDepth/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[4]\s*=\s*vec4\(clamp\(normalizedObjectId/);
  });

  it('keeps bloom-source emission and metadata without running full shading', () => {
    const bloomShader = sourceBetween(
      'vec3 shadePainterlyBloomSource()',
      'vec4 shadePainterly(out vec3 selectiveBloomEmission)',
    );
    assert.match(bloomShader, /painterlySurfaceFrame\(N, V, edgeMask\)/);
    assert.match(
      bloomShader,
      /painterlySpecularLayers\([\s\S]*?regularSpecular,[\s\S]*?exaggeratedSpecular/,
    );
    assert.match(
      bloomShader,
      /return painterlySelectiveBloomEmission\([\s\S]*?regularSpecular,[\s\S]*?exaggeratedSpecular/,
    );
    assert.doesNotMatch(
      bloomShader,
      /kuwaharaReflection|kuwaharaLighting|sampleReflection|surfaceBaseColor|diffuseComposite/,
    );

    const bloomMain = sourceBetween(
      '#ifdef PAINTERLY_AUXILIARY_BLOOM_SOURCE',
      '#else\n  vec3 selectiveBloomEmission;',
    );
    assert.match(bloomMain, /shadePainterlyBloomSource\(\)/);
    assert.match(
      bloomMain,
      /showcaseWriteBloomSource\(\s*selectiveBloomEmission,\s*1\.0,\s*vViewDepth,\s*uObjectId\s*\)/,
    );
  });

  it('derives positive view depth from worldView rather than clip-space depth', () => {
    assert.match(materialSource, /uniform mat4 worldView;/);
    assert.match(
      materialSource,
      /vViewDepth\s*=\s*abs\(\(worldView\s*\*\s*vec4\(position,\s*1\.0\)\)\.z\)/,
    );
    assert.doesNotMatch(materialSource, /vSceneDepth|uDepthValues/);
  });

  it('never encodes depth into auxiliary alpha', () => {
    assert.doesNotMatch(materialSource, /uEncodeDepthInAlpha/);
    assert.match(
      SHOWCASE_EFFECTS_SOURCE_GLSL,
      /gl_FragData\[3]\s*=\s*vec4\(max\(positiveViewDepth,\s*0\.0\)\s*\*\s*safeCoverage,\s*0\.0,\s*0\.0,\s*0\.0\)/,
    );
  });

  it('writes the WebGL2 beauty output only from main', () => {
    const shadeStart = materialSource.indexOf(
      'vec4 shadePainterly(out vec3 selectiveBloomEmission)',
    );
    const mainStart = materialSource.indexOf('void main() {', shadeStart);
    assert.ok(shadeStart >= 0);
    assert.ok(mainStart > shadeStart);
    assert.doesNotMatch(
      materialSource.slice(shadeStart, mainStart),
      /gl_FragColor/,
    );
    assert.match(
      materialSource.slice(mainStart),
      /#else\s*gl_FragColor = painterlyColor/,
    );
  });

  it('shares one optional UV base-color path between beauty and auxiliary variants', () => {
    assert.match(materialSource, /attribute vec2 uv;/);
    assert.match(materialSource, /uniform sampler2D uBaseColorTex;/);
    assert.match(
      materialSource,
      /vec3 surfaceBaseColor\(\)\s*{[\s\S]*?uBaseColorTextureEnabled < 0\.5[\s\S]*?return uBaseColor;[\s\S]*?texture\(uBaseColorTex,\s*vUv\)\.rgb/,
    );
    assert.match(
      materialSource,
      /return baseColor \* diffuseLight;/,
    );
    assert.match(
      materialSource,
      /baseColorTexture\?: BaseTexture \| null;/,
    );
    assert.match(
      materialSource,
      /setPainterlyBaseColorTexture\(material,\s*options\.baseColorTexture \?\? null\)/,
    );
    assert.match(
      materialSource,
      /samplers: \['uReflectionTex', 'uBaseColorTex']/,
    );
  });

  it('samples base color once outside the lighting Kuwahara loop', () => {
    const lightingFilter = sourceBetween(
      'vec3 kuwaharaLighting(',
      '// Keep the fragment-output write in main().',
    );
    assert.match(
      lightingFilter,
      /vec3 rd,\s*vec3 V,\s*vec3 baseColor,\s*out vec3 centerSample/,
    );
    assert.match(
      lightingFilter,
      /samples\[j \* 5 \+ i] = diffuseComposite\(n, baseColor\)/,
    );
    assert.doesNotMatch(lightingFilter, /surfaceBaseColor\(\)/);
    assert.match(
      materialSource,
      /vec3 baseColor = surfaceBaseColor\(\);[\s\S]*?kuwaharaLighting\(R, V, baseColor, centerLight\)/,
    );
  });

  it('reuses the base highlight for regular and exaggerated specular', () => {
    const exaggerated = sourceBetween(
      'vec3 exaggeratedSpecularGain(',
      'void painterlySpecularLayers(',
    );
    assert.match(exaggerated, /vec3 regularSpecularBase/);
    assert.match(exaggerated, /steered - regularSpecularBase/);
    assert.doesNotMatch(exaggerated, /specularOverlay\(n, V\)/);

    const layers = sourceBetween(
      'void painterlySpecularLayers(',
      'vec3 painterlySelectiveBloomEmission(',
    );
    assert.equal(
      [...layers.matchAll(/specularOverlay\(/g)].length,
      1,
    );
    assert.match(
      layers,
      /exaggeratedSpecularGain\([\s\S]*?regularSpecularBase/,
    );
  });
});

describe('showcase auxiliary object ids', () => {
  it('maps canonical object order to normalized byte values 1..N', () => {
    assert.deepEqual(
      SHOWCASE_OBJECT_IDS.map(encodeShowcaseObjectId),
      SHOWCASE_OBJECT_IDS.map(
        (_, index) => (index + 1) / SHOWCASE_OBJECT_ID_CHANNEL_MAX,
      ),
    );
  });

  it('reserves zero for background and produces unique byte-roundtrippable ids', () => {
    const encoded = SHOWCASE_OBJECT_IDS.map(encodeShowcaseObjectId);
    assert.equal(encoded.includes(0), false);
    assert.equal(new Set(encoded).size, SHOWCASE_OBJECT_IDS.length);
    assert.deepEqual(
      encoded.map((value) => Math.round(value * SHOWCASE_OBJECT_ID_CHANNEL_MAX)),
      [1, 2, 3, 4],
    );
  });
});
