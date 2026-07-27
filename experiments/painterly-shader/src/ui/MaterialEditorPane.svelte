<script lang="ts">
import type { PainterlyParams } from '../reflection/painterly-material.js';
import {
  SHOWCASE_MATERIAL_IDS,
  SHOWCASE_DEFAULT_POSITIONS,
  createShowcaseMaterialDocument,
  createDefaultShowcaseMaterialState,
  materialUsers,
  parseShowcaseMaterialDocument,
  type ShowcaseMaterialId,
  type ShowcaseMaterialState,
  type ShowcaseObjectId,
  type ShowcasePreviewMode,
} from './showcase-material-state.js';

export let state: ShowcaseMaterialState;
export let selectedObject: ShowcaseObjectId;
export let previewMode: ShowcasePreviewMode;
export let onChange: (state: ShowcaseMaterialState) => void;
export let onSelectObject: (objectId: ShowcaseObjectId) => void;
export let onPreviewMode: (mode: ShowcasePreviewMode) => void;
export let onBack: () => void;

const objectLabels: Record<ShowcaseObjectId, string> = {
  'specular-sphere': 'Specular sphere',
  'specular-cube': 'Specular cube',
  'specular-cylinder-vertical': 'Vertical cylinder',
  'specular-cylinder-horizontal': 'Horizontal cylinder',
  'specular-blue-stripe-silver': 'Blue stripe silver mesh',
};
const previewOptions: ReadonlyArray<{ mode: ShowcasePreviewMode; label: string }> = [
  { mode: 'composite', label: 'Composite' },
  { mode: 'raw-reflection', label: 'Reflection · Raw' },
  { mode: 'stylized-reflection', label: 'Reflection · Stylized' },
  { mode: 'diffuse-raw', label: 'Diffuse · Raw' },
  { mode: 'diffuse-banded', label: 'Diffuse · Stylized' },
  { mode: 'specular-raw', label: 'Specular · Raw' },
  { mode: 'specular-banded', label: 'Specular · Stylized' },
  { mode: 'edge-mask', label: 'Edge Mask' },
  { mode: 'exaggerated-specular', label: 'Exaggerated Specular' },
];

$: materialId = state.assignments[selectedObject];
$: material = state.materials[materialId];
$: users = materialUsers(state, materialId);
let jsonStatus = 'Copy JSON';
let saveStatus = 'Save JSON file';
const positionAxes = ['X', 'Y', 'Z'] as const;

function assignMaterial(event: Event): void {
  const nextId = (event.currentTarget as HTMLSelectElement).value as ShowcaseMaterialId;
  if (!SHOWCASE_MATERIAL_IDS.includes(nextId)) return;
  const next = structuredClone(state);
  next.assignments[selectedObject] = nextId;
  onChange(next);
}

function updatePbr(
  key: 'baseColor' | 'metallic' | 'roughness',
  value: string | number,
): void {
  const next = structuredClone(state);
  const params = next.materials['matte-pbr'].params;
  if (key === 'baseColor' && typeof value === 'string') params.baseColor = value;
  if (key === 'metallic' && typeof value === 'number') params.metallic = value;
  if (key === 'roughness' && typeof value === 'number') params.roughness = value;
  onChange(next);
}

function updateBevel(value: number): void {
  if (!Number.isFinite(value)) return;
  const next = structuredClone(state);
  next.materials[materialId].params.bevel = value;
  onChange(next);
}

function updatePainterly<K extends keyof PainterlyParams>(
  key: K,
  value: PainterlyParams[K],
): void {
  const next = structuredClone(state);
  (next.materials['painterly-specular'].params as PainterlyParams)[key] = value;
  onChange(next);
}

function numericPainterly(key: keyof PainterlyParams, event: Event): void {
  const value = Number((event.currentTarget as HTMLInputElement).value);
  if (Number.isFinite(value)) updatePainterly(key, value as never);
}

function resetMaterial(): void {
  const next = structuredClone(state);
  next.materials[materialId] =
    structuredClone(createDefaultShowcaseMaterialState().materials[materialId]) as never;
  onChange(next);
}

