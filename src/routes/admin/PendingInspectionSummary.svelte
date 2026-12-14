<script lang="ts">
	import { onMount } from 'svelte';
	type Summary = { captured_at: string; lanes: { lane: 'lm' | 'perhiasan'; pending_notes: number; affected_sessions: number }[] };
	let summary = $state<Summary | null>(null), loading = $state(true), error = $state('');
	let refreshing = false;
	async function load(background = false) {
		if (background) { if (refreshing || loading) return; refreshing = true; } else { loading = true; error = ''; }
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query: '{ adminPendingInspectionSummary { captured_at lanes { lane pending_notes affected_sessions } } }' }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data?.adminPendingInspectionSummary) throw new Error('Unavailable');
			summary = result.data.adminPendingInspectionSummary; error = '';
		} catch { summary = null; error = 'Ringkasan pemeriksaan tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.'; }
		finally { if (background) refreshing = false; else loading = false; }
	}
	// Refreshes every 10 seconds like the queue summary; failed refreshes hide the figures.
	onMount(() => {
		void load();
		const refresh = () => { if (!document.hidden) void load(true); };
		const timer = setInterval(refresh, 10000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

<section class="summary">
	<div class="heading"><h2>Pemeriksaan tertunda</h2><span>Semua jalur</span></div>
	<p>Catatan terbaru yang tertunda pada semua sesi, termasuk hari sebelumnya.</p>
	<!-- Figures refresh every 10 seconds, so a manual reload is offered only after a failure. -->
	{#if error}<p class="error" role="alert">{error}</p><button disabled={loading} onclick={() => load()}>Coba lagi</button>{:else if loading}<div class="loading" role="status"><span>Memuat ringkasan…</span><div aria-hidden="true"></div><div aria-hidden="true"></div></div>{:else if summary}
		{@const pendingCount = summary.lanes.reduce((total, lane) => total + lane.pending_notes, 0)}
		<div class="pending-total" class:has-pending={pendingCount > 0}><strong>{pendingCount}</strong><div><span>Catatan tertunda</span><small>{pendingCount === 0 ? 'Tidak ada catatan tertunda.' : 'Perlu ditinjau oleh petugas.'}</small></div></div>
		<p class="updated">Diperbarui {new Date(summary.captured_at).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })} WIB, otomatis setiap 10 detik</p>
		<div class="table-wrap"><table><thead><tr><th scope="col">Jalur</th><th scope="col">Catatan tertunda</th><th scope="col">Sesi terkait</th></tr></thead><tbody>{#each summary.lanes as lane (lane.lane)}<tr><th scope="row">{lane.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</th><td>{lane.pending_notes}</td><td>{lane.affected_sessions}</td></tr>{/each}</tbody></table></div>
		<p class="note">Langkah yang belum dicatat tidak dihitung; ini bukan jumlah transaksi atau penilaian kelulusan.</p>
	{/if}
</section>

<style>
	.summary { min-width: 0; padding: 24px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; }
	.heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
	.heading h2 { margin: 0; color: #182332; font: 700 1.3rem 'Safar Playfair', Georgia, serif; }
	.heading span { padding: 6px 9px; border-radius: 6px; background: #f8efd8; color: #70530e; font-size: .76rem; font-weight: 700; }
	.pending-total { display: flex; align-items: center; gap: 16px; padding: 18px 20px; margin-top: 20px; border-radius: 12px; background: #f3f2ed; color: #202b3a; }
	.pending-total.has-pending { background: #f8efd9; }
	.pending-total strong { font-size: 2.5rem; line-height: 1; font-variant-numeric: tabular-nums; }
	.pending-total span, .pending-total small { display: block; } .pending-total span { font-weight: 700; } .pending-total small { margin-top: 4px; color: #526070; }
	.updated { font-size: .85rem; }
	.note { font-size: .82rem; }
	.loading { color: #625c53; } .loading div { height: 30px; margin-top: 12px; background: #f1eee8; border-radius: 5px; }
	h2 { font: 1.25rem 'Safar Playfair', Georgia, serif; }
	p { color: #606060; line-height: 1.5; }
	.table-wrap { overflow-x: auto; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	table { width: 100%; border-collapse: collapse; text-align: left; font-variant-numeric: tabular-nums; }
	th, td { padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
	thead th { color: #606060; font-size: .8rem; }
	tbody tr:last-child th, tbody tr:last-child td { border-bottom: 0; }
	button { min-height: 48px; margin-top: 16px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { color: #8e1e1e; }
	@media (max-width: 540px) { .summary { padding: 20px; } }
</style>
