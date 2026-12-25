<script lang="ts">
	import { onMount } from 'svelte';
	let { ticketId, ticketNumber, graphql }: { ticketId: string; ticketNumber: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();
	type Entry = { event_id: string; action: string; actor_name: string; occurred_at: string };
	let events = $state<Entry[]>([]);
	let cursors = $state<(string | null)[]>([null]);
	let nextCursor = $state<string | null>(null);
	let loading = $state(true);
	let error = $state('');
	const labels: Record<string, string> = { call: 'Dipanggil', auto_call: 'Dipanggil otomatis', recall: 'Dipanggil ulang', absent: 'Tidak hadir', absence_restored: 'Status tidak hadir dipulihkan', cancelled: 'Dibatalkan', cancellation_restored: 'Antrean dipulihkan' };
	async function load(next: (string | null)[]) {
		loading = true; error = '';
		try {
			const result = await graphql('query($ticketId: ID!, $after: ID) { queueHistory(ticketId: $ticketId, after: $after) { events { event_id action actor_name occurred_at } nextCursor } }', { ticketId, after: next[next.length - 1] });
			events = result.queueHistory.events; nextCursor = result.queueHistory.nextCursor; cursors = next;
		} catch { events = []; nextCursor = null; error = 'Riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { loading = false; }
	}
	onMount(() => { void load([null]); });
</script>

<section class="history" aria-label={`Riwayat ${ticketNumber}`}>
	<h3 id="queue-history-title">Riwayat {ticketNumber}</h3>
	{#if error}<p role="alert">{error}</p>{:else if loading}<p>Memuat riwayat…</p>{:else if events.length === 0}<p>Belum ada tindakan yang dicatat.</p>{:else}
		<ol>{#each events as event (event.event_id)}<li><strong>{labels[event.action] ?? 'Tindakan antrean'}</strong><span>{event.actor_name} · {new Date(event.occurred_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</span></li>{/each}</ol>
	{/if}
	<div class="actions">{#if cursors.length > 1 || nextCursor}<button class="secondary" disabled={loading || cursors.length === 1} onclick={() => load(cursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {cursors.length}</span><button class="secondary" disabled={loading || !nextCursor} onclick={() => nextCursor && load([...cursors, nextCursor])}>Berikutnya</button>{/if}<button class="secondary" disabled={loading} onclick={() => load([null])}>Muat ulang</button></div>
</section>

<style>
		h3 { margin: 0; padding: 8px 88px 0 0; font: 1.25rem 'Safar Playfair', Georgia, serif; }
	p, span { color: #606060; line-height: 1.5; }
	ol { margin: 16px 0; padding-left: 24px; }
	li { padding: 8px 0; }
	li span { display: block; overflow-wrap: anywhere; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
	button { min-height: 48px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: white; color: #1a1a1a; font: inherit; font-weight: 600; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
