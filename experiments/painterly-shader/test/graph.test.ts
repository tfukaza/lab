import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  countForFieldDensity,
  defaultFoliagePlacementParams,
  defaultShrubClumpParams,
  defaultShrubPlacementParams,
  defaultShrubShapeParams,
  foliagePlacementCounts,
} from '../src/generator/config.js';
import { MEADOW_SKYBOX_CATALOG, MEADOW_SKYBOX_IDS } from '../src/generator/skybox.js';
import { compileGraph } from '../src/ui/graph/compile.js';
import {
  createDefaultGraph,
  createMeadowGraph,
} from '../src/ui/graph/default-graph.js';
import {
  DRIVEN_KEYS_BY_PORT,
  paramSchemaFor,
  portDescriptorsFor,
} from '../src/ui/graph/param-schema.js';
import { validateGraph } from '../src/ui/graph/persist.js';
import { NODE_PRESETS, loadNodePreset, loadPresetGraph } from '../src/ui/graph/presets.js';
import { createDefaultEnvironment, loadEnvironmentPreset, ENVIRONMENT_PRESETS } from '../src/ui/environment/presets.js';
import { validateEnvironmentConfig } from '../src/ui/environment/persist.js';
import goldenEnvironment from '../src/ui/environment/presets/golden-sunset.json' with { type: 'json' };
import moonlitEnvironment from '../src/ui/environment/presets/moonlit-night.json' with { type: 'json' };
import {
  addOutputInput,
  applyNodePreset,
  currentGraph,
  removeOutputInput,
  reorderOutputInput,
  resetGraph,
} from '../src/ui/graph/store.js';
import {
  applyEnvironmentPreset,
  currentEnvironment,
  resetEnvironment,
} from '../src/ui/environment/store.js';
import { GRAPH_DOC_VERSION, type GraphNode, type MeadowGraphDoc } from '../src/ui/graph/types.js';

function outputNode(doc: MeadowGraphDoc): Extract<GraphNode, { kind: 'output' }> {
  const node = doc.nodes.find((candidate) => candidate.kind === 'output');
  assert.ok(node && node.kind === 'output');
  return node;
}

