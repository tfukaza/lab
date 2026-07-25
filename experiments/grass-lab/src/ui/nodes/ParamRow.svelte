<script lang="ts">
import type { ParamDescriptor } from '../graph/param-schema.js';

let {
  descriptor,
  value,
  driven = false,
  onChange,
}: {
  descriptor: ParamDescriptor;
  value: number | string | boolean;
  driven?: boolean;
  onChange: (value: number | string | boolean) => void;
} = $props();

function clampNumber(raw: number): number {
  const clamped = Math.max(descriptor.min, Math.min(descriptor.max, Number.isFinite(raw) ? raw : descriptor.min));
  return descriptor.step >= 1 ? Math.round(clamped) : clamped;
}

function changeNumber(event: Event): void {
  onChange(clampNumber(Number((event.currentTarget as HTMLInputElement).value)));
}
</script>

<label class="param-row" class:driven>
  <span class="param-label">{descriptor.label}{#if driven}<em class="driven-badge">driven</em>{/if}</span>
  {#if descriptor.widget === 'number'}
    <input
      aria-label={`${descriptor.label} slider`}
      type="range"
      min={descriptor.min}
      max={descriptor.max}
      step={descriptor.step}
      value={value as number}
      disabled={driven}
      oninput={changeNumber}
    />
    <input
      aria-label={descriptor.label}
      type="number"
      min={descriptor.min}
      max={descriptor.max}
      step={descriptor.step}
      value={value as number}
      disabled={driven}
      onchange={changeNumber}
    />
  {:else if descriptor.widget === 'color'}
    <input
      aria-label={descriptor.label}
      type="color"
      value={value as string}
      disabled={driven}
      oninput={(event) => onChange(event.currentTarget.value)}
    />
  {:else if descriptor.widget === 'select'}
    <select
      aria-label={descriptor.label}
      value={value as string}
      disabled={driven}
      onchange={(event) => onChange(event.currentTarget.value)}
    >
      {#each descriptor.options ?? [] as option (option)}<option value={option}>{option}</option>{/each}
    </select>
  {:else if descriptor.widget === 'text'}
    <input
      aria-label={descriptor.label}
      type="text"
      value={value as string}
      disabled={driven}
      onchange={(event) => onChange(event.currentTarget.value)}
    />
  {:else}
    <input
      aria-label={descriptor.label}
      type="checkbox"
      checked={value === true}
      disabled={driven}
      onchange={(event) => onChange(event.currentTarget.checked)}
    />
  {/if}
</label>

<style>
  .param-row {
    display: grid;
    grid-template-columns: 82px minmax(48px, 1fr) 52px;
    gap: 6px;
    align-items: center;
    min-height: 22px;
    color: #aebaa2;
    font-size: 10px;
  }
  .param-row:has(input[type='color']),
  .param-row:has(input[type='text']),
  .param-row:has(select),
  .param-row:has(input[type='checkbox']) {
    grid-template-columns: 82px 1fr;
  }
  .param-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .driven-badge {
    margin-left: 4px;
    color: #8f7fd8;
    font-size: 9px;
    font-style: normal;
    text-transform: uppercase;
  }
  .driven {
    opacity: 0.55;
  }
  input[type='range'] {
    width: 100%;
    accent-color: #9eb976;
  }
  input[type='number'] {
    width: 100%;
    padding: 2px 3px;
    font-size: 10px;
  }
  input[type='text'] {
    width: 100%;
    min-width: 0;
    padding: 2px 3px;
    font-size: 10px;
  }
  input[type='color'] {
    width: 100%;
    height: 20px;
    padding: 1px;
  }
  select {
    width: 100%;
    padding: 2px;
    font-size: 10px;
  }
</style>
