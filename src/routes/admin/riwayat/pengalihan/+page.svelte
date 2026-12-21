<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat.css';
	import { onMount } from 'svelte';
	import { daysBefore, graphql, rangeProblem, shortDate, ticketLabel, today, dateTime } from '../riwayat';
	type Event = { id: string; created_at: string; actor_name: string; previous_owner_name: string; new_owner_name: string; service_date: string; lane: 'lm' | 'perhiasan'; number: number };

	let to = $state(today()), from = $state(daysBefore(today(), 29));
	let events = $state<Event[]>([]);
	let cursors = $state<(string | null)[]>([null]), nextCursor = $state<string | null>(null);
	let loading = $state(true), loadError = $state(''), problem = $state('');
	let shown = $state({ from: '', to: '' });

	let request = 0;
	async function load(next: (string | null)[]) {
		problem = rangeProblem(from, to);
		if (problem) return;
		const mine = ++request;
		loading = true; loadError = '';
		try {
			const result = (await graphql<{ transferHistoryLog: { events: Event[]; nextCursor: string | null; from: string; to: string } }>(`query($from: String, $to: String, $after: ID) { transferHistoryLog(from: $from, to: $to, after: $after) {
				events { id created_at actor_name previous_owner_name new_owner_name service_date lane number } nextCursor from to } }`, { from, to, after: next[next.length - 1] })).transferHistoryLog;
			if (mine !== request) return;
			events = result.events; nextCursor = result.nextCursor; cursors = next; shown = { from: result.from, to: result.to };
		} catch { if (mine === request) { events = []; nextCursor = null; loadError = 'Riwayat pengalihan tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (mine === request) loading = false; }
	}
	onMount(() => { void load([null]); });
</script>

<svelte:head><title>Riwayat pengalihan sesi — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Riwayat pengalihan sesi</h1>
		<p>Setiap sesi yang dipindahkan dari satu CS ke CS lain. Untuk memindahkan sesi, buka Pengalihan sesi di menu Pelayanan.</p>

		<form class="filter-bar" onsubmit={(event) => { event.preventDefault(); void load([null]); }}>
			<label>Dari<input type="date" max={to || today()} bind:value={from} /></label>
			<label>Sampai<input type="date" max={today()} bind:value={to} /></label>
			<button type="submit" disabled={loading}>Tampilkan</button>
		</form>
		{#if problem}<p class="filter-problem" role="alert">{problem}</p>{/if}
		{#if shown.from}<p class="range-note">Pengalihan {shortDate(shown.from)} – {shortDate(shown.to)}, terbaru lebih dulu.</p>{/if}

		<div class="page-panel">
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
			{#if loading}<p>Memuat riwayat…</p>
			{:else if events.length === 0}<p class="empty">Tidak ada sesi yang dialihkan dalam rentang ini.</p>
			{:else}
				<div class="table-wrap"><table class="history-list"><thead><tr><th>Waktu</th><th>Antrean</th><th>Dari CS</th><th>Ke CS</th><th>Dialihkan oleh</th><th class="actions-head">Tindakan</th></tr></thead><tbody>
					{#each events as event (event.id)}<tr>
						<td><strong>{dateTime(event.created_at)}</strong></td>
						<td data-side>{ticketLabel(event.lane, event.number)}<small>{shortDate(event.service_date)}</small></td>
						<td>{event.previous_owner_name}</td>
						<td>{event.new_owner_name}</td>
						<td>{event.actor_name}</td>
						<td class="row-cell"><div class="row-actions"><a href={`/admin/pengalihan-sesi?tanggal=${event.service_date}&jalur=${event.lane}&nomor=${event.number}`} aria-label={`Buka pengalihan ${ticketLabel(event.lane, event.number)}`}>Buka sesi</a></div></td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
			{#if cursors.length > 1 || nextCursor}<nav class="pages" aria-label="Halaman riwayat pengalihan">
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
