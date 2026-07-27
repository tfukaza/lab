<script lang="ts">
import {
  MEADOW_SOUND_CATALOG,
  MEADOW_SOUND_CATEGORY_IDS,
  MEADOW_SOUND_CATEGORY_LABELS,
  type MeadowSoundCategoryId,
  type MeadowSoundConfigV2,
  type MeadowSoundId,
  type MeadowSoundStatus,
} from '../generator/meadow-soundscape.js';
import { applyNodePreset, graph, setFieldSize, setGlobalParam } from './graph/store.js';
import { NODE_PRESETS } from './graph/presets.js';
import {
  applyEnvironmentPreset,
  environment,
  setEnvironmentParam,
} from './environment/store.js';
import { ENVIRONMENT_PRESETS } from './environment/presets.js';
import type { ParamDescriptor } from './graph/param-schema.js';
import ParamRow from './nodes/ParamRow.svelte';
import { GRASS_VIDEO_CREDITS, MEADOW_AUDIO_CREDITS } from './credits.js';
import { MEADOW_SKYBOX_CATALOG, MEADOW_SKYBOX_IDS } from '../generator/skybox.js';

type TabId = 'scene' | 'lighting' | 'post' | 'wind' | 'sound' | 'credits';
type GlobalSection = 'wind' | 'interaction' | 'lighting' | 'postProcessing';

let {
  soundConfig,
  soundStatus,
  copyNodesLabel,
  copyEnvironmentLabel,
  soakRunning,
  onSound,
  onReset,
  onCopyNodes,
  onCopyEnvironment,
  onPreviewSound,
}: {
  soundConfig: MeadowSoundConfigV2;
  soundStatus: MeadowSoundStatus;
  copyNodesLabel: string;
  copyEnvironmentLabel: string;
  soakRunning: boolean;
  onSound: (config: MeadowSoundConfigV2) => void;
  onReset: () => void;
  onCopyNodes: () => void;
  onCopyEnvironment: () => void;
  onPreviewSound: (sound: MeadowSoundId) => void;
} = $props();

let collapsed = $state(false);
let activeTab: TabId = $state('scene');
let loadingPreset = $state('');
let soundCategoryOpen = $state<Record<MeadowSoundCategoryId, boolean>>({
  atmosphere: true,
  wildlife: false,
  insects: false,
  miscellaneous: false,
});

const tabs: readonly { id: TabId; label: string }[] = [
  { id: 'scene', label: 'Scene' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'post', label: 'Post' },
  { id: 'wind', label: 'Wind' },
  { id: 'sound', label: 'Sound' },
  { id: 'credits', label: 'Credits' },
];

const number = (
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  rebuild = false,
): ParamDescriptor => ({ key, label, widget: 'number', min, max, step, rebuild, section: '' });
const color = (key: string, label: string): ParamDescriptor => ({
  key,
  label,
  widget: 'color',
  min: 0,
  max: 0,
  step: 0,
  rebuild: false,
  section: '',
});

const interactionControls = [
  number('sphereRadius', 'Sphere radius', 0.25, 20, 0.05),
  number('pushStrength', 'Push strength', 0, 2, 0.01),
  number('squashStrength', 'Squash strength', 0, 2, 0.01),
  number('maxTiltDegrees', 'Maximum tilt', 0, 90, 1),
  number('groundClearance', 'Ground clearance', 0, 1, 0.01),
] as const;

const lightingControls = [
  number('ambient', 'Ambient', 0, 2, 0.01),
  color('ambientColor', 'Ambient color'),
  number('skylight', 'Skylight', 0, 2, 0.01),
  number('sun', 'Sun intensity', 0, 8, 0.01),
  color('sunColor', 'Sun color'),
  number('sunAzimuth', 'Sun azimuth', 0, 360, 1),
  number('sunElevation', 'Sun elevation', 5, 85, 1),
] as const;

const colorGradeControls = [
  number('brightness', 'Brightness', 0.2, 3, 0.01),
  number('contrast', 'Contrast', 0.2, 3, 0.01),
  number('hueDegrees', 'Hue', -180, 180, 1),
  number('saturation', 'Saturation', 0, 2, 0.01),
  number('warmth', 'Warmth', -1, 1, 0.01),
] as const;

