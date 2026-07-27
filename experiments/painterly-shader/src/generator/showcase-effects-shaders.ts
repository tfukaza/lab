import { DEPTH_VISIBILITY_GLSL } from './depth-visibility.js';

export const SHOWCASE_EFFECTS_FULLSCREEN_VERTEX = /* glsl */ `
precision highp float;

attribute vec2 position;
varying vec2 vUV;

void main(void) {
  vUV = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

/**
 * Include this only in the auxiliary ShaderMaterial variant, before any
 * non-preprocessor fragment declarations. Babylon's WebGL2 shader processor
 * rewrites gl_FragData to the explicitly declared glFragData array.
 */
export const SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL = /* glsl */ `
#extension GL_EXT_draw_buffers : require
layout(location=0) out highp vec4 glFragData[5];
`;

/**
 * Compact bloom-only output used by the normal final-composite path.
 *
 * Attachment 0 is RGBA16F with premultiplied bloom emission in RGB and the
 * coverage-weighted object ID in A. Attachment 1 is RG32F with weighted
 * positive view depth in R and coverage in G.
 */
export const SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL = /* glsl */ `
#extension GL_EXT_draw_buffers : require
layout(location=0) out highp vec4 glFragData[2];
`;

/**
 * Fragment-output contract for materials rendered by ShowcaseEffectsPipeline.
 *
 * Color, emission, weighted view depth, coverage, and object ID intentionally
 * occupy independent attachments. Color-like values and scalar metadata are
 * coverage weighted so a multisample resolve can be reconstructed without
 * pulling the cleared background into edge pixels.
 */
export const SHOWCASE_EFFECTS_SOURCE_GLSL = /* glsl */ `
void showcaseWriteEffectsSource(
  vec3 finalColor,
  vec3 selectiveBloomEmission,
  float coverage,
  float positiveViewDepth,
  float normalizedObjectId
) {
  float safeCoverage = clamp(coverage, 0.0, 1.0);
  gl_FragData[0] = vec4(max(finalColor, vec3(0.0)) * safeCoverage, 0.0);
  gl_FragData[1] = vec4(max(selectiveBloomEmission, vec3(0.0)) * safeCoverage, 0.0);
  gl_FragData[2] = vec4(safeCoverage, 0.0, 0.0, 0.0);
  gl_FragData[3] = vec4(max(positiveViewDepth, 0.0) * safeCoverage, 0.0, 0.0, 0.0);
  gl_FragData[4] = vec4(clamp(normalizedObjectId, 0.0, 1.0) * safeCoverage, 0.0, 0.0, 0.0);
}
`;

export const SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL = /* glsl */ `
void showcaseWriteBloomSource(
  vec3 selectiveBloomEmission,
  float coverage,
  float positiveViewDepth,
  float normalizedObjectId
) {
  float safeCoverage = clamp(coverage, 0.0, 1.0);
  float weightedObjectId =
    clamp(normalizedObjectId, 0.0, 1.0) * safeCoverage;
  gl_FragData[0] = vec4(
    max(selectiveBloomEmission, vec3(0.0)) * safeCoverage,
    weightedObjectId
  );
  gl_FragData[1] = vec4(
    max(positiveViewDepth, 0.0) * safeCoverage,
    safeCoverage,
    0.0,
    0.0
  );
}
`;

const SCENE_DEPTH_GLSL = /* glsl */ `
${DEPTH_VISIBILITY_GLSL}

uniform sampler2D uSceneDepth;
uniform vec2 uCameraNearFar;
uniform float uReverseDepth;
uniform float uSceneDepthEncoding;
uniform float uHasSceneDepth;
uniform float uSourceMetadataPacked;

float showcaseSceneViewDepth(vec2 uv) {
  if (uHasSceneDepth < 0.5) {
    return uCameraNearFar.y;
  }

  float sampledDepth = texture2D(
    uSceneDepth,
    clamp(uv, vec2(0.0), vec2(1.0))
  ).r;

  // External test/integration providers may expose view-space z, while the
  // managed production pipeline samples the beauty hardware depth-stencil
  // attachment. Keep both encodings explicit at the resource boundary.
  if (uSceneDepthEncoding < 0.5) {
    float viewDepth = abs(sampledDepth);
    return viewDepth > DEPTH_VISIBILITY_COVERAGE_EPSILON
      ? viewDepth
      : uCameraNearFar.y;
  }

  return depthVisibilityHardwareToViewDepth(
    sampledDepth,
    uCameraNearFar,
    uReverseDepth
  );
}

