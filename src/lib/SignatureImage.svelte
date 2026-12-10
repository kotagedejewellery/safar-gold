<script lang="ts">
	import { parseSignature, signatureHeight, signaturePath, signatureWidth } from './signature';
	// Shows a stored signature (strokes as JSON) for staff; nothing when it cannot be read.
	let { value, label }: { value: string | null; label: string } = $props();
	const strokes = $derived(value ? parseSignature(value) : null);
</script>

{#if strokes}
	<svg viewBox="0 0 {signatureWidth} {signatureHeight}" role="img" aria-label={label}><path d={signaturePath(strokes)} /></svg>
{/if}

<style>
	svg { display: block; width: min(100%, 320px); aspect-ratio: 5 / 2; border: 1px solid #e9e1d2; border-radius: 8px; background: #fff; }
	path { fill: none; stroke: #152534; stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; }
</style>