const windControls = [
  number('noisePatchSize', 'Noise patch size', 4, 128, 1),
  number('tiltDegrees', 'Maximum tilt', 0, 45, 1),
  number('speed', 'Travel speed', 0, 30, 0.1),
  number('azimuth', 'Azimuth', 0, 360, 1),
  number('directionBias', 'Direction bias', 0, 1, 0.01),
  number('bendExponent', 'Bend exponent', 0.25, 5, 0.05),
] as const;

function updateGlobal(section: GlobalSection, descriptor: ParamDescriptor, value: number | string | boolean): void {
  setEnvironmentParam(section, descriptor.key, value);
}

function updateSoundEnabled(enabled: boolean): void {
  onSound({ ...soundConfig, enabled });
}

function updateMasterVolume(volume: number): void {
  onSound({ ...soundConfig, masterVolume: volume });
}

function updateCategoryVolume(category: MeadowSoundCategoryId, volume: number): void {
  const next = structuredClone(soundConfig);
  next.categories[category].volume = volume;
  onSound(next);
}

function updateSoundLevel(soundId: MeadowSoundId, key: 'volume' | 'averageIntervalMinutes', value: number): void {
  const sound = MEADOW_SOUND_CATALOG.find((candidate) => candidate.id === soundId)!;
  const next = structuredClone(soundConfig);
  next.categories[sound.category].sounds[soundId]![key] = value;
  onSound(next);
}

async function chooseNodePreset(id: string): Promise<void> {
  if (loadingPreset) return;
  loadingPreset = `node:${id}`;
  try {
    await applyNodePreset(id);
  } finally {
    loadingPreset = '';
  }
}

async function chooseEnvironmentPreset(id: string): Promise<void> {
  if (loadingPreset) return;
  loadingPreset = `environment:${id}`;
  try {
    await applyEnvironmentPreset(id);
  } finally {
    loadingPreset = '';
  }
}
</script>

