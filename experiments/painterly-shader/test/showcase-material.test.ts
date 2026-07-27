import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  SHOWCASE_OBJECT_IDS,
  createDefaultShowcaseMaterialState,
  createShowcaseMaterialDocument,
  materialUsers,
  normalizeShowcaseMaterialState,
  parseShowcaseMaterialDocument,
} from '../src/generator/showcase-material.js';

describe('showcase material library', () => {
  it('assigns all production test objects to one shared painterly asset', () => {
    const state = createDefaultShowcaseMaterialState();
    assert.equal(state.assignments['specular-sphere'], 'painterly-specular');
    assert.equal(state.assignments['specular-cube'], 'painterly-specular');
    assert.equal(state.assignments['specular-cylinder-vertical'], 'painterly-specular');
    assert.equal(state.assignments['specular-cylinder-horizontal'], 'painterly-specular');
    assert.deepEqual(SHOWCASE_OBJECT_IDS, [
      'specular-sphere',
      'specular-cube',
      'specular-cylinder-vertical',
      'specular-cylinder-horizontal',
    ]);
    assert.deepEqual(state.positions, {
      'specular-sphere': [0, 4.8, 0],
      'specular-cube': [-14, 3.6, 2],
      'specular-cylinder-vertical': [14, 4.8, 2],
      'specular-cylinder-horizontal': [
        29.554563522338867,
        3.200000047683716,
        2,
      ],
    });
    assert.equal(state.materials['painterly-specular'].params.bevel, 0.3);
    assert.equal(state.materials['painterly-specular'].params.baseColor, '#ffffff');
    assert.equal(state.materials['painterly-specular'].params.borderColor, '#557682');
    assert.equal(state.materials['painterly-specular'].params.borderThicknessPixels, 0);
    assert.equal(state.materials['painterly-specular'].params.borderBleedPixels, 2);
    assert.equal(state.materials['painterly-specular'].params.reflectionIntensity, 1.8);
    assert.equal(state.materials['painterly-specular'].params.specularStrength, 2.6);
    assert.equal(state.materials['painterly-specular'].params.exaggeratedSpecularAmount, 0.61);
    assert.equal(state.materials['painterly-specular'].params.exaggeratedSpecularTint, '#ffa970');
    assert.equal(state.materials['painterly-specular'].params.regularSpecularBloom, 1.1);
    assert.equal(state.materials['painterly-specular'].params.exaggeratedSpecularBloom, 1.1);
    assert.equal(state.materials['painterly-specular'].params.specularBloomRadius, 32);
    assert.equal(state.materials['painterly-specular'].params.finalKuwaharaStrength, 0);
    assert.equal(state.materials['painterly-specular'].params.finalKuwaharaRadiusPixels, 1);
    assert.equal(state.materials['matte-pbr'].params.bevel, 0.35);
    assert.deepEqual(materialUsers(state, 'painterly-specular'), [
      'specular-sphere',
      'specular-cube',
      'specular-cylinder-vertical',
      'specular-cylinder-horizontal',
    ]);

    state.materials['painterly-specular'].params.glossiness = 0.42;
    const sphereMaterial = state.materials[state.assignments['specular-sphere']];
    const cubeMaterial = state.materials[state.assignments['specular-cube']];
    assert.equal(sphereMaterial, cubeMaterial);
    assert.equal(sphereMaterial.kind, 'painterly-reflection');
    if (sphereMaterial.kind === 'painterly-reflection')
      assert.equal(sphereMaterial.params.glossiness, 0.42);
  });

  it('keeps the shipped JSON preset identical to the code fallback', () => {
    const document = JSON.parse(
      fs.readFileSync('src/ui/materials/showcase-materials.json', 'utf8'),
    );
    assert.equal(document.formatVersion, 1);
    assert.deepEqual(
      document.showcaseMaterialState,
      createDefaultShowcaseMaterialState(),
    );
  });

  it('normalizes invalid assignments and clamps persisted PBR controls', () => {
    const candidate = createDefaultShowcaseMaterialState();
    (candidate.assignments as Record<string, string>)['specular-sphere'] = 'missing';
    candidate.assignments['specular-cube'] = 'matte-pbr';
    candidate.materials['matte-pbr'].params.metallic = 4;
    candidate.materials['matte-pbr'].params.roughness = -2;
    candidate.materials['matte-pbr'].params.baseColor = 'not-a-color';
    candidate.materials['painterly-specular'].params.reflectionIntensity = -1;
    candidate.materials['painterly-specular'].params.specularStrength = 9;
    candidate.materials['painterly-specular'].params.borderColor = 'not-a-color';
    candidate.materials['painterly-specular'].params.borderThicknessPixels = 99;
    candidate.materials['painterly-specular'].params.borderBleedPixels = -1;
    candidate.materials['painterly-specular'].params.exaggeratedSpecularAmount = 9;
    candidate.materials['painterly-specular'].params.exaggeratedSpecularTint = 'invalid';
    candidate.materials['painterly-specular'].params.regularSpecularBloom = -2;
    candidate.materials['painterly-specular'].params.exaggeratedSpecularBloom = 7;
    candidate.materials['painterly-specular'].params.specularBloomRadius = 900;
    candidate.materials['painterly-specular'].params.finalKuwaharaStrength = 9;
    candidate.materials['painterly-specular'].params.finalKuwaharaRadiusPixels = -3;
    candidate.materials['painterly-specular'].params.bevel = 9;
    candidate.materials['matte-pbr'].params.bevel = -1;
    candidate.positions['specular-sphere'] = [Number.NaN, 999, -999];
    candidate.positions['specular-cube'] = [1, 2] as unknown as [number, number, number];
    const normalized = normalizeShowcaseMaterialState(candidate);
    assert.equal(normalized.assignments['specular-sphere'], 'painterly-specular');
    assert.equal(normalized.assignments['specular-cube'], 'matte-pbr');
    assert.equal(normalized.materials['matte-pbr'].params.metallic, 1);
    assert.equal(normalized.materials['matte-pbr'].params.roughness, 0);
    assert.equal(normalized.materials['matte-pbr'].params.baseColor, '#ededed');
    assert.equal(normalized.materials['painterly-specular'].params.reflectionIntensity, 0);
    assert.equal(normalized.materials['painterly-specular'].params.specularStrength, 4);
    assert.equal(normalized.materials['painterly-specular'].params.borderColor, '#557682');
    assert.equal(normalized.materials['painterly-specular'].params.borderThicknessPixels, 16);
    assert.equal(normalized.materials['painterly-specular'].params.borderBleedPixels, 0);
    assert.equal(normalized.materials['painterly-specular'].params.exaggeratedSpecularAmount, 1);
    assert.equal(normalized.materials['painterly-specular'].params.exaggeratedSpecularTint, '#ffa970');
    assert.equal(normalized.materials['painterly-specular'].params.regularSpecularBloom, 0);
    assert.equal(normalized.materials['painterly-specular'].params.exaggeratedSpecularBloom, 2);
    assert.equal(normalized.materials['painterly-specular'].params.specularBloomRadius, 128);
    assert.equal(normalized.materials['painterly-specular'].params.finalKuwaharaStrength, 1);
    assert.equal(normalized.materials['painterly-specular'].params.finalKuwaharaRadiusPixels, 0.5);
    assert.equal(normalized.materials['painterly-specular'].params.bevel, 2);
    assert.equal(normalized.materials['matte-pbr'].params.bevel, 0);
    assert.deepEqual(normalized.positions['specular-sphere'], [0, 200, -200]);
    assert.deepEqual(normalized.positions['specular-cube'], [-14, 3.6, 2]);
  });

  it('falls back to canonical tuned parameters for incompatible versions', () => {
    const normalized = normalizeShowcaseMaterialState({
      ...createDefaultShowcaseMaterialState(),
      version: 99,
    });
    assert.equal(normalized.version, 1);
    assert.equal(
      normalized.materials['painterly-specular'].params.viewMode,
      'composite',
    );
    assert.equal(normalized.materials['painterly-specular'].params.glossiness, 0.1);
    assert.equal(normalized.materials['painterly-specular'].params.reflectionIntensity, 1.8);
    assert.equal(normalized.materials['painterly-specular'].params.specularStrength, 2.6);
  });

  it('migrates version-one world-space borders to CSS-pixel controls', () => {
    const candidate = createDefaultShowcaseMaterialState();
    const params = candidate.materials['painterly-specular'].params as unknown as Record<
      string,
      unknown
    >;
    delete params.borderColor;
    delete params.borderThicknessPixels;
    delete params.borderBleedPixels;
    params.borderThickness = 0.035;
    params.borderBleed = 0.2;

    const normalized = normalizeShowcaseMaterialState(candidate);
    assert.equal(normalized.materials['painterly-specular'].params.borderColor, '#557682');
    assert.equal(normalized.materials['painterly-specular'].params.borderThicknessPixels, 2);
    assert.equal(normalized.materials['painterly-specular'].params.borderBleedPixels, 2);
    assert.equal('borderThickness' in normalized.materials['painterly-specular'].params, false);
    assert.equal('borderBleed' in normalized.materials['painterly-specular'].params, false);
  });

  it('fills new painterly controls into older version-one material documents', () => {
    const candidate = createDefaultShowcaseMaterialState();
    const params = candidate.materials['painterly-specular'].params as unknown as Record<
      string,
      unknown
    >;
    delete params.exaggeratedSpecularAmount;
    delete params.exaggeratedSpecularTint;
    delete params.regularSpecularBloom;
    delete params.exaggeratedSpecularBloom;
    delete params.specularBloomRadius;
    delete params.finalKuwaharaStrength;
    delete params.finalKuwaharaRadiusPixels;

    const normalized = normalizeShowcaseMaterialState(candidate);
    assert.equal(normalized.materials['painterly-specular'].params.exaggeratedSpecularAmount, 0.61);
    assert.equal(normalized.materials['painterly-specular'].params.exaggeratedSpecularTint, '#ffa970');
    assert.equal(normalized.materials['painterly-specular'].params.regularSpecularBloom, 1.1);
    assert.equal(normalized.materials['painterly-specular'].params.exaggeratedSpecularBloom, 1.1);
    assert.equal(normalized.materials['painterly-specular'].params.specularBloomRadius, 32);
    assert.equal(normalized.materials['painterly-specular'].params.finalKuwaharaStrength, 0);
    assert.equal(normalized.materials['painterly-specular'].params.finalKuwaharaRadiusPixels, 1);
  });

  it('round-trips the portable material JSON document and rejects other JSON', () => {
    const state = createDefaultShowcaseMaterialState();
    state.assignments['specular-cube'] = 'matte-pbr';
    state.materials['matte-pbr'].params.roughness = 0.31;
    state.positions['specular-cube'] = [-12.5, 3.6, 2];
    const document = createShowcaseMaterialDocument(state);
    assert.deepEqual(parseShowcaseMaterialDocument(JSON.parse(JSON.stringify(document))), state);
    assert.equal(parseShowcaseMaterialDocument({ formatVersion: 2 }), null);
    assert.equal(parseShowcaseMaterialDocument({ formatVersion: 1 }), null);
  });
});
