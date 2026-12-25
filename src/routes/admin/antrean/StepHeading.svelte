<script lang="ts" module>
	/** A section's state in a session tab: done, still needed, or optional. */
	export type StepStatus = { label: string; tone: 'ok' | 'warn' | 'muted' };
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	// Every session tab follows the desk's service order, so each section leads with its place in that order, its
	// name and its state; the number is only visual because the sections already read in that order.
	let { step, title, id, status, extra }: { step?: number; title: string; id?: string; status: StepStatus; extra?: Snippet } = $props();
</script>

<div class="step-heading">
	{#if step}<span class="step-no" aria-hidden="true">{step}</span>{/if}
	<h2 {id}>{title}</h2>
	<span class="chip {status.tone}">{status.label}</span>
	{@render extra?.()}
</div>

<style>
	.step-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 6px; }
	.step-no { display: inline-grid; place-items: center; flex: none; width: 30px; height: 30px; border-radius: 50%; background: #182332; color: #fff; font-size: .9rem; font-weight: 700; font-variant-numeric: tabular-nums; }
	h2 { margin: 0; color: #182332; font: 700 1.4rem/1.25 'Safar Playfair', Georgia, serif; }
	.chip { padding: 3px 10px; border-radius: 99px; font-size: .78rem; font-weight: 700; line-height: 1.4; }
	.chip.ok { background: #e3f0e6; color: #22543a; }
	.chip.warn { background: #f8e2c2; color: #7a4b06; }
	.chip.muted { background: #efece4; color: #4a5563; }
</style>