function updatePosition(axis: number, event: Event): void {
  const value = Number((event.currentTarget as HTMLInputElement).value);
  if (!Number.isFinite(value) || axis < 0 || axis > 2) return;
  const next = structuredClone(state);
  next.positions[selectedObject][axis] = value;
  onChange(next);
}

function resetPosition(): void {
  const next = structuredClone(state);
  next.positions[selectedObject] = [
    ...SHOWCASE_DEFAULT_POSITIONS[selectedObject],
  ];
  onChange(next);
}

async function copyJson(): Promise<void> {
  try {
    await navigator.clipboard.writeText(
      JSON.stringify(createShowcaseMaterialDocument(state), null, 2),
    );
    jsonStatus = 'Copied';
  } catch {
    jsonStatus = 'Copy failed';
  }
  window.setTimeout(() => (jsonStatus = 'Copy JSON'), 1400);
}

async function importJson(): Promise<void> {
  try {
    const parsed = parseShowcaseMaterialDocument(
      JSON.parse(await navigator.clipboard.readText()),
    );
    if (!parsed) throw new Error('Invalid material document');
    onChange(parsed);
    jsonStatus = 'Imported';
  } catch {
    jsonStatus = 'Invalid JSON';
  }
  window.setTimeout(() => (jsonStatus = 'Copy JSON'), 1800);
}

async function saveJsonFile(): Promise<void> {
  saveStatus = 'Saving…';
  try {
    const response = await fetch('/__painterly-shader/save-showcase-materials', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(createShowcaseMaterialDocument(state)),
    });
    if (!response.ok) throw new Error(await response.text());
    saveStatus = 'Saved';
  } catch {
    saveStatus = 'Save failed';
  }
  window.setTimeout(() => (saveStatus = 'Save JSON file'), 1800);
}
</script>

<section
  class="node-canvas material-editor"
  aria-label={`${objectLabels[selectedObject]} material editor`}
