<script lang="ts">
  let {
    text,
    label = text,
  }: {
    text: string;
    label?: string;
  } = $props();
</script>

<span class="wordmark" aria-label={label}>{text}</span>

<style>
  .wordmark {
    display: block;
    color: inherit;
    font-family: "Bitcount Single Variable", ui-monospace, monospace;
    font-weight: 350;
    line-height: 0.82;
    letter-spacing: -0.035em;
    white-space: nowrap;
  }
</style>