float showcaseCoverage(vec2 uv) {
  vec4 metadata = texture2D(uCoverage, uv);
  return clamp(
    uSourceMetadataPacked > 0.5 ? metadata.g : metadata.r,
    0.0,
    1.0
  );
}

float showcaseSourceViewDepth(vec2 uv, float coverage) {
  return depthVisibilityReconstructCoverageWeightedViewDepth(
    texture2D(uSourceDepth, uv).r,
    coverage,
    uCameraNearFar.y
  );
}

bool showcaseSourceIsVisible(vec2 uv, float coverage) {
  if (coverage <= DEPTH_VISIBILITY_COVERAGE_EPSILON) {
    return false;
  }
  return depthVisibilityIsViewDepthVisible(
    showcaseSourceViewDepth(uv, coverage),
    showcaseSceneViewDepth(uv)
  );
}
`;

export const SHOWCASE_EFFECTS_KUWAHARA_FRAGMENT = /* glsl */ `
precision highp float;

varying vec2 vUV;
uniform sampler2D uSourceColor;
uniform sampler2D uCoverage;
uniform sampler2D uSourceDepth;
uniform vec2 uRadiusUv;
uniform float uStrength;

${SCENE_DEPTH_GLSL}

vec4 showcaseVisibleColor(vec2 unsafeUv) {
  vec2 uv = clamp(unsafeUv, vec2(0.0), vec2(1.0));
  float coverage = showcaseCoverage(uv);
  if (!showcaseSourceIsVisible(uv, coverage)) {
    return vec4(0.0);
  }
  vec3 color = texture2D(uSourceColor, uv).rgb /
    max(coverage, DEPTH_VISIBILITY_COVERAGE_EPSILON);
  return vec4(color, coverage);
}

void main(void) {
  vec4 center = showcaseVisibleColor(vUV);
  if (center.a <= DEPTH_VISIBILITY_COVERAGE_EPSILON) {
    gl_FragColor = vec4(0.0);
    return;
  }
  if (uStrength <= 0.001) {
    gl_FragColor = vec4(center.rgb, 1.0);
    return;
  }

  vec3 samples[25];
  for (int y = 0; y < 5; ++y) {
    for (int x = 0; x < 5; ++x) {
      vec2 grid = vec2(float(x) - 2.0, float(y) - 2.0) * 0.5;
      vec4 tap = showcaseVisibleColor(vUV + grid * uRadiusUv);
      samples[y * 5 + x] = tap.a > DEPTH_VISIBILITY_COVERAGE_EPSILON
        ? tap.rgb
        : center.rgb;
    }
  }

  vec3 accumulated = vec3(0.0);
  float weightSum = 0.0;
  for (int quadrant = 0; quadrant < 4; ++quadrant) {
    int x0 = (quadrant == 0 || quadrant == 2) ? 0 : 2;
    int y0 = quadrant < 2 ? 0 : 2;
    vec3 mean = vec3(0.0);
    vec3 meanSquare = vec3(0.0);
    for (int y = 0; y < 3; ++y) {
      for (int x = 0; x < 3; ++x) {
        vec3 color = samples[(y0 + y) * 5 + x0 + x];
        mean += color;
        meanSquare += color * color;
      }
    }
    mean /= 9.0;
    vec3 varianceColor = max(meanSquare / 9.0 - mean * mean, vec3(0.0));
    float variance = varianceColor.r + varianceColor.g + varianceColor.b;
    float weight = 1.0 / pow(0.0004 + variance, 3.0);
    accumulated += mean * weight;
    weightSum += weight;
  }

  vec3 filtered = accumulated / max(weightSum, 0.000001);
  gl_FragColor = vec4(mix(center.rgb, filtered, uStrength), 1.0);
}
`;

export const SHOWCASE_EFFECTS_BLOOM_EXTRACT_FRAGMENT = /* glsl */ `
#extension GL_EXT_draw_buffers : require
precision highp float;
layout(location=0) out highp vec4 glFragData[2];

varying vec2 vUV;
uniform sampler2D uEmission;
uniform sampler2D uCoverage;
uniform sampler2D uSourceDepth;
uniform float uEmissionIsPremultiplied;

${SCENE_DEPTH_GLSL}

