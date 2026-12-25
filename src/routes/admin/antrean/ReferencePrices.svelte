<script lang="ts">
	import { formatAmount } from '../../tv/price-format';
	import { onMount } from 'svelte';
	// The session decides which prices the CS needs: a purchase shows Jual LM, selling shows the buyback of its lane.
	let { lane = null, intent = null }: { lane?: string | null; intent?: string | null } = $props();
	const relevant = (name: string) => {
		const n = name.toLowerCase();
		const sell = n.startsWith('jual lm'), lm = n.startsWith('buyback lm'), jewelry = n.startsWith('buyback perhiasan');
		if (intent === 'customer_buys') return sell;
		if (lane === 'perhiasan') return jewelry;
		if (lane === 'lm') return intent === 'customer_sells' ? lm : sell || lm;
		return true;
	};
	const jakartaDay = (value: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(value);
	const today = (value: string) => jakartaDay(new Date(value)) === jakartaDay(new Date());
	type Prices = { published_at: string; entries: { name: string; amount: string; unit: string }[] };
	let prices = $state<Prices | null>(null);
	let priceState = $state<'loading' | 'ready' | 'offline'>('loading');
	// The full table of a formula publication, loaded when the CS opens it and again after a new publication.
	type Table = { jewelry: { key: string; label: string; purity: string; amount: string }[]; sell: { weight: string; perGram: string; amount: string }[] | null; buyback: { id: string; label: string; perGram: string }[] | null; other?: { id: string; label: string; unit: string; amount: string }[] | null };
	let tableOpen = $state(false), table = $state<Table | null>(null), tableFor = $state(''), tableState = $state<'idle' | 'loading' | 'ready' | 'none' | 'error'>('idle');
			const weightLabel = (weight: string) => `${weight.replace('.', ',')} gr`;
	async function loadTable(publishedAt: string) {
		tableState = 'loading'; tableFor = publishedAt;
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query { staffReferencePrices { published_at price_table { jewelry { key label purity amount } sell { weight perGram amount } buyback { id label perGram } other { id label unit amount } } } }' }) });
			const body = await response.json();
			if (!response.ok || body.errors) throw new Error('Unavailable');
			const result = body.data.staffReferencePrices;
			// A table stored in the earlier layout has no sell and buyback lists; its prices are the list above.
			table = result?.price_table?.sell ? result.price_table : null; tableState = table ? 'ready' : 'none';
		} catch { tableState = 'error'; }
	}
	$effect(() => {
		if (tableOpen && prices && tableFor !== prices.published_at && tableState !== 'loading') void loadTable(prices.published_at);
	});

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
	<p>Harga terbaru. Nominal transaksi memakai terbitan yang tercatat pada sesi; lihat di tab Tinjau &amp; akad.</p>
	{#if priceState === 'loading'}<p>Memuat harga…</p>
	{:else if priceState === 'offline'}<p role="alert">Harga belum dapat diperbarui. Periksa koneksi; sistem akan mencoba kembali.</p>
	{:else if !prices}<p>Harga acuan belum dipublikasikan.</p>
	{:else}
		{#if !today(prices.published_at)}<p class="stale" role="alert"><strong>Belum diperbarui hari ini.</strong> Pastikan harganya ke admin sebelum menyebut harga kepada pelanggan.</p>{/if}
		<p>Diterbitkan {new Date(prices.published_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
		{@const shown = prices.entries.some((entry) => relevant(entry.name)) ? prices.entries.filter((entry) => relevant(entry.name)) : prices.entries}
		{#if shown.length < prices.entries.length}<p class="scope">Sesuai keperluan sesi ini. Harga lain ada di tabel lengkap.</p>{/if}
		<ul>{#each shown as entry}<li><span>{entry.name}</span><strong>Rp {formatAmount(entry.amount)} / {entry.unit}</strong></li>{/each}</ul>
		<details class="full" bind:open={tableOpen}>
			<summary>Tabel lengkap</summary>
			{#if tableState === 'loading' && !table}<p>Memuat tabel…</p>
			{:else if tableState === 'error'}<p role="alert">Tabel tidak dapat dimuat.</p><button class="retry" onclick={() => prices && loadTable(prices.published_at)}>Coba lagi</button>
			{:else if tableState === 'none'}<p>Tabel lengkap tidak tersedia untuk terbitan ini; harganya adalah daftar di atas.</p>
			{:else if table}
				<table><caption>Jual logam mulia</caption>
					<thead><tr><th scope="col">Berat</th><th scope="col">Per gram</th><th scope="col">Per keping</th></tr></thead>
					<tbody>{#each table.sell ?? [] as row (row.weight)}<tr><th scope="row">{weightLabel(row.weight)}</th><td>{formatAmount(row.perGram)}</td><td>{formatAmount(row.amount)}</td></tr>{/each}</tbody>
				</table>
				<table><caption>Buyback logam mulia, per gram</caption>
					<thead><tr><th scope="col">Jenis</th><th scope="col">Harga</th></tr></thead>
					<tbody>{#each table.buyback ?? [] as row (row.id)}<tr><th scope="row">{row.label}</th><td>{formatAmount(row.perGram)}</td></tr>{/each}</tbody>
				</table>
				<table><caption>Buyback perhiasan, per gram</caption>
					<thead><tr><th scope="col">Karat</th><th scope="col">Harga</th></tr></thead>
					<tbody>{#each table.jewelry as row (row.key)}<tr><th scope="row">{row.label}</th><td>{formatAmount(row.amount)}</td></tr>{/each}</tbody>
				</table>
				{#if table.other?.length}
					<table><caption>Buyback &amp; jasa lainnya</caption>
						<thead><tr><th scope="col">Nama</th><th scope="col">Harga</th></tr></thead>
						<tbody>{#each table.other as row (row.id)}<tr><th scope="row">{row.label}</th><td>{formatAmount(row.amount)} / {row.unit}</td></tr>{/each}</tbody>
					</table>
				{/if}
			{/if}
		</details>
	{/if}
</div>

<style>
	.prices .stale { padding: 10px 12px; border-radius: 8px; background: #f8e2c2; color: #5c3a04; }
	.prices { margin-top: 24px; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	h2 { margin: 0; font: 1.25rem 'Safar Playfair', Georgia, serif; }
	p { color: #606060; line-height: 1.5; }
	.scope { margin-bottom: 0; font-size: .875rem; }
	ul { padding: 0; list-style: none; }
	li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; padding: 12px 0; border-top: 1px solid #e8e4d8; overflow-wrap: anywhere; }
	strong { font-variant-numeric: tabular-nums; }
	.full { border-top: 1px solid #e8e4d8; padding-top: 12px; }
	.full summary { min-height: 44px; display: flex; align-items: center; color: #182332; font-weight: 650; cursor: pointer; }
	.full summary:focus-visible, .retry:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
			table { width: 100%; margin-top: 12px; border-collapse: collapse; font-size: .875rem; font-variant-numeric: tabular-nums; }
	caption { padding-bottom: 6px; color: #182332; font-weight: 650; text-align: left; }
	th, td { padding: 7px 4px; border-top: 1px solid #eee7d9; text-align: right; }
	th:first-child { text-align: left; }
	thead th { color: #526070; font-size: .75rem; font-weight: 650; }
	tbody th { color: #182332; font-weight: 650; }
	.retry { min-height: 40px; padding: 6px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffdf6; font: inherit; cursor: pointer; }
</style>
