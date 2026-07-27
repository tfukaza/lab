import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

describe('showcase screen-space depth compositing', () => {
  const material = fs.readFileSync(
    'src/reflection/painterly-material.ts',
    'utf8',
  );
  const pipeline = fs.readFileSync(
    'src/generator/showcase-effects-pipeline.ts',
    'utf8',
  );
  const shaders = fs.readFileSync(
    'src/generator/showcase-effects-shaders.ts',
    'utf8',
  );
  const scene = fs.readFileSync('src/generator/scene.ts', 'utf8');
  const illustrationMaterial = fs.readFileSync(
    'src/generator/illustration-material.ts',
    'utf8',
  );

  it('compares auxiliary view depth with the exact beauty hardware depth', () => {
    assert.match(material, /vViewDepth = abs\(\(worldView \* vec4\(position, 1\.0\)\)\.z\)/);
    assert.match(pipeline, /postProcessIndex !== 0/);
    assert.match(
      pipeline,
      /input\.createDepthStencilTexture\([\s\S]*?TEXTUREFORMAT_DEPTH24UNORM_STENCIL8/,
    );
    assert.match(
      pipeline,
      /compositePostProcess\?\.inputTexture\.depthStencilTexture/,
    );
    assert.match(shaders, /depthVisibilityHardwareToViewDepth/);
    assert.match(shaders, /showcaseSourceIsVisible/);
    assert.doesNotMatch(material, /vSceneDepth|uDepthValues|uEncodeDepthInAlpha/);
  });

  it('depth-clips selective bloom independently of final Kuwahara', () => {
    assert.match(
      shaders,
      /SHOWCASE_EFFECTS_BLOOM_EXTRACT_FRAGMENT[\s\S]*?showcaseSourceIsVisible/,
    );
    assert.match(
      shaders,
      /SHOWCASE_EFFECTS_BLOOM_BLUR_FRAGMENT[\s\S]*?destinationSceneDepth[\s\S]*?depthVisibilityIsViewDepthVisible/,
    );
    assert.match(
      scene,
      /const selectiveBloomActive =[\s\S]*?regularSpecularBloom > 0[\s\S]*?exaggeratedSpecularBloom > 0/,
    );
    assert.match(
      scene,
      /finalKuwaharaStrength: finalFilterActive[\s\S]*?selectiveBloomIntensity: selectiveBloomActive \? 1 : 0/,
    );
  });

  it('runs the same final Kuwahara over emission before bloom extraction', () => {
    const emissionFilter = pipeline.search(
      /this\.renderer\.render\(\s*this\.emissionKuwaharaEffect/,
    );
    const bloomExtract = pipeline.search(
      /this\.renderer\.render\(this\.bloomExtractEffect/,
    );
    assert.ok(emissionFilter >= 0);
    assert.ok(bloomExtract > emissionFilter);
    assert.match(
      pipeline,
      /uEmissionIsPremultiplied[\s\S]*?this\.lastEmissionKuwaharaReady \? 0 : 1/,
    );
    assert.match(
      shaders,
      /uEmissionIsPremultiplied > 0\.5[\s\S]*?sampledEmission \* coverage/,
    );
  });

  it('uses beauty geometry and alpha cutouts instead of cloned camera-depth shaders', () => {
    assert.match(
      pipeline,
      /every beauty[\s\S]*?custom cutouts\/deformation[\s\S]*?authors the sampled depth/,
    );
    assert.doesNotMatch(scene, /enableDepthRenderer|cameraDepthMaterial|cameraLeafDepthMaterial/);
    assert.doesNotMatch(
      illustrationMaterial,
      /showcaseDepthOnly|vShowcaseDepth|attachShowcaseDepthValues/,
    );
    assert.doesNotMatch(pipeline, /enablePrePassRenderer|PREPASS_DEPTH_TEXTURE_TYPE/);
  });

  it('keeps source view depth in float32 in both compact and full contracts', () => {
    assert.match(
      pipeline,
      /preciseDepthType = caps\.textureFloatRender[\s\S]*?TEXTURETYPE_FLOAT/,
    );
    assert.match(
      pipeline,
      /const types = full[\s\S]*?this\.targetType,[\s\S]*?this\.preciseDepthType,[\s\S]*?: \[this\.targetType, this\.preciseDepthType\]/,
    );
    assert.match(
      pipeline,
      /Constants\.TEXTUREFORMAT_RGBA,[\s\S]*?Constants\.TEXTUREFORMAT_RG/,
    );
    assert.match(
      pipeline,
      /SHOWCASE_BLOOM_SOURCE_ATTACHMENT_COUNT = 2/,
    );
    assert.match(pipeline, /maxDrawBuffers[\s\S]*?SHOWCASE_SOURCE_ATTACHMENT_COUNT/);
    assert.match(pipeline, /MAX_COLOR_ATTACHMENTS/);
    assert.match(pipeline, /supportFloatTexturesResolve[\s\S]*?\:\s*1/);
  });

  it('restores post-process state and the beauty sampler after auxiliary draws', () => {
    assert.match(
      pipeline,
      /renderer\.render\(this\.bloomBlurVerticalEffect, this\.bloomTargetA\)/,
    );
    assert.match(pipeline, /engine\.setState\(false\)/);
    assert.match(pipeline, /engine\.setDepthBuffer\(false\)/);
    assert.match(
      pipeline,
      /effect\._bindTexture\(\s*'textureSampler',\s*this\.compositePostProcess\.inputTexture\.texture/,
    );
    assert.match(
      pipeline,
      /camera\.customRenderTargets\.push\(this\.sourceTarget\)/,
    );
  });

  it('has no duplicate legacy EffectLayer or GlowLayer implementation', () => {
    assert.equal(
      fs.existsSync('src/generator/showcase-final-kuwahara.ts'),
      false,
    );
    assert.doesNotMatch(scene, /GlowLayer|EffectLayer|showcaseFinalKuwahara|showcaseSpecularGlow/);
  });
});
