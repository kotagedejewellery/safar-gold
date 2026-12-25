<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat/riwayat.css';
	import '../riwayat/labelled.css';
	import { goto } from '$app/navigation';
	import { presets } from '../diskon/discount-format';
	import { downloadCsv, rangeProblem, rupiah, shortDate } from '../riwayat/riwayat';
	let { data } = $props();
	const report = $derived(data.report);
	const ranges = $derived(presets(data.today));
	const active = $derived(ranges.find((range) => range.from === report.from && range.to === report.to)?.key ?? 'custom');
	const link = (from: string, to: string) => `?${new URLSearchParams({ dari: from, sampai: to })}`;
	let from = $state(''), to = $state('');
	$effect.pre(() => { from = report.from; to = report.to; });
	const problem = $derived(rangeProblem(from, to));
	function show(event: SubmitEvent) {
		event.preventDefault();
		if (!problem) void goto(link(from, to));
	}
	const period = $derived(report.from === report.to ? shortDate(report.from) : `${shortDate(report.from)} – ${shortDate(report.to)}`);
	const signed = (value: string) => BigInt(value) < 0n ? `− ${rupiah(-BigInt(value))}` : rupiah(value);
	const gram = (value: string) => `${Number(value).toLocaleString('id-ID', { maximumFractionDigits: 3 })} g`;
	const count = $derived(report.sales.count + report.buyback.count);
	const flow = $derived([
		{ name: 'Tunai', received: report.sales.cash, paid: report.buyback.cash, net: report.total.net_cash },
		{ name: 'Transfer', received: report.sales.transfer, paid: report.buyback.transfer, net: report.total.net_transfer },
		{ name: 'Jumlah', received: report.sales.total, paid: report.buyback.total, net: report.total.net }
	]);
	const goods = $derived([
		...report.lanes.map((lane) => ({ name: `Penjualan ${lane.lane === 'lm' ? 'logam mulia' : 'perhiasan'}`, ...lane.sales })),
		...report.lanes.map((lane) => ({ name: `Buyback ${lane.lane === 'lm' ? 'logam mulia' : 'perhiasan'}`, ...lane.buyback }))
	]);
	function exportCsv() {
		downloadCsv(`laporan-keuangan-${report.from}-${report.to}.csv`,
			['Tanggal', 'Transaksi penjualan', 'Penjualan tunai', 'Penjualan transfer', 'Total penjualan', 'Diskon', 'Transaksi buyback', 'Buyback tunai', 'Buyback transfer', 'Total buyback', 'Selisih tunai', 'Selisih transfer', 'Selisih'],
			[...report.days.map((row) => ({ name: row.day, ...row })).reverse(), { name: 'Jumlah', ...report.total }].map((row) => [row.name, row.sales.count, row.sales.cash, row.sales.transfer, row.sales.total, row.discount,
				row.buyback.count, row.buyback.cash, row.buyback.transfer, row.buyback.total, row.net_cash, row.net_transfer, row.net]));
	}
</script>

