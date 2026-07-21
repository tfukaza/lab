import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultTerrainLayersConfig } from '../src/generator/config.js';
import { compileGraph } from '../src/ui/graph/compile.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import { paramSchemaFor } from '../src/ui/graph/param-schema.js';
import { validateGraph } from '../src/ui/graph/persist.js';
import type { GraphNode, LayerNodeKind, MeadowGraphV1 } from '../src/ui/graph/types.js';

function outputNode(doc: MeadowGraphV1): Extract<GraphNode, { kind: 'output' }> {
  const node = doc.nodes.find((candidate) => candidate.kind === 'output');
  assert.ok(node && node.kind === 'output');
  return node;
}

describe('meadow node graph', () => {
  it('compiles the default graph to exactly the default layered config', () => {
    const { config, issues } = compileGraph(createDefaultGraph());
    assert.deepEqual(issues, []);
    assert.deepEqual(config, createDefaultTerrainLayersConfig());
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
    const { config } = compileGraph(doc);
    assert.deepEqual(
      config.layers.slice(0, 2).map((layer) => layer.id),
      ['leaf', 'grass'],
    );
  });

  it('drops disconnected layers and derives foliage stage flags from the graph', () => {
    const doc = createDefaultGraph();
    doc.edges = doc.edges.filter((edge) => !(edge.from.node === 'leaf' && edge.from.port === 'layer-out'));
    const { config } = compileGraph(doc);
    assert.equal(config.layers.some((layer) => layer.id === 'leaf'), false);
    assert.equal(config.stages.leafCover, false);
    assert.equal(config.stages.bladeCover, true);
    assert.equal(config.stages.flowerCover, true);
  });

  it('resolves noise-node edges into noise field bindings', () => {
    const doc = createDefaultGraph();
    doc.nodes.push({
      id: 'noise-1',
      kind: 'noise-texture',
      x: 40,
      y: 40,
      label: 'Noise',
      params: { noiseType: 'voronoi', patchSize: 17, seedOffset: 3 },
    });
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === 'grass' && edge.to.port === 'density'));
    doc.edges.push({ id: 'e-test', from: { node: 'noise-1', port: 'field-out' }, to: { node: 'grass', port: 'density' } });
    const { config, issues } = compileGraph(doc);
    assert.deepEqual(issues, []);
    const grass = config.layers.find((layer) => layer.id === 'grass');
    assert.ok(grass && grass.kind === 'blades');
    assert.deepEqual(grass.bindings.density, { kind: 'noise', type: 'voronoi', patchSize: 17, seedOffset: 3 });
    assert.deepEqual(grass.bindings.height, { kind: 'ground' });
  });

  it('treats a missing ground-color edge as groundColor: false', () => {
    const doc = createDefaultGraph();
    doc.edges = doc.edges.filter((edge) => !(edge.to.node === 'grass' && edge.to.port === 'groundColor'));
    const { config } = compileGraph(doc);
    const grass = config.layers.find((layer) => layer.id === 'grass');
    assert.ok(grass && grass.kind === 'blades');
    assert.equal(grass.bindings.groundColor, false);
  });

  it('covers every layer-template param with exactly one widget descriptor', () => {
    const defaults = createDefaultTerrainLayersConfig();
    const templates: readonly [LayerNodeKind | 'ground-texture', Record<string, unknown>][] = [
      ['grass-layer', defaults.layers.find((layer) => layer.kind === 'blades')!.params],
      ['flower-layer', defaults.layers.find((layer) => layer.kind === 'flowers')!.params],
      ['leaf-layer', defaults.layers.find((layer) => layer.kind === 'leaves')!.params],
      ['ground-texture', defaults.ground],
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
      ['noiseType', 'patchSize', 'seedOffset'],
    );
    // The scheduling flags matter: at least one live grass param (uniform
    // push) and the density param must be rebuild-class.
    const grass = paramSchemaFor('grass-layer');
    assert.equal(grass.find((descriptor) => descriptor.key === 'roughness')?.rebuild, false);
    assert.equal(grass.find((descriptor) => descriptor.key === 'density')?.rebuild, true);
  });

  it('survives a serialization roundtrip and rejects corrupt documents', () => {
    const doc = createDefaultGraph();
    const restored = validateGraph(JSON.parse(JSON.stringify(doc)));
    assert.ok(restored);
    assert.deepEqual(compileGraph(restored).config, compileGraph(doc).config);

    assert.equal(validateGraph(null), null);
    assert.equal(validateGraph({ version: 2 }), null);
    const duplicateIds = JSON.parse(JSON.stringify(doc)) as MeadowGraphV1;
    duplicateIds.nodes[1]!.id = duplicateIds.nodes[0]!.id;
    assert.equal(validateGraph(duplicateIds), null);
    const danglingEdge = JSON.parse(JSON.stringify(doc)) as MeadowGraphV1;
    danglingEdge.edges.push({ id: 'e-x', from: { node: 'missing', port: 'layer-out' }, to: { node: 'output', port: 'in-1' } });
    assert.equal(validateGraph(danglingEdge), null);
  });
});
