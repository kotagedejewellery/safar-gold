<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	import StockTabs from '../StockTabs.svelte';
	import { graphql, grams, grams2, wib, statusLabel } from '../processing-client';

	type Handover = { id: string; number: string; purpose: string; receiver_name: string; created_at: string; item_count: number; total_weight: string; total_estimate: string; status: 'open' | 'done' | 'cancelled'; fine_weight: string | null };

	// Every handover to processing, newest first, 20 a page; each opens on its own page (result, PDF, cancel).
	let handovers = $state<Handover[]>([]), pages = $state<(string | null)[]>([null]), next = $state<string | null>(null);
	let loading = $state(true), loadError = $state('');

	async function load(stack: (string | null)[]) {
		loading = true; loadError = '';
		try {
			const page = (await graphql('query($after: ID) { adminProcessingHandovers(after: $after) { handovers { id number purpose receiver_name created_at item_count total_weight total_estimate status fine_weight } nextCursor } }', { after: stack.at(-1) ?? null })).adminProcessingHandovers;
			handovers = page.handovers; next = page.nextCursor; pages = stack;
		} catch { loadError = 'Daftar serah terima tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}
	onMount(() => { void load([null]); });
</script>

<svelte:head><title>Serah terima — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<StockTabs />
		<h1>Serah terima</h1>
		<p>Semua serah terima barang ke pengolahan, terbaru di atas. Buka satu serah terima untuk mencetak formnya, mencatat hasil, atau membatalkannya.</p>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Daftar serah terima</h2><p>Serah terima baru dibuat dari tab Barang masuk.</p></div><button class="secondary" disabled={loading} onclick={() => load(pages)}>Muat ulang</button></div>
			{#if loadError}<p class="error" role="alert">{loadError}</p>
			{:else if loading && !handovers.length}<p aria-busy="true">Memuat serah terima…</p>
			{:else if !handovers.length}<p class="empty">{pages.length === 1 ? 'Belum ada serah terima. Pilih barang di ' : 'Tidak ada serah terima pada halaman ini. Kembali ke '}<a href="/admin/stok/barang-masuk">Barang masuk</a>{pages.length === 1 ? ' untuk membuat yang pertama.' : '.'}</p>
			{:else}
				<div class="table-wrap">
					<table class="handover-table">
						<thead><tr><th scope="col">Nomor</th><th scope="col">Keperluan</th><th scope="col" class="num">Barang</th><th scope="col" class="num">Berat</th><th scope="col" class="num">Estimasi murni</th><th scope="col" class="num">Hasil murni</th><th scope="col">Status</th></tr></thead>
						<tbody>
							{#each handovers as handover (handover.id)}
								<tr>
									<td class="lead"><a href={`/admin/stok/serah-terima/${handover.id}`}>{handover.number}</a><span class="sub">{wib(handover.created_at)}</span></td>
									<td><span class="purpose">{handover.purpose}</span><span class="sub">ke {handover.receiver_name}</span></td>
									<td class="num" data-label="Barang">{handover.item_count}</td>
									<td class="num" data-label="Berat">{grams(handover.total_weight)} g</td>
									<td class="num" data-label="Estimasi murni">{grams2(handover.total_estimate)} g</td>
									<td class="num" data-label="Hasil murni">{handover.fine_weight ? `${grams(handover.fine_weight)} g` : '—'}</td>
									<td class="state"><span class="pill {handover.status}">{statusLabel[handover.status]}</span></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
			{#if pages.length > 1 || next}<nav class="actions pager" aria-label="Halaman serah terima"><button class="secondary" disabled={loading || pages.length === 1} onclick={() => load(pages.slice(0, -1))}>Sebelumnya</button><span>Halaman {pages.length}</span><button class="secondary" disabled={loading || !next} onclick={() => load([...pages, next])}>Berikutnya</button></nav>{/if}
		</div>
	</section>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	p { color: #526070; line-height: 1.5; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.page-panel { margin-top: 24px; }
	.error { border: 1px solid #dca8a8; background: #fff7f7; color: #8e1e1e; }
	.empty a { color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	.num { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.lead a { font-size: 1rem; font-variant-numeric: tabular-nums; }
	.sub { display: block; color: #526070; font-size: .8rem; }
	.purpose { display: block; font-weight: 650; }
	.pill { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: .78rem; font-weight: 700; white-space: nowrap; }
	.pill.open { background: #f6ecd0; color: #6a4b05; }
	.pill.done { background: #e3f1e7; color: #1d5c37; }
	.pill.cancelled { background: #efe9da; color: #4a5563; }
	.pager { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 16px; }

	@container admin-content (max-width: 760px) {
		/* Handovers as cards: number and status on top, the figures as labelled lines. */
		.handover-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
		.handover-table, .handover-table tbody { display: block; }
		.handover-table tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; padding: 14px 4px; border-bottom: 1px solid #eeeae2; }
		.admin-workspace.admin-workspace .handover-table td { padding: 0; border: 0; }
		.handover-table td.lead { grid-column: 1; grid-row: 1; }
		.handover-table td.state { grid-column: 2; grid-row: 1; }
		.handover-table td:not(.lead):not(.state) { grid-column: 1 / -1; }
		.handover-table td.num { display: flex; justify-content: space-between; gap: 12px; }
		.handover-table td.num::before { content: attr(data-label); color: #526070; font-size: .85rem; }
	}
</style>