<svelte:head><title>Laporan keuangan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Laporan keuangan</h1>
		<p>Penjualan dan buyback yang sudah dikonfirmasi Finance, menurut tanggal konfirmasi. Dasar hitungannya sama dengan Tutup kas.</p>

		<nav class="periods" aria-label="Periode">
			{#each ranges as range (range.key)}<a href={link(range.from, range.to)} aria-current={active === range.key ? 'page' : undefined} data-sveltekit-noscroll>{range.label}</a>{/each}
		</nav>
		<form class="filter-bar" onsubmit={show}>
			<label>Dari<input type="date" name="dari" max={to || data.today} bind:value={from} /></label>
			<label>Sampai<input type="date" name="sampai" max={data.today} bind:value={to} /></label>
			<button type="submit" class="secondary">Tampilkan</button>
			{#if count}<button type="button" class="secondary push" onclick={exportCsv}>Unduh CSV</button><button type="button" class="secondary" onclick={() => window.print()}>Cetak / simpan PDF</button>{/if}
		</form>
		{#if problem}<p class="filter-problem" role="alert">{problem}</p>{/if}
		<p class="range-note">Periode {period}{active === 'custom' ? '' : ` · ${ranges.find((range) => range.key === active)?.label}`}</p>

		<section class="totals" aria-label="Ringkasan keuangan">
			<div class="figure"><span>Penjualan</span><strong>{rupiah(report.sales.total)}</strong><small>{report.sales.count} transaksi, setelah diskon</small></div>
			<div class="figure"><span>Buyback</span><strong>{rupiah(report.buyback.total)}</strong><small>{report.buyback.count} transaksi, dibayarkan ke pelanggan</small></div>
			<div class="figure"><span>Selisih uang masuk dan keluar</span><strong>{signed(report.total.net)}</strong><small>Bukan laba: penjualan dikurangi buyback</small></div>
			<div class="figure"><span>Diskon diberikan</span><strong>{rupiah(report.sales.discount)}</strong><small>Sudah dikurangkan dari penjualan</small></div>
		</section>

		{#if !count}<p class="empty">Belum ada pembayaran yang dikonfirmasi dalam periode ini.</p>{:else}
			<div class="page-panel">
				<div class="panel-heading"><div><h2>Uang masuk dan keluar</h2></div></div>
				<div class="table-wrap"><table class="history-list labelled"><thead><tr><th>Metode</th><th class="num">Diterima dari pelanggan</th><th class="num">Dibayarkan ke pelanggan</th><th class="num">Selisih</th></tr></thead><tbody>
					{#each flow as row, index (row.name)}<tr class:sum={index === flow.length - 1}>
						<td class="row-cell"><strong>{row.name}</strong></td>
						<td class="num" data-label="Diterima">{rupiah(row.received)}</td>
						<td class="num" data-label="Dibayarkan">{rupiah(row.paid)}</td>
						<td class="num" data-label="Selisih"><strong>{signed(row.net)}</strong></td>
					</tr>{/each}
				</tbody></table></div>
			</div>

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Logam mulia dan perhiasan</h2><p>Rata-rata per gram memakai harga barang sebelum diskon dan hanya menghitung barang yang beratnya tercatat.</p></div></div>
				<div class="table-wrap"><table class="history-list labelled"><thead><tr><th>Jenis</th><th class="num">Transaksi</th><th class="num">Nilai</th><th class="num">Berat</th><th class="num">Rata-rata per gram</th></tr></thead><tbody>
					{#each goods as row (row.name)}<tr>
						<td class="row-cell"><strong>{row.name}</strong>{#if row.items_without_weight}<small>{row.items_without_weight} dari {row.items} barang tanpa berat</small>{/if}</td>
						<td class="num" data-label="Transaksi">{row.count}</td>
						<td class="num" data-label="Nilai">{rupiah(row.total)}</td>
						<td class="num" data-label="Berat">{gram(row.grams)}</td>
						<td class="num" data-label="Rata-rata per gram">{row.per_gram ? rupiah(row.per_gram) : '–'}</td>
					</tr>{/each}
				</tbody></table></div>
			</div>

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Per hari</h2><p>Hari dengan pembayaran yang dikonfirmasi, terbaru di atas. Kecocokan dengan tutup kas ada di <a href={`/admin/audit-penjualan${link(report.from, report.to)}`}>Audit penjualan</a>.</p></div></div>
				<div class="table-wrap"><table class="history-list labelled"><thead><tr><th>Tanggal</th><th class="num">Penjualan</th><th class="num">Buyback</th><th class="num">Selisih tunai</th><th class="num">Selisih transfer</th><th class="num">Selisih</th></tr></thead><tbody>
					{#each report.days as row (row.day)}<tr>
						<td class="row-cell"><strong>{shortDate(row.day)}</strong></td>
						<td class="num" data-label="Penjualan">{rupiah(row.sales.total)}<small>{row.sales.count} transaksi</small></td>
						<td class="num" data-label="Buyback">{rupiah(row.buyback.total)}<small>{row.buyback.count} transaksi</small></td>
						<td class="num" data-label="Selisih tunai">{signed(row.net_cash)}</td>
						<td class="num" data-label="Selisih transfer">{signed(row.net_transfer)}</td>
						<td class="num" data-label="Selisih"><strong>{signed(row.net)}</strong></td>
					</tr>{/each}
				</tbody></table></div>
			</div>

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Per CS</h2><p>CS yang mengajukan transaksi ke Finance.</p></div></div>
				<div class="table-wrap"><table class="history-list labelled"><thead><tr><th>CS</th><th class="num">Penjualan</th><th class="num">Diskon</th><th class="num">Buyback</th></tr></thead><tbody>
					{#each report.by_cs as row (row.id)}<tr>
						<td class="row-cell"><strong>{row.name}</strong></td>
						<td class="num" data-label="Penjualan">{rupiah(row.sales.total)}<small>{row.sales.count} transaksi</small></td>
						<td class="num" data-label="Diskon">{rupiah(row.discount)}</td>
						<td class="num" data-label="Buyback">{rupiah(row.buyback.total)}<small>{row.buyback.count} transaksi</small></td>
					</tr>{/each}
				</tbody></table></div>
			</div>
		{/if}
	</section>
</main>

<style>
	:global(body) { margin: 0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.page-panel { margin-top: 24px; }
	.periods { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
	.periods a { display: inline-flex; align-items: center; min-height: 40px; padding: 8px 16px; border: 1px solid #ded6c4; border-radius: 99px; background: #fffcf6; color: #182332; font-size: .875rem; font-weight: 650; text-decoration: none; }
	.periods a:hover { background: #f5efe2; }
	.periods a[aria-current='page'] { border-color: #182332; background: #182332; color: #fffcf5; }
	.riwayat .filter-bar { margin-top: 14px; }
	.panel-heading a { color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	.sum td { background: #fbf6ea; }
	@media print {
		:global(html body) { background: #fff; }
		.periods, .filter-bar { display: none; }
		.page-panel { padding: 0; border: 0; background: none; }
		.panel-heading { break-after: avoid; }
		.totals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	}
</style>