void main(void) {
  float coverage = showcaseCoverage(vUV);
  if (!showcaseSourceIsVisible(vUV, coverage)) {
    gl_FragData[0] = vec4(0.0);
    gl_FragData[1] = vec4(0.0);
    return;
  }

  vec3 sampledEmission = max(texture2D(uEmission, vUV).rgb, vec3(0.0));
  vec3 emission = uEmissionIsPremultiplied > 0.5
    ? sampledEmission
    : sampledEmission * coverage;
  float energy = max(max(emission.r, emission.g), emission.b);
  float support = coverage * step(0.000001, energy);
  float viewDepth = showcaseSourceViewDepth(vUV, coverage);

  gl_FragData[0] = vec4(emission, 0.0);
  gl_FragData[1] = vec4(viewDepth * support, support, 0.0, 0.0);
}
`;

export const SHOWCASE_EFFECTS_BLOOM_BLUR_FRAGMENT = /* glsl */ `
#extension GL_EXT_draw_buffers : require
precision highp float;
layout(location=0) out highp vec4 glFragData[2];

varying vec2 vUV;
uniform sampler2D uBloomColor;
uniform sampler2D uBloomDepth;
uniform sampler2D uCoverage;
uniform sampler2D uSourceDepth;
uniform vec2 uDirectionUv;
uniform float uRadiusPixels;

${SCENE_DEPTH_GLSL}

void main(void) {
  float destinationSceneDepth = showcaseSceneViewDepth(vUV);
  float sigma = max(uRadiusPixels * 0.5, 0.5);
  vec3 accumulatedColor = vec3(0.0);
  float kernelWeightSum = 0.0;
  float propagatedSupport = 0.0;
  float nearestViewDepth = uCameraNearFar.y;

  for (int tapIndex = -4; tapIndex <= 4; ++tapIndex) {
    float normalizedOffset = float(tapIndex) * 0.25;
    float pixelOffset = normalizedOffset * uRadiusPixels;
    vec2 tapUv = clamp(
      vUV + uDirectionUv * pixelOffset,
      vec2(0.0),
      vec2(1.0)
    );
    vec2 depthSupport = texture2D(uBloomDepth, tapUv).rg;
    float support = clamp(depthSupport.g, 0.0, 1.0);
    float tapDepth = depthVisibilityReconstructCoverageWeightedViewDepth(
      depthSupport.r,
      support,
      uCameraNearFar.y
    );
    float gaussian = exp(-0.5 * pixelOffset * pixelOffset / (sigma * sigma));
    kernelWeightSum += gaussian;

    bool visibleAtDestination = support > DEPTH_VISIBILITY_COVERAGE_EPSILON &&
      depthVisibilityIsViewDepthVisible(tapDepth, destinationSceneDepth);
    if (visibleAtDestination) {
      accumulatedColor += texture2D(uBloomColor, tapUv).rgb * gaussian;
      propagatedSupport += support * gaussian;
      nearestViewDepth = min(nearestViewDepth, tapDepth);
    }
  }

  float inverseKernelWeight = 1.0 / max(kernelWeightSum, 0.000001);
  vec3 blurredColor = accumulatedColor * inverseKernelWeight;
  float outputSupport = clamp(
    propagatedSupport * inverseKernelWeight,
    0.0,
    1.0
  );

  gl_FragData[0] = vec4(blurredColor, 0.0);
  gl_FragData[1] = vec4(
    nearestViewDepth * outputSupport,
    outputSupport,
    0.0,
    0.0
  );
}
`;

export const SHOWCASE_EFFECTS_COMPOSITE_FRAGMENT = /* glsl */ `
precision highp float;

varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D uSourceColor;
uniform sampler2D uEmission;
uniform sampler2D uCoverage;
uniform sampler2D uSourceDepth;
uniform sampler2D uObjectId;
uniform sampler2D uFilteredColor;
uniform sampler2D uBloomColor;
uniform sampler2D uBloomDepth;
uniform float uEnabled;
uniform float uKuwaharaReady;
uniform float uBloomReady;
uniform float uBloomIntensity;
uniform float uDebugView;
uniform float uFullSource;

${SCENE_DEPTH_GLSL}

vec3 showcaseObjectIdColor(float normalizedObjectId) {
  float objectId = floor(normalizedObjectId * 255.0 + 0.5);
  return 0.5 + 0.5 * cos(
    vec3(0.0, 2.0943951024, 4.1887902048) + objectId * 1.61803398875
  );
}

