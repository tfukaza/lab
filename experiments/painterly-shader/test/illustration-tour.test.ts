import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  CompiledGrassLayer,
  CompiledMeadow,
  CompiledShrubLayer,
} from '../src/generator/config.js';
import { createIllustrationTour } from '../src/ui/tour/illustration-tour.js';
import { compileGraph } from '../src/ui/graph/compile.js';
import { loadPresetGraph } from '../src/ui/graph/presets.js';
import { currentGraph } from '../src/ui/graph/store.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import { currentEnvironment } from '../src/ui/environment/store.js';

function grass(config: CompiledMeadow, id: string): CompiledGrassLayer {
  const layer = config.layers.find(
    (candidate): candidate is CompiledGrassLayer =>
      candidate.kind === 'blades' && candidate.id === id,
  );
  assert.ok(layer);
  return layer;
}

function shrub(config: CompiledMeadow): CompiledShrubLayer {
  const layer = config.layers.find(
    (candidate): candidate is CompiledShrubLayer => candidate.kind === 'shrub',
  );
  assert.ok(layer);
  return layer;
}

test('Illustration Meadow tour is an isolated, cumulative fifteen-chapter story with a credits panel', async () => {
  const editorGraphBefore = structuredClone(currentGraph());
  const editorEnvironmentBefore = structuredClone(currentEnvironment());
  const tour = await createIllustrationTour();
  const byId = (id: string): CompiledMeadow => {
    const config = tour.chapters.find((chapter) => chapter.id === id)?.config;
    assert.ok(config);
    return config;
  };

  assert.equal(tour.chapters.length, 16);
  assert.equal(new Set(tour.chapters.map((chapter) => chapter.id)).size, 16);
  assert.deepEqual(
    tour.chapters.map((chapter) => chapter.section),
    [
      ...Array(5).fill('terrain'),
      ...Array(2).fill('grass'),
      ...Array(4).fill('shrubs'),
      ...Array(5).fill('finish'),
    ],
  );
  assert.equal(tour.environment.sound.enabled, true);
  assert.equal(tour.chapters[0]?.title, 'Begin with a green plate');
  assert.equal(tour.chapters[0]?.kicker, '01 Foundation');
  assert.equal(
    tour.chapters[0]?.body,
    'We first start with a very basic green plate.',
  );
  assert.deepEqual(
    tour.chapters.slice(-4).map((chapter) => chapter.id),
    ['ambience', 'music', 'credits-intro', 'credits'],
  );
  assert.deepEqual(currentGraph(), editorGraphBefore);
  assert.deepEqual(currentEnvironment(), editorEnvironmentBefore);

  const field = byId('field');
  const silhouette = byId('silhouette');
  const color = byId('color');
  const ink = byId('ink');
  const edge = byId('edge');
  const finished = byId('breathe');
  assert.equal(field.groundNormal, null);
  assert.deepEqual(field.groundColorExpr, { kind: 'constant', color: '#7fba26' });
  assert.equal(field.groundShading, 'pbr');
  assert.ok(silhouette.groundNormal);
  assert.deepEqual(color.groundColorExpr, finished.groundColorExpr);
  assert.equal(ink.groundShading, 'illustration');
  assert.equal(ink.illustration.jagStrength, 0);
  assert.equal(ink.shadeNoiseExpr, null);
  assert.deepEqual(edge.shadeNoiseExpr, finished.shadeNoiseExpr);

  assert.equal(tour.chapters.some((chapter) => chapter.id === 'blade'), false);
  assert.deepEqual(
    grass(byId('grass'), 'n71').material.rootColorExpr,
    grass(finished, 'n71').material.rootColorExpr,
  );
  assert.equal(byId('grass').illustration.contourFocus, finished.illustration.contourFocus);
  assert.deepEqual(
    byId('highlight').layers.filter((layer) => layer.enabled).map((layer) => layer.id),
    ['n71', 'n98'],
  );
  assert.deepEqual(
    tour.chapters.find((chapter) => chapter.id === 'blob')?.presentation.shrubParts,
    { core: true, cards: false, leaves: false },
  );
  assert.deepEqual(
    tour.chapters.find((chapter) => chapter.id === 'leaves')?.presentation.shrubParts,
    { core: true, cards: true, leaves: true },
  );

  assert.equal(shrub(byId('blob')).clump.tuftDensity, 0);
  assert.equal(shrub(byId('blob')).clump.leafDensity, 0);
  assert.ok(shrub(byId('billboards')).clump.tuftDensity > 0);
  assert.equal(shrub(byId('billboards')).clump.leafDensity, 0);
  assert.deepEqual(shrub(byId('billboards')).gradientStops, [
    { t: 0, color: '#727272' },
    { t: 1, color: '#d2d2d2' },
  ]);
  assert.deepEqual(
    shrub(byId('shrub-ink')).gradientStops,
    shrub(finished).gradientStops,
  );
  assert.equal(shrub(byId('shrub-ink')).clump.leafDensity, 0);
  assert.equal(shrub(byId('leaves')).clump.leafDensity, shrub(finished).clump.leafDensity);
  assert.equal(byId('leaves').wind.speed, 0);
  assert.equal(finished.wind.speed, 11);

  const presetGraph = await loadPresetGraph('illustration-meadow');
  assert.ok(presetGraph);
  const finalPreset = compileGraph(presetGraph, createDefaultEnvironment());
  assert.deepEqual(finalPreset.issues, []);
  assert.deepEqual(finished, finalPreset.compiled);
});
