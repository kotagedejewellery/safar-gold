<script lang="ts">
	import { formatAmount } from '../../tv/price-format';
	import { onMount } from 'svelte';
	type Prices = { published_at: string; entries: { name: string; amount: string; unit: string }[] };
	let prices = $state<Prices | null>(null);
	let priceState = $state<'loading' | 'ready' | 'offline'>('loading');

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		async function refresh() {
			try {
				const response = await fetch('/api/reference-prices', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error('Unavailable');
				const next: Prices | null = await response.json();
				if (!stopped) { prices = next; priceState = 'ready'; }
			} catch { if (!stopped) { prices = null; priceState = 'offline'; } }
			if (!stopped) timer = setTimeout(refresh, 5000);
		}
		void refresh();
		return () => { stopped = true; clearTimeout(timer); };
	});
</script>

<div class="prices">
	<h2>Harga acuan</h2>
	<p>Harga ini sebagai informasi dan belum digunakan untuk menghitung transaksi.</p>
	{#if priceState === 'loading'}<p>Memuat harga…</p>
	{:else if priceState === 'offline'}<p role="alert">Harga belum dapat diperbarui. Periksa koneksi; sistem akan mencoba kembali.</p>
	{:else if !prices}<p>Harga acuan belum dipublikasikan.</p>
	{:else}
		<p>Diterbitkan {new Date(prices.published_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
		<ul>{#each prices.entries as entry}<li><span>{entry.name}</span><strong>Rp {formatAmount(entry.amount)} / {entry.unit}</strong></li>{/each}</ul>
	{/if}
</div>

<style>
	.prices { margin-top: 24px; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	h2 { margin: 0; font: 1.25rem 'Safar Playfair', Georgia, serif; }
	p { color: #606060; line-height: 1.5; }
	ul { padding: 0; list-style: none; }
	li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; padding: 12px 0; border-top: 1px solid #e8e4d8; overflow-wrap: anywhere; }
	strong { font-variant-numeric: tabular-nums; }
</style>
