import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

const SOURCE = fs.readFileSync('src/generator/illustration-material.ts', 'utf8');

function templateLiteral(name: string): string {
  const marker = `const ${name} = \``;
  const start = SOURCE.indexOf(marker);
  assert.notEqual(start, -1, `missing ${name}`);
  const bodyStart = start + marker.length;
  const end = SOURCE.indexOf('`;', bodyStart);
  assert.notEqual(end, -1, `unterminated ${name}`);
  return SOURCE.slice(bodyStart, end);
}

describe('illustration shrub shader cost contracts', () => {
  it('clips density-rejected card primitives before visible, leaf, and shadow transforms', () => {
    const reject = templateLiteral('SHRUB_DENSITY_REJECT_VERTEX');
    assert.match(reject, /shrubCardRandom > shrubDensityRatio/);
    assert.match(reject, /gl_Position = vec4\(2\.0, 2\.0, 2\.0, 1\.0\)/);

    const uses = SOURCE.match(/\$\{SHRUB_DENSITY_REJECT_VERTEX\}/g) ?? [];
    assert.equal(uses.length, 3);
    for (const shader of [
      templateLiteral('SHRUB_VERTEX_SHADER'),
      templateLiteral('SHRUB_LEAF_VERTEX_SHADER'),
      templateLiteral('SHRUB_DEPTH_VERTEX_SHADER'),
    ]) {
      assert.ok(
        shader.indexOf('${SHRUB_DENSITY_REJECT_VERTEX}') <
          shader.indexOf('#include<instancesVertex>'),
      );
    }
  });

  it('applies identical two-level wind in visible, leaf, and shadow passes', () => {
    const wind = templateLiteral('SHRUB_WIND_VERTEX_FUNCTIONS');
    // The gust lattice matches ilWindHash so shrubs ride the grass's field.
    assert.match(wind, /dot\(lattice, vec2\(127\.1, 311\.7\)\)/);
    assert.match(wind, /vec3\(0\.1031, 0\.11369, 0\.13787\)/);
    // Level 1 keeps the base planted; level 2 gates on the flutter amplitude.
    assert.match(wind, /max\(0\.0, point\.y - root\.y\)/);
    assert.match(wind, /if \(shrubWindDetail\.x > 0\.0\)/);

    // All four shrub vertex stages paste the same function block.
    const uses = SOURCE.match(/\$\{SHRUB_WIND_VERTEX_FUNCTIONS\}/g) ?? [];
    assert.equal(uses.length, 4);
    // Dab, leaf, and DEPTH displace the anchor with the identical call —
    // cast shadows track the sway through both wind levels.
    const anchorCalls =
      SOURCE.match(/anchor\.xyz = shrubWindDisplace\(anchor\.xyz, root, shrubCardRandom\);/g) ?? [];
    assert.equal(anchorCalls.length, 3);
    // The solid core leans only (cardRandom 0, flutter amplitude stays 0).
    assert.match(SOURCE, /worldPos\.xyz = shrubWindDisplace\(worldPos\.xyz, root, 0\.0\);/);
    // Every shrub material registers the wind uniforms (incl. the depth pass).
    const registrations = SOURCE.match(/\.\.\.SHRUB_WIND_UNIFORMS,/g) ?? [];
    assert.equal(registrations.length, 4);
    // The standalone depth wrapper appends the depth write after main — the
    // wind functions must stay above it.
    const depth = templateLiteral('SHRUB_DEPTH_VERTEX_SHADER');
    assert.ok(
      depth.indexOf('${SHRUB_WIND_VERTEX_FUNCTIONS}') < depth.indexOf('void main()'),
    );
  });

  it('uses one cutout body for visible and shadow cards', () => {
    const cutout = templateLiteral('SHRUB_CARD_CUTOUT');
    assert.match(cutout, /texture2D\(shrubMaskTexture, maskUv\)/);
    assert.match(cutout, /illustrationEdgeBreak/);
    assert.match(cutout, /mask \* radial \+ bite < shrubMaskParams\.y/);

    const visible = templateLiteral('SHRUB_FRAGMENT_SHADER');
    const depth = templateLiteral('SHRUB_DEPTH_FRAGMENT_SHADER');
    assert.match(visible, /\$\{SHRUB_CARD_CUTOUT\}/);
    assert.match(depth, /\$\{SHRUB_CARD_CUTOUT\}/);
    assert.doesNotMatch(visible, /vDensityRatio/);
    assert.doesNotMatch(depth, /vDensityRatio/);
  });

  it('moves card form shading and rim work out of the fragment shader', () => {
    const vertex = templateLiteral('SHRUB_VERTEX_SHADER');
    const fragment = templateLiteral('SHRUB_FRAGMENT_SHADER');
    assert.match(vertex, /vCardShade\s*=/);
    assert.match(vertex, /vCardGlow\s*=/);
    assert.match(vertex, /ilFbm\(localAnchor\.xy/);
    assert.match(fragment, /float t = vCardShade/);
    assert.match(fragment, /mix\(color, rimColor, vCardGlow\)/);
    assert.doesNotMatch(fragment, /shrubLobes/);
    assert.doesNotMatch(fragment, /ilFbm\(vLocalAnchor/);
  });

  it('moves leaf visibility gates to vertices and clips leaves the mask cannot recover', () => {
    const vertex = templateLiteral('SHRUB_LEAF_VERTEX_SHADER');
    const fragment = templateLiteral('SHRUB_LEAF_FRAGMENT_SHADER');
    assert.match(vertex, /float clockAngle = acos/);
    assert.match(vertex, /if \(vis < 0\.05\)/);
    assert.match(vertex, /vLeafVisibility = vis/);
    assert.match(fragment, /float vis = vLeafVisibility/);
    assert.doesNotMatch(fragment, /acos\(/);
    assert.doesNotMatch(fragment, /shrubLeafGate/);
    assert.doesNotMatch(fragment, /vDensityRatio/);
  });

  it('bypasses prop-shadow projection and comparison taps at zero strength', () => {
    const vertexFastPath = templateLiteral('PROP_SHADOW_VERTEX');
    assert.match(vertexFastPath, /if \(propShadowStrength > 0\.0\)/);
    assert.match(vertexFastPath, /vDepthMetric = -1\.0/);

    const helperStart = SOURCE.indexOf('float illustrationPropShadow(');
    const helperEnd = SOURCE.indexOf('return shadow / 16.0;', helperStart);
    assert.ok(helperStart >= 0 && helperEnd > helperStart);
    const helper = SOURCE.slice(helperStart, helperEnd);
    const earlyReturn = helper.indexOf('if (strength <= 0.0)');
    const firstTap = helper.indexOf('texture(shadowSampler');
    assert.ok(earlyReturn >= 0 && firstTap > earlyReturn);

    const strengthCalls =
      SOURCE.match(/propShadowMapSizeAndInverse,\s*\n\s*propShadowStrength\)/g) ?? [];
    assert.equal(strengthCalls.length, 5);
  });

  it('shares neutral fallback textures across material rebuilds', () => {
    assert.match(SOURCE, /const BRUSH_FALLBACKS = new WeakMap<Scene, RawTexture>\(\)/);
    assert.match(SOURCE, /const WHITE_FALLBACKS = new WeakMap<Scene, RawTexture>\(\)/);
    assert.match(SOURCE, /BRUSH_FALLBACKS\.get\(scene\)/);
    assert.match(SOURCE, /WHITE_FALLBACKS\.get\(scene\)/);
  });
});
