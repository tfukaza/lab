import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultCompiledMeadow, createDefaultTerrainLayersConfig } from '../src/generator/config.js';
import { NOISE_FIELD_SEED_SALT, NOISE_NODE_SEED_MIX } from '../src/generator/blade-patch-noise.js';
import { compileGraph } from '../src/ui/graph/compile.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import { migrateStoredGraph } from '../src/ui/graph/migrate.js';
import { paramSchemaFor } from '../src/ui/graph/param-schema.js';
import { validateGraph } from '../src/ui/graph/persist.js';
import { addOutputInput, currentGraph, removeOutputInput, resetGraph } from '../src/ui/graph/store.js';
import type { GraphNode, LayerNodeKind, MeadowGraphDoc } from '../src/ui/graph/types.js';

function outputNode(doc: MeadowGraphDoc): Extract<GraphNode, { kind: 'output' }> {
  const node = doc.nodes.find((candidate) => candidate.kind === 'output');
  assert.ok(node && node.kind === 'output');
  return node;
}

describe('meadow node graph', () => {
  it('compiles the default graph to exactly the default compiled meadow', () => {
    const { compiled, issues } = compileGraph(createDefaultGraph());
    assert.deepEqual(issues, []);
    assert.deepEqual(compiled, createDefaultCompiledMeadow());
  });

  it('keeps one spare unconnected output input in the default graph', () => {
    const doc = createDefaultGraph();
    const output = outputNode(doc);
    assert.equal(output.params.inputs.length, 6);
    const connected = new Set(doc.edges.filter((edge) => edge.to.node === output.id).map((edge) => edge.to.port));
    assert.equal(connected.size, 5);
    const spare = output.params.inputs.filter((input) => !connected.has(input.id));
    assert.equal(spare.length, 1);
  });

  it('adds and removes output inputs explicitly, dropping the removed edge', () => {
    resetGraph();
    try {
      addOutputInput();
      let output = outputNode(currentGraph());
      assert.equal(output.params.inputs.length, 7);
      const added = output.params.inputs[6]!;
      assert.equal(currentGraph().nodes.some((node) => node.id === added.id), false); // fresh monotonic id

      // Removing a connected input also drops its edge; the layer disappears.
      const grassEdge = currentGraph().edges.find((edge) => edge.from.node === 'grass');
      assert.ok(grassEdge);
      removeOutputInput(grassEdge.to.port);
      output = outputNode(currentGraph());
      assert.equal(output.params.inputs.length, 6);
      assert.equal(currentGraph().edges.some((edge) => edge.to.port === grassEdge.to.port), false);
      const { compiled } = compileGraph(currentGraph());
      assert.equal(compiled.layers.some((layer) => layer.id === 'grass'), false);

      // The last input is not removable.
      for (const input of [...outputNode(currentGraph()).params.inputs]) removeOutputInput(input.id);
      assert.equal(outputNode(currentGraph()).params.inputs.length, 1);
    } finally {
      resetGraph();
    }
  });

  it('orders compiled layers by output-input row, not node order', () => {
    const doc = createDefaultGraph();
    const output = outputNode(doc);
    // Swap the first two output inputs: grass and leaf change places.
    const [first, second] = output.params.inputs;
    output.params.inputs[0] = second!;
    output.params.inputs[1] = first!;
    const { compiled } = compileGraph(doc);
    assert.deepEqual(
      compiled.layers.slice(0, 2).map((layer) => layer.id),
      ['leaf', 'grass'],
    );
  });

  it('drops disconnected layers and derives foliage stage flags from the graph', () => {
    const doc = createDefaultGraph();
    doc.edges = doc.edges.filter((edge) => !(edge.from.node === 'leaf' && edge.from.port === 'layer-out'));
    const { compiled } = compileGraph(doc);
    assert.equal(compiled.layers.some((layer) => layer.id === 'leaf'), false);
    assert.equal(compiled.stages.leafCover, false);
    assert.equal(compiled.stages.bladeCover, true);
    assert.equal(compiled.stages.flowerCover, true);
  });

  it('resolves noise-node edges into noise field expressions', () => {
    const doc = createDefaultGraph();
    doc.nodes.push({
      id: 'noise-1',
      kind: 'noise-texture',
      x: 40,
      y: 40,
      label: 'Noise',
      params: { noiseType: 'voronoi', patchSize: 17, seed: 4242 },
    });
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === 'grass' && edge.to.port === 'density'));
    // With the density port unplugged, coverage is uniform: constant 1, no
    // synthesized growth-noise fallback.
    const unplugged = compileGraph(doc).compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(unplugged && unplugged.kind === 'blades');
    assert.deepEqual(unplugged.fields.density, { kind: 'constant', value: 1 });
    doc.edges.push({ id: 'e-test', from: { node: 'noise-1', port: 'field-out' }, to: { node: 'grass', port: 'density' } });
    const { compiled, issues } = compileGraph(doc);
    assert.deepEqual(issues, []);
    const grass = compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(grass && grass.kind === 'blades');
    assert.deepEqual(grass.fields.density, { kind: 'noise', type: 'voronoi', patchSize: 17, seed: 4242 });
    assert.deepEqual(grass.fields.height, { kind: 'ground' });
  });

  it('composes math and random nodes into expression trees with cycle protection', () => {
    const doc = createDefaultGraph();
    doc.nodes.push(
      { id: 'rand-1', kind: 'random-field', x: 0, y: 0, label: 'Random', params: { seed: 42 } },
      { id: 'math-1', kind: 'math', x: 0, y: 0, label: 'Math', params: { op: 'multiply', a: 1, b: 0.25 } },
    );
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === 'grass' && edge.to.port === 'density'));
    doc.edges.push(
      { id: 'e-m1', from: { node: 'rand-1', port: 'field-out' }, to: { node: 'math-1', port: 'a' } },
      { id: 'e-m2', from: { node: 'math-1', port: 'field-out' }, to: { node: 'grass', port: 'density' } },
    );
    const { compiled, issues } = compileGraph(doc);
    assert.deepEqual(issues, []);
    const grass = compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(grass && grass.kind === 'blades');
    assert.deepEqual(grass.fields.density, {
      kind: 'math',
      op: 'multiply',
      a: { kind: 'random', seed: 42 },
      b: { kind: 'constant', value: 0.25 },
    });

    // Two math nodes feeding each other must not hang the compiler.
    const cyclic = createDefaultGraph();
    cyclic.nodes.push(
      { id: 'math-a', kind: 'math', x: 0, y: 0, label: 'A', params: { op: 'add', a: 0, b: 0 } },
      { id: 'math-b', kind: 'math', x: 0, y: 0, label: 'B', params: { op: 'add', a: 0, b: 0 } },
    );
    cyclic.edges = cyclic.edges.filter((edge) => !(edge.to.node === 'grass' && edge.to.port === 'density'));
    cyclic.edges.push(
      { id: 'e-c1', from: { node: 'math-a', port: 'field-out' }, to: { node: 'math-b', port: 'a' } },
      { id: 'e-c2', from: { node: 'math-b', port: 'field-out' }, to: { node: 'math-a', port: 'a' } },
      { id: 'e-c3', from: { node: 'math-a', port: 'field-out' }, to: { node: 'grass', port: 'density' } },
    );
    const cyclicResult = compileGraph(cyclic);
    assert.ok(cyclicResult.issues.some((issue) => issue.includes('cycle')));
    const cyclicGrass = cyclicResult.compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(cyclicGrass && cyclicGrass.kind === 'blades');
    assert.equal(cyclicGrass.fields.density.kind, 'math');
  });

  it('resolves a ramp node into a color expression with a field-driven factor', () => {
    const doc = createDefaultGraph();
    doc.nodes.push({
      id: 'ramp-1',
      kind: 'color-ramp',
      x: 0,
      y: 0,
      label: 'Ramp',
      params: {
        stops: [
          { t: 0, color: '#101010' },
          { t: 1, color: '#e0e0e0' },
        ],
        factor: 0.25,
      },
    });
    doc.edges.push(
      { id: 'e-r1', from: { node: 'ground', port: 'patches-out' }, to: { node: 'ramp-1', port: 'factor' } },
      { id: 'e-r2', from: { node: 'ramp-1', port: 'color-out' }, to: { node: 'grass-mat', port: 'rootColor' } },
    );
    const { compiled, issues } = compileGraph(doc);
    assert.deepEqual(issues, []);
    const grass = compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(grass && grass.kind === 'blades');
    assert.deepEqual(grass.material.rootColorExpr, {
      kind: 'ramp',
      stops: [
        { t: 0, color: '#101010' },
        { t: 1, color: '#e0e0e0' },
      ],
      factor: { kind: 'ground' },
    });
    // Tip color stays the inline swatch.
    assert.deepEqual(grass.material.tipColorExpr, { kind: 'constant', color: '#91b86f' });

    // Unconnected factor degenerates to the inline constant.
    doc.edges = doc.edges.filter((edge) => edge.id !== 'e-r1');
    const flat = compileGraph(doc);
    const flatGrass = flat.compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(flatGrass && flatGrass.kind === 'blades');
    assert.deepEqual(
      flatGrass.material.rootColorExpr.kind === 'ramp' && flatGrass.material.rootColorExpr.factor,
      { kind: 'constant', value: 0.25 },
    );
  });

  it('treats a missing ground-color edge as groundColor: false on the material', () => {
    const doc = createDefaultGraph();
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === 'grass-mat' && edge.to.port === 'groundColor'));
    const { compiled } = compileGraph(doc);
    const grass = compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(grass && grass.kind === 'blades');
    assert.equal(grass.material.groundColor, false);
  });

  it('migrates v2 documents by decomposing grass into model and material nodes', () => {
    // A faithful v2 document: monolithic grass params, no model/material nodes.
    const v2 = JSON.parse(JSON.stringify(createDefaultGraph())) as Record<string, unknown>;
    v2.version = 2;
    const nodes = v2.nodes as { id: string; kind: string; params: Record<string, unknown> }[];
    const grass = nodes.find((node) => node.kind === 'grass-layer')!;
    const model = nodes.find((node) => node.kind === 'blade-model')!;
    const material = nodes.find((node) => node.kind === 'blade-material')!;
    Object.assign(grass.params, model.params, material.params);
    v2.nodes = nodes.filter((node) => node.kind !== 'blade-model' && node.kind !== 'blade-material');
    const edges = (v2.edges as { from: { node: string; port: string }; to: { node: string; port: string } }[]).filter(
      (edge) => edge.from.node !== 'grass-model' && edge.from.node !== 'grass-mat',
    );
    // v2 wired tint/groundColor straight into the grass node.
    for (const edge of edges) if (edge.to.node === 'grass-mat') edge.to.node = 'grass';
    v2.edges = edges;

    const migrated = validateGraph(migrateStoredGraph(v2));
    assert.ok(migrated);
    assert.equal(migrated.version, 3);
    const spawnedModel = migrated.nodes.find((node) => node.kind === 'blade-model');
    const spawnedMaterial = migrated.nodes.find((node) => node.kind === 'blade-material');
    assert.ok(spawnedModel && spawnedMaterial);
    assert.equal(spawnedModel.id, 'grass-model');
    assert.equal(spawnedMaterial.id, 'grass-mat');
    // Compiled output is equivalent to the default meadow.
    const { compiled, issues } = compileGraph(migrated);
    assert.deepEqual(issues, []);
    assert.deepEqual(compiled, createDefaultCompiledMeadow());
  });

  it('covers every layer-template param with exactly one widget descriptor', () => {
    const defaults = createDefaultTerrainLayersConfig();
    const compiledDefaults = createDefaultCompiledMeadow();
    const compiledGrass = compiledDefaults.layers.find((layer) => layer.kind === 'blades')!;
    assert.ok(compiledGrass.kind === 'blades');
    const { kind: _kind, rootColorExpr, tipColorExpr, tint, groundColor, ...materialParams } = compiledGrass.material;
    void _kind;
    void rootColorExpr;
    void tipColorExpr;
    void tint;
    void groundColor;
    const templates: readonly [
      LayerNodeKind | 'ground-texture' | 'blade-model' | 'blade-material',
      Record<string, unknown>,
    ][] = [
      ['grass-layer', compiledGrass.params],
      ['blade-model', { ...compiledGrass.models[0]!.params }],
      ['blade-material', materialParams],
      ['flower-layer', defaults.layers.find((layer) => layer.kind === 'flowers')!.params],
      ['leaf-layer', defaults.layers.find((layer) => layer.kind === 'leaves')!.params],
      ['ground-texture', compiledDefaults.ground],
    ];
    for (const [kind, params] of templates) {
      const schema = paramSchemaFor(kind);
      const schemaKeys = schema.map((descriptor) => descriptor.key);
      assert.equal(new Set(schemaKeys).size, schemaKeys.length, `${kind} has duplicate descriptors`);
      assert.deepEqual(
        [...schemaKeys].sort(),
        Object.keys(params).sort(),
        `${kind} widget schema must cover its params exactly`,
      );
    }
    assert.deepEqual(
      paramSchemaFor('noise-texture')
        .map((descriptor) => descriptor.key)
        .sort(),
      ['noiseType', 'patchSize', 'seed'],
    );
    // The scheduling flags matter: material uniforms stay live while
    // placement edits are rebuild-class.
    const materialSchema = paramSchemaFor('blade-material');
    assert.equal(materialSchema.find((descriptor) => descriptor.key === 'roughness')?.rebuild, false);
    assert.equal(materialSchema.find((descriptor) => descriptor.key === 'viewFacing')?.rebuild, false);
    const grassSchema = paramSchemaFor('grass-layer');
    assert.equal(grassSchema.find((descriptor) => descriptor.key === 'density')?.rebuild, true);
  });

  it('migrates v1 documents: seeds fan out and noise fields keep their appearance', () => {
    // Build a faithful v1 document: monolithic grass node, global seed on
    // the output node, noise nodes with seedOffset, no per-layer seeds.
    const v1 = JSON.parse(JSON.stringify(createDefaultGraph())) as Record<string, unknown>;
    v1.version = 1;
    let nodes = v1.nodes as { id: string; kind: string; params: Record<string, unknown> }[];
    const monolithicGrass = nodes.find((node) => node.kind === 'grass-layer')!;
    Object.assign(
      monolithicGrass.params,
      nodes.find((node) => node.kind === 'blade-model')!.params,
      nodes.find((node) => node.kind === 'blade-material')!.params,
    );
    nodes = nodes.filter((node) => node.kind !== 'blade-model' && node.kind !== 'blade-material');
    v1.nodes = nodes;
    v1.edges = (v1.edges as { from: { node: string }; to: { node: string } }[]).filter(
      (edge) => edge.from.node !== 'grass-model' && edge.from.node !== 'grass-mat',
    );
    for (const edge of v1.edges as { to: { node: string } }[]) {
      if (edge.to.node === 'grass-mat') edge.to.node = 'grass';
    }
    for (const node of nodes) {
      if (node.kind === 'output') node.params.seed = 2024;
      if (['grass-layer', 'flower-layer', 'leaf-layer', 'ground-texture'].includes(node.kind)) delete node.params.seed;
    }
    nodes.push({
      kind: 'noise-texture',
      params: { noiseType: 'perlin', patchSize: 30, seedOffset: 5 },
      ...{ id: 'noise-v1', x: 0, y: 0, label: 'Noise' },
    } as never);
    delete (v1.globals as Record<string, unknown>).seed;

    const migrated = validateGraph(migrateStoredGraph(v1));
    assert.ok(migrated);
    assert.equal(migrated.version, 3);
    assert.equal(migrated.globals.seed, 2024);
    const output = outputNode(migrated);
    assert.ok(!('seed' in output.params));
    for (const node of migrated.nodes) {
      if (node.kind === 'grass-layer' || node.kind === 'flower-layer' || node.kind === 'leaf-layer')
        assert.equal(node.params.seed, 2024);
      if (node.kind === 'ground-texture') assert.equal(node.params.seed, 2024);
      if (node.kind === 'noise-texture')
        // The v1 compiler derived (globalSeed ^ SALT ^ imul(offset, MIX));
        // migration bakes that effective seed so the field looks identical.
        assert.equal(
          node.params.seed,
          (2024 ^ NOISE_FIELD_SEED_SALT ^ Math.imul(5, NOISE_NODE_SEED_MIX)) >>> 0,
        );
    }
  });

  it('survives a serialization roundtrip and rejects corrupt documents', () => {
    const doc = createDefaultGraph();
    const restored = validateGraph(JSON.parse(JSON.stringify(doc)));
    assert.ok(restored);
    assert.deepEqual(compileGraph(restored).compiled, compileGraph(doc).compiled);

    assert.equal(validateGraph(null), null);
    assert.equal(validateGraph({ version: 2 }), null);
    const duplicateIds = JSON.parse(JSON.stringify(doc)) as MeadowGraphDoc;
    duplicateIds.nodes[1]!.id = duplicateIds.nodes[0]!.id;
    assert.equal(validateGraph(duplicateIds), null);
    const danglingEdge = JSON.parse(JSON.stringify(doc)) as MeadowGraphDoc;
    danglingEdge.edges.push({ id: 'e-x', from: { node: 'missing', port: 'layer-out' }, to: { node: 'output', port: 'in-1' } });
    assert.equal(validateGraph(danglingEdge), null);
  });
});
