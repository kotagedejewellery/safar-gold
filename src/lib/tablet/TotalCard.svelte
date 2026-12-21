<script lang="ts">
	import type { Snippet } from 'svelte';
	import { terbilang } from '../terbilang';
	// The one dark card of the tablet: the amount that matters now, its words, and a few lines under it.
	let { label, amount, note = null, rows = [], words = true, estimate = false, children }: {
		label: string; amount: string | null; note?: string | null; rows?: { label: string; value: string }[]; words?: boolean; estimate?: boolean; children?: Snippet;
	} = $props();
	const spoken = $derived(amount && words ? terbilang(amount) : null);
</script>

<section class="total" class:estimate aria-label={label}>
	<p class="label">{label}</p>
	<p class="amount">{amount ? `Rp ${BigInt(amount).toLocaleString('id-ID')}` : 'Rp —'}</p>
	{#if spoken}<p class="words">{spoken}</p>{/if}
	{#if note}<p class="note">{note}</p>{/if}
	{#if rows.length}
		<dl>{#each rows as row (row.label)}<div><dt>{row.label}</dt><dd>{row.value}</dd></div>{/each}</dl>
	{/if}
	{#if children}{@render children()}{/if}
</section>

<style>
	.total { display: grid; align-content: start; gap: 6px; padding: 22px 24px; border-radius: 18px; background: var(--t-ink); color: #fff; }
	.label { margin: 0; color: #e7c77f; font-size: .8rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
	.amount { margin: 2px 0 0; font: 700 clamp(2rem, 3.2vw, 2.6rem)/1.1 var(--t-serif); letter-spacing: -.01em; }
	.words { margin: 0; color: #c9d0d8; font-size: .9rem; font-style: italic; line-height: 1.4; }
	.note { margin: 4px 0 0; color: #c9d0d8; font-size: .9rem; }
	.estimate .amount { color: #f3e3bb; }
	dl { display: grid; margin: 12px 0 0; border-top: 1px solid rgb(255 255 255 / .14); }
	dl div { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; border-bottom: 1px solid rgb(255 255 255 / .08); }
	dt { color: #b6bfca; font-size: .92rem; }
	dd { margin: 0; color: #fff; font-weight: 700; text-align: right; }
</style>
