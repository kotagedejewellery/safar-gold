<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat.css';
	import { onMount } from 'svelte';
	import QueueHistory from '../../antrean/QueueHistory.svelte';
	import { clock, daysBefore, downloadCsv, graphql, rangeProblem, rupiah, shortDate, ticketLabel, today } from '../riwayat';
	let { data } = $props();
	type Entry = { ticket_id: string; service_date: string; lane: 'lm' | 'perhiasan'; number: number; status: string; started_at: string | null; completed_at: string | null; cancelled_at: string | null;
		cancel_reason: string | null; intent: 'customer_buys' | 'customer_sells' | null; owner_name: string | null; call_name: string | null; payment_id: string | null; invoice_number: string | null;
		total_rupiah: string | null; direction: 'receive' | 'pay' | null; paid: boolean };
	type Summary = { total: number; completed: number; cancelled: number; open: number; not_served: number };

	const cs = $derived(data.user.role === 'cs');
	const statusNames: Record<string, string> = { completed: 'Selesai', cancelled: 'Dibatalkan', open: 'Belum selesai', absent: 'Tidak hadir', ticket_cancelled: 'Nomor dibatalkan', called: 'Dipanggil', waiting: 'Menunggu' };
	const statusTone: Record<string, string> = { completed: 'good', cancelled: 'stop', open: 'wait', called: 'wait', waiting: 'wait' };
	const intentName = (intent: Entry['intent']) => intent === 'customer_buys' ? 'Pelanggan membeli' : intent === 'customer_sells' ? 'Pelanggan menjual' : '–';

	let to = $state(today()), from = $state(daysBefore(today(), 29)), status = $state(''), lane = $state(''), owner = $state('');
	let entries = $state<Entry[]>([]), summary = $state<Summary | null>(null), owners = $state<{ id: string; name: string }[]>([]);
	let cursors = $state<(string | null)[]>([null]), nextCursor = $state<string | null>(null);
	let loading = $state(true), loadError = $state(''), problem = $state(''), exporting = $state(false);
	let shown = $state({ from: '', to: '' });

	const fields = 'entries { ticket_id service_date lane number status started_at completed_at cancelled_at cancel_reason intent owner_name call_name payment_id invoice_number total_rupiah direction paid } nextCursor summary { total completed cancelled open not_served } owners { id name } from to';
	const query = `query($from: String, $to: String, $status: String, $lane: String, $owner: ID, $after: ID) { serviceHistory(from: $from, to: $to, status: $status, lane: $lane, owner: $owner, after: $after) { ${fields} } }`;
	const variables = (after: string | null) => ({ from, to, status: status || null, lane: lane || null, owner: owner || null, after });
	let request = 0;
	async function load(next: (string | null)[]) {
		problem = rangeProblem(from, to);
		if (problem) return;
		const mine = ++request;
		loading = true; loadError = '';
		try {
			const result = (await graphql<{ serviceHistory: { entries: Entry[]; nextCursor: string | null; summary: Summary; owners: { id: string; name: string }[]; from: string; to: string } }>(query, variables(next[next.length - 1]))).serviceHistory;
			if (mine !== request) return;
			entries = result.entries; nextCursor = result.nextCursor; summary = result.summary; owners = result.owners; cursors = next; shown = { from: result.from, to: result.to };
		} catch { if (mine === request) { entries = []; nextCursor = null; loadError = 'Riwayat pelayanan tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (mine === request) loading = false; }
	}
	// Every page of the current filter, for the CSV; the CS's own file carries the call name, the admin's does not.
	async function exportCsv() {
		exporting = true; loadError = '';
		try {
			const rows: Entry[] = [];
			let after: string | null = null;
			do {
				const page: { entries: Entry[]; nextCursor: string | null } = (await graphql<{ serviceHistory: { entries: Entry[]; nextCursor: string | null } }>(query, variables(after))).serviceHistory;
				rows.push(...page.entries); after = page.nextCursor;
			} while (after && rows.length < 5000);
			downloadCsv(`riwayat-pelayanan-${shown.from}-${shown.to}.csv`, ['Tanggal', 'Antrean', ...(cs ? ['Nama panggilan'] : ['CS']), 'Jenis', 'Status', 'Alasan batal', 'Invoice', 'Total', 'Dibayar'],
				rows.map((entry) => [entry.service_date, ticketLabel(entry.lane, entry.number), cs ? entry.call_name : entry.owner_name, entry.intent ? intentName(entry.intent) : null, statusNames[entry.status] ?? entry.status,
					entry.cancel_reason, entry.invoice_number, entry.total_rupiah, entry.invoice_number ? (entry.paid ? 'Ya' : 'Belum') : null]));
		} catch { loadError = 'File CSV belum dapat dibuat. Periksa koneksi dan coba lagi.'; }
		finally { exporting = false; }
	}

	let sheet = $state<HTMLDialogElement>(), historyFor = $state<Entry | null>(null);
	function showHistory(entry: Entry) { historyFor = entry; sheet?.showModal(); }
	const graphqlAny = (text: string, vars: Record<string, unknown> = {}) => graphql<any>(text, vars);
	onMount(() => { void load([null]); });
</script>

<svelte:head><title>Riwayat pelayanan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Riwayat pelayanan</h1>
		<p>{cs ? 'Sesi yang Anda tangani, dari semua tanggal dalam rentang yang dipilih. Buka sesi untuk melihat rinciannya.' : 'Semua nomor antrean dengan CS dan hasil pelayanannya. Identitas pelanggan tidak ditampilkan untuk admin.'}</p>

		<form class="filter-bar" onsubmit={(event) => { event.preventDefault(); void load([null]); }}>
			<label>Dari<input type="date" max={to || today()} bind:value={from} /></label>
			<label>Sampai<input type="date" max={today()} bind:value={to} /></label>
			<label>Status<select bind:value={status}><option value="">Semua status</option>{#each Object.entries(statusNames) as [value, label] (value)}{#if !cs || ['completed', 'cancelled', 'open'].includes(value)}<option {value}>{label}</option>{/if}{/each}</select></label>
			<label>Jalur<select bind:value={lane}><option value="">Semua jalur</option><option value="lm">LM</option><option value="perhiasan">Perhiasan</option></select></label>
			{#if !cs}<label class="grow">CS<select bind:value={owner}><option value="">Semua CS</option>{#each owners as entry (entry.id)}<option value={entry.id}>{entry.name}</option>{/each}</select></label>{/if}
			<button type="submit" disabled={loading}>Tampilkan</button>
			<button type="button" class="secondary push" disabled={loading || exporting || !entries.length} onclick={exportCsv}>{exporting ? 'Menyiapkan…' : 'Unduh CSV'}</button>
		</form>
		{#if problem}<p class="filter-problem" role="alert">{problem}</p>{/if}

		{#if summary}<div class="totals" aria-live="polite">
			<div class="figure"><span>{cs ? 'Sesi' : 'Nomor antrean'}</span><strong>{summary.total}</strong><small>{shortDate(shown.from)} – {shortDate(shown.to)}</small></div>
			<div class="figure"><span>Selesai</span><strong>{summary.completed}</strong></div>
			<div class="figure"><span>Dibatalkan</span><strong>{summary.cancelled}</strong></div>
			<div class="figure"><span>Belum selesai</span><strong>{summary.open}</strong><small>sesi yang belum diselesaikan atau dibatalkan</small></div>
			{#if !cs}<div class="figure"><span>Tidak dilayani</span><strong>{summary.not_served}</strong><small>menunggu, tidak hadir atau nomor dibatalkan</small></div>{/if}
		</div>{/if}

		<div class="page-panel">
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
			{#if loading}<p>Memuat riwayat…</p>
			{:else if entries.length === 0}<p class="empty">Tidak ada {cs ? 'sesi' : 'nomor antrean'} yang cocok dengan filter ini.</p>
			{:else}
				<div class="table-wrap"><table class="history-list"><thead><tr><th>Antrean</th><th>{cs ? 'Pelanggan' : 'CS'}</th><th>Jenis</th><th>Status</th><th class="num">Transaksi</th><th class="actions-head">Tindakan</th></tr></thead><tbody>
					{#each entries as entry (entry.ticket_id)}<tr>
						<td><strong>{ticketLabel(entry.lane, entry.number)}</strong><small>{shortDate(entry.service_date)}{entry.started_at ? `, mulai ${clock(entry.started_at)}` : ''}</small></td>
						<td>{(cs ? entry.call_name : entry.owner_name) ?? '–'}</td>
						<td>{intentName(entry.intent)}</td>
						<td data-side><span class="badge {statusTone[entry.status] ?? ''}">{statusNames[entry.status] ?? entry.status}</span>{#if entry.cancel_reason}<small>{entry.cancel_reason}</small>{/if}</td>
						<td class="num">{#if entry.invoice_number}{rupiah(entry.total_rupiah ?? '0')}<small>{entry.invoice_number}, {entry.paid ? 'dibayar' : 'belum dibayar'}</small>{:else}–{/if}</td>
						<td class="row-cell"><div class="row-actions">
							{#if cs}<a href={`/admin/antrean?sesi=${entry.ticket_id}`} aria-label={`Buka sesi ${ticketLabel(entry.lane, entry.number)}`}>Buka sesi</a>
							{:else}
								{#if entry.payment_id}<a href={`/admin/pembayaran?buka=${entry.payment_id}`} aria-label={`Lihat pembayaran ${entry.invoice_number}`}>Pembayaran</a>{/if}
								{#if entry.status === 'open'}<a href={`/admin/pengalihan-sesi?tanggal=${entry.service_date}&jalur=${entry.lane}&nomor=${entry.number}`} aria-label={`Alihkan ${ticketLabel(entry.lane, entry.number)}`}>Alihkan</a>{/if}
							{/if}
							<button type="button" class="secondary" onclick={() => showHistory(entry)} aria-label={`Riwayat nomor ${ticketLabel(entry.lane, entry.number)}`}>Riwayat nomor</button>
						</div></td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
			{#if cursors.length > 1 || nextCursor}<nav class="pages" aria-label="Halaman riwayat pelayanan">
				<button type="button" class="secondary" disabled={loading || cursors.length === 1} onclick={() => load(cursors.slice(0, -1))}>Halaman sebelumnya</button>
				<span>Halaman {cursors.length}</span>
				<button type="button" class="secondary" disabled={loading || !nextCursor} onclick={() => nextCursor && load([...cursors, nextCursor])}>Halaman berikutnya</button>
			</nav>{/if}
		</div>

		<dialog class="history-sheet" bind:this={sheet} aria-labelledby="queue-history-title" onclose={() => historyFor = null}>
			<button type="button" class="secondary sheet-close" onclick={() => sheet?.close()}>Tutup</button>
			{#if historyFor}{#key historyFor.ticket_id}<QueueHistory ticketId={historyFor.ticket_id} ticketNumber={ticketLabel(historyFor.lane, historyFor.number)} graphql={graphqlAny} />{/key}{/if}
		</dialog>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	.history-sheet { position: fixed; inset: 0 0 0 auto; width: min(440px, 100vw); max-width: 100vw; height: 100dvh; max-height: 100dvh; margin: 0; padding: 28px 24px; border: 0; border-left: 1px solid #e9e1d2; background: #fffcf6; box-shadow: -16px 0 40px #18233226; overflow-y: auto; }
	.history-sheet::backdrop { background: #1823324d; }
	.admin-workspace .history-sheet button.secondary.sheet-close { position: absolute; top: 20px; right: 20px; min-height: 40px; padding: 8px 14px; font-size: .875rem; }
</style>
