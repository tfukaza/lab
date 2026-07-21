<script lang="ts">
export let referenceMode = false;
export let photoOpMode = false;
export let captureLabel = 'Capture PNG';
export let copyLabel = 'Copy JSON';
export let soakRunning = false;
export let splitOrientation: 'vertical' | 'horizontal' = 'vertical';
export let onReference: () => void;
export let onTogglePhotoOp: () => void;
export let onCapture: () => void;
export let onReset: () => void;
export let onCopyJson: () => void;
export let onToggleSplit: () => void;
</script>

<header class="lab-header">
  <div>
    <p class="eyebrow">Independent rendering experiment</p>
    <h1>Terrain Laboratory</h1>
  </div>
  <div class="header-actions">
    <button class:active={referenceMode} on:click={onReference}>Baked production reference</button>
    <button class:active={photoOpMode} aria-pressed={photoOpMode} disabled={soakRunning} on:click={onTogglePhotoOp}>Photo Op</button>
    <button class="primary" disabled={soakRunning} on:click={onCapture}>{captureLabel}</button>
    <button disabled={soakRunning} on:click={onReset}>Reset all</button>
    <button on:click={onCopyJson}>{copyLabel}</button>
    <button aria-label="Toggle split orientation" on:click={onToggleSplit}>{splitOrientation === 'vertical' ? 'Split: side by side' : 'Split: stacked'}</button>
  </div>
</header>
