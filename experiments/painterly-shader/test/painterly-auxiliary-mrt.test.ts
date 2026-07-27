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
  SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_SOURCE_GLSL,
} from '../src/generator/showcase-effects-shaders.js';

const materialSource = fs.readFileSync(
  'src/reflection/painterly-material.ts',
  'utf8',
);

describe('painterly auxiliary MRT contract', () => {
  it('declares and writes exactly five MRT attachments', () => {
    const attachmentIndices = [
      ...SHOWCASE_EFFECTS_SOURCE_GLSL.matchAll(/gl_FragData\[(\d+)]/g),
    ].map((match) => Number(match[1]));
    assert.deepEqual(
      [...new Set(attachmentIndices)].sort((left, right) => left - right),
      [0, 1, 2, 3, 4],
    );
    assert.equal(
      materialSource.includes(
        "defines: options.auxiliary ? ['PAINTERLY_AUXILIARY'] : []",
      ),
      true,
    );
    assert.match(
      SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
      /layout\(location=0\) out highp vec4 glFragData\[5\]/,
    );
    assert.match(
      materialSource,
      /#ifdef PAINTERLY_AUXILIARY\s*\$\{SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL\}\s*#endif/,
    );
  });

  it('keeps color, emission, coverage, view depth, and object id in separate targets', () => {
    assert.match(
      materialSource,
      /selectiveBloomEmission\s*=\s*vec3\(0\.0\)/,
    );
    assert.match(
      materialSource,
      /selectiveBloomEmission\s*=\s*regularSpecular \* uRegularSpecularBloom[\s\S]*?exaggeratedSpecular \* uExaggeratedSpecularBloom/,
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
      /return surfaceBaseColor\(\) \* diffuseLight;/,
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
      [1, 2, 3, 4, 5],
    );
  });
});
