<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat/riwayat.css';
	import '../riwayat/labelled.css';
	import { goto } from '$app/navigation';
	import { presets } from '../diskon/discount-format';
	import { dateTime, rangeProblem, rupiah, shortDate, ticketLabel } from '../riwayat/riwayat';
	import { checkOf, checks, dayStates, directionName, methodName, statusNames, statusTone, stockState } from './audit-format';
	let { data } = $props();
	const audit = $derived(data.audit);
	const ranges = $derived(presets(data.today));
	const active = $derived(ranges.find((range) => range.from === audit.from && range.to === audit.to)?.key ?? 'custom');
	// Every link keeps the rest of the filter; a new filter starts again at the first page.
	const link = (change: Partial<Record<'dari' | 'sampai' | 'periksa' | 'arah' | 'cari' | 'setelah', string>>) => {
		const all = { dari: audit.from, sampai: audit.to, periksa: audit.check ?? '', arah: audit.direction ?? '', cari: audit.q, ...change };
		return `?${new URLSearchParams(Object.entries(all).filter(([, value]) => value))}`;
	};
	let from = $state(''), to = $state(''), direction = $state(''), q = $state('');
	$effect.pre(() => { from = audit.from; to = audit.to; direction = audit.direction ?? ''; q = audit.q; });
	const problem = $derived(rangeProblem(from, to) || (/[^A-Za-z0-9-]/.test(q.trim()) ? 'Nomor invoice hanya berisi huruf, angka dan tanda hubung.' : ''));
	function show(event: SubmitEvent) {
		event.preventDefault();
		if (!problem) void goto(link({ dari: from, sampai: to, arah: direction, cari: q.trim() }));
	}
	let opened = $state<string | null>(null);
	const period = $derived(audit.from === audit.to ? shortDate(audit.from) : `${shortDate(audit.from)} – ${shortDate(audit.to)}`);
	const signed = (value: string) => BigInt(value) < 0n ? `− ${rupiah(-BigInt(value))}` : rupiah(value);
	const badDays = $derived(audit.days.filter((day) => day.state === 'differs' || day.state === 'unclosed').length);
	const filtered = $derived(Boolean(audit.check || audit.direction || audit.q));
</script>

