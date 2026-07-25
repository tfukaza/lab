<script lang="ts">
import { compileVectorExpr } from '../../generator/field-expr.js';
import { compileGraph } from '../graph/compile.js';
import { environment } from '../environment/store.js';
import { paramSchemaFor } from '../graph/param-schema.js';
import { addEdge, graph, removeEdgeAt, setNodeParam } from '../graph/store.js';
import { VECTOR_MAP_OFFSET_PORT, VECTOR_MAP_OUTPUT_PORTS, type GraphNode } from '../graph/types.js';
import BaseNode from './BaseNode.svelte';
import ParamRow from './ParamRow.svelte';
import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

let { node }: { node: Extract<GraphNode, { kind: 'clump-field' }> } = $props();

const schema = paramSchemaFor('clump-field');
const PREVIEW_SIZE = 72;
const PREVIEW_WORLD_UNITS = 128;

let previewCanvas: HTMLCanvasElement | null = $state(null);

// Render the exact RGB vector expression consumed by blade placement: RG
// encode direction and B encodes the tilt-strength field.
$effect(() => {
  const params = node.params;
  const context = previewCanvas?.getContext('2d');
  if (!context) return;
  const tiltEdge = $graph.edges.find(
    (edge) => edge.from.node === node.id && edge.from.port === 'tilt-out' && edge.to.port === 'tilt',
  );
  const compiledLayer = tiltEdge
    ? compileGraph($graph, $environment).compiled.layers.find((layer) => layer.id === tiltEdge.to.node && layer.kind === 'blades')
    : null;
  const expression =
    compiledLayer?.kind === 'blades' && compiledLayer.fields.tiltDirection.kind === 'clump'
      ? compiledLayer.fields.tiltDirection
      : { kind: 'clump' as const, ...params, strengthOffset: null };
  const sample = compileVectorExpr(expression);
  const image = context.createImageData(PREVIEW_SIZE, PREVIEW_SIZE);
  const texelToWorld = PREVIEW_WORLD_UNITS / PREVIEW_SIZE;
  let offset = 0;
  for (let row = 0; row < PREVIEW_SIZE; row++) {
    for (let column = 0; column < PREVIEW_SIZE; column++) {
      const x = -PREVIEW_WORLD_UNITS / 2 + (column + 0.5) * texelToWorld;
      const z = -PREVIEW_WORLD_UNITS / 2 + (row + 0.5) * texelToWorld;
      const value = sample(x, z);
      image.data[offset] = Math.round(Math.max(0, Math.min(1, value.r)) * 255);
      image.data[offset + 1] = Math.round(Math.max(0, Math.min(1, value.g)) * 255);
      image.data[offset + 2] = Math.round(Math.max(0, Math.min(1, value.b)) * 255);
      image.data[offset + 3] = 255;
      offset += 4;
    }
  }
  context.putImageData(image, 0, 0);
});

function connectOffset(peer: TypedConnectorComponent): void {
  addEdge({ node: peer.metadata.graphNodeId, port: peer.metadata.portName }, { node: node.id, port: VECTOR_MAP_OFFSET_PORT.name });
}
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y}>
  <div class="preview-row">
    <canvas
      bind:this={previewCanvas}
      width={PREVIEW_SIZE}
      height={PREVIEW_SIZE}
      aria-label={`${node.label} RGB map preview`}
    ></canvas>
    {#each VECTOR_MAP_OUTPUT_PORTS as port (port.name)}
      <div class="port-row output-row">
        <span>{port.label}</span>
        <TypedConnector name={port.name} portType={port.type} maxConnectors={-1} allowDragOut={true} />
      </div>
    {/each}
  </div>
  {#each schema.filter((descriptor) => descriptor.section !== 'Strength' && descriptor.key !== 'seed') as descriptor (descriptor.key)}
    {#if node.params.noiseType === 'voronoi' || (descriptor.key !== 'cellJitter' && descriptor.key !== 'transitionWidth')}
      <ParamRow
        {descriptor}
        value={(node.params as unknown as Record<string, number | string>)[descriptor.key] ?? 0}
        onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
      />
    {/if}
  {/each}
  <div class="strength-cluster">
    {#each schema.filter((descriptor) => descriptor.key === 'strengthBaseline') as descriptor (descriptor.key)}
      <ParamRow
        {descriptor}
        value={(node.params as unknown as Record<string, number>)[descriptor.key] ?? 0}
        onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
      />
    {/each}
    <div class="port-row input-row">
      <TypedConnector
        name={VECTOR_MAP_OFFSET_PORT.name}
        portType={VECTOR_MAP_OFFSET_PORT.type}
        maxConnectors={1}
        allowDragOut={false}
        onConnect={connectOffset}
        onDisconnect={() => removeEdgeAt(node.id, VECTOR_MAP_OFFSET_PORT.name)}
      />
      <span>{VECTOR_MAP_OFFSET_PORT.label}</span>
    </div>
    {#each schema.filter((descriptor) => descriptor.key === 'strengthJitter') as descriptor (descriptor.key)}
      <ParamRow
        {descriptor}
        value={(node.params as unknown as Record<string, number>)[descriptor.key] ?? 0}
        onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
      />
    {/each}
  </div>
  {#each schema.filter((descriptor) => descriptor.key === 'seed') as descriptor (descriptor.key)}
    <ParamRow
      {descriptor}
      value={(node.params as unknown as Record<string, number>)[descriptor.key] ?? 0}
      onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
    />
  {/each}
</BaseNode>

<style>
  .preview-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid #30392c;
    margin-bottom: 6px;
  }
  canvas {
    border-radius: 4px;
    border: 1px solid #30392c;
  }
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 24px;
  }
  .output-row {
    justify-content: flex-end;
  }
  .input-row {
    margin: 2px 0 4px;
  }
  .strength-cluster {
    margin: 3px 0;
    padding: 4px 0 3px;
    border-block: 1px solid #30392c;
  }
</style>
