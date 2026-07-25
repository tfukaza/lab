<script lang="ts">
  import { Container as SortContainer, Item as SortItem } from '@snap-engine/snapsort-svelte';
  import type { ItemMoveEvent, VisualGeometryInvalidationEvent } from '@snap-engine/snapsort';
  import {
    addEdge,
    addOutputInput,
    removeEdgeAt,
    removeOutputInput,
    reorderOutputInput,
    setNodeParam,
  } from '../graph/store.js';
  import type { ParamDescriptor } from '../graph/param-schema.js';
  import {
    OUTPUT_DISPLACEMENT_INPUT,
    OUTPUT_GROUND_INPUT,
    OUTPUT_SHADE_INPUT,
    OUTPUT_SHADE_NOISE_INPUT,
    type GraphNode,
    type OutputInput,
  } from '../graph/types.js';
  import {
    defaultIllustrationGroundSettings,
    GROUND_SHADING_MODES,
  } from '../../generator/config.js';
  import BaseNode from './BaseNode.svelte';
  import ParamRow from './ParamRow.svelte';
  import TypedConnector, { type TypedConnectorComponent } from './TypedConnector.svelte';

  let { node }: { node: Extract<GraphNode, { kind: 'output' }> } = $props();
  type TypedConnectorRef = { object(): TypedConnectorComponent };
  let layerConnectorRefs = $state<Record<string, TypedConnectorRef>>({});

  const shadingParam: ParamDescriptor = {
    key: 'groundShading',
    label: 'Shading',
    widget: 'select',
    min: 0,
    max: 0,
    step: 0,
    rebuild: true,
    section: 'Ground',
    options: GROUND_SHADING_MODES,
  };

  // Uniform-only appearance knobs: 'live' change class, no rebuild debounce.
  const illustrationDefaults = defaultIllustrationGroundSettings();
  const illustrationParams: readonly [ParamDescriptor, string | number][] = [
    [
      { key: 'illustrationShadeColor', label: 'Shade color', widget: 'color', min: 0, max: 0, step: 0, rebuild: false, section: 'Illustration' },
      illustrationDefaults.shadeColor,
    ],
    [
      { key: 'illustrationBandOffset', label: 'Band offset', widget: 'number', min: -0.6, max: 0.2, step: 0.01, rebuild: false, section: 'Illustration' },
      illustrationDefaults.bandOffset,
    ],
    [
      { key: 'illustrationBandSoftness', label: 'Band softness', widget: 'number', min: 0.25, max: 8, step: 0.25, rebuild: false, section: 'Illustration' },
      illustrationDefaults.bandSoftness,
    ],
    [
      { key: 'illustrationJagScale', label: 'Jag scale', widget: 'number', min: 0.5, max: 12, step: 0.1, rebuild: false, section: 'Illustration' },
      illustrationDefaults.jagScale,
    ],
    [
      { key: 'illustrationJagStrength', label: 'Jag strength', widget: 'number', min: 0, max: 0.6, step: 0.01, rebuild: false, section: 'Illustration' },
      illustrationDefaults.jagStrength,
    ],
    [
      { key: 'illustrationGradientRange', label: 'Gradient range', widget: 'number', min: 0, max: 0.5, step: 0.01, rebuild: false, section: 'Illustration' },
      illustrationDefaults.gradientRange,
    ],
    // The contour trio drives blade PLACEMENT, so edits re-bake instances.
    [
      { key: 'illustrationContourFocus', label: 'Contour focus', widget: 'number', min: 0, max: 1, step: 0.05, rebuild: true, section: 'Illustration' },
      illustrationDefaults.contourFocus,
    ],
    [
      { key: 'illustrationContourWidth', label: 'Contour width', widget: 'number', min: 0.02, max: 0.4, step: 0.01, rebuild: true, section: 'Illustration' },
      illustrationDefaults.contourWidth,
    ],
    [
      { key: 'illustrationCrestStrength', label: 'Crest strength', widget: 'number', min: 0, max: 2, step: 0.05, rebuild: true, section: 'Illustration' },
      illustrationDefaults.crestStrength,
    ],
  ];

  const displacementParams: readonly ParamDescriptor[] = [
    {
      key: 'displacementMaxHeight',
      label: 'Max height',
      widget: 'number',
      min: 0,
      max: 12,
      step: 0.05,
      rebuild: true,
      section: 'Displacement',
    },
    {
      key: 'applyDisplacementToPhysics',
      label: 'Apply to physics',
      widget: 'checkbox',
      min: 0,
      max: 0,
      step: 0,
      rebuild: true,
      section: 'Displacement',
    },
  ];

