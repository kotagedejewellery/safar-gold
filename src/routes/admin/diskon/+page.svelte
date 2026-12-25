<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat/riwayat.css';
	import { goto } from '$app/navigation';
	import { dateTime, rupiah, shortDate, ticketLabel } from '../riwayat/riwayat';
	import { percent, presets, totals } from './discount-format';
	let { data } = $props();
	const report = $derived(data.report);
	const ranges = $derived(presets(data.today));
	const active = $derived(ranges.find((range) => range.from === report.from && range.to === report.to)?.key ?? 'custom');
	// The tiles and the CS table follow the CS filter; the detail list is filtered on the server.
	const people = $derived(report.cs ? report.people.filter((person) => person.id === report.cs) : report.people);
	const sum = $derived(totals(people));
	const csName = $derived(report.csOptions.find((option) => option.id === report.cs)?.name ?? report.people.find((person) => person.id === report.cs)?.name ?? '');
	const link = (from: string, to: string) => `?${new URLSearchParams({ dari: from, sampai: to, ...(report.cs ? { cs: report.cs } : {}) })}`;
	let from = $state(''), to = $state(''), cs = $state('');
	$effect.pre(() => { from = report.from; to = report.to; cs = report.cs ?? ''; });
	const problem = $derived(!from || !to ? 'Isi tanggal awal dan akhir.' : from > to ? 'Tanggal awal harus sebelum tanggal akhir.' : '');
	function show(event: SubmitEvent) {
		event.preventDefault();
		if (problem) return;
		void goto(`?${new URLSearchParams({ dari: from, sampai: to, ...(cs ? { cs } : {}) })}`);
	}
	const period = $derived(report.from === report.to ? shortDate(report.from) : `${shortDate(report.from)} – ${shortDate(report.to)}`);
</script>

