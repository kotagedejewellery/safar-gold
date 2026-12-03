<script lang="ts">
	import { onMount } from 'svelte';
	type Lane = { lane: 'lm' | 'perhiasan'; total: number; waiting: number; called: number; absent: number; cancelled: number; sessions_opened: number };
	type Summary = { service_date: string; captured_at: string; lanes: Lane[] };
	let summary = $state<Summary | null>(null);
	let serviceDate = $state('');
	let loading = $state(true), error = $state('');
	async function load(date: string | null = null) {
		if (loading && summary) return;
		loading = true; error = '';
		try {
			const fields = 'service_date captured_at lanes { lane total waiting called absent cancelled sessions_opened }';
			const query = date === null ? `{ adminTodayQueueSummary { ${fields} } }` : `query($date: String!) { adminQueueSummary(serviceDate: $date) { ${fields} } }`;
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query, variables: date === null ? {} : { date } }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data) throw new Error('Unavailable');
			summary = date === null ? result.data.adminTodayQueueSummary : result.data.adminQueueSummary;
			if (date === null && summary) serviceDate = summary.service_date;
		} catch { summary = null; error = 'Ringkasan tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.'; }
		finally { loading = false; }
	}
	onMount(() => { void load(); });
</script>

<div class="summary">
	<h2>Laporan antrean per tanggal</h2>
	<p>Nomor dihitung berdasarkan tanggal antrean WIB dan statusnya saat data dimuat.</p>
	<form onsubmit={(event) => { event.preventDefault(); void load(serviceDate); }}><label>Tanggal antrean<input type="date" required bind:value={serviceDate} disabled={loading} /></label><button disabled={loading || !serviceDate}>Tampilkan laporan</button></form>
	{#if error}<p class="error" role="alert">{error}</p><button disabled={loading} onclick={() => load(serviceDate || null)}>Coba lagi</button>{:else if loading}<div class="loading" role="status"><span>Memuat ringkasan…</span><div aria-hidden="true"></div><div aria-hidden="true"></div></div>{:else if summary}
		<p>Tanggal antrean {summary.service_date} · Diperbarui {new Date(summary.captured_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
		<div class="totals" aria-label="Ringkasan antrean"><div><span>Diterbitkan</span><strong>{summary.lanes.reduce((n, lane) => n + lane.total, 0)}</strong></div><div><span>Menunggu</span><strong>{summary.lanes.reduce((n, lane) => n + lane.waiting, 0)}</strong></div><div><span>Dipanggil</span><strong>{summary.lanes.reduce((n, lane) => n + lane.called, 0)}</strong></div><div><span>Sesi dibuka</span><strong>{summary.lanes.reduce((n, lane) => n + lane.sessions_opened, 0)}</strong></div></div>
		<p class="scroll-hint">Geser tabel ke samping untuk melihat semua kolom.</p>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex (The scroll region must be keyboard accessible.) -->
		<div class="table-wrap" tabindex="0" role="region" aria-label="Laporan antrean, dapat digeser ke samping"><table><thead><tr><th scope="col">Jalur</th><th scope="col">Nomor diterbitkan</th><th scope="col">Menunggu</th><th scope="col">Dipanggil</th><th scope="col">Tidak hadir</th><th scope="col">Dibatalkan</th><th scope="col">Sesi dibuka</th></tr></thead><tbody>{#each summary.lanes as lane}<tr><th scope="row">{lane.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</th><td>{lane.total}</td><td>{lane.waiting}</td><td>{lane.called}</td><td>{lane.absent}</td><td>{lane.cancelled}</td><td>{lane.sessions_opened}</td></tr>{/each}</tbody></table></div>
		<p>Sesi dibuka termasuk tiket pada tanggal tersebut yang sudah dibuatkan sesi, termasuk yang belum selesai. Status dipanggil juga mencakup tiket dengan sesi terbuka.</p>
	{/if}
	<button disabled={loading} onclick={() => load(null)}>Tampilkan hari ini</button>
</div>

<style>
	.summary { min-width: 0; padding: 24px; border: 1px solid #e8e4d8; border-radius: 12px; background: white; }
	.loading { color: #625c53; } .loading div { height: 30px; margin-top: 12px; background: #f1eee8; border-radius: 5px; } .scroll-hint { font-size: .8rem; }
	.totals { display: grid; grid-template-columns: repeat(4, 1fr); border-block: 1px solid #eeeae2; margin: 18px 0; }
	.totals div { display: grid; gap: 8px; padding: 16px 12px 16px 0; } .totals span { color: #625c53; font-size: .8rem; } .totals strong { color: #211d19; font-size: 1.6rem; font-variant-numeric: tabular-nums; }
	@media (max-width: 540px) { .totals { grid-template-columns: repeat(2, 1fr); } }
	h2 { font: 1.25rem Georgia, serif; }
	p { color: #606060; line-height: 1.5; }
	form { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin-bottom: 16px; }
	label { display: grid; gap: 6px; font-weight: 600; }
	input { min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	.table-wrap { overflow-x: auto; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	table { width: 100%; border-collapse: collapse; text-align: left; font-variant-numeric: tabular-nums; }
	th, td { padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
	thead th { color: #606060; font-size: .8rem; }
	tbody tr:last-child th, tbody tr:last-child td { border-bottom: 0; }
	button { min-height: 48px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, input:focus-visible, .table-wrap:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { color: #8e1e1e; }
</style>