function connectInput(inputId: string, peer: TypedConnectorComponent): void {
  addEdge({ node: peer.metadata.graphNodeId, port: peer.metadata.portName }, { node: node.id, port: inputId });
}

function disconnectInput(inputId: string): void {
  removeEdgeAt(node.id, inputId);
}

function onLayerVisualGeometryInvalidated(
  _event: VisualGeometryInvalidationEvent,
): void {
  // A spacer move can affect every row in this compact column. Keep that
  // dependency policy here in the consumer rather than teaching either
  // primitive about connectors or sortable content.
  for (const connector of Object.values(layerConnectorRefs)) {
    connector.object().requestDomGeometrySync();
  }
}

function onLayerMove(event: ItemMoveEvent): void {
  if (typeof event.itemId !== 'string') return;
  reorderOutputInput(event.itemId, event.to.index);
}

function layerIndex(inputId: string): number {
  return node.params.inputs.findIndex((input) => input.id === inputId);
}

const layerSortConfig = {
  mode: 'progressive' as const,
  direction: 'column' as const,
  wrap: 'nowrap' as const,
  stretchItems: true,
  groupID: `output-layers:${node.id}`,
  callbacks: {
    onItemMove: onLayerMove,
    onVisualGeometryInvalidated: onLayerVisualGeometryInvalidated,
  },
};
</script>