<svelte:head><title>Diskon — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Diskon</h1>
		<p>Diskon yang diberikan CS pada pelanggan membeli logam mulia. Dihitung setelah Finance mengonfirmasi pembayaran, menurut tanggal konfirmasi; pembatalan tidak dihitung. <small class="note">Hanya admin yang dapat melihat halaman ini. Nama pelanggan tidak ditampilkan untuk admin.</small></p>

		<nav class="periods" aria-label="Periode">
			{#each ranges as range (range.key)}<a href={link(range.from, range.to)} aria-current={active === range.key ? 'page' : undefined} data-sveltekit-noscroll>{range.label}</a>{/each}
		</nav>
		<form class="filter-bar" onsubmit={show}>
			<label>Dari<input type="date" name="dari" max={to || data.today} bind:value={from} /></label>
			<label>Sampai<input type="date" name="sampai" max={data.today} bind:value={to} /></label>
			<label>CS<select name="cs" bind:value={cs}><option value="">Semua CS</option>{#each report.csOptions as option (option.id)}<option value={option.id}>{option.name}</option>{/each}</select></label>
			<button type="submit" class="secondary">Tampilkan</button>
		</form>
		{#if problem}<p class="filter-problem" role="alert">{problem}</p>{/if}
		<p class="range-note">{period}{csName ? ` · ${csName}` : ''}{active === 'custom' ? '' : ` · ${ranges.find((range) => range.key === active)?.label}`}</p>

		<section class="totals" aria-label="Ringkasan diskon">
			<div class="figure"><span>Total diskon</span><strong>{rupiah(sum.discount)}</strong><small>{sum.discounted} transaksi berdiskon</small></div>
			<div class="figure"><span>Transaksi dengan diskon</span><strong>{sum.discounted} dari {sum.sales}</strong><small>{sum.sales ? `${percent(BigInt(sum.discounted), BigInt(sum.sales))} pembelian LM dibayar` : 'Belum ada pembelian LM dibayar'}</small></div>
			<div class="figure"><span>Rata-rata diskon</span><strong>{percent(sum.discount, sum.discountedGross)}</strong><small>{sum.discounted ? `dari subtotal · rata-rata ${rupiah(sum.discount / BigInt(sum.discounted))}` : 'dari subtotal transaksi berdiskon'}</small></div>
			<div class="figure"><span>Porsi dari penjualan LM</span><strong>{percent(sum.discount, sum.gross)}</strong><small>dari {rupiah(sum.gross)} sebelum diskon</small></div>
		</section>
		{#if sum.pending}<p class="pending-note"><strong>{sum.pending} transaksi berdiskon menunggu Finance</strong> ({rupiah(sum.pendingDiscount)}). Belum dihitung sampai pembayarannya dikonfirmasi.</p>{/if}

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Per CS</h2><p>CS yang menyimpan rincian harga. Porsi penjualan: total diskon dibanding penjualan LM sebelum diskon.</p></div></div>
			{#if people.length === 0}<p class="empty">Belum ada pembelian LM dalam periode ini.</p>{:else}
				<div class="table-wrap"><table class="history-list"><thead><tr><th>CS</th><th class="num">Pembelian LM</th><th class="num">Dengan diskon</th><th class="num">Total diskon</th><th class="num">Rata-rata</th><th class="num">Porsi penjualan</th><th class="num">Menunggu Finance</th></tr></thead><tbody>
					{#each people as person (person.id)}<tr>
						<td class="row-cell"><strong>{person.name}</strong></td>
						<td class="num" data-label="Pembelian LM">{person.sales}</td>
						<td class="num" data-label="Dengan diskon">{person.discounted}</td>
						<td class="num" data-label="Total diskon"><strong>{rupiah(person.discount)}</strong></td>
						<td class="num" data-label="Rata-rata">{percent(person.discount, person.discounted_gross)}</td>
						<td class="num" data-label="Porsi penjualan">{percent(person.discount, person.gross)}</td>
						<td class="num" data-label="Menunggu Finance">{person.pending ? `${person.pending} · ${rupiah(person.pending_discount)}` : '0'}</td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
		</div>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Rincian diskon</h2><p>Setiap transaksi berdiskon dalam periode ini, terbaru di atas.{report.more ? ' Menampilkan 200 terbaru; persempit periode untuk melihat sisanya.' : ''}</p></div></div>
			{#if report.entries.length === 0}<p class="empty">Tidak ada diskon dalam periode ini.</p>{:else}
				<div class="table-wrap"><table class="history-list detail"><thead><tr><th>Waktu</th><th>Invoice</th><th>CS</th><th class="num">Subtotal</th><th class="num">Diskon</th><th class="num">%</th><th>Alasan</th><th>Status</th></tr></thead><tbody>
					{#each report.entries as entry (entry.id)}<tr>
						<td class="row-cell"><time datetime={entry.at}>{dateTime(entry.at)}</time></td>
						<td data-label="Invoice"><strong>{entry.invoice_number}</strong><small>{ticketLabel(entry.lane, entry.number)}</small></td>
						<td data-label="CS">{entry.cs_name}</td>
						<td class="num" data-label="Subtotal">{rupiah(entry.subtotal)}</td>
						<td class="num discount" data-label="Diskon">− {rupiah(entry.discount)}</td>
						<td class="num" data-label="%">{percent(entry.discount, entry.subtotal)}</td>
						<td class="reason" data-label="Alasan">{entry.reason}</td>
						<td data-label="Status"><span class="badge {entry.status === 'paid' ? 'good' : 'wait'}">{entry.status === 'paid' ? 'Dibayar' : 'Menunggu Finance'}</span></td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.note { display: block; margin-top: 4px; color: #6a7482; font-size: .85rem; }
	.page-panel { margin-top: 24px; }
	.periods { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
	.periods a { display: inline-flex; align-items: center; min-height: 40px; padding: 8px 16px; border: 1px solid #ded6c4; border-radius: 99px; background: #fffcf6; color: #182332; font-size: .875rem; font-weight: 650; text-decoration: none; }
	.periods a:hover { background: #f5efe2; }
	.periods a[aria-current='page'] { border-color: #182332; background: #182332; color: #fffcf5; }
	.riwayat .filter-bar { margin-top: 14px; }
	.pending-note { margin: -8px 0 0; padding: 10px 14px; border: 1px solid #ecdcae; border-radius: 10px; background: #fbf4e0; color: #5c4510; font-size: .9rem; }
	.pending-note strong { color: #4a370b; }
	.discount { color: #2f6b45; font-weight: 700; }
	.reason { min-width: 12rem; max-width: 22rem; white-space: pre-wrap; overflow-wrap: anywhere; }
	.empty { color: #526070; }
	@media (max-width: 760px) {
		:global(.riwayat) .history-list td[data-label] { display: flex; justify-content: space-between; gap: 12px; grid-column: 1 / -1; text-align: right; }
		:global(.riwayat) .history-list td[data-label]::before { content: attr(data-label); color: #526070; font-size: .8rem; font-weight: 650; text-align: left; }
		.reason { max-width: none; }
	}
</style>