<div class="global-settings" class:collapsed role="presentation" onpointerdown={(event) => event.stopPropagation()}>
  <button
    class="sidebar-toggle"
    aria-label={collapsed ? 'Open configuration' : 'Close configuration'}
    aria-expanded={!collapsed}
    title="Configuration"
    onclick={() => (collapsed = !collapsed)}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 6h7M15 6h5M4 12h3M11 12h9M4 18h10M18 18h2" />
      <circle cx="13" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="16" cy="18" r="2" />
    </svg>
  </button>

  {#if !collapsed}
    <aside class="global-sidebar" aria-label="Configuration sidebar">
      <header>
        <div><strong>Configuration</strong><small>Nodes and environment</small></div>
        <button aria-label="Collapse configuration" onclick={() => (collapsed = true)}>×</button>
      </header>

      <div class="sidebar-tabs" role="tablist" aria-label="Configuration groups">
        {#each tabs as tab (tab.id)}
          <button
            role="tab"
            aria-selected={activeTab === tab.id}
            class:active={activeTab === tab.id}
            onclick={() => (activeTab = tab.id)}
          >{tab.label}</button>
        {/each}
      </div>

      <div class="sidebar-content">
        {#if activeTab === 'scene'}
          <section aria-labelledby="scene-heading">
            <h3 id="scene-heading">Field</h3>
            <label class="simple-row">
              <span>Field size</span>
              <input
                aria-label="Field size"
                type="number"
                min="10"
                max="256"
                step="1"
                value={$graph.globals.fieldSize}
                onchange={(event) => setFieldSize(Number(event.currentTarget.value))}
              />
            </label>
            <label class="simple-row">
              <span>Global seed</span>
              <input
                aria-label="Global seed"
                type="number"
                min="0"
                max="999999999"
                step="1"
                value={$graph.globals.seed}
                onchange={(event) => setGlobalParam('root', 'seed', Math.round(Number(event.currentTarget.value)), 'rebuild')}
              />
            </label>
          </section>

          <section aria-labelledby="interaction-heading">
            <h3 id="interaction-heading">Interaction</h3>
            {#each interactionControls as descriptor (descriptor.key)}
              <ParamRow
                {descriptor}
                value={$environment.interaction[descriptor.key as keyof typeof $environment.interaction]}
                onChange={(value) => updateGlobal('interaction', descriptor, value)}
              />
            {/each}
          </section>

          <section aria-labelledby="node-presets-heading">
            <h3 id="node-presets-heading">Node Presets</h3>
            <div class="preset-list">
              {#each NODE_PRESETS as preset (preset.id)}
                <button disabled={loadingPreset !== ''} onclick={() => void chooseNodePreset(preset.id)}>{preset.name}</button>
              {/each}
            </div>
          </section>

          <section aria-labelledby="environment-presets-heading">
            <h3 id="environment-presets-heading">Environment Presets</h3>
            <div class="preset-list">
              {#each ENVIRONMENT_PRESETS as preset (preset.id)}
                <button disabled={loadingPreset !== ''} onclick={() => void chooseEnvironmentPreset(preset.id)}>{preset.name}</button>
              {/each}
            </div>
          </section>

          <section aria-labelledby="actions-heading">
            <h3 id="actions-heading">Actions</h3>
            <div class="action-list">
              <button disabled={soakRunning} onclick={onReset}>Reset all</button>
              <button onclick={onCopyNodes}>{copyNodesLabel}</button>
              <button onclick={onCopyEnvironment}>{copyEnvironmentLabel}</button>
            </div>
          </section>
        {:else if activeTab === 'lighting'}
          <section aria-labelledby="lighting-heading">
            <h3 id="lighting-heading">Lighting</h3>
            <label class="simple-row">
              <span>Skybox</span>
              <select
                aria-label="Skybox"
                value={$environment.lighting.skybox}
                onchange={(event) =>
                  setEnvironmentParam('lighting', 'skybox', event.currentTarget.value)}
              >
                {#each MEADOW_SKYBOX_IDS as id (id)}
                  <option value={id}>{MEADOW_SKYBOX_CATALOG[id].label}</option>
                {/each}
              </select>
            </label>
            {#each lightingControls as descriptor (descriptor.key)}
              <ParamRow
                {descriptor}
                value={$environment.lighting[descriptor.key as keyof typeof $environment.lighting]}
                onChange={(value) => updateGlobal('lighting', descriptor, value)}
              />
            {/each}
          </section>
        {:else if activeTab === 'post'}
          <section aria-labelledby="color-grade-heading">
            <h3 id="color-grade-heading">Color grade</h3>
            {#each colorGradeControls as descriptor (descriptor.key)}
              <ParamRow
                {descriptor}
                value={$environment.postProcessing[descriptor.key as keyof typeof $environment.postProcessing]}
                onChange={(value) => updateGlobal('postProcessing', descriptor, value)}
              />
            {/each}
          </section>
          <section aria-labelledby="depth-of-field-heading">
            <h3 id="depth-of-field-heading">Depth of field</h3>
            <p class="section-hint">Focus follows the camera target. Lower f-stop means stronger blur.</p>
            <label class="toggle-row">
              <span>Enabled</span>
              <input
                aria-label="Depth of field enabled"
                type="checkbox"
                checked={$environment.postProcessing.depthOfFieldEnabled}
                onchange={(event) =>
                  setEnvironmentParam(
                    'postProcessing',
                    'depthOfFieldEnabled',
                    event.currentTarget.checked,
                  )}
              />
            </label>
            <ParamRow
              descriptor={number('focusOffset', 'Focus offset', -100, 100, 1)}
              value={$environment.postProcessing.focusOffset}
              onChange={(value) => updateGlobal('postProcessing', number('focusOffset', 'Focus offset', -100, 100, 1), value)}
            />
            <ParamRow
              descriptor={number('fStop', 'Aperture (f-stop)', 1.2, 16, 0.1)}
              value={$environment.postProcessing.fStop}
              onChange={(value) => updateGlobal('postProcessing', number('fStop', 'Aperture (f-stop)', 1.2, 16, 0.1), value)}
            />
            <label class="simple-row">
              <span>Blur quality</span>
              <select
                aria-label="Blur quality"
                value={$environment.postProcessing.blurQuality}
                onchange={(event) =>
                  setEnvironmentParam(
                    'postProcessing',
                    'blurQuality',
                    event.currentTarget.value,
                  )}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </section>
          <section aria-labelledby="bloom-heading">
            <h3 id="bloom-heading">Bloom</h3>
            <label class="toggle-row">
              <span>Enabled</span>
              <input
                aria-label="Bloom enabled"
                type="checkbox"
                checked={$environment.postProcessing.bloomEnabled}
                onchange={(event) =>
                  setEnvironmentParam(
                    'postProcessing',
                    'bloomEnabled',
                    event.currentTarget.checked,
                  )}
              />
            </label>
            <ParamRow
              descriptor={number('bloomWeight', 'Intensity', 0, 1, 0.01)}
              value={$environment.postProcessing.bloomWeight}
              onChange={(value) => updateGlobal('postProcessing', number('bloomWeight', 'Intensity', 0, 1, 0.01), value)}
            />
            <ParamRow
              descriptor={number('bloomThreshold', 'Threshold', 0, 2, 0.05)}
              value={$environment.postProcessing.bloomThreshold}
              onChange={(value) => updateGlobal('postProcessing', number('bloomThreshold', 'Threshold', 0, 2, 0.05), value)}
            />
          </section>
        {:else if activeTab === 'wind'}
          <section aria-labelledby="wind-heading">
            <h3 id="wind-heading">Wind</h3>
            {#each windControls as descriptor (descriptor.key)}
              <ParamRow
                {descriptor}
                value={$environment.wind[descriptor.key as keyof typeof $environment.wind]}
                onChange={(value) => updateGlobal('wind', descriptor, value)}
              />
            {/each}
          </section>
        {:else if activeTab === 'sound'}
          <section aria-labelledby="sound-heading">
            <div class="sound-heading">
              <h3 id="sound-heading">Sound</h3>
              <small>{soundStatus}</small>
            </div>
            <label class="toggle-row">
              <span>Enabled</span>
              <input
                aria-label="Sound enabled"
                type="checkbox"
                checked={soundConfig.enabled}
                onchange={(event) => updateSoundEnabled(event.currentTarget.checked)}
              />
            </label>
            <ParamRow
              descriptor={number('masterVolume', 'Master', 0, 1, 0.01)}
              value={soundConfig.masterVolume}
              onChange={(value) => updateMasterVolume(value as number)}
            />
            <div class="sound-categories">
              {#each MEADOW_SOUND_CATEGORY_IDS as category (category)}
                <div class="sound-category">
                  <button
                    class="sound-category-toggle"
                    aria-expanded={soundCategoryOpen[category]}
                    onclick={() => (soundCategoryOpen[category] = !soundCategoryOpen[category])}
                  >
                    <strong>{MEADOW_SOUND_CATEGORY_LABELS[category]}</strong>
                    <span>{Math.round(soundConfig.categories[category].volume * 100)}% {soundCategoryOpen[category] ? '▴' : '▾'}</span>
                  </button>
                  {#if soundCategoryOpen[category]}
                    <div class="sound-category-body">
                      <ParamRow
                        descriptor={number(`${category}Volume`, 'Category', 0, 1, 0.01)}
                        value={soundConfig.categories[category].volume}
                        onChange={(value) => updateCategoryVolume(category, value as number)}
                      />
                      {#each MEADOW_SOUND_CATALOG.filter((sound) => sound.category === category) as sound (sound.id)}
                        {@const setting = soundConfig.categories[category].sounds[sound.id]!}
                        <div class="sound-row">
                          <div class="sound-row-heading">
                            <span><strong>{sound.label}</strong><small>effective {Math.round(soundConfig.categories[category].volume * setting.volume * 100)}%</small></span>
                            <button
                              aria-label={`Play ${sound.label}`}
                              disabled={!soundConfig.enabled || setting.volume <= 0 || soundConfig.categories[category].volume <= 0}
                              onclick={() => onPreviewSound(sound.id)}
                            ><span aria-hidden="true">▶</span> Play</button>
                          </div>
                          <ParamRow
                            descriptor={number(`${sound.id}Volume`, 'Volume', 0, 1, 0.01)}
                            value={setting.volume}
                            onChange={(value) => updateSoundLevel(sound.id, 'volume', value as number)}
                          />
                          {#if sound.mode === 'one-shot'}
                            <ParamRow
                              descriptor={number(`${sound.id}Frequency`, 'Avg interval (min)', 0, 30, 0.25)}
                              value={setting.averageIntervalMinutes ?? 0}
                              onChange={(value) => updateSoundLevel(sound.id, 'averageIntervalMinutes', value as number)}
                            />
                          {/if}
                          {#if sound.credit}
                            <p class="sound-credit">
                              {sound.credit.label} by
                              <a href={sound.credit.authorUrl} target="_blank" rel="noreferrer">{sound.credit.authorLabel}</a>
                              from
                              <a href={sound.credit.sourceUrl} target="_blank" rel="noreferrer">{sound.credit.sourceLabel}</a>.
                            </p>
                          {/if}
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </section>
        {:else}
          <section aria-labelledby="visual-credits-heading">
            <h3 id="visual-credits-heading">Visual technique reference</h3>
            <div class="credits-list">
              {#each GRASS_VIDEO_CREDITS as credit (credit.videoUrl)}
                <div class="credit-entry">
                  <a href={credit.videoUrl} target="_blank" rel="noreferrer">
                    {credit.title}
                  </a>
                  <span>
                    by
                    <a href={credit.authorUrl} target="_blank" rel="noreferrer">
                      {credit.author}
                    </a>
                  </span>
                </div>
              {/each}
            </div>
          </section>
          <section aria-labelledby="audio-credits-heading">
            <h3 id="audio-credits-heading">Audio assets</h3>
            <div class="credits-list">
              {#each MEADOW_AUDIO_CREDITS as credit (credit.sourceUrl)}
                <div class="credit-entry">
                  <span>{credit.label}</span>
                  <span>
                    by
                    <a href={credit.authorUrl} target="_blank" rel="noreferrer">
                      {credit.authorLabel}
                    </a>
                    from
                    <a href={credit.sourceUrl} target="_blank" rel="noreferrer">
                      {credit.sourceLabel}
                    </a>
                  </span>
                </div>
              {/each}
            </div>
          </section>
        {/if}
      </div>
    </aside>
  {/if}
</div>

<style>
  .global-settings {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 1200;
    pointer-events: none;
  }
  .sidebar-toggle,
  .global-sidebar {
    pointer-events: auto;
  }
  .sidebar-toggle {
    position: absolute;
    top: 0;
    right: 0;
    display: grid;
    width: 34px;
    height: 34px;
    padding: 7px;
    place-items: center;
    border-color: #53624b;
    background: rgb(28 34 26 / 96%);
  }
  .sidebar-toggle svg {
    width: 18px;
    height: 18px;
    fill: #10130f;
    stroke: #cfe2bb;
    stroke-linecap: round;
    stroke-width: 1.7;
  }
  .global-settings:not(.collapsed) .sidebar-toggle {
    display: none;
  }
  .global-sidebar {
    display: flex;
    flex-direction: column;
    width: min(320px, calc(100vw - 40px));
    max-height: calc(100vh - 166px);
    overflow: hidden;
    border: 1px solid #45523f;
    border-radius: 9px;
    background: rgb(20 24 19 / 96%);
    box-shadow: 0 10px 30px rgb(0 0 0 / 45%);
    color: #dce3d2;
    backdrop-filter: blur(9px);
  }
  .global-sidebar > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 9px 10px;
    border-bottom: 1px solid #30392c;
    background: #1d231b;
  }
  .global-sidebar header div {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .global-sidebar header strong {
    font-size: 11px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .global-sidebar header small {
    color: #8f9c87;
    font-size: 9px;
  }
  .global-sidebar header button {
    padding: 1px 7px;
    color: #aebaa2;
    font-size: 18px;
    line-height: 1.2;
  }
  .sidebar-tabs {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 2px;
    padding: 6px;
    border-bottom: 1px solid #30392c;
  }
  .sidebar-tabs button {
    padding: 5px 2px;
    color: #98a48f;
    border-color: transparent;
    font-size: 9px;
  }
  .sidebar-tabs button.active {
    color: #e2efd4;
    border-color: #617454;
    background: #2b3527;
  }
  .sidebar-content {
    padding: 8px 10px 12px;
    overflow: auto;
  }
  @media (max-width: 800px) {
    .global-settings {
      top: 8px;
      right: 8px;
    }
    .sidebar-toggle {
      width: 44px;
      height: 44px;
      padding: 11px;
    }
    .global-sidebar {
      width: calc(100vw - 16px);
      max-height: calc(50dvh - 16px);
    }
    .sidebar-tabs {
      grid-template-columns: repeat(6, minmax(54px, 1fr));
      overflow-x: auto;
    }
  }
  section + section {
    margin-top: 13px;
    padding-top: 10px;
    border-top: 1px solid #30392c;
  }
  h3 {
    margin: 0 0 7px;
    color: #bed0ad;
    font-size: 9px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .section-hint {
    margin: -2px 0 6px;
    color: #8f9c87;
    font-size: 9px;
    line-height: 1.35;
  }
  .simple-row,
  .toggle-row {
    display: grid;
    grid-template-columns: minmax(90px, 1fr) 76px;
    gap: 8px;
    align-items: center;
    min-height: 26px;
    color: #aebaa2;
    font-size: 10px;
  }
  .simple-row input[type='number'] {
    width: 100%;
    padding: 3px 4px;
    font-size: 10px;
  }
  .toggle-row input {
    justify-self: end;
  }
  .preset-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px;
  }
  .action-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px;
  }
  .action-list button {
    padding: 5px 7px;
    font-size: 10px;
  }
  .credits-list {
    display: grid;
    gap: 8px;
  }
  .credit-entry {
    display: grid;
    gap: 3px;
    color: #aebaa2;
    font-size: 10px;
    line-height: 1.45;
  }
  .credit-entry > a {
    color: #d9eac9;
  }
  .credit-entry a {
    text-underline-offset: 0.16em;
  }
  .sound-categories {
    display: grid;
    gap: 6px;
    margin-top: 10px;
  }
  .sound-category {
    overflow: hidden;
    border: 1px solid #30392c;
    border-radius: 5px;
    background: #181d17;
  }
  .sound-category-toggle {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    padding: 7px 8px;
    color: #cfe2bb;
    font-size: 10px;
  }
  .sound-category-toggle span {
    color: #8f9c87;
    font-size: 8px;
  }
  .sound-category-body {
    display: grid;
    gap: 6px;
    padding: 7px;
    border-top: 1px solid #30392c;
  }
  .sound-row {
    padding: 6px;
    border-radius: 4px;
    background: #111510;
  }
  .sound-row-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .sound-row-heading > span {
    display: flex;
    min-width: 0;
    flex-direction: column;
  }
  .sound-row-heading strong {
    font-size: 10px;
  }
  .sound-row-heading small {
    color: #8f9c87;
    font-size: 8px;
  }
  .sound-row-heading button {
    flex: none;
    padding: 4px 7px;
    font-size: 9px;
  }
  .preset-list button {
    padding: 5px 7px;
    font-size: 10px;
    text-align: left;
  }
  .sound-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .sound-heading small {
    color: #91ad7d;
    font-size: 9px;
    text-transform: uppercase;
  }
  .sound-credit {
    margin: 10px 0 0;
    padding-top: 9px;
    border-top: 1px solid #30392c;
    color: #8f9c87;
    font-size: 9px;
    line-height: 1.45;
  }
  .sound-credit a {
    color: #b9d59f;
  }
</style>