>
  <header class="material-editor-header">
    <div>
      <span>Meadow material</span>
      <h2>{objectLabels[selectedObject]}</h2>
    </div>
    <button class="back-button" on:click={onBack}>Back to Meadow</button>
  </header>

  <div class="material-editor-body">
    <aside class="material-context">
      <label>
        Selected object
        <select
          aria-label="Selected material object"
          value={selectedObject}
          on:change={(event) =>
            onSelectObject((event.currentTarget as HTMLSelectElement).value as ShowcaseObjectId)}
        >
          <option value="specular-sphere">Specular sphere</option>
          <option value="specular-cube">Specular cube</option>
          <option value="specular-cylinder-vertical">Vertical cylinder</option>
          <option value="specular-cylinder-horizontal">Horizontal cylinder</option>
          <option value="specular-blue-stripe-silver">Blue stripe silver mesh</option>
        </select>
      </label>
      <label>
        Applied material
        <select aria-label="Applied material" value={materialId} on:change={assignMaterial}>
          {#each SHOWCASE_MATERIAL_IDS as id}
            <option value={id}>{state.materials[id].name}</option>
          {/each}
        </select>
      </label>
      <div class="linked-material">
        <span>Shared asset</span>
        <strong>{material.name}</strong>
        <p>Used by {users.map((id) => objectLabels[id]).join(' and ')}.</p>
      </div>
      <div class="json-actions">
        <button on:click={copyJson}>{jsonStatus}</button>
        <button on:click={importJson}>Import clipboard</button>
        {#if import.meta.env.DEV}
          <button on:click={saveJsonFile}>{saveStatus}</button>
          <small>src/ui/materials/showcase-materials.json</small>
        {/if}
      </div>
      <button class="reset-button" on:click={resetMaterial}>Reset this material</button>
    </aside>

    <div class="material-controls">
      <section>
        <header>
          <h3>Position</h3>
          <p>Drag the selected object with the viewport arrows or enter exact coordinates</p>
        </header>
        <div class="field-grid">
          {#each positionAxes as axis, index}
            <label>{axis}
              <input
                aria-label={`Position ${axis}`}
                type="number"
                min="-200"
                max="200"
                step="0.1"
                value={state.positions[selectedObject][index]}
                on:input={(event) => updatePosition(index, event)}
              />
            </label>
          {/each}
        </div>
        <button class="reset-button" on:click={resetPosition}>Reset position</button>
      </section>
      <section class="preview-section">
        <header>
          <h3>Preview</h3>
          <p>Inspect one response on the selected object</p>
        </header>
        {#if material.kind === 'painterly-reflection'}
          <div class="preview-modes" role="group" aria-label="Material property preview">
            {#each previewOptions as option (option.mode)}
              <button
                class:active={previewMode === option.mode}
                aria-pressed={previewMode === option.mode}
                on:click={() => onPreviewMode(option.mode)}
              >
                {option.label}
              </button>
            {/each}
          </div>
        {:else}
          <p class="preview-unavailable">
            Raw and stylized channels are available on Painterly specular materials.
          </p>
        {/if}
      </section>
      <section>
        <header>
          <h3>Surface normals</h3>
          <p>Procedurally rounds highlights near edges without changing the silhouette</p>
        </header>
        <div class="field-grid">
          <label class="slider-field">Edge bevel
            <span class="slider-control">
              <input
                aria-label="Edge bevel"
                type="range"
                min="0"
                max="2"
                step="0.05"
                value={material.params.bevel}
                on:input={(event) => updateBevel(Number(event.currentTarget.value))}
              />
              <output>{material.params.bevel.toFixed(2)}</output>
            </span>
          </label>
        </div>
        {#if selectedObject === 'specular-sphere'}
          <p class="preview-unavailable">
            The sphere is already smooth; this setting affects the other objects using the material.
          </p>
        {:else if selectedObject === 'specular-blue-stripe-silver'}
          <p class="preview-unavailable">
            The imported mesh keeps its authored normals; analytic primitive beveling does not alter it.
          </p>
        {/if}
      </section>
      {#if material.kind === 'pbr'}
        <section>
          <header><h3>Surface</h3><p>Babylon physically based baseline</p></header>
          <div class="field-grid">
            <label>Base color
              <input
                aria-label="PBR base color"
                type="color"
                value={material.params.baseColor}
                on:input={(event) => updatePbr('baseColor', event.currentTarget.value)}
              />
            </label>
            <label>Metallic
              <input
                aria-label="PBR metallic"
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={material.params.metallic}
                on:input={(event) => updatePbr('metallic', Number(event.currentTarget.value))}
              />
            </label>
            <label>Roughness
              <input
                aria-label="PBR roughness"
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={material.params.roughness}
                on:input={(event) => updatePbr('roughness', Number(event.currentTarget.value))}
              />
            </label>
          </div>
        </section>
      {:else}
        <section>
          <header><h3>Surface</h3><p>Base paint and grazing reflection</p></header>
          <div class="field-grid">
            <label>Base color
              <input aria-label="Painterly base color" type="color" value={material.params.baseColor}
                on:input={(event) => updatePainterly('baseColor', event.currentTarget.value)} />
            </label>
            <label class="check-field">Fresnel
              <input aria-label="Fresnel enabled" type="checkbox" checked={material.params.fresnelEnabled}
                on:change={(event) => updatePainterly('fresnelEnabled', event.currentTarget.checked)} />
            </label>
            <label>Environment influence
              <input aria-label="Environment influence" type="number" min="0" max="1" step="0.01"
                value={material.params.flatReflectivity} on:input={(event) => numericPainterly('flatReflectivity', event)} />
            </label>
            <label class="slider-field">Reflection brightness
              <span class="slider-control">
                <input aria-label="Reflection brightness" type="range" min="0" max="4" step="0.05"
                  value={material.params.reflectionIntensity}
                  on:input={(event) => numericPainterly('reflectionIntensity', event)} />
                <output>{material.params.reflectionIntensity.toFixed(2)}</output>
              </span>
            </label>
            <label>F0
              <input aria-label="Fresnel F0" type="number" min="0" max="0.2" step="0.005"
                value={material.params.f0} on:input={(event) => numericPainterly('f0', event)} />
            </label>
            <label>Fresnel exponent
              <input aria-label="Fresnel exponent" type="number" min="1" max="8" step="0.1"
                value={material.params.fresnelExponent} on:input={(event) => numericPainterly('fresnelExponent', event)} />
            </label>
          </div>
          {#if selectedObject === 'specular-blue-stripe-silver'}
            <p class="surface-note">
              This imported mesh uses its embedded blue-stripe base-color texture instead of
              the shared solid Base color.
            </p>
          {/if}
        </section>

        <section>
          <header><h3>Border</h3><p>Exterior silhouette and inward color fade</p></header>
          <div class="field-grid">
            <label>Border color
              <input
                aria-label="Border color"
                type="color"
                value={material.params.borderColor}
                on:input={(event) => updatePainterly('borderColor', event.currentTarget.value)}
              />
            </label>
            <label class="slider-field">Border thickness (px)
              <span class="slider-control">
                <input
                  aria-label="Border thickness in pixels"
                  type="range"
                  min="0"
                  max="16"
                  step="0.25"
                  value={material.params.borderThicknessPixels}
                  on:input={(event) => numericPainterly('borderThicknessPixels', event)}
                />
                <output>{material.params.borderThicknessPixels.toFixed(2)} px</output>
              </span>
            </label>
            <label class="slider-field">Inward bleed (px)
              <span class="slider-control">
                <input
                  aria-label="Inward bleed in pixels"
                  type="range"
                  min="0"
                  max="24"
                  step="0.25"
                  value={material.params.borderBleedPixels}
                  on:input={(event) => numericPainterly('borderBleedPixels', event)}
                />
                <output>{material.params.borderBleedPixels.toFixed(2)} px</output>
              </span>
            </label>
          </div>
        </section>

        <section>
          <header><h3>Light</h3><p>Diffuse and specular response</p></header>
          <div class="field-grid">
            <label>Glossiness
              <input aria-label="Glossiness" type="number" min="0" max="1" step="0.01"
                value={material.params.glossiness} on:input={(event) => numericPainterly('glossiness', event)} />
            </label>
            <label class="slider-field">Specular strength
              <span class="slider-control">
                <input aria-label="Specular strength" type="range" min="0" max="4" step="0.05"
                  value={material.params.specularStrength}
                  on:input={(event) => numericPainterly('specularStrength', event)} />
                <output>{material.params.specularStrength.toFixed(2)}</output>
              </span>
            </label>
            <label>Diffuse strength
              <input aria-label="Diffuse strength" type="number" min="0" max="2" step="0.01"
                value={material.params.diffuseStrength} on:input={(event) => numericPainterly('diffuseStrength', event)} />
            </label>
            <label>Reflection roughness
              <input aria-label="Reflection roughness" type="number" min="0" max="1" step="0.01"
                value={material.params.reflectionRoughness} on:input={(event) => numericPainterly('reflectionRoughness', event)} />
            </label>
            <label>Specular roughness
              <input aria-label="Specular roughness" type="number" min="0" max="1" step="0.01"
                value={material.params.specularRoughness} on:input={(event) => numericPainterly('specularRoughness', event)} />
            </label>
          </div>
        </section>

        <section>
          <header>
            <h3>Exaggerated Specular</h3>
            <p>Edge-masked normal steering and selective highlight bloom</p>
          </header>
          <div class="field-grid">
            <label class="slider-field">Normal steering
              <span class="slider-control">
                <input
                  aria-label="Exaggerated specular amount"
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={material.params.exaggeratedSpecularAmount}
                  on:input={(event) => numericPainterly('exaggeratedSpecularAmount', event)}
                />
                <output>{material.params.exaggeratedSpecularAmount.toFixed(2)}</output>
              </span>
            </label>
            <label>Highlight tint
              <input
                aria-label="Exaggerated specular tint"
                type="color"
                value={material.params.exaggeratedSpecularTint}
                on:input={(event) =>
                  updatePainterly('exaggeratedSpecularTint', event.currentTarget.value)}
              />
            </label>
            <label class="slider-field">Regular bloom
              <span class="slider-control">
                <input
                  aria-label="Regular specular bloom"
                  type="range"
                  min="0"
                  max="2"
                  step="0.05"
                  value={material.params.regularSpecularBloom}
                  on:input={(event) => numericPainterly('regularSpecularBloom', event)}
                />
                <output>{material.params.regularSpecularBloom.toFixed(2)}</output>
              </span>
            </label>
            <label class="slider-field">Exaggerated bloom
              <span class="slider-control">
                <input
                  aria-label="Exaggerated specular bloom"
                  type="range"
                  min="0"
                  max="2"
                  step="0.05"
                  value={material.params.exaggeratedSpecularBloom}
                  on:input={(event) => numericPainterly('exaggeratedSpecularBloom', event)}
                />
                <output>{material.params.exaggeratedSpecularBloom.toFixed(2)}</output>
              </span>
            </label>
            <label class="slider-field">Bloom radius
              <span class="slider-control">
                <input
                  aria-label="Specular bloom radius"
                  type="range"
                  min="8"
                  max="128"
                  step="4"
                  value={material.params.specularBloomRadius}
                  on:input={(event) => numericPainterly('specularBloomRadius', event)}
                />
                <output>{material.params.specularBloomRadius.toFixed(0)} px</output>
              </span>
            </label>
          </div>
          {#if selectedObject === 'specular-sphere' || selectedObject === 'specular-blue-stripe-silver'}
            <p class="preview-unavailable">
              This object has no analytic edge mask, so only regular-specular bloom applies.
            </p>
          {/if}
        </section>

        <section>
          <header><h3>Bands</h3><p>Painted light breakup</p></header>
          <div class="field-grid">
            <label>Diffuse bands
              <input aria-label="Diffuse bands" type="number" min="2" max="8" step="1"
                value={material.params.diffuseBands} on:input={(event) => numericPainterly('diffuseBands', event)} />
            </label>
            <label>Diffuse softness
              <input aria-label="Diffuse band softness" type="number" min="0" max="1" step="0.01"
                value={material.params.diffuseBandSoftness} on:input={(event) => numericPainterly('diffuseBandSoftness', event)} />
            </label>
            <label>Specular bands
              <input aria-label="Specular bands" type="number" min="2" max="8" step="1"
                value={material.params.specularBands} on:input={(event) => numericPainterly('specularBands', event)} />
            </label>
            <label>Specular softness
              <input aria-label="Specular band softness" type="number" min="0" max="1" step="0.01"
                value={material.params.specularBandSoftness} on:input={(event) => numericPainterly('specularBandSoftness', event)} />
            </label>
            <label>Band wobble
              <input aria-label="Band wobble" type="number" min="0" max="0.5" step="0.005"
                value={material.params.bandWobble} on:input={(event) => numericPainterly('bandWobble', event)} />
            </label>
            <label>Wobble scale
              <input aria-label="Band wobble scale" type="number" min="1" max="20" step="0.5"
                value={material.params.bandWobbleScale} on:input={(event) => numericPainterly('bandWobbleScale', event)} />
            </label>
          </div>
        </section>

        <section>
          <header><h3>Color ramps</h3><p>Authored diffuse and highlight palettes</p></header>
          <div class="field-grid ramp-counts">
            <label>Diffuse stops
              <input aria-label="Diffuse ramp stops" type="number" min="2" max="6" step="1"
                value={material.params.diffuseRampStops} on:input={(event) => numericPainterly('diffuseRampStops', event)} />
            </label>
            <label>Specular stops
              <input aria-label="Specular ramp stops" type="number" min="2" max="6" step="1"
                value={material.params.specularRampStops} on:input={(event) => numericPainterly('specularRampStops', event)} />
            </label>
          </div>
          <div class="ramp-row">
            <strong>Diffuse</strong>
            {#each [0, 1, 2, 3, 4, 5] as index}
              <label>
                <span>{index + 1}</span>
                <input
                  aria-label={`Diffuse ramp color ${index + 1}`}
                  type="color"
                  value={material.params[`diffuseStop${index}` as keyof PainterlyParams] as string}
                  on:input={(event) =>
                    updatePainterly(
                      `diffuseStop${index}` as keyof PainterlyParams,
                      event.currentTarget.value as never,
                    )}
                />
              </label>
            {/each}
          </div>
          <div class="ramp-row">
            <strong>Specular</strong>
            {#each [0, 1, 2, 3, 4, 5] as index}
              <label>
                <span>{index + 1}</span>
                <input
                  aria-label={`Specular ramp color ${index + 1}`}
                  type="color"
                  value={material.params[`specularStop${index}` as keyof PainterlyParams] as string}
                  on:input={(event) =>
                    updatePainterly(
                      `specularStop${index}` as keyof PainterlyParams,
                      event.currentTarget.value as never,
                    )}
                />
              </label>
            {/each}
          </div>
        </section>

        <section>
          <header><h3>Stylize</h3><p>Reflection flattening and painterly filtering</p></header>
          <div class="field-grid">
            <label>Color bands
              <input aria-label="Reflection color bands" type="number" min="2" max="10" step="1"
                value={material.params.bandCount} on:input={(event) => numericPainterly('bandCount', event)} />
            </label>
            <label>Band softness
              <input aria-label="Reflection band softness" type="number" min="0" max="1" step="0.01"
                value={material.params.bandSoftness} on:input={(event) => numericPainterly('bandSoftness', event)} />
            </label>
            <label>Band strength
              <input aria-label="Reflection band strength" type="number" min="0" max="1" step="0.01"
                value={material.params.bandStrength} on:input={(event) => numericPainterly('bandStrength', event)} />
            </label>
            <label>Reflection filter
              <input aria-label="Reflection Kuwahara" type="number" min="0" max="1" step="0.01"
                value={material.params.kuwahara} on:input={(event) => numericPainterly('kuwahara', event)} />
            </label>
            <label>Lighting filter
              <input aria-label="Lighting Kuwahara" type="number" min="0" max="1" step="0.01"
                value={material.params.lightingKuwahara} on:input={(event) => numericPainterly('lightingKuwahara', event)} />
            </label>
            <label class="slider-field">Final composite filter
              <span class="slider-control">
                <input
                  aria-label="Final Kuwahara strength"
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={material.params.finalKuwaharaStrength}
                  on:input={(event) => numericPainterly('finalKuwaharaStrength', event)}
                />
                <output>{material.params.finalKuwaharaStrength.toFixed(2)}</output>
              </span>
            </label>
            <label class="slider-field">Final filter radius
              <span class="slider-control">
                <input
                  aria-label="Final Kuwahara radius in pixels"
                  type="range"
                  min="0.5"
                  max="8"
                  step="0.5"
                  value={material.params.finalKuwaharaRadiusPixels}
                  on:input={(event) => numericPainterly('finalKuwaharaRadiusPixels', event)}
                />
                <output>{material.params.finalKuwaharaRadiusPixels.toFixed(1)} px</output>
              </span>
            </label>
          </div>
        </section>
      {/if}
    </div>
  </div>
</section>

<style>
  .material-editor {
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    color: #e5eddd;
    border-left: 1px solid #30382c;
    background: #141813;
  }
  .material-editor-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 58px;
    padding: 10px 14px;
    border-bottom: 1px solid #30382c;
    background: #1c211a;
  }
  .material-editor-header span {
    color: #819078;
    font-size: 9px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .material-editor-header h2 {
    margin: 2px 0 0;
    font-size: 15px;
  }
  button, select, input {
    color: #dce7d3;
    border: 1px solid #46513f;
    border-radius: 4px;
    background: #20261e;
    font: inherit;
  }
  button { padding: 7px 10px; cursor: pointer; }
  button:hover { border-color: #799268; background: #293124; }
  .material-editor-body {
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr);
    height: calc(100% - 59px);
    min-height: 0;
  }
  .material-context {
    padding: 14px;
    border-right: 1px solid #30382c;
    background: #171c16;
  }
  .material-context label {
    display: grid;
    gap: 5px;
    margin-bottom: 12px;
    color: #92a089;
    font-size: 9px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }
  .material-context select { min-width: 0; padding: 7px; text-transform: none; }
  .linked-material {
    margin: 16px 0;
    padding: 10px;
    border: 1px solid #3b4933;
    border-radius: 5px;
    background: #20281c;
  }
  .linked-material span {
    color: #86a76f;
    font-size: 8px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .linked-material strong { display: block; margin-top: 3px; font-size: 11px; }
  .linked-material p { margin: 5px 0 0; color: #9eaa96; font-size: 9px; line-height: 1.4; }
  .json-actions { display: grid; gap: 6px; }
  .json-actions button { width: 100%; }
  .json-actions small { color: #778471; font-size: 8px; overflow-wrap: anywhere; }
  .reset-button { width: 100%; color: #c7b997; }
  .material-controls {
    padding: 14px 18px 40px;
    overflow: auto;
  }
  .material-controls section {
    max-width: 720px;
    padding: 0 0 16px;
  }
  .material-controls section + section {
    padding-top: 16px;
    border-top: 1px solid #30382c;
  }
  .material-controls section > header {
    display: flex;
    align-items: baseline;
    gap: 9px;
    margin-bottom: 10px;
  }
  .material-controls h3 { margin: 0; color: #c9dbba; font-size: 11px; }
  .material-controls header p { margin: 0; color: #778471; font-size: 9px; }
  .preview-modes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .preview-modes button {
    min-width: 0;
    border: 1px solid #394534;
    background: #20271e;
    color: #9eaa96;
    font-size: 9px;
  }
  .preview-modes button.active {
    border-color: #c5e38c;
    background: #334226;
    color: #e8f5cf;
  }
  .preview-unavailable { margin: 0; color: #778471; font-size: 9px; }
  .surface-note {
    margin: 9px 0 0;
    color: #91a488;
    font-size: 9px;
    line-height: 1.45;
  }
  .field-grid label.slider-field {
    grid-column: 1 / -1;
    grid-template-columns: minmax(0, 1fr);
    gap: 5px;
  }
  .slider-control {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(42px, max-content);
    align-items: center;
    gap: 10px;
  }
  .slider-control input { width: 100%; }
  .slider-control output { color: #c9dbba; font-variant-numeric: tabular-nums; text-align: right; }
  .field-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(110px, 1fr));
    gap: 9px;
  }
  .field-grid label {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 72px;
    gap: 7px;
    align-items: center;
    color: #a9b5a1;
    font-size: 10px;
  }
  .field-grid input { min-width: 0; width: 100%; padding: 5px; }
  .field-grid input[type='color'] { height: 29px; padding: 2px; }
  .field-grid .check-field input { width: auto; justify-self: end; }
  .ramp-row {
    display: grid;
    grid-template-columns: 70px repeat(6, minmax(34px, 1fr));
    gap: 7px;
    align-items: end;
    max-width: 560px;
  }
  .ramp-counts { margin-bottom: 10px; }
  .ramp-row + .ramp-row { margin-top: 10px; }
  .ramp-row strong { align-self: center; color: #a9b5a1; font-size: 10px; }
  .ramp-row label { display: grid; gap: 3px; color: #74806f; font-size: 8px; }
  .ramp-row input { width: 100%; height: 28px; padding: 2px; }
  @media (max-width: 820px) {
    .material-editor-body { grid-template-columns: 150px minmax(0, 1fr); }
    .field-grid { grid-template-columns: repeat(2, minmax(110px, 1fr)); }
  }
</style>
