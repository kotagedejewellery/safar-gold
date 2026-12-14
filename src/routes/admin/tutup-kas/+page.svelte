<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext, onMount, tick } from 'svelte';
	import { serviceDate } from '../../../lib/customer-format';
	import { page } from '$app/state';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	let { data } = $props();
	type Line = { invoice_number: string; direction: 'receive' | 'pay'; method: 'cash' | 'transfer'; total_rupiah: string; lane: 'lm' | 'perhiasan'; number: number; reference: string | null; actor_name: string; confirmed_at: string };
	type Day = { id: string | null; date: string; closed: boolean; closable: boolean; receive_count: number; pay_count: number; receive_cash: string; receive_transfer: string; pay_cash: string; pay_transfer: string;
		pending_count: number; lines: Line[] | null; note: string | null; closed_at: string | null; closed_by_name: string | null };

	const finance = $derived(data.user.role === 'finance');
	const totals = 'id date closed closable receive_count pay_count receive_cash receive_transfer pay_cash pay_transfer pending_count note closed_at closed_by_name';
	const dayQuery = `query($date: String) { financeCashDay(date: $date) { ${totals} lines { invoice_number direction method total_rupiah lane number reference actor_name confirmed_at } } }`;
	const historyQuery = `{ financeCashClosings { ${totals} } }`;
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	const rupiah = (digits: string | bigint) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const net = (day: Day) => BigInt(day.receive_cash) - BigInt(day.pay_cash);
	const signed = (value: bigint) => value < 0n ? `− ${rupiah(-value)}` : rupiah(value);
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
	const time = (value: string) => new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	const longDate = (value: string) => new Date(`${value}T00:00:00+07:00`).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	const ticket = (line: Line) => `${line.lane === 'lm' ? 'LM' : 'P'}-${String(line.number).padStart(3, '0')}`;
	const methodName = (method: string) => method === 'transfer' ? 'Transfer' : 'Tunai';

	// The dashboard links an unclosed earlier day here (?tanggal=YYYY-MM-DD).
	const requested = page.url.searchParams.get('tanggal');
	let date = $state(requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested <= today ? requested : today);
	let day = $state<Day | null>(null), history = $state<Day[]>([]);
	let loading = $state(true), loadError = $state('');
	let note = $state(''), busy = $state(false), message = $state(''), actionError = $state('');
	let closeId: string | null = null;

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Request failed');
		return result.data;
	}
	let loadVersion = 0;
	async function load() {
		const version = ++loadVersion;
		loading = !day; loadError = '';
		try {
			const [selected, list] = await Promise.all([graphql(dayQuery, { date }), graphql(historyQuery)]);
			if (version !== loadVersion) return;
			day = selected.financeCashDay; history = list.financeCashClosings;
		} catch { if (version === loadVersion) loadError = 'Data kas tidak dapat dimuat. Periksa koneksi, lalu muat ulang.'; }
		finally { if (version === loadVersion) loading = false; }
	}
	let dayHeading = $state<HTMLHeadingElement>();
	function show(value: string) { date = value; day = null; message = ''; actionError = ''; closeId = null; return load(); }
	// Lihat in the history swaps the recap above, so the view moves there and focus follows.
	async function showFromHistory(value: string) {
		await show(value);
		await tick();
		dayHeading?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		dayHeading?.focus({ preventScroll: true });
	}

	const results: Record<string, string> = {
		closed: 'Kas ditutup. Rekap ini tidak dapat diubah lagi.',
		already_closed: 'Kas hari ini sudah ditutup petugas lain. Rekap yang tersimpan ditampilkan.',
		future_date: 'Tanggal belum tiba, jadi kas belum dapat ditutup.'
	};
	async function closeDay() {
		if (!day || busy || day.closed) return;
		actionError = ''; message = '';
		const pending = day.pending_count ? ` ${day.pending_count} pembayaran masih menunggu konfirmasi dan tidak ikut dalam rekap ini.` : '';
		if (!closeId && !(await confirmAction(`Tutup kas ${longDate(day.date)}?${pending} Setelah ditutup, rekap tidak dapat diubah dan konfirmasi pada tanggal ini tidak dapat dicatat atau dibatalkan.`))) return;
		busy = true; closeId ??= crypto.randomUUID();
		try {
			const result = (await graphql('mutation($id: ID!, $date: String!, $note: String) { closeCashDay(id: $id, date: $date, note: $note) { status } }', { id: closeId, date: day.date, note: note.trim() || null })).closeCashDay as { status: string };
			closeId = null; note = '';
			message = results[result.status] ?? 'Status kas berubah. Periksa rekap terbaru.';
			await load();
		} catch { actionError = 'Hasilnya belum dapat dipastikan. Tekan tombol yang sama sekali lagi; kas tidak akan ditutup dua kali.'; }
		finally { busy = false; }
	}

	// The CSV holds what the screen shows, without customer data; Excel opens it with the UTF-8 mark.
	function downloadCsv() {
		if (!day?.lines) return;
		const cell = (value: string | number | null) => `"${String(value ?? '').replaceAll('"', '""')}"`;
		const rows = [['Invoice', 'Antrean', 'Arah', 'Metode', 'Total (Rp)', 'Referensi', 'Dikonfirmasi oleh', 'Waktu konfirmasi'],
			...day.lines.map((line) => [line.invoice_number, ticket(line), line.direction === 'receive' ? 'Terima' : 'Bayar', methodName(line.method), line.total_rupiah, line.reference, line.actor_name, when(line.confirmed_at)])];
		const url = URL.createObjectURL(new Blob(['﻿' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
		const link = Object.assign(document.createElement('a'), { href: url, download: `tutup-kas-${day.date}${day.closed ? '' : '-sementara'}.csv` });
		link.click();
		URL.revokeObjectURL(url);
	}

	onMount(() => { void load(); });
</script>

<svelte:head><title>Tutup kas — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(note)}>
	<section class="admin-workspace">
		<h1>Tutup kas</h1>
		<p>{finance ? 'Periksa rekap pembayaran yang dikonfirmasi pada satu tanggal, lalu tutup kasnya. Rekap yang sudah ditutup tidak dapat diubah atau dibuka kembali.' : 'Lihat rekap kas harian yang ditutup Finance. Hanya Finance yang dapat menutup kas.'}</p>

		<div class="page-panel">
			<div class="toolbar">
				<label class="date">Tanggal<input type="date" max={today} value={date} onchange={(event) => event.currentTarget.value && show(event.currentTarget.value)} /></label>
				<div class="tools">
					<button type="button" class="secondary" disabled={loading} onclick={() => load()}>Muat ulang</button>
					{#if day?.lines?.length}<button type="button" class="secondary" onclick={downloadCsv}>Unduh CSV</button>{/if}
					{#if day?.closed}<button type="button" class="secondary" onclick={() => window.print()}>Cetak</button>{/if}
				</div>
			</div>
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
			{#if loading && !day}<p>Memuat rekap…</p>
			{:else if day}
				<div class="day-head">
					<h2 bind:this={dayHeading} tabindex="-1">{longDate(day.date)}</h2>
					{#if day.closed}<span class="state closed">Ditutup</span>{:else}<span class="state open">Belum ditutup</span>{/if}
				</div>
				{#if day.closed}<p class="closed-by">Ditutup {day.closed_by_name}, {when(day.closed_at!)}{#if day.note}<span class="note">Catatan: {day.note}</span>{/if}</p>
				{:else}<p class="closed-by">Angka di bawah masih dapat berubah sampai kas ditutup.</p>{/if}

				<div class="figures" aria-live="polite">
					<section class="group cash" aria-labelledby="group-cash"><h3 id="group-cash">Tunai</h3>
						<div class="figure"><span>Diterima</span><strong>{rupiah(day.receive_cash)}</strong></div>
						<div class="figure"><span>Dibayarkan</span><strong>{rupiah(day.pay_cash)}</strong></div>
						<div class="figure key"><span>Selisih tunai</span><strong>{signed(net(day))}</strong><small>diterima tunai dikurangi dibayarkan tunai</small></div>
					</section>
					<section class="group" aria-labelledby="group-transfer"><h3 id="group-transfer">Transfer</h3>
						<div class="figure"><span>Diterima</span><strong>{rupiah(day.receive_transfer)}</strong></div>
						<div class="figure"><span>Dibayarkan</span><strong>{rupiah(day.pay_transfer)}</strong></div>
					</section>
				</div>
				<p class="counts">{day.receive_count} penerimaan dari pelanggan, {day.pay_count} pembayaran kepada pelanggan.</p>
				{#if day.pending_count}<div class="pending" role="status"><p><strong>{day.pending_count} pembayaran {day.closed ? 'masih menunggu konfirmasi saat kas ditutup' : 'masih menunggu konfirmasi'}</strong> dan tidak ikut dalam rekap ini.{day.closed ? '' : ' Konfirmasi yang dicatat setelah kas ditutup tidak masuk ke tanggal ini.'}</p>{#if !day.closed}<a href="/admin/pembayaran">Buka pembayaran menunggu</a>{/if}</div>{/if}

				{#if day.lines?.length}
					<div class="table-wrap"><table class="cash-table"><thead><tr><th>Invoice</th><th>Antrean</th><th>Arah</th><th>Metode</th><th class="amount">Total</th><th>Dikonfirmasi</th></tr></thead><tbody>
						{#each day.lines as line (line.invoice_number)}<tr>
							<td><strong>{line.invoice_number}</strong></td>
							<td>{ticket(line)}</td>
							<td><span class="direction {line.direction}">{line.direction === 'receive' ? 'Diterima' : 'Dibayarkan'}</span></td>
							<td>{methodName(line.method)}{#if line.reference}<small>Ref. {line.reference}</small>{/if}</td>
							<td class="amount">{rupiah(line.total_rupiah)}</td>
							<td>{time(line.confirmed_at)}<small>{line.actor_name}</small></td>
						</tr>{/each}
					</tbody></table></div>
				{:else}<p class="empty">Tidak ada pembayaran yang dikonfirmasi pada tanggal ini.</p>{/if}

				{#if message}<p class="success" role="status">{message}</p>{/if}
				{#if actionError}<p class="error" role="alert">{actionError}</p>{/if}
				{#if finance && !day.closed && day.closable}
					<form class="close-form" aria-labelledby="close-title" onsubmit={(event) => { event.preventDefault(); void closeDay(); }}>
						<h3 id="close-title">Tutup kas {longDate(day.date)}</h3>
						<p class="close-reminder">Pastikan uang tunai di laci sesuai Selisih tunai: <strong>{signed(net(day))}</strong>.</p>
						<label>Catatan (opsional)<textarea maxlength="500" rows="2" placeholder="Contoh: uang tunai di laci cocok" bind:value={note} disabled={busy}></textarea></label>
						<button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Tutup kas tanggal ini'}</button>
					</form>
				{/if}
			{/if}
		</div>

		<div class="page-panel history">
			<h2>Riwayat tutup kas</h2>
			{#if history.length === 0}<p class="empty">Belum ada kas yang ditutup.</p>
			{:else}
				<div class="table-wrap"><table class="history-table"><thead><tr><th>Tanggal</th><th class="amount">Diterima</th><th class="amount">Dibayarkan</th><th class="amount">Selisih tunai</th><th>Ditutup oleh</th><th class="actions-head">Tindakan</th></tr></thead><tbody>
					{#each history as closing (closing.id)}<tr>
						<td><strong>{serviceDate(closing.date)}</strong></td>
						<td class="amount">{rupiah(BigInt(closing.receive_cash) + BigInt(closing.receive_transfer))}</td>
						<td class="amount">{rupiah(BigInt(closing.pay_cash) + BigInt(closing.pay_transfer))}</td>
						<td class="amount">{signed(net(closing))}</td>
						<td>{closing.closed_by_name}<small>{when(closing.closed_at!)}</small></td>
						<td><div class="row-actions"><button type="button" class="secondary" aria-label={`Lihat tutup kas ${closing.date}`} onclick={() => showFromHistory(closing.date)}>Lihat</button></div></td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	p { color: #526070; line-height: 1.5; }
	button { min-height: 44px; padding: 8px 16px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	h2 { margin: 0; color: #182332; font-size: 1.15rem; font-variant-numeric: lining-nums tabular-nums; }
	h2 { scroll-margin-top: 120px; }
	h2:focus { outline: none; } h2:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; }
	.toolbar { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin-bottom: 20px; }
	.tools { display: flex; flex-wrap: wrap; gap: 12px; }
	.date { display: grid; gap: 4px; margin-right: auto; color: #202b3a; font-size: .85rem; font-weight: 650; }
	.date input { min-height: 44px; padding: 8px 10px; font: inherit; }
	.day-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
	.state { padding: 3px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; }
	.state.closed { background: #dcefe2; color: #1f5f3a; }
	.state.open { background: #f6ecd0; color: #6b4e0c; }
	.closed-by { margin: 6px 0 16px; font-size: .9rem; overflow-wrap: anywhere; }
	.closed-by .note { display: block; }
	.figures { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 16px; }
	.group { display: grid; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); gap: 12px; align-content: start; } .group.cash { --cols: 3; }
	.group h3 { grid-column: 1 / -1; margin: 0; color: #182332; font-size: .95rem; }
	.figure { display: grid; align-content: start; gap: 4px; padding: 14px 16px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; }
	.figure span { color: #526070; font-size: .85rem; font-weight: 650; }
	.figure strong { color: #182332; font-size: 1.2rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.figure small { color: #526070; font-size: .78rem; }
	.figure.key { border-color: #182332; background: #182332; } .figure.key span, .figure.key small { color: #e7c77f; } .figure.key strong { color: #fffcf5; font-size: 1.35rem; }
	.counts { margin: 14px 0 16px; font-size: .9rem; }
	.pending { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin: 0 0 16px; padding: 12px 16px; border: 1px solid #e2c873; border-radius: 10px; background: #f6ecd0; }
	.pending p { margin: 0; color: #5c4208; } .pending strong { color: #4a3406; }
	.pending a { color: #182332; font-weight: 700; text-underline-offset: 4px; } .pending a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	td small { display: block; color: #526070; font-size: .8rem; }
	.cash-table td strong { white-space: nowrap; }
	.figure strong { white-space: nowrap; }
	.admin-workspace.admin-workspace :is(.cash-table, .history-table) :is(th, td).amount { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
	th.actions-head { text-align: right; }
	.row-actions { display: flex; justify-content: flex-end; }
	.admin-workspace .row-actions button.secondary { min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.direction { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; white-space: nowrap; }
	.direction.receive { background: #dfe7f4; color: #24406f; }
	.direction.pay { background: #f3e3d3; color: #6a3b12; }
	.close-form { display: grid; gap: 12px; max-width: 560px; margin-top: 20px; padding-top: 18px; border-top: 1px solid #e9e1d2; }
	.close-form h3 { margin: 0; color: #182332; font-size: 1rem; font-variant-numeric: lining-nums; }
	.close-reminder { margin: 0; } .close-reminder strong { color: #182332; font-variant-numeric: tabular-nums; }
	.close-form label { display: grid; gap: 6px; color: #202b3a; font-weight: 650; }
	textarea { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid #bfc6ce; border-radius: 8px; background: #fff; font: inherit; }
	.close-form button { justify-self: start; min-height: 48px; }
	.history { margin-top: 24px; }
	.history h2 { margin-bottom: 14px; }
	.error, .success { padding: 10px 14px; border-radius: 8px; }
	.error { border: 1px solid #dca8a8; color: #8e1e1e; background: #fff7f7; }
	.success { border: 1px solid #a9c5ab; color: #28542e; background: #f4fbf4; }
	@container admin-content (max-width: 1000px) { .figures { grid-template-columns: minmax(0, 1fr); } }
	@container admin-content (max-width: 560px) { .group.cash { --cols: 2; } .figure.key { grid-column: 1 / -1; } .figure { padding: 12px 14px; } .figure strong { font-size: 1.05rem; } .figure.key strong { font-size: 1.3rem; } }
	@media (max-width: 720px) {
		.toolbar { display: grid; grid-template-columns: minmax(0, 1fr); } .date { margin-right: 0; }
	}
	/* Rows become cards once the columns no longer fit the content width (tablets with the drawer, phones). */
	@container admin-content (max-width: 800px) {
		.cash-table thead, .history-table thead { display: none; }
		.cash-table tr, .history-table tr { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 12px 14px; border-bottom: 1px solid #eeeae2; }
		.admin-workspace.admin-workspace :is(.cash-table, .history-table) td { padding: 0; border: 0; }
		.cash-table td:nth-child(5) { grid-row: 1; grid-column: 2; }
		.cash-table td:nth-child(3) { grid-column: 2; justify-self: end; }
		.history-table td:nth-child(2), .history-table td:nth-child(3) { display: none; }
		.history-table td:nth-child(4) { grid-row: 1; grid-column: 2; }
		.history-table td:last-child { grid-column: 2; }
	}
	@media print { :global(body) { background: #fff; } .toolbar, .history, .close-form { display: none; } }
</style>