<svelte:head><title>Audit penjualan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Audit penjualan</h1>
		<p>Jejak setiap invoice penjualan dan buyback, dari pengajuan CS sampai tutup kas dan stok. Halaman ini hanya untuk membaca; tidak ada data yang berubah.</p>

		<nav class="periods" aria-label="Periode">
			{#each ranges as range (range.key)}<a href={link({ dari: range.from, sampai: range.to })} aria-current={active === range.key ? 'page' : undefined} data-sveltekit-noscroll>{range.label}</a>{/each}
		</nav>
		<form class="filter-bar" onsubmit={show}>
			<label>Dari<input type="date" name="dari" max={to || data.today} bind:value={from} /></label>
			<label>Sampai<input type="date" name="sampai" max={data.today} bind:value={to} /></label>
			<label>Jenis<select name="arah" bind:value={direction}><option value="">Semua</option><option value="receive">Penjualan</option><option value="pay">Buyback</option></select></label>
			<label class="wide">Nomor invoice<input type="search" name="cari" maxlength="40" placeholder="J-20261225-001" bind:value={q} /></label>
			<button type="submit" class="secondary">Tampilkan</button>
			{#if audit.entries.length}<a class="download push" href={`/admin/audit-penjualan/unduh${link({})}`} download>Unduh CSV</a>{/if}
		</form>
		{#if problem}<p class="filter-problem" role="alert">{problem}</p>{/if}
		<p class="range-note">Periode {period}. Yang sudah dibayar menurut tanggal konfirmasi, selain itu menurut tanggal pengajuan.</p>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Perlu diperiksa</h2><p>{audit.total === 0 ? 'Belum ada invoice dalam periode ini.' : audit.flagged === 0 ? `Tidak ada tanda pada ${audit.total} invoice dalam periode ini.` : `${audit.flagged} dari ${audit.total} invoice mempunyai tanda. Pilih satu untuk menyaring daftar di bawah.`}</p></div></div>
			<ul class="checks">
				{#each checks as check (check.key)}{@const n = audit.counts[check.key]}<li>
					<a href={link({ periksa: audit.check === check.key ? '' : check.key })} class:none={n === 0} aria-current={audit.check === check.key ? 'true' : undefined} data-sveltekit-noscroll>
						<strong class="count {n ? check.tone : ''}">{n}</strong><span><b>{check.label}</b><small>{check.help}</small></span>
					</a>
				</li>{/each}
			</ul>
		</div>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Kas per hari</h2><p>{audit.days.length === 0 ? 'Belum ada pembayaran yang dikonfirmasi dalam periode ini.' : badDays ? `${badDays} hari belum ditutup atau berbeda dari rekap tutup kasnya.` : 'Semua hari yang sudah lewat cocok dengan rekap tutup kasnya.'} Selisih: uang diterima dikurangi dibayarkan.</p></div></div>
			{#if audit.days.length}<div class="table-wrap days"><table class="history-list labelled"><thead><tr><th>Tanggal</th><th class="num">Transaksi</th><th class="num">Selisih tunai</th><th class="num">Selisih transfer</th><th>Tutup kas</th></tr></thead><tbody>
				{#each audit.days as day (day.day)}<tr>
					<td class="row-cell"><a href={`/admin/tutup-kas?tanggal=${day.day}`}>{shortDate(day.day)}</a></td>
					<td class="num" data-label="Transaksi">{day.count}</td>
					<td class="num" data-label="Selisih tunai">{signed(day.net_cash)}{#if day.state === 'differs' && day.closed_net_cash !== null}<small>di rekap {signed(day.closed_net_cash)}</small>{/if}</td>
					<td class="num" data-label="Selisih transfer">{signed(day.net_transfer)}{#if day.state === 'differs' && day.closed_net_transfer !== null}<small>di rekap {signed(day.closed_net_transfer)}</small>{/if}</td>
					<td data-label="Tutup kas"><span class="badge {dayStates[day.state].tone}">{dayStates[day.state].label}</span></td>
				</tr>{/each}
			</tbody></table></div>{/if}
		</div>

		<div class="page-panel">
			<div class="panel-heading"><div><h2 id="daftar">Invoice</h2><p>{audit.check === 'any' ? 'Semua yang mempunyai tanda' : audit.check ? `Hanya: ${checkOf[audit.check as keyof typeof checkOf].label}` : 'Semua invoice'}{audit.direction ? `, ${directionName(audit.direction).toLowerCase()}` : ''}{audit.q ? `, nomor berisi ${audit.q}` : ''}. Terbaru di atas.</p></div>
				{#if filtered}<a class="clear" href={link({ periksa: '', arah: '', cari: '' })} data-sveltekit-noscroll>Hapus saringan</a>{:else if audit.flagged}<a class="clear" href={link({ periksa: 'any' })} data-sveltekit-noscroll>Hanya yang bertanda</a>{/if}</div>
			{#if audit.entries.length === 0}<p class="empty">{filtered ? 'Tidak ada invoice yang cocok dengan saringan ini.' : 'Belum ada invoice dalam periode ini.'}</p>{:else}
				<div class="table-wrap"><table class="history-list labelled"><thead><tr><th>Invoice</th><th>CS</th><th class="num">Total</th><th>Status</th><th>Tanda</th><th class="actions-head">Jejak</th></tr></thead><tbody>
					{#each audit.entries as entry (entry.id)}{@const open = opened === entry.id}
						<tr>
							<td class="row-cell"><strong>{entry.invoice_number}</strong><small>{directionName(entry.direction)} · {ticketLabel(entry.lane, entry.number)} · {dateTime(entry.at)}</small></td>
							<td class="cs" data-label="CS">{entry.cs_name}</td>
							<td class="num" data-label="Total">{rupiah(entry.total_rupiah)}{#if entry.method}<small>{methodName(entry.method)}</small>{/if}</td>
							<td data-label="Status"><span class="badge {statusTone[entry.status] ?? ''}">{statusNames[entry.status] ?? entry.status}</span></td>
							<td data-label="Tanda">{#if entry.checks.length}<span class="tags">{#each checks.filter((check) => entry.checks.includes(check.key)) as check (check.key)}<span class="tag {check.tone}">{check.label}</span>{/each}</span>{:else}<span class="ok">Tidak ada</span>{/if}</td>
							<td class="row-cell"><div class="row-actions"><button type="button" class="secondary" aria-expanded={open} aria-controls={`jejak-${entry.id}`} aria-label={`${open ? 'Tutup' : 'Lihat'} jejak ${entry.invoice_number}`} onclick={() => { opened = open ? null : entry.id; }}>{open ? 'Tutup' : 'Lihat'}</button></div></td>
						</tr>
						{#if open}<tr class="trail-row" id={`jejak-${entry.id}`}><td colspan="6" class="row-cell">
							<div class="trail">
								<ol>
									<li><b>Diajukan ke Finance</b><span>{dateTime(entry.submitted_at)} oleh {entry.cs_name}, rincian versi {entry.version}</span></li>
									<li class:missing={!entry.agreed_at}><b>Persetujuan pelanggan</b><span>{entry.agreed_at ? `Ditandatangani ${dateTime(entry.agreed_at)}` : 'Tidak tercatat untuk versi ini'}</span></li>
									{#each entry.events as event (event.created_at + event.action)}<li class:missing={event.action === 'cancelled'}><b>{event.action === 'confirmed' ? 'Pembayaran dikonfirmasi' : 'Konfirmasi dibatalkan'}</b><span>{dateTime(event.created_at)} oleh {event.actor_name}{event.method ? `, ${methodName(event.method).toLowerCase()}` : ''}{event.reference ? `, referensi ${event.reference}` : ''}{event.note ? `. ${event.note}` : ''}{event.reason ? `. Alasan: ${event.reason}` : ''}</span></li>{/each}
									{#if entry.status === 'paid'}
										<li class:missing={!entry.completed_at}><b>Pelayanan selesai</b><span>{entry.completed_at ? dateTime(entry.completed_at) : 'Belum diselesaikan CS'}</span></li>
										{#if entry.stock_sold}<li class:missing={!entry.completed_at || entry.stock_short > 0}><b>Stok</b><span>{stockState(entry)}{entry.completed_at && entry.stock_short ? `: ${entry.stock_short} dari ${entry.stock_sold} jenis barang` : ''}</span></li>{/if}
										<li class:missing={!entry.closed || entry.checks.includes('closing_differs')}><b>Tutup kas</b><span>{!entry.closed ? 'Belum ditutup' : entry.checks.includes('closing_differs') ? `Ditutup ${dateTime(entry.closed_at!)}, tetapi rekapnya berbeda` : `Ditutup ${dateTime(entry.closed_at!)}, sesuai`}</span></li>
									{:else if entry.status !== 'pending'}<li class="missing"><b>{statusNames[entry.status] ?? entry.status}</b><span>Invoice ini tidak berlaku dan tidak dihitung sebagai uang.{entry.cancel_reason ? ` Alasan: ${entry.cancel_reason}` : ''}</span></li>
									{:else}<li class="missing"><b>Menunggu konfirmasi Finance</b><span>Belum dihitung sebagai uang.</span></li>{/if}
								</ol>
								<div class="amounts">
									{#if data.viewer === 'finance' && entry.customer_name}<p>Pelanggan: <strong>{entry.customer_name}</strong></p>{/if}
									<dl>
										{#each entry.items as item, index (index)}<div><dt>{item.description}{#if item.formula !== null && item.formula !== item.amount}<small>Hitungan sistem {rupiah(item.formula)}. Alasan CS: {item.note ?? 'tidak ditulis'}</small>{/if}</dt><dd>{rupiah(item.amount)}</dd></div>{/each}
										{#if entry.discount_rupiah !== '0'}<div><dt>Diskon<small>{entry.discount_reason}</small></dt><dd>− {rupiah(entry.discount_rupiah)}</dd></div>{/if}
										<div class="sum"><dt>Total invoice</dt><dd>{rupiah(entry.total_rupiah)}</dd></div>
									</dl>
								</div>
							</div>
						</td></tr>{/if}
					{/each}
				</tbody></table></div>
				{#if data.paged || audit.nextCursor}<nav class="pages" aria-label="Halaman invoice">
					{#if data.paged}<a class="download" href={link({ setelah: '' })}>Kembali ke terbaru</a>{/if}
					{#if audit.nextCursor}<a class="download" href={link({ setelah: audit.nextCursor })}>50 berikutnya</a>{/if}
				</nav>{/if}
			{/if}
		</div>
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
	.download, .clear { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 8px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffdf6; color: #202b3a; font-weight: 650; text-decoration: none; }
	.download:hover, .clear:hover { background: #f5efe2; }
	/* The checks: a count beside its meaning, as rows of one list; choosing one filters the invoices. */
	.checks { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 4px 24px; margin: 0; padding: 0; list-style: none; }
	.checks a { display: grid; grid-template-columns: 44px minmax(0, 1fr); align-items: start; gap: 12px; height: 100%; padding: 10px; border-radius: 10px; color: #182332; text-decoration: none; }
	.checks a:hover { background: #f5efe2; }
	.checks a[aria-current] { background: #f6ecd0; }
	.checks b { display: block; font-weight: 650; }
	.checks small { display: block; margin-top: 2px; color: #526070; font-size: .8rem; line-height: 1.45; }
	.count { display: grid; place-items: center; min-height: 32px; border-radius: 8px; background: #ece9e2; color: #4c4a45; font-variant-numeric: tabular-nums; }
	.count.stop, .tag.stop { background: #f6dede; color: #8e1e1e; }
	.count.wait, .tag.wait { background: #f6ecd0; color: #5c4208; }
	.count.info, .tag.info { background: #dfe7f4; color: #24406f; }
	.cs { min-width: 6rem; }
	.tags { display: flex; flex-wrap: wrap; gap: 4px; }
	.tag { padding: 3px 9px; border-radius: 99px; font-size: .78rem; font-weight: 700; }
	.ok { color: #526070; font-size: .875rem; }
	.days { max-height: 420px; overflow-y: auto; }
	.days td a { white-space: nowrap; }
	.trail-row > td { background: #fbf8f0; }
	.trail { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 20px 40px; padding: 6px 0; }
	.trail ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
	.trail li { display: grid; grid-template-columns: 11rem minmax(0, 1fr); gap: 2px 14px; }
	.trail li b { color: #1f5f3a; font-weight: 650; } .trail li.missing b { color: #7a4b06; }
	.trail li span { color: #3f4b5a; overflow-wrap: anywhere; }
	.amounts p { margin: 0 0 10px; }
	.amounts dl { display: grid; gap: 8px; margin: 0; }
	.amounts dl div { display: flex; justify-content: space-between; gap: 16px; }
	.amounts dt { overflow-wrap: anywhere; } .amounts dt small { display: block; color: #526070; font-size: .8rem; }
	.amounts dd { margin: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.amounts .sum { padding-top: 8px; border-top: 1px solid #e0d6c0; font-weight: 700; }
	@container admin-content (max-width: 760px) { .trail { grid-template-columns: minmax(0, 1fr); } .trail li { grid-template-columns: minmax(0, 1fr); } }
	@container admin-content (max-width: 860px) { .tags { justify-content: flex-end; } }
</style>