describe('latest-only meadow node graph', () => {
  const environment = createDefaultEnvironment();
  const compile = (doc: MeadowGraphDoc) => compileGraph(doc, environment);

  it('uses Illustration Meadow as the canonical v39 default and exposes both presets', async () => {
    const defaults = createDefaultGraph();
    const illustration = await loadPresetGraph('illustration-meadow');
    const meadow = await loadPresetGraph('meadow');
    assert.ok(illustration);
    assert.ok(meadow);
    assert.equal(defaults.version, GRAPH_DOC_VERSION);
    assert.equal(defaults.version, 39);
    assert.deepEqual(illustration, defaults);
    assert.notEqual(illustration, defaults);
    assert.deepEqual(meadow, createMeadowGraph());
    assert.notDeepEqual(meadow, defaults);
    assert.equal(await loadPresetGraph('missing'), null);
    assert.deepEqual(
      NODE_PRESETS.map((preset) => preset.name),
      ['Illustration Meadow', 'Meadow'],
    );
    const globals = meadow.globals as unknown as Record<string, unknown>;
    assert.equal(globals.lighting, undefined);
    assert.equal(globals.wind, undefined);
    assert.equal(globals.interaction, undefined);
    assert.equal(meadow.nodes.some((node) => node.kind === ('ground-texture' as never)), false);
    assert.equal(meadow.nodes.length, 34);
    assert.equal(meadow.edges.length, 32);
    const bladeMaterial = meadow.nodes.find((node) => node.kind === 'blade-material');
    assert.ok(bladeMaterial && bladeMaterial.kind === 'blade-material');
    assert.equal(bladeMaterial.params.diffuseEnabled, true);
    assert.equal(bladeMaterial.params.specularEnabled, true);
    assert.equal(bladeMaterial.params.translucencyEnabled, true);
    assert.ok(bladeMaterial.params.translucencyStrength > 0);
    assert.ok(bladeMaterial.params.darkSideAmbientBoost >= 0);
    // The fake-alpha highlight defaults off so ordinary layers are unchanged.
    assert.equal(bladeMaterial.params.highlightBlend ?? 0, 0);
  });

  it('ships Illustration Meadow with a procedural ground normal field', async () => {
    const illustration = await loadPresetGraph('illustration-meadow');
    assert.ok(illustration);
    assert.deepEqual(illustration, createDefaultGraph());
    const output = outputNode(illustration);
    // Tuning values (heights, offsets, colors) churn with live authoring, so
    // assert structure rather than pinning the artist's latest numbers.
    assert.ok(output.params.normalStrength > 0);
    assert.equal(output.params.groundShading, 'illustration');
    // The ground normal is wired to SOME field program (the artist rewires its
    // source freely — noise, math chains, ...).
    assert.ok(
      illustration.edges.some(
        (edge) => edge.to.node === output.id && edge.to.port === 'groundNormal',
      ),
    );
    const { compiled, issues } = compile(illustration);
    assert.deepEqual(issues, []);
    assert.equal(compiled.groundShading, 'illustration');
    assert.deepEqual(
      Object.keys(compiled.illustration).sort(),
      [
        'bandOffset',
        'bandSoftness',
        'contourFocus',
        'contourWidth',
        'crestStrength',
        'gradientRange',
        'jagScale',
        'jagStrength',
        'shadeColor',
      ],
    );
    assert.match(compiled.illustration.shadeColor, /^#[0-9a-f]{6}$/i);
    // The shade ramp port carries tint stops ending lit-white; the ground
    // flows through the two-noise color mix; the shadow field is wired.
    assert.ok(compiled.shadeRampStops && compiled.shadeRampStops.length >= 2);
    assert.equal(compiled.shadeRampStops.at(-1)?.color, '#ffffff');
    assert.equal(compiled.groundColorExpr?.kind, 'blend');
    assert.equal(compiled.shadeNoiseExpr?.kind, 'noise');
    assert.equal(compiled.groundNormal?.strength, output.params.normalStrength);
    assert.ok(compiled.groundNormal?.field);
    const shrubLayer = compiled.layers.find(
      (layer): layer is Extract<typeof layer, { kind: 'shrub' }> => layer.kind === 'shrub',
    );
    assert.ok(shrubLayer);
    assert.equal(shrubLayer.fields.height.kind, 'noise');
    assert.equal(shrubLayer.fields.density.kind, 'noise');
    if (shrubLayer.fields.density.kind === 'noise') {
      assert.notEqual(shrubLayer.fields.density.seed, 4217);
    }
    // The contour grass layer rides the ordinary blade pipeline, and the
    // highlight layer opts into the fake-alpha bright-tip mix.
    const bladeLayers = compiled.layers.filter(
      (layer): layer is Extract<typeof layer, { kind: 'blades' }> => layer.kind === 'blades',
    );
    assert.ok(bladeLayers.length >= 2);
    assert.ok(bladeLayers.every((layer) => layer.enabled && layer.params.density > 0));
    assert.ok(bladeLayers.some((layer) => (layer.material.highlightBlend ?? 0) > 0));
    // The shrub layer compiles with its card-texture field wired and turns
    // its stage on.
    const shrub = compiled.layers.find((layer) => layer.kind === 'shrub');
    assert.ok(shrub && shrub.enabled);
    assert.ok(shrub.fields.cardAlpha);
    assert.ok(shrub.clump.tuftSize > 0 && shrub.surface.radius > 0 && shrub.placement.centerHeight >= 0);
    assert.equal(shrub.placement.lodMode, 'automatic');
    assert.equal(shrub.placement.lodBias, 1);
    assert.equal(shrub.placement.fullDetailPixels, 24);
    assert.equal(shrub.placement.reducedDetailPixels, 8);
    assert.equal(shrub.placement.cullBelowPixels, 2);
    assert.equal(shrub.placement.shadows, 'automatic');
    assert.match(shrub.clump.darkColor, /^#[0-9a-f]{6}$/i);
    // The sample band gradient is wired as ramp stops (structural: don't pin
    // the artist's live-tuned colors or band count beyond validity).
    assert.ok(shrub.gradientStops && shrub.gradientStops.length >= 2);
    assert.ok(Number.isFinite(shrub.clump.bandCount) && shrub.clump.bandCount >= 2);
    assert.equal(compiled.stages.shrubCover, true);
    // Every layer resolves a valid per-layer shading mode (the artist flips
    // these live; don't pin a specific choice).
    assert.ok(
      bladeLayers.every((layer) =>
        ['inherit', 'pbr', 'illustration'].includes(layer.material.shadingMode),
      ),
    );
  });

  it('ships environment presets plus selectable morning, evening, deep-blue, and night skyboxes', async () => {
    assert.deepEqual(MEADOW_SKYBOX_IDS, ['morning', 'evening', 'deep-blue', 'night']);
    assert.equal(MEADOW_SKYBOX_CATALOG['deep-blue'].label, 'Deep Blue');
    assert.match(MEADOW_SKYBOX_CATALOG['deep-blue'].url, /meadow-deep-blue\.webp$/);
    assert.deepEqual(
      ENVIRONMENT_PRESETS.map((preset) => preset.name),
      ['Cozy', 'Golden Sunset', 'Moonlit Night'],
    );
    const cozy = createDefaultEnvironment();
    const golden = (await loadEnvironmentPreset('golden-sunset'))?.environmentConfig;
    const moonlit = (await loadEnvironmentPreset('moonlit-night'))?.environmentConfig;
    assert.ok(golden);
    assert.ok(moonlit);
    assert.deepEqual(golden, goldenEnvironment.environmentConfig);
    assert.deepEqual(moonlit, moonlitEnvironment.environmentConfig);
    assert.notEqual(golden, goldenEnvironment.environmentConfig);
    assert.equal(golden.version, 5);
    assert.equal(cozy.lighting.skybox, 'deep-blue');
    assert.equal(golden.lighting.skybox, 'evening');
    assert.equal(moonlit.lighting.skybox, 'night');
    assert.equal(golden.lighting.sunElevation, 14);
    assert.equal(golden.lighting.sunColor, '#ffb45f');
    assert.equal(golden.lighting.ambientColor, '#b66f62');
    assert.equal(golden.postProcessing.brightness, 1);
    assert.equal(golden.postProcessing.contrast, 1);
    assert.equal(golden.postProcessing.depthOfFieldEnabled, false);
    assert.equal(golden.postProcessing.bloomEnabled, false);
    assert.deepEqual(golden.wind, cozy.wind);
    assert.deepEqual(golden.interaction, cozy.interaction);
    assert.deepEqual(golden.sound, cozy.sound);
    assert.notDeepEqual(golden.lighting, cozy.lighting);
    assert.equal(moonlit.postProcessing.warmth, -0.2);
    assert.equal(moonlit.sound.categories.insects.sounds.crickets?.volume, 0.48);
    assert.equal((await loadNodePreset('meadow'))?.nodeConfig.version, GRAPH_DOC_VERSION);
    assert.equal(await loadEnvironmentPreset('missing'), null);
    assert.equal(validateEnvironmentConfig({ ...golden, version: 0 }), null);
    assert.equal(
      validateEnvironmentConfig({
        ...golden,
        lighting: { ...golden.lighting, skybox: 'city-plaza' },
      }),
      null,
    );
    assert.equal(
      validateEnvironmentConfig({
        ...golden,
        lighting: { ...golden.lighting, sunElevation: undefined },
      }),
      null,
    );
  });

  it('applies node and environment presets independently', async () => {
    resetGraph();
    resetEnvironment();
    const nodesBefore = structuredClone(currentGraph());
    await applyEnvironmentPreset('golden-sunset');
    assert.deepEqual(currentGraph(), nodesBefore);
    assert.equal(currentEnvironment().lighting.sunElevation, 14);
    const environmentBefore = structuredClone(currentEnvironment());
    addOutputInput();
    await applyNodePreset('meadow');
    assert.deepEqual(currentEnvironment(), environmentBefore);
    assert.deepEqual(currentGraph(), createMeadowGraph());
    resetEnvironment();
  });

  it('rejects every non-current schema and removed node kind instead of migrating it', () => {
    const old = structuredClone(createMeadowGraph()) as unknown as Record<string, unknown>;
    old.version = 23;
    assert.equal(validateGraph(old), null);

    const removed = structuredClone(createMeadowGraph()) as unknown as {
      version: number;
      nodes: Array<Record<string, unknown>>;
    };
    removed.nodes.push({ id: 'old-ground', kind: 'ground-texture', x: 0, y: 0, params: {} });
    assert.equal(validateGraph(removed), null);

    const removedShrubNode = structuredClone(createMeadowGraph()) as unknown as {
      nodes: Array<Record<string, unknown>>;
    };
    removedShrubNode.nodes.push({ id: 'old-clump', kind: 'clump-model', x: 0, y: 0, params: {} });
    assert.equal(validateGraph(removedShrubNode), null);
  });

  it('compiles Cozy Meadow issue-free with graph-authored ground, height, and density', () => {
    const { compiled, issues } = compile(createMeadowGraph());
    assert.deepEqual(issues, []);
    assert.ok(compiled.layers.some((layer) => layer.id === 'grass'));
    assert.ok(compiled.groundColorExpr && compiled.groundColorExpr.kind === 'ramp');
    assert.equal(compiled.groundNormal, null);
    assert.ok(compiled.groundColorExpr.stops.length >= 2);
    assert.equal(compiled.groundColorExpr.factor.kind, 'noise');

    const grass = compiled.layers.find((layer) => layer.kind === 'blades');
    assert.ok(grass && grass.kind === 'blades');
    assert.ok(grass.params.density > 0);
    assert.equal(grass.params.windInfluence, 1);
    assert.equal(grass.params.windInfluenceRandomness, 0);
    assert.ok((grass.models[0]?.params.segments ?? 0) >= 1);
    assert.equal(grass.fields.density.kind, 'noise');
    assert.equal(grass.fields.height.kind, 'noise');
    assert.deepEqual(grass.fields.windInfluence, { kind: 'constant', value: 1 });
    assert.equal(grass.material.rootColorExpr.kind, 'adjust');
    if (grass.material.rootColorExpr.kind === 'adjust') {
      assert.equal(grass.material.rootColorExpr.intensity.kind, 'constant');
      assert.equal(grass.material.rootColorExpr.color.kind, 'ramp');
      assert.equal(grass.material.rootColorExpr.hueDegrees, 0);
      assert.equal(grass.material.rootColorExpr.saturation, 1);
      assert.equal(grass.material.rootColorExpr.contrast, 1);
      assert.equal(grass.material.rootColorExpr.gamma, 1);
      assert.equal(grass.material.rootColorExpr.clampResult, true);
    }

    const white = compiled.layers.find((layer) => layer.id === 'flower-white');
    assert.ok(white && white.kind === 'foliage');
    assert.ok(white.params.maximumHeight > 0);
    assert.equal(white.fields.height.kind, 'noise');
  });

  it('uses neutral current fallbacks for disconnected optional inputs', () => {
    const doc = createMeadowGraph();
    doc.edges = doc.edges.filter((edge) => edge.to.node !== 'grass' || !['height', 'density', 'tilt', 'scale', 'bend'].includes(edge.to.port));
    const grass = compile(doc).compiled.layers.find((layer) => layer.kind === 'blades');
    assert.ok(grass && grass.kind === 'blades');
    assert.deepEqual(grass.fields.height, { kind: 'constant', value: 0.5 });
    assert.deepEqual(grass.fields.density, { kind: 'constant', value: 1 });
    assert.equal(grass.fields.scale, null);
    assert.equal(grass.fields.bend, null);
    assert.equal(grass.fields.tiltDirection.kind, 'constant');
    assert.deepEqual(grass.fields.windInfluence, { kind: 'constant', value: 1 });
  });

  it('backfills defaults for blade-material params missing from older documents', () => {
    const doc = createMeadowGraph();
    const materialNode = doc.nodes.find((node) => node.kind === 'blade-material');
    assert.ok(materialNode && materialNode.kind === 'blade-material');
    // Simulate a stored doc authored before the highlight trio existed.
    delete (materialNode.params as Partial<typeof materialNode.params>).highlightBlend;
    delete (materialNode.params as Partial<typeof materialNode.params>).highlightFadeStart;
    delete (materialNode.params as Partial<typeof materialNode.params>).highlightFadeEnd;
    const grass = compile(doc).compiled.layers.find((layer) => layer.kind === 'blades');
    assert.ok(grass && grass.kind === 'blades');
    assert.equal(grass.material.highlightBlend, 0);
    assert.equal(grass.material.highlightFadeStart, 0.35);
    assert.equal(grass.material.highlightFadeEnd, 0.7);
    assert.equal(grass.material.shadingMode, 'inherit');
  });

  it('requires the complete latest-only Shape → Clump → Shrub chain', () => {
    const doc = createMeadowGraph();
    doc.nodes.push({
      id: 'shrub-test',
      kind: 'shrub',
      x: 0,
      y: 0,
      label: 'Shrub',
      enabled: true,
      params: defaultShrubPlacementParams(),
    });
    const output = outputNode(doc);
    doc.edges.push({
      id: 'shrub-test-edge',
      from: { node: 'shrub-test', port: 'layer-out' },
      to: { node: output.id, port: output.params.inputs.at(-1)!.id },
    });
    const result = compile(doc);
    assert.equal(result.compiled.layers.some((layer) => layer.id === 'shrub-test'), false);
    assert.ok(result.issues.some((issue) => issue.includes('has no Shrub Clump connected')));
  });

  it('compiles a mapped grass wind influence without replacing its randomness control', () => {
    const doc = createMeadowGraph();
    doc.edges.push({
      id: 'wind-map',
      from: { node: 'ground-noise', port: 'field-out' },
      to: { node: 'grass', port: 'windInfluence' },
    });
    const grass = compile(doc).compiled.layers.find((layer) => layer.kind === 'blades');
    assert.ok(grass && grass.kind === 'blades');
    assert.deepEqual(grass.fields.windInfluence, {
      kind: 'noise',
      type: 'fractal',
      patchSize: 9,
      seed: 1337,
    });
    assert.equal(grass.params.windInfluenceRandomness, 0);
    assert.deepEqual(DRIVEN_KEYS_BY_PORT.windInfluence, ['windInfluence']);
    assert.deepEqual(
      portDescriptorsFor(paramSchemaFor('grass-layer'), 'windInfluence').map(
        (descriptor) => descriptor.key,
      ),
      ['windInfluence', 'windInfluenceRandomness'],
    );
  });

  it('compiles recursive field math and protects against cycles', () => {
    const doc = createMeadowGraph();
    doc.nodes.push(
      { id: 'math-a', kind: 'math', x: 0, y: 0, label: 'A', params: { op: 'multiply', a: 1, b: 0.5, t: 0.5 } },
      { id: 'math-b', kind: 'math', x: 0, y: 0, label: 'B', params: { op: 'add', a: 0.25, b: 0.25, t: 0.5 } },
    );
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === 'grass' && edge.to.port === 'density'));
    doc.edges.push(
      { id: 'cycle-1', from: { node: 'math-a', port: 'field-out' }, to: { node: 'math-b', port: 'a' } },
      { id: 'cycle-2', from: { node: 'math-b', port: 'field-out' }, to: { node: 'math-a', port: 'a' } },
      { id: 'cycle-3', from: { node: 'math-a', port: 'field-out' }, to: { node: 'grass', port: 'density' } },
    );
    const result = compile(doc);
    assert.ok(result.issues.some((issue) => issue.includes('field cycle')));
  });

  it('compiles recursive color correction and blending and protects against color cycles', () => {
    const doc = createMeadowGraph();
    doc.nodes.push({
      id: 'color-mix-test',
      kind: 'color-mix',
      x: 0,
      y: 0,
      label: 'Mix',
      params: {
        mode: 'multiply',
        a: '#ffffff',
        b: '#808080',
        factor: 0.5,
        clampFactor: true,
        clampResult: true,
      },
    });
    doc.edges = doc.edges.filter((edge) => edge.id !== 'e50');
    doc.edges.push(
      { id: 'color-a', from: { node: 'grass-root-adjust', port: 'color-out' }, to: { node: 'color-mix-test', port: 'a' } },
      { id: 'color-b', from: { node: 'ground-ramp', port: 'color-out' }, to: { node: 'color-mix-test', port: 'b' } },
      { id: 'color-out', from: { node: 'color-mix-test', port: 'color-out' }, to: { node: 'grass-mat', port: 'rootColor' } },
    );
    const compiled = compile(doc);
    assert.deepEqual(compiled.issues, []);
    const grass = compiled.compiled.layers.find((layer) => layer.kind === 'blades');
    assert.ok(grass && grass.kind === 'blades');
    assert.equal(grass.material.rootColorExpr.kind, 'blend');
    if (grass.material.rootColorExpr.kind === 'blend') {
      assert.equal(grass.material.rootColorExpr.mode, 'multiply');
      assert.equal(grass.material.rootColorExpr.a.kind, 'adjust');
      assert.equal(grass.material.rootColorExpr.b.kind, 'ramp');
    }

    doc.edges = doc.edges.filter((edge) => edge.id !== 'e43');
    doc.edges.push({
      id: 'color-cycle',
      from: { node: 'color-mix-test', port: 'color-out' },
      to: { node: 'grass-root-adjust', port: 'color' },
    });
    assert.ok(compile(doc).issues.some((issue) => issue.includes('color cycle')));
  });

  it('keeps authored foliage density proportional to field area', () => {
    assert.equal(countForFieldDensity(24, 105), 264_600);
    const heads = defaultFoliagePlacementParams('heads');
    const rosettes = defaultFoliagePlacementParams('rosettes');
    assert.deepEqual(foliagePlacementCounts(heads, 'heads', 104), { headCount: 280, clumpCount: 20 });
    assert.deepEqual(foliagePlacementCounts(rosettes, 'rosettes', 104), { headCount: 0, clumpCount: 16 });
  });

  it('covers every layer parameter with one current widget descriptor', () => {
    const doc = createMeadowGraph();
    for (const node of doc.nodes) {
      if (node.kind !== 'grass-layer' && node.kind !== 'foliage') continue;
      const schema = paramSchemaFor(node.kind);
      const keys = schema.map((descriptor) => descriptor.key);
      assert.equal(new Set(keys).size, keys.length);
      for (const key of Object.keys(node.params))
        assert.ok(keys.includes(key), `${node.id} param ${key} has a widget`);
    }
  });

  it('covers every shrub shape and clump parameter with one widget descriptor', () => {
    assert.deepEqual(
      paramSchemaFor('shrub').map((descriptor) => descriptor.key).sort(),
      Object.keys(defaultShrubPlacementParams()).sort(),
    );
    // The canopy toggle: both styles selectable, current behavior the default.
    const placement = defaultShrubPlacementParams();
    assert.equal(placement.canopyStyle, 'clumps');
    assert.equal(placement.branchCrowding, 0);
    assert.equal(placement.branchSettle, 0);
    assert.deepEqual(
      {
        lodMode: placement.lodMode,
        lodBias: placement.lodBias,
        fullDetailPixels: placement.fullDetailPixels,
        reducedDetailPixels: placement.reducedDetailPixels,
        cullBelowPixels: placement.cullBelowPixels,
        shadows: placement.shadows,
      },
      {
        lodMode: 'automatic',
        lodBias: 1,
        fullDetailPixels: 24,
        reducedDetailPixels: 8,
        cullBelowPixels: 2,
        shadows: 'automatic',
      },
    );
    assert.ok(placement.fullDetailPixels > placement.reducedDetailPixels);
    assert.ok(placement.reducedDetailPixels > placement.cullBelowPixels);
    const performanceDescriptors = paramSchemaFor('shrub').filter(
      (descriptor) => descriptor.section === 'Performance',
    );
    assert.deepEqual(
      performanceDescriptors.map((descriptor) => descriptor.key),
      [
        'lodMode',
        'lodBias',
        'fullDetailPixels',
        'reducedDetailPixels',
        'cullBelowPixels',
        'shadows',
      ],
    );
    assert.ok(performanceDescriptors.every((descriptor) => !descriptor.rebuild));
    assert.deepEqual(
      performanceDescriptors.find((descriptor) => descriptor.key === 'lodMode')?.options,
      ['automatic', 'full', 'custom'],
    );
    assert.deepEqual(
      performanceDescriptors.find((descriptor) => descriptor.key === 'shadows')?.options,
      ['automatic', 'always', 'off'],
    );
    // Surface jitter replaced pointiness (which overlapped shell offset+jitter).
    const clumpDefaults = defaultShrubClumpParams();
    assert.equal(clumpDefaults.surfaceJitter, 0);
    assert.equal(clumpDefaults.surfaceJitterScale, 1);
    assert.equal('pointiness' in clumpDefaults, false);
    // Two-level wind: every knob is live-class (uniforms only, no rebuild).
    const layerWind = paramSchemaFor('shrub').filter(
      (descriptor) => descriptor.section === 'Wind',
    );
    assert.deepEqual(
      layerWind.map((descriptor) => descriptor.key),
      ['windInfluence', 'windInfluenceRandomness'],
    );
    const clumpWind = paramSchemaFor('shrub-clump').filter(
      (descriptor) => descriptor.section === 'Wind',
    );
    assert.deepEqual(
      clumpWind.map((descriptor) => descriptor.key),
      ['cardSway', 'leafSway', 'swayJitter', 'flutterSpeed'],
    );
    assert.ok([...layerWind, ...clumpWind].every((descriptor) => !descriptor.rebuild));
    assert.equal(placement.windInfluence, 0.35);
    assert.equal(placement.windInfluenceRandomness, 0.5);
    assert.equal(clumpDefaults.cardSway, 0.06);
    assert.equal(clumpDefaults.leafSway, 0.09);
    assert.equal(clumpDefaults.swayJitter, 0.6);
    assert.equal(clumpDefaults.flutterSpeed, 1.2);
    const styleDescriptor = paramSchemaFor('shrub').find(
      (descriptor) => descriptor.key === 'canopyStyle',
    );
    assert.equal(styleDescriptor?.widget, 'select');
    assert.deepEqual([...(styleDescriptor?.options ?? [])].sort(), ['blob', 'clumps']);
    assert.deepEqual(
      paramSchemaFor('shrub-shape').map((descriptor) => descriptor.key).sort(),
      Object.keys(defaultShrubShapeParams()).sort(),
    );
    assert.deepEqual(
      paramSchemaFor('shrub-clump').map((descriptor) => descriptor.key).sort(),
      Object.keys(defaultShrubClumpParams()).sort(),
    );
  });

  it('assembles a nested shrub layer from a strict shape and clump chain', () => {
    const doc = createMeadowGraph();
    doc.nodes.push(
      {
        id: 'shrub-split',
        kind: 'shrub',
        x: 0,
        y: 0,
        label: 'Shrub',
        enabled: true,
        params: {
          ...defaultShrubPlacementParams(),
          seed: 9,
          density: 0.004,
          lodMode: 'custom',
          lodBias: 1.25,
          fullDetailPixels: 32,
          reducedDetailPixels: 12,
          cullBelowPixels: 3,
          shadows: 'off',
        },
      },
      {
        id: 'clump-a',
        kind: 'shrub-clump',
        x: 0,
        y: 0,
        label: 'Clump',
        params: { ...defaultShrubClumpParams(), bandCount: 6, leafColor: '#ff00ff' },
      },
      {
        id: 'shape-a',
        kind: 'shrub-shape',
        x: 0,
        y: 0,
        label: 'Shape',
        params: { ...defaultShrubShapeParams(), radius: 1.7 },
      },
    );
    const output = outputNode(doc);
    doc.edges.push(
      {
        id: 'edge-split-layer',
        from: { node: 'shrub-split', port: 'layer-out' },
        to: { node: output.id, port: output.params.inputs.at(-1)!.id },
      },
      { id: 'edge-split-clump', from: { node: 'clump-a', port: 'model-out' }, to: { node: 'shrub-split', port: 'clump' } },
      { id: 'edge-split-shape', from: { node: 'shape-a', port: 'surface-out' }, to: { node: 'clump-a', port: 'surface' } },
      { id: 'edge-shrub-height', from: { node: 'ground-noise', port: 'field-out' }, to: { node: 'shrub-split', port: 'height' } },
      { id: 'edge-card-mask', from: { node: 'ground-noise', port: 'field-out' }, to: { node: 'clump-a', port: 'cardAlpha' } },
      { id: 'edge-card-tint', from: { node: 'ground-noise', port: 'field-out' }, to: { node: 'clump-a', port: 'cardTint' } },
      { id: 'edge-leaf-mask', from: { node: 'ground-noise', port: 'field-out' }, to: { node: 'clump-a', port: 'leafAlpha' } },
    );
    const shrub = compile(doc).compiled.layers.find((layer) => layer.kind === 'shrub');
    assert.ok(shrub && shrub.kind === 'shrub');
    assert.equal(shrub.surface.radius, 1.7);
    assert.equal(shrub.clump.bandCount, 6);
    assert.equal(shrub.clump.leafColor, '#ff00ff');
    assert.equal(shrub.placement.density, 0.004);
    assert.equal(shrub.placement.seed, 9);
    assert.equal(shrub.placement.lodMode, 'custom');
    assert.equal(shrub.placement.lodBias, 1.25);
    assert.equal(shrub.placement.fullDetailPixels, 32);
    assert.equal(shrub.placement.reducedDetailPixels, 12);
    assert.equal(shrub.placement.cullBelowPixels, 3);
    assert.equal(shrub.placement.shadows, 'off');
    assert.equal(shrub.fields.height.kind, 'noise');
    assert.deepEqual(shrub.fields.density, { kind: 'constant', value: 1 });
    assert.equal(shrub.fields.cardAlpha?.kind, 'noise');
    assert.equal(shrub.fields.cardTint?.kind, 'noise');
    assert.equal(shrub.fields.leafAlpha?.kind, 'noise');
  });

  it('reports a diagnostic when the clump port is fed by a non-clump node', () => {
    const doc = createMeadowGraph();
    doc.nodes.push({
      id: 'shrub-bad',
      kind: 'shrub',
      x: 0,
      y: 0,
      label: 'Shrub',
      enabled: true,
        params: defaultShrubPlacementParams(),
    });
    const output = outputNode(doc);
    const bladeModel = doc.nodes.find((node) => node.kind === 'blade-model');
    assert.ok(bladeModel);
    doc.edges.push(
      {
        id: 'edge-bad-layer',
        from: { node: 'shrub-bad', port: 'layer-out' },
        to: { node: output.id, port: output.params.inputs.at(-1)!.id },
      },
      { id: 'edge-bad-clump', from: { node: bladeModel.id, port: 'model-out' }, to: { node: 'shrub-bad', port: 'clump' } },
    );
    const { issues } = compile(doc);
    assert.ok(issues.some((issue) => issue.includes('clump input must be a Shrub Clump node')));
  });

  it('covers every color operation parameter with one widget descriptor', () => {
    const doc = createMeadowGraph();
    const adjust = doc.nodes.find((node) => node.kind === 'color-adjust');
    assert.ok(adjust && adjust.kind === 'color-adjust');
    assert.deepEqual(
      paramSchemaFor('color-adjust').map((descriptor) => descriptor.key).sort(),
      Object.keys(adjust.params).sort(),
    );
    assert.deepEqual(
      paramSchemaFor('color-mix').map((descriptor) => descriptor.key).sort(),
      ['mode', 'a', 'b', 'factor', 'clampFactor', 'clampResult'].sort(),
    );
  });

  it('allows noise texture contrast up to 32', () => {
    const contrast = paramSchemaFor('noise-texture').find(
      (descriptor) => descriptor.key === 'contrast',
    );
    assert.ok(contrast);
    assert.equal(contrast.min, 0);
    assert.equal(contrast.max, 32);
  });

  it('manages output inputs and survives current-schema serialization', () => {
    resetGraph();
    const before = outputNode(currentGraph()).params.inputs.length;
    addOutputInput();
    const added = outputNode(currentGraph()).params.inputs;
    assert.equal(added.length, before + 1);
    removeOutputInput(added.at(-1)!.id);
    assert.equal(outputNode(currentGraph()).params.inputs.length, before);

    const doc = createMeadowGraph();
    const restored = validateGraph(JSON.parse(JSON.stringify(doc)));
    assert.ok(restored);
    assert.deepEqual(compile(restored).compiled, compile(doc).compiled);
    assert.equal(validateGraph(null), null);
    assert.equal(validateGraph({ version: 22 }), null);
  });

  it('reorders output inputs by stable id', () => {
    resetGraph();
    const before = outputNode(currentGraph()).params.inputs.map((input) => input.id);
    reorderOutputInput(before[0]!, 2);
    assert.deepEqual(
      outputNode(currentGraph()).params.inputs.map((input) => input.id),
      [before[1], before[2], before[0], ...before.slice(3)],
    );

    reorderOutputInput('missing-input', 0);
    assert.deepEqual(
      outputNode(currentGraph()).params.inputs.map((input) => input.id),
      [before[1], before[2], before[0], ...before.slice(3)],
    );
  });
});
