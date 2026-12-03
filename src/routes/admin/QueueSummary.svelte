<script lang="ts">
	import { onMount } from 'svelte';
	import PendingInspectionSummary from './PendingInspectionSummary.svelte';
	import { waitingBarWidth } from './waitingBarWidth';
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

<section class="overview" aria-labelledby="overview-heading">
	<div class="summary-band">
	<div class="toolbar">
		<div><h2 id="overview-heading">Ringkasan antrean</h2><p>Data berdasarkan tanggal antrean WIB.</p></div>
		<form onsubmit={(event) => { event.preventDefault(); void load(serviceDate); }}>
			<label>Tanggal antrean<input type="date" required bind:value={serviceDate} disabled={loading} /></label>
			<button disabled={loading || !serviceDate}>Tampilkan laporan</button><button type="button" disabled={loading} onclick={() => load(null)}>Hari ini</button>
		</form>
	</div>
	{#if error}<p class="error" role="alert">{error}</p><button disabled={loading} onclick={() => load(serviceDate || null)}>Coba lagi</button>
	{:else if loading}<p class="loading" role="status">Memuat ringkasan antrean...</p>
	{:else if summary}
		<p class="updated">Tanggal antrean {summary.service_date} <span>Diperbarui {new Date(summary.captured_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</span></p>
		<div class="totals" aria-label="Ringkasan antrean">
			<div><span>Nomor diterbitkan</span><strong>{summary.lanes.reduce((n, lane) => n + lane.total, 0)}</strong><small>Semua jalur</small></div>
			<div class:attention={summary.lanes.some((lane) => lane.waiting > 0)}><span>Menunggu</span><strong>{summary.lanes.reduce((n, lane) => n + lane.waiting, 0)}</strong><small>Nomor dalam antrean</small></div>
			<div><span>Dipanggil</span><strong>{summary.lanes.reduce((n, lane) => n + lane.called, 0)}</strong><small>Termasuk sesi dibuka</small></div>
			<div><span>Sesi dibuka</span><strong>{summary.lanes.reduce((n, lane) => n + lane.sessions_opened, 0)}</strong><small>Termasuk yang belum selesai</small></div>
		</div>
	{/if}
	</div>
	<div class="reports">
		<section class="lanes" aria-labelledby="lanes-heading">
			<div class="section-heading"><div><h2 id="lanes-heading">Antrean per jalur</h2><p>Ringkasan untuk tanggal yang dipilih.</p></div><a href="/admin/antrean">Kelola antrean</a></div>
			{#if summary && !error && !loading}
				<div class="comparison-heading"><strong>Menunggu per jalur</strong><span>{summary.lanes.every((lane) => lane.waiting === 0) ? 'Tidak ada nomor yang menunggu pada kedua jalur.' : 'Panjang batang dibandingkan dengan jalur yang paling banyak menunggu.'}</span></div>
				<div class="lane-list">{#each summary.lanes as lane (lane.lane)}
					<article class="lane"><div class="lane-main"><div class="lane-name"><span class="lane-mark" aria-hidden="true">{lane.lane === 'lm' ? 'LM' : 'P'}</span><div><h3>{lane.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</h3><span>{lane.total} nomor diterbitkan</span></div></div><div class="bar-track" aria-hidden="true"><span style:width={`${waitingBarWidth(lane.waiting, summary.lanes)}%`}></span></div></div><dl><div><dt>Menunggu</dt><dd>{lane.waiting}</dd></div><div><dt>Dipanggil</dt><dd>{lane.called}</dd></div><div><dt>Sesi dibuka</dt><dd>{lane.sessions_opened}</dd></div></dl></article>
				{/each}</div>
				<details><summary>Lihat rincian status</summary>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex (The scroll region must be keyboard accessible.) -->
				<div class="table-wrap" tabindex="0" role="region" aria-label="Laporan antrean, dapat digeser ke samping"><table><thead><tr><th scope="col">Jalur</th><th scope="col">Diterbitkan</th><th scope="col">Menunggu</th><th scope="col">Dipanggil</th><th scope="col">Tidak hadir</th><th scope="col">Dibatalkan</th><th scope="col">Sesi dibuka</th></tr></thead><tbody>{#each summary.lanes as lane}<tr><th scope="row">{lane.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</th><td>{lane.total}</td><td>{lane.waiting}</td><td>{lane.called}</td><td>{lane.absent}</td><td>{lane.cancelled}</td><td>{lane.sessions_opened}</td></tr>{/each}</tbody></table></div></details>
				<p class="note">Sesi dibuka mencakup sesi yang belum selesai. Status dipanggil juga mencakup tiket dengan sesi terbuka.</p>
			{:else}<p>Rincian jalur belum tersedia.</p>{/if}
		</section>
		<PendingInspectionSummary />
	</div>
</section>
<style>
	.overview { min-width: 0; }
	.summary-band { padding: 28px clamp(20px, 2.4vw, 36px) 0; border-radius: 16px; background: #202b3a; color: #fffdf6; overflow: hidden; }
	.toolbar, .section-heading { display: flex; justify-content: space-between; flex-wrap: wrap; align-items: end; gap: 16px; }
	h2 { margin: 0; color: #202b3a; font-size: 1.2rem; } h3 { margin: 0; font-size: 1rem; color: #202b3a; }
	.summary-band h2 { color: #fffdf6; font-size: 1.32rem; } .summary-band .toolbar p { color: #d5d8de; }
	p { color: #526070; line-height: 1.5; } .toolbar p, .section-heading p { margin: 6px 0 0; font-size: .9rem; }
	form { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; } label { display: grid; gap: 6px; color: #354357; font-size: .8rem; font-weight: 650; }
	input, button { min-height: 44px; padding: 9px 13px; border: 1px solid #d7d1c5; border-radius: 8px; background: #fff; color: #202b3a; font: inherit; } button { cursor: pointer; font-weight: 600; } button:disabled { opacity: .55; cursor: not-allowed; }
	.summary-band label { color: #fff8eb; } .summary-band input, .summary-band button { border-color: #abb3bd; background: #fffdf6; } .summary-band form button:first-of-type { background: #e7c77f; border-color: #e7c77f; } .summary-band button:hover:not(:disabled) { background: #f7e4b7; }
	.updated { margin: 20px 0 0; padding-bottom: 16px; color: #e1e4e8; font-size: .85rem; } .loading { color: #fff8eb; } .updated span { margin-left: 14px; } .error { color: #8e1e1e; } .summary-band .error { color: #ffd4d4; }
	.totals { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0 calc(-1 * clamp(20px, 2.4vw, 36px)); overflow: hidden; background: #fffcf6; }
	.totals div { display: grid; align-content: start; gap: 8px; min-width: 0; padding: 24px clamp(20px, 2.4vw, 36px); border-right: 1px solid #e9e1d2; } .totals .attention { background: #f8efd9; } .totals div:last-child { border-right: 0; }
	.totals span { color: #46556a; font-size: .85rem; font-weight: 650; } .totals strong { color: #202b3a; font-size: 2.65rem; line-height: 1; font-variant-numeric: tabular-nums; } .totals small { color: #526070; }
	.reports { margin-top: 24px; display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr); align-items: start; gap: 18px; }
	.lanes { min-width: 0; padding: 26px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; } .section-heading a { color: #71520b; font-size: .85rem; font-weight: 700; text-underline-offset: 4px; }
	.comparison-heading { display: grid; gap: 4px; margin-top: 22px; color: #202b3a; font-size: .85rem; } .comparison-heading span { color: #526070; font-size: .8rem; }
	.lane-list { margin-top: 14px; } .lane-main { flex: 1 1 220px; min-width: 0; } .bar-track { height: 6px; margin-top: 12px; overflow: hidden; border-radius: 4px; background: #eceff2; } .bar-track span { display: block; height: 100%; border-radius: inherit; background: #b78d43; } .lane { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; padding: 17px 0; border-top: 1px solid #eeeae2; }
	.lane-name { display: flex; align-items: center; gap: 12px; } .lane-name span:not(.lane-mark) { display: block; margin-top: 5px; color: #526070; font-size: .8rem; } .lane-mark { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: #202b3a; color: #f8e6bc; font-size: .8rem; font-weight: 750; }
	dl { display: flex; flex: 0 0 250px; justify-content: space-between; gap: 12px; margin: 0; } dt { color: #526070; font-size: .8rem; } dd { margin: 6px 0 0; color: #202b3a; font-size: 1.1rem; font-weight: 650; font-variant-numeric: tabular-nums; } dl div:first-child dd { color: #785912; font-size: 1.5rem; font-weight: 750; }
	details { border-top: 1px solid #eeeae2; padding-top: 16px; } summary { color: #71520b; cursor: pointer; font-weight: 650; } .note { font-size: .8rem; }
	.table-wrap { overflow-x: auto; margin-top: 12px; } table { width: 100%; border-collapse: collapse; text-align: left; font-variant-numeric: tabular-nums; } th, td { padding: 10px; border-bottom: 1px solid #eeeae2; white-space: nowrap; } thead th { color: #526070; font-size: .8rem; }
	button:focus-visible, input:focus-visible, a:focus-visible, summary:focus-visible, .table-wrap:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@container dashboard (max-width: 920px) { .reports { grid-template-columns: 1fr; } .totals { grid-template-columns: repeat(2, minmax(0, 1fr)); } .totals div:nth-child(2) { border-right: 0; } .totals div:nth-child(-n + 2) { border-bottom: 1px solid #eee7d9; } }
	@container dashboard (max-width: 700px) { .updated span { display: block; margin: 4px 0 0; } }
	@container dashboard (max-width: 420px) { .totals div { padding: 14px; } .lanes { padding: 18px; } dl { flex-basis: 100%; gap: 12px; } }
</style>
