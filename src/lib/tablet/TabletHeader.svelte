<script lang="ts">
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';
	// One quiet line: brand and desk, the steps as pills, and on the right who is served and when.
	let { desk = null, cs = null, steps = [], current = -1, customer = null, ticket = null, time = null, reconnecting = false, onStaff }: {
		desk?: string | null; cs?: string | null; steps?: string[]; current?: number; customer?: string | null; ticket?: string | null; time?: string | null;
		reconnecting?: boolean; onStaff?: () => void;
	} = $props();
</script>

<header class="tablet-header">
	<div class="brand">
		<img src={logo} alt="" />
		<div><strong>Safar Gold</strong>{#if desk || cs}<span>{[desk, cs && `Dilayani ${cs}`].filter(Boolean).join(' · ')}</span>{/if}</div>
	</div>
	{#if steps.length}
		<nav aria-label="Tahap pelayanan">
			<ol>
				{#each steps as step, index (step)}
					<li class:done={index < current} class:current={index === current} aria-current={index === current ? 'step' : undefined}>
						<span class="mark" aria-hidden="true">{#if index < current}<QueueIcon name="check" />{:else}{index + 1}{/if}</span>
						<span class="name">{step}</span>{#if index < current}<span class="visually-hidden">{' '}(selesai)</span>{/if}
					</li>
				{/each}
			</ol>
		</nav>
	{/if}
	<div class="who">
		{#if customer}<strong>{customer}</strong>{/if}
		{#if ticket || time}<span>{[ticket, time].filter(Boolean).join(' · ')}</span>{/if}
		{#if reconnecting}<span class="reconnecting" role="status">Menyambung ulang…</span>{/if}
	</div>
	{#if onStaff}<button type="button" class="staff" onclick={onStaff} aria-label="Petugas" title="Petugas"><QueueIcon name="user" /></button>{/if}
</header>

<style>
	.tablet-header { position: sticky; top: 0; z-index: 5; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 12px 24px; min-height: 72px; padding: 10px clamp(16px, 2.5vw, 32px); border-bottom: 1px solid var(--t-line); background: rgb(250 248 243 / .94); backdrop-filter: blur(8px); }
	.brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
	.brand img { width: 36px; height: 36px; object-fit: contain; }
	.brand div { display: grid; line-height: 1.2; }
	.brand strong { color: var(--t-ink); font: 700 1.2rem/1.1 var(--t-serif); white-space: nowrap; }
	.brand span { color: var(--t-muted); font-size: .85rem; white-space: nowrap; }
	nav { min-width: 0; justify-self: center; }
	ol { display: flex; align-items: center; gap: 4px; margin: 0; padding: 0; list-style: none; }
	li { display: flex; align-items: center; gap: 8px; padding: 7px 12px 7px 8px; border-radius: 999px; color: var(--t-quiet); font-size: .9rem; font-weight: 600; white-space: nowrap; }
	li + li::before { content: ''; width: 14px; height: 1px; margin-right: 4px; margin-left: -8px; background: var(--t-line); }
	.mark { display: inline-grid; place-items: center; width: 24px; height: 24px; border: 1px solid currentColor; border-radius: 50%; font-size: .8rem; font-weight: 700; }
	.mark :global(svg) { width: 14px; height: 14px; stroke-width: 2.4; }
	li.done { color: var(--t-muted); } li.done .mark { border-color: var(--t-gold); background: var(--t-gold-soft); color: var(--t-gold-ink); }
	li.current { background: var(--t-ink); color: #fff; } li.current .mark { border-color: var(--t-gold); background: var(--t-gold); color: var(--t-ink); }
	.who { display: grid; justify-items: end; line-height: 1.25; text-align: right; }
	.who strong { color: var(--t-ink); font-size: 1rem; }
	.who span { color: var(--t-muted); font-size: .85rem; }
	.who .reconnecting { margin-top: 2px; padding: 1px 8px; border-radius: 999px; background: var(--t-gold-soft); color: var(--t-gold-ink); font-weight: 700; }
	.staff { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: var(--t-quiet); cursor: pointer; }
	.staff:hover { background: var(--t-tint); color: var(--t-ink); }
	.staff :global(svg) { width: 20px; height: 20px; }
	/* Narrower screens: only the current step keeps its name; the others show their number or check. */
	@media (max-width: 1440px) { li:not(.current) .name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); } li:not(.current) { padding: 4px; } }
	@media (max-width: 820px) {
		.tablet-header { grid-template-columns: minmax(0, 1fr) auto auto; }
		nav { grid-column: 1 / -1; grid-row: 2; justify-self: stretch; } ol { justify-content: center; }
		.brand span { display: none; }
	}
	/* Phone-wide tablets: drop the connectors and tighten the pills so six steps and a long current name fit one row; wrap if they still do not. */
	@media (max-width: 480px) {
		ol { flex-wrap: wrap; gap: 4px 2px; }
		li + li::before { display: none; }
		li:not(.current) { padding: 2px; }
		li.current { gap: 6px; padding: 4px 10px 4px 4px; }
	}
</style>
