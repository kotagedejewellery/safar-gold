<script lang="ts">
	import type { Snippet } from 'svelte';
	import StepHeading, { type StepStatus } from './StepHeading.svelte';
	// One step of a session tab in its own card, headed like the steps of the Pelanggan tab (owner, 2026-12-25).
	// folded: a step rarely needed at the desk; it shows as one line and opens on a click, its content kept either way.
	let { step, title, id, status, folded = false, open = $bindable(false), extra, children, ...rest }: { step?: number; title: string; id: string; status: StepStatus; folded?: boolean; open?: boolean; extra?: Snippet; children: Snippet; [key: string]: unknown } = $props();
</script>

{#if folded}
	<details class="step-card folded" bind:open {...rest}>
		<summary><StepHeading {step} {title} {id} {status} {extra} /></summary>
		<div class="body">{@render children()}</div>
	</details>
{:else}
	<section class="step-card" aria-labelledby={id} {...rest}>
		<StepHeading {step} {title} {id} {status} {extra} />
		{@render children()}
	</section>
{/if}

<style>
	.step-card { margin-top: 24px; padding: 26px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; scroll-margin-top: 220px; }
	.folded { padding: 0; }
	summary { display: flex; align-items: center; gap: 12px; padding: 16px 26px; border-radius: 16px; cursor: pointer; list-style: none; }
	summary::-webkit-details-marker { display: none; }
	summary > :global(.step-heading) { flex: 1; margin: 0; }
	summary::after { content: ''; flex: none; width: 10px; height: 10px; margin-right: 4px; border: solid #526070; border-width: 0 2px 2px 0; transform: translateY(-3px) rotate(45deg); transition: transform .18s ease-out; }
	.folded[open] > summary::after { transform: translateY(2px) rotate(-135deg); }
	summary:hover { background: #f7f1e4; }
	summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.body { padding: 0 26px 26px; }
	@media (max-width: 600px) { .step-card { padding: 18px; } .folded { padding: 0; } summary { padding: 14px 18px; } .body { padding: 0 18px 18px; } }
	@media (prefers-reduced-motion: reduce) { summary::after { transition: none; } }
</style>