<BaseNode nodeId={node.id} kind={node.kind} x={node.x} y={node.y} deletable={false}>
  <div class="port-row ground-input">
    <TypedConnector
      name={OUTPUT_GROUND_INPUT.name}
      portType={OUTPUT_GROUND_INPUT.type}
      maxConnectors={1}
      allowDragOut={false}
      onConnect={(peer) => connectInput(OUTPUT_GROUND_INPUT.name, peer)}
      onDisconnect={() => disconnectInput(OUTPUT_GROUND_INPUT.name)}
    />
    <span>{OUTPUT_GROUND_INPUT.label}</span>
  </div>
  <div class="port-row">
    <TypedConnector
      name={OUTPUT_SHADE_INPUT.name}
      portType={OUTPUT_SHADE_INPUT.type}
      maxConnectors={1}
      allowDragOut={false}
      onConnect={(peer) => connectInput(OUTPUT_SHADE_INPUT.name, peer)}
      onDisconnect={() => disconnectInput(OUTPUT_SHADE_INPUT.name)}
    />
    <span>{OUTPUT_SHADE_INPUT.label}</span>
  </div>
  <div class="port-row">
    <TypedConnector
      name={OUTPUT_SHADE_NOISE_INPUT.name}
      portType={OUTPUT_SHADE_NOISE_INPUT.type}
      maxConnectors={1}
      allowDragOut={false}
      onConnect={(peer) => connectInput(OUTPUT_SHADE_NOISE_INPUT.name, peer)}
      onDisconnect={() => disconnectInput(OUTPUT_SHADE_NOISE_INPUT.name)}
    />
    <span>{OUTPUT_SHADE_NOISE_INPUT.label}</span>
  </div>
  <div class="shading-params">
    <ParamRow
      descriptor={shadingParam}
      value={node.params.groundShading ?? 'pbr'}
      onChange={(value) => setNodeParam(node.id, shadingParam.key, value, 'rebuild')}
    />
    {#if (node.params.groundShading ?? 'pbr') === 'illustration'}
      {#each illustrationParams as [descriptor, fallback] (descriptor.key)}
        <ParamRow
          {descriptor}
          value={(node.params as unknown as Record<string, string | number>)[descriptor.key] ?? fallback}
          onChange={(value) =>
            setNodeParam(node.id, descriptor.key, value, descriptor.rebuild ? 'rebuild' : 'live')}
        />
      {/each}
    {/if}
  </div>
  <div class="port-row displacement-input">
    <TypedConnector
      name={OUTPUT_DISPLACEMENT_INPUT.name}
      portType={OUTPUT_DISPLACEMENT_INPUT.type}
      maxConnectors={1}
      allowDragOut={false}
      onConnect={(peer) => connectInput(OUTPUT_DISPLACEMENT_INPUT.name, peer)}
      onDisconnect={() => disconnectInput(OUTPUT_DISPLACEMENT_INPUT.name)}
    />
    <span>{OUTPUT_DISPLACEMENT_INPUT.label}</span>
  </div>
  <div class="displacement-params">
    {#each displacementParams as descriptor (descriptor.key)}
      <ParamRow
        {descriptor}
        value={(node.params as unknown as Record<string, number | boolean>)[descriptor.key] ?? 0}
        onChange={(value) => setNodeParam(node.id, descriptor.key, value, 'rebuild')}
      />
    {/each}
  </div>
  <SortContainer
    config={layerSortConfig}
    items={node.params.inputs}
    getItemId={(input: OutputInput) => input.id}
    className="output-layer-sort"
  >
    {#snippet entry(input: OutputInput)}
      <SortItem
        itemId={input.id}
        metadata={{ outputInputId: input.id }}
        className="output-layer-item"
      >
        {@const index = layerIndex(input.id)}
        <div class="port-row output-layer-row" data-output-input-id={input.id}>
          <TypedConnector
            bind:this={layerConnectorRefs[input.id]}
            name={input.id}
            portType="layer"
            maxConnectors={1}
            allowDragOut={false}
            onConnect={(peer) => connectInput(input.id, peer)}
            onDisconnect={() => disconnectInput(input.id)}
          />
          <span>Layer {index + 1}</span>
          <div
            class="output-layer-handle"
            role="button"
            tabindex="0"
            aria-label={`Reorder layer input ${index + 1}`}
          >
            <span aria-hidden="true">⠿</span>
          </div>
          <button
            class="remove-input"
            aria-label={`Remove layer input ${index + 1}`}
            disabled={node.params.inputs.length <= 1}
            onclick={() => removeOutputInput(input.id)}
          >✕</button>
        </div>
      </SortItem>
    {/snippet}
  </SortContainer>
  <button class="add-input" onclick={() => addOutputInput()}>+ layer</button>
</BaseNode>

<style>
  .port-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 24px;
  }
  .port-row span {
    flex: 1;
  }
  :global(.output-layer-sort) {
    width: 100%;
  }
  :global(.output-layer-item) {
    width: 100%;
    padding: 0;
    align-items: stretch;
  }
  .output-layer-row {
    width: 100%;
    box-sizing: border-box;
  }
  :global(.output-layer-handle) {
    display: grid;
    width: 13px;
    flex: 0 0 13px;
    place-items: center;
    color: #7f8d76;
    cursor: grab;
    user-select: none;
  }
  :global(.output-layer-handle:active) {
    cursor: grabbing;
  }
  :global(.output-layer-handle span) {
    flex: none;
    line-height: 1;
  }
  .ground-input,
  .shading-params,
  .displacement-params {
    padding-bottom: 5px;
    margin-bottom: 5px;
    border-bottom: 1px solid #30392c;
  }
  .displacement-input {
    margin-bottom: 3px;
  }
  .displacement-params,
  .shading-params {
    display: grid;
    gap: 3px;
  }
  .remove-input {
    padding: 1px 5px;
    color: #98a48f;
    font-size: 10px;
  }
  .remove-input:hover:not(:disabled) {
    color: #ffb4a4;
  }
  .remove-input:disabled {
    opacity: 0.35;
  }
  .add-input {
    width: 100%;
    margin-top: 4px;
    padding: 3px;
    font-size: 10px;
  }
</style>
