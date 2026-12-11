<script lang="ts">
	import SignatureImage from '#lib/SignatureImage.svelte';
	import { onMount } from 'svelte';
	let { ticketId, graphql }: { ticketId: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();
	type Entry = { id: string; item_description: string; action_description: string; created_at: string; actor_name: string; body: string; decision: 'agree' | 'decline' | null; decided_at: string | null; signature: string | null };
	let entries = $state<Entry[]>([]), cursors = $state<(string | null)[]>([null]), nextCursor = $state<string | null>(null), loading = $state(true), error = $state('');
	async function load(next: (string | null)[]) {
		loading = true; error = '';
		try {
			const result = await graphql('query($ticketId: ID!, $after: ID) { inspectionConsentHistory(ticketId: $ticketId, after: $after) { entries { id item_description action_description created_at actor_name body decision decided_at signature } nextCursor } }', { ticketId, after: next[next.length - 1] });
			entries = result.inspectionConsentHistory.entries; nextCursor = result.inspectionConsentHistory.nextCursor; cursors = next;
		} catch { entries = []; nextCursor = null; error = 'Riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { loading = false; }
	}
	function date(value: string) { return new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'; }
	onMount(() => { void load([null]); });
</script>

<section aria-label="Riwayat penjelasan pemeriksaan">
	<h4>Riwayat penjelasan pemeriksaan</h4>
	<p>Riwayat menunjukkan keputusan untuk setiap permintaan, bukan izin otomatis untuk tindakan baru.</p>
	{#if error}<p role="alert">{error}</p>{:else if loading}<p>Memuat riwayat…</p>{:else if entries.length === 0}<p>Belum ada permintaan pemeriksaan.</p>{:else}
		<ol>{#each entries as entry (entry.id)}<li>
			<strong>{entry.item_description}</strong><p>Tindakan: {entry.action_description}</p>
			<p>Disiapkan {date(entry.created_at)} oleh {entry.actor_name}.</p>
			<p>Keputusan: {entry.decision === 'agree' ? 'Setuju' : entry.decision === 'decline' ? 'Tidak setuju' : 'Belum ada keputusan'}{entry.decided_at ? ` · ${date(entry.decided_at)}` : ''}{entry.decision === 'agree' ? (entry.signature ? ' · ditandatangani' : ' · tanpa tanda tangan (sebelum tanda tangan tablet berlaku)') : ''}.</p>
			{#if entry.decision === 'agree' && entry.signature}<SignatureImage value={entry.signature} label="Tanda tangan pelanggan untuk {entry.action_description}" />{/if}
			<details><summary>Lihat naskah yang ditampilkan</summary><p class="body">{entry.body}</p></details>
		</li>{/each}</ol>
	{/if}
	<div class="actions">{#if cursors.length > 1 || nextCursor}<button class="secondary" disabled={loading || cursors.length === 1} onclick={() => load(cursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {cursors.length}</span><button class="secondary" disabled={loading || !nextCursor} onclick={() => nextCursor && load([...cursors, nextCursor])}>Berikutnya</button>{/if}<button class="secondary" disabled={loading} onclick={() => load([null])}>Muat ulang riwayat</button></div>
</section>

<style>
	section { margin-top: 24px; border-top: 1px solid #e8e4d8; padding-top: 16px; }
	h4 { margin: 0; font: 1.15rem 'Safar Playfair', Georgia, serif; } p, span { color: #606060; line-height: 1.5; } ol { padding-left: 24px; } li { padding: 10px 0; overflow-wrap: anywhere; } li p { margin: 6px 0; } summary { cursor: pointer; font-weight: 600; } .body { white-space: pre-wrap; color: #1a1a1a; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; } button { min-height: 48px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; color: #1a1a1a; font: inherit; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; } button:focus-visible, summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
