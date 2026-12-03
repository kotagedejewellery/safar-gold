<script lang="ts">
	import { onMount } from 'svelte';
	type Summary = { captured_at: string; lanes: { lane: 'lm' | 'perhiasan'; pending_notes: number; affected_sessions: number }[] };
	let summary = $state<Summary | null>(null), loading = $state(true), error = $state('');
	async function load() {
		loading = true; error = '';
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query: '{ adminPendingInspectionSummary { captured_at lanes { lane pending_notes affected_sessions } } }' }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data?.adminPendingInspectionSummary) throw new Error('Unavailable');
			summary = result.data.adminPendingInspectionSummary;
		} catch { summary = null; error = 'Ringkasan pemeriksaan tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.'; }
		finally { loading = false; }
	}
	onMount(() => { void load(); });
</script>

<section class="summary">
	<h2>Pemeriksaan tertunda</h2>
	<p>Jumlah catatan terbaru yang tertunda pada semua sesi, termasuk hari sebelumnya. Langkah yang belum dicatat tidak dihitung; ini bukan jumlah transaksi atau penilaian kelulusan.</p>
	{#if error}<p class="error" role="alert">{error}</p>{:else if loading}<div class="loading" role="status"><span>Memuat ringkasan…</span><div aria-hidden="true"></div><div aria-hidden="true"></div></div>{:else if summary}
		<p>Diperbarui {new Date(summary.captured_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
		<div class="table-wrap"><table><thead><tr><th scope="col">Jalur</th><th scope="col">Catatan tertunda</th><th scope="col">Sesi terkait</th></tr></thead><tbody>{#each summary.lanes as lane (lane.lane)}<tr><th scope="row">{lane.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</th><td>{lane.pending_notes}</td><td>{lane.affected_sessions}</td></tr>{/each}</tbody></table></div>
	{/if}
	<button disabled={loading} onclick={load}>{error ? 'Coba lagi' : 'Muat ulang pemeriksaan'}</button>
</section>

<style>
	.summary { min-width: 0; padding: 24px; border: 1px solid #e8e4d8; border-radius: 12px; background: white; }
	.loading { color: #625c53; } .loading div { height: 30px; margin-top: 12px; background: #f1eee8; border-radius: 5px; }
	h2 { font: 1.25rem Georgia, serif; }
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
</style>