void main(void) {
  vec4 beauty = texture2D(textureSampler, vUV);
  if (uEnabled < 0.5) {
    gl_FragColor = beauty;
    return;
  }

  vec3 composite = beauty.rgb;
  float coverage = 0.0;
  float safeCoverage = DEPTH_VISIBILITY_COVERAGE_EPSILON;
  bool visible = false;
  vec3 sourceColor = vec3(0.0);

  // The compact final-composite path has no source color and skips source
  // metadata entirely. Diagnostics opt back into the packed metadata.
  if (uFullSource > 0.5 || uDebugView > 0.5) {
    coverage = showcaseCoverage(vUV);
    safeCoverage = max(coverage, DEPTH_VISIBILITY_COVERAGE_EPSILON);
    visible = showcaseSourceIsVisible(vUV, coverage);
  }
  if (uFullSource > 0.5) {
    sourceColor = texture2D(uSourceColor, vUV).rgb / safeCoverage;
    if (uKuwaharaReady > 0.5 && visible) {
      vec3 filteredColor = texture2D(uFilteredColor, vUV).rgb;
      // Beauty already contains the resolved material contribution. Applying
      // the filtered delta preserves the beauty background at antialiased
      // edges.
      composite += (filteredColor - sourceColor) * coverage;
    }
  }

  vec2 bloomDepthSupport = texture2D(uBloomDepth, vUV).rg;
  float bloomSupport = clamp(bloomDepthSupport.g, 0.0, 1.0);
  float bloomViewDepth = depthVisibilityReconstructCoverageWeightedViewDepth(
    bloomDepthSupport.r,
    bloomSupport,
    uCameraNearFar.y
  );
  bool bloomVisible = uBloomReady > 0.5 &&
    bloomSupport > DEPTH_VISIBILITY_COVERAGE_EPSILON &&
    depthVisibilityIsViewDepthVisible(
      bloomViewDepth,
      showcaseSceneViewDepth(vUV)
    );
  if (bloomVisible) {
    composite += texture2D(uBloomColor, vUV).rgb * uBloomIntensity;
  }

  if (uDebugView < 0.5 || uDebugView > 9.5) {
    gl_FragColor = vec4(composite, beauty.a);
    return;
  }

  vec3 debugColor = vec3(0.0);
  if (uDebugView < 1.5) {
    debugColor = coverage > DEPTH_VISIBILITY_COVERAGE_EPSILON
      ? sourceColor
      : vec3(0.0);
  } else if (uDebugView < 2.5) {
    debugColor = texture2D(uEmission, vUV).rgb / safeCoverage;
  } else if (uDebugView < 3.5) {
    debugColor = vec3(coverage);
  } else if (uDebugView < 4.5) {
    float sourceViewDepth = showcaseSourceViewDepth(vUV, coverage);
    debugColor = vec3(clamp(
      sourceViewDepth / max(uCameraNearFar.y, 0.000001),
      0.0,
      1.0
    ));
  } else if (uDebugView < 5.5) {
    vec4 objectIdSample = texture2D(uObjectId, vUV);
    float normalizedObjectId = (
      uSourceMetadataPacked > 0.5
        ? objectIdSample.a
        : objectIdSample.r
    ) / safeCoverage;
    debugColor = coverage > DEPTH_VISIBILITY_COVERAGE_EPSILON
      ? showcaseObjectIdColor(normalizedObjectId)
      : vec3(0.0);
  } else if (uDebugView < 6.5) {
    debugColor = vec3(clamp(
      showcaseSceneViewDepth(vUV) / max(uCameraNearFar.y, 0.000001),
      0.0,
      1.0
    ));
  } else if (uDebugView < 7.5) {
    if (coverage > DEPTH_VISIBILITY_COVERAGE_EPSILON) {
      float delta = showcaseSourceViewDepth(vUV, coverage) -
        showcaseSceneViewDepth(vUV);
      debugColor = delta <= DEPTH_VISIBILITY_WORLD_TOLERANCE
        ? vec3(0.1, 0.9, 0.25)
        : vec3(1.0, 0.1, 0.05);
    }
  } else if (uDebugView < 8.5) {
    debugColor = texture2D(uFilteredColor, vUV).rgb;
  } else {
    debugColor = texture2D(uBloomColor, vUV).rgb;
  }

  gl_FragColor = vec4(debugColor, 1.0);
}
`;
