import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultCompiledMeadow, createDefaultTerrainLayersConfig } from '../src/generator/config.js';
import { NOISE_FIELD_SEED_SALT, NOISE_NODE_SEED_MIX } from '../src/generator/blade-patch-noise.js';
import { compileGraph } from '../src/ui/graph/compile.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import { migrateStoredGraph } from '../src/ui/graph/migrate.js';
import { paramSchemaFor } from '../src/ui/graph/param-schema.js';
import { validateGraph } from '../src/ui/graph/persist.js';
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

  it('treats a missing ground-color edge as groundColor: false', () => {
    const doc = createDefaultGraph();
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === 'grass' && edge.to.port === 'groundColor'));
    const { compiled } = compileGraph(doc);
    const grass = compiled.layers.find((layer) => layer.id === 'grass');
    assert.ok(grass && grass.kind === 'blades');
    assert.equal(grass.groundColor, false);
  });

  it('covers every layer-template param with exactly one widget descriptor', () => {
    const defaults = createDefaultTerrainLayersConfig();
    const templates: readonly [LayerNodeKind | 'ground-texture', Record<string, unknown>][] = [
      ['grass-layer', defaults.layers.find((layer) => layer.kind === 'blades')!.params],
      ['flower-layer', defaults.layers.find((layer) => layer.kind === 'flowers')!.params],
      ['leaf-layer', defaults.layers.find((layer) => layer.kind === 'leaves')!.params],
      ['ground-texture', { ...defaults.ground, seed: defaults.seed }],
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
    // The scheduling flags matter: at least one live grass param (uniform
    // push) and the density param must be rebuild-class.
    const grass = paramSchemaFor('grass-layer');
    assert.equal(grass.find((descriptor) => descriptor.key === 'roughness')?.rebuild, false);
    assert.equal(grass.find((descriptor) => descriptor.key === 'density')?.rebuild, true);
  });

  it('migrates v1 documents: seeds fan out and noise fields keep their appearance', () => {
    // Build a faithful v1 document: global seed on the output node, noise
    // nodes with seedOffset, no per-layer seeds.
    const v1 = JSON.parse(JSON.stringify(createDefaultGraph())) as Record<string, unknown>;
    v1.version = 1;
    const nodes = v1.nodes as { kind: string; params: Record<string, unknown> }[];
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
    assert.equal(migrated.version, 2);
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
