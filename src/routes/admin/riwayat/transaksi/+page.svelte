<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat.css';
	import { onMount } from 'svelte';
	import { daysBefore, downloadCsv, graphql, rangeProblem, rupiah, shortDate, ticketLabel, today, dateTime } from '../riwayat';
	let { data } = $props();
	type Request = { id: string; invoice_number: string; direction: 'receive' | 'pay'; total_rupiah: string; submitted_at: string; lane: 'lm' | 'perhiasan'; number: number; service_date: string;
		owner_name: string; status: string; customer_name: string | null; agreed_method: string | null; last_event: { action: string; method: string | null; actor_name: string; created_at: string } | null };
	type Summary = { count: number; paid: number; receive_rupiah: string; pay_rupiah: string };

	const finance = $derived(data.user.role === 'finance');
	const statusNames: Record<string, string> = { pending: 'Menunggu', paid: 'Dibayar', outdated: 'Rincian berubah', replaced: 'Diganti', service_cancelled: 'Pelayanan dibatalkan', payout_changed: 'Rekening berubah' };
	const statusTone: Record<string, string> = { pending: 'wait', paid: 'good', payout_changed: 'wait' };
	const methodName = (method: string | null) => method === 'transfer' ? 'Transfer' : method === 'cash' ? 'Tunai' : '–';

	let to = $state(today()), from = $state(daysBefore(today(), 29)), status = $state(''), direction = $state(''), method = $state('');
	let requests = $state<Request[]>([]), summary = $state<Summary | null>(null);
	let cursors = $state<(string | null)[]>([null]), nextCursor = $state<string | null>(null);
	let loading = $state(true), loadError = $state(''), problem = $state(''), exporting = $state(false);
	let shown = $state({ from: '', to: '' });

	const query = `query($from: String, $to: String, $status: String, $direction: String, $method: String, $after: ID) { paymentHistory(from: $from, to: $to, status: $status, direction: $direction, method: $method, after: $after) {
		requests { id invoice_number direction total_rupiah submitted_at lane number service_date owner_name status customer_name agreed_method last_event { action method actor_name created_at } } nextCursor summary { count paid receive_rupiah pay_rupiah } from to } }`;
	const variables = (after: string | null) => ({ from, to, status: status || null, direction: direction || null, method: method || null, after });
	let request = 0;
	async function load(next: (string | null)[]) {
		problem = rangeProblem(from, to);
		if (problem) return;
		const mine = ++request;
		loading = true; loadError = '';
		try {
			const result = (await graphql<{ paymentHistory: { requests: Request[]; nextCursor: string | null; summary: Summary; from: string; to: string } }>(query, variables(next[next.length - 1]))).paymentHistory;
			if (mine !== request) return;
			requests = result.requests; nextCursor = result.nextCursor; summary = result.summary; cursors = next; shown = { from: result.from, to: result.to };
		} catch { if (mine === request) { requests = []; nextCursor = null; loadError = 'Riwayat transaksi tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (mine === request) loading = false; }
	}
	// The CSV leaves out the customer's name and account, as the cash closing CSV does.
	async function exportCsv() {
		exporting = true; loadError = '';
		try {
			const rows: Request[] = [];
			let after: string | null = null;
			do {
				const page: { requests: Request[]; nextCursor: string | null } = (await graphql<{ paymentHistory: { requests: Request[]; nextCursor: string | null } }>(query, variables(after))).paymentHistory;
				rows.push(...page.requests); after = page.nextCursor;
			} while (after && rows.length < 5000);
			downloadCsv(`riwayat-transaksi-${shown.from}-${shown.to}.csv`, ['Diajukan', 'Invoice', 'Antrean', 'CS', 'Arah', 'Total', 'Status', 'Metode', 'Dikonfirmasi oleh', 'Waktu konfirmasi'],
				rows.map((row) => [row.submitted_at, row.invoice_number, ticketLabel(row.lane, row.number), row.owner_name, row.direction === 'receive' ? 'Diterima' : 'Dibayarkan', row.total_rupiah,
					statusNames[row.status] ?? row.status, row.status === 'paid' ? methodName(row.last_event?.method ?? null) : null, row.status === 'paid' ? row.last_event?.actor_name ?? null : null, row.status === 'paid' ? row.last_event?.created_at ?? null : null]));
		} catch { loadError = 'File CSV belum dapat dibuat. Periksa koneksi dan coba lagi.'; }
		finally { exporting = false; }
	}
	onMount(() => { void load([null]); });
</script>

<svelte:head><title>Riwayat transaksi — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Riwayat transaksi</h1>
		<p>Semua pengajuan pembayaran menurut tanggal diajukan, dalam setiap status. {finance ? 'Lihat membuka rinciannya di Pembayaran.' : 'Nama dan rekening pelanggan tidak ditampilkan untuk admin.'}</p>

		<form class="filter-bar" onsubmit={(event) => { event.preventDefault(); void load([null]); }}>
			<label>Dari<input type="date" max={to || today()} bind:value={from} /></label>
			<label>Sampai<input type="date" max={today()} bind:value={to} /></label>
			<label>Status<select bind:value={status}><option value="">Semua status</option>{#each Object.entries(statusNames) as [value, label] (value)}<option {value}>{label}</option>{/each}</select></label>
			<label>Arah<select bind:value={direction}><option value="">Semua arah</option><option value="receive">Diterima (penjualan)</option><option value="pay">Dibayarkan (buyback)</option></select></label>
			<label>Metode<select bind:value={method}><option value="">Semua metode</option><option value="cash">Tunai</option><option value="transfer">Transfer</option></select></label>
			<button type="submit" disabled={loading}>Tampilkan</button>
			<button type="button" class="secondary push" disabled={loading || exporting || !requests.length} onclick={exportCsv}>{exporting ? 'Menyiapkan…' : 'Unduh CSV'}</button>
		</form>
		{#if problem}<p class="filter-problem" role="alert">{problem}</p>{/if}
		{#if method}<p class="range-note">Filter metode hanya menampilkan pengajuan yang sudah dibayar dengan metode itu.</p>{/if}

		{#if summary}<div class="totals" aria-live="polite">
			<div class="figure"><span>Pengajuan</span><strong>{summary.count}</strong><small>{shortDate(shown.from)} – {shortDate(shown.to)}</small></div>
			<div class="figure"><span>Dibayar</span><strong>{summary.paid}</strong></div>
			<div class="figure"><span>Diterima dari pelanggan</span><strong>{rupiah(summary.receive_rupiah)}</strong><small>pengajuan yang dibayar</small></div>
			<div class="figure"><span>Dibayarkan ke pelanggan</span><strong>{rupiah(summary.pay_rupiah)}</strong><small>pengajuan yang dibayar</small></div>
		</div>{/if}

		<div class="page-panel">
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
			{#if loading}<p>Memuat riwayat…</p>
			{:else if requests.length === 0}<p class="empty">Tidak ada pengajuan yang cocok dengan filter ini.</p>
			{:else}
				<div class="table-wrap"><table class="history-list"><thead><tr><th>Invoice</th><th>Antrean</th><th>CS</th><th>Arah</th><th class="num">Total</th><th>Status</th><th class="actions-head">Tindakan</th></tr></thead><tbody>
					{#each requests as row (row.id)}<tr>
						<td><strong>{row.invoice_number}</strong><small>{dateTime(row.submitted_at)}</small></td>
						<td>{ticketLabel(row.lane, row.number)}{#if row.customer_name}<small>{row.customer_name}</small>{/if}</td>
						<td>{row.owner_name}</td>
						<td><span class="badge {row.direction === 'receive' ? 'in' : 'out'}">{row.direction === 'receive' ? 'Diterima' : 'Dibayarkan'}</span></td>
						<td class="num" data-side>{rupiah(row.total_rupiah)}</td>
						<td><span class="badge {statusTone[row.status] ?? ''}">{statusNames[row.status] ?? row.status}</span>{#if row.status === 'paid' && row.last_event}<small>{methodName(row.last_event.method)}, {row.last_event.actor_name}</small>{/if}</td>
						<td class="row-cell"><div class="row-actions"><a href={`/admin/pembayaran?buka=${row.id}`} aria-label={`Lihat ${row.invoice_number}`}>Lihat</a><a href={`/admin/pembayaran/${row.id}/invoice`} target="_blank" rel="noopener" aria-label={`Invoice internal ${row.invoice_number}`}>Invoice</a></div></td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
			{#if cursors.length > 1 || nextCursor}<nav class="pages" aria-label="Halaman riwayat transaksi">
				<button type="button" class="secondary" disabled={loading || cursors.length === 1} onclick={() => load(cursors.slice(0, -1))}>Halaman sebelumnya</button>
				<span>Halaman {cursors.length}</span>
				<button type="button" class="secondary" disabled={loading || !nextCursor} onclick={() => nextCursor && load([...cursors, nextCursor])}>Halaman berikutnya</button>
			</nav>{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
</style>
