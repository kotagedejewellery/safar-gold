<script lang="ts">
	import TransactionDetail from './TransactionDetail.svelte';
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	let { ticketId, lane = null, intent, revision, graphql }: { ticketId: string; lane?: string | null; intent: string | null; revision: number; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();
	type Inspection = { phase: 'initial' | 'validation'; kind: 'magnet' | 'weight' | 'water' | 'xrf' | 'pmv'; status: 'pending' | 'recorded'; weight_grams: string | null; purity_percent: string | null; customer_result: string | null };
	type Draft = { id: string; intent: 'customer_buys' | 'customer_sells' | null; items: { id: string; description: string; inspections: Inspection[] }[] };
	const kinds = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF', pmv: 'PMV' };
	let draft = $state<Draft | null>(null);
	let loading = $state(true);
	let busy = $state(false);
	let error = $state('');
	let refreshVersion = 0;
	// Bumped on every draft reload (item, check, intent or "Muat ulang draf"), so the transaction detail reloads with it.
	let reloads = $state(0);

	async function refresh() {
		const version = ++refreshVersion;
		loading = true; error = '';
		try { const result = await graphql('query($ticketId: ID!) { draftOrderReview(ticketId: $ticketId) { id intent items { id description inspections { phase kind status weight_grams purity_percent customer_result } } } }', { ticketId }); if (version === refreshVersion) { draft = result.draftOrderReview; reloads++; } }
		catch { if (version === refreshVersion) error = 'Draf order tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { if (version === refreshVersion) loading = false; }
	}
	async function open() {
		if (busy || !intent) return;
		busy = true; error = '';
		try { await graphql('mutation($ticketId: ID!) { openDraftOrder(ticketId: $ticketId) { id } }', { ticketId }); await refresh(); }
		catch { error = 'Hasil belum dapat dipastikan. Coba lagi atau muat ulang; sistem akan menggunakan draf yang sama.'; }
		finally { busy = false; }
	}
	$effect(() => { intent; revision; void refresh(); });
	// Numbers read with a decimal comma, as everywhere else in the app.
	const comma = (value: string) => value.replace('.', ',');
</script>

<div class="order">
	<h2>Draf order</h2>
	<p>Satu draf untuk sesi ini. Nominal disimpan pada rincian transaksi di bawah; persetujuan pelanggan diminta di tablet sebelum diajukan ke Finance.</p>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if loading}<p>Memuat draf order…</p>
	{:else if !error && draft}<p role="status">Draf order tersedia. Jenis transaksi dan daftar barang mengikuti data sesi yang tersimpan.</p>
		<p>Keperluan pelanggan: <strong>{draft.intent === 'customer_buys' ? 'Pelanggan membeli' : draft.intent === 'customer_sells' ? 'Pelanggan menjual' : 'Belum ditentukan'}</strong></p>
		<h3>Barang dalam draf</h3>
		<!-- Goods a customer buys come from stock and are not checked; a closed session no longer changes. -->
		<p>{draft.intent === 'customer_buys' ? (readonly() ? 'Barang yang dibeli pelanggan dari stok pada sesi ini.' : 'Barang pilihan pelanggan dari stok. Daftar masih dapat berubah sampai pelanggan menyetujui rinciannya.')
			: readonly() ? 'Hasil pemeriksaan yang tercatat pada sesi ini.' : 'Daftar dan hasil terbaru masih dapat berubah. Hasil ini bukan keputusan akhir pemeriksaan atau persetujuan transaksi.'}</p>
		{#if draft.items.length === 0}<p>Belum ada barang yang dicatat pada sesi.</p>{:else}<ul>{#each draft.items as item (item.id)}<li><strong>{item.description}</strong>{#if draft.intent === 'customer_buys'}{:else if item.inspections.length === 0}<p>Belum ada catatan pemeriksaan.</p>{:else}<ul>{#each item.inspections as entry (`${entry.phase}-${entry.kind}`)}<li>{lane === 'lm' && entry.phase === 'initial' ? 'Pemeriksaan' : entry.phase === 'initial' ? 'Awal' : 'Validasi ulang'} · {kinds[entry.kind]} · {entry.status === 'pending' ? 'Tertunda' : 'Hasil dicatat'}{#if entry.weight_grams !== null}{' '}· {comma(entry.weight_grams)} gram{/if}{#if entry.purity_percent !== null}{' '}· {comma(entry.purity_percent)}%{/if}{#if entry.customer_result}{' '}· {entry.customer_result}{/if}</li>{/each}</ul>{/if}</li>{/each}</ul>{/if}
	{:else if !error}<p>{intent ? 'Jenis transaksi sudah dipilih. Anda dapat menyiapkan draf.' : 'Simpan keperluan pelanggan terlebih dahulu untuk membuat draf.'}</p>
		<button disabled={busy || !intent || readonly()} onclick={open}>{busy ? 'Menyiapkan…' : 'Siapkan draf order'}</button>
	{/if}
	<button class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang draf</button>
	<!-- Outside the loading branch so typed amounts survive the draft's refresh after each item or check. -->
	{#if draft}<TransactionDetail {ticketId} {lane} intent={draft.intent} items={draft.items} revision={reloads} {graphql} />{/if}
</div>

<style>
	.order { margin-top: 24px; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	h2 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.25rem; }
	h3 { margin: 20px 0 0; font-size: 1rem; }
	p { color: #606060; line-height: 1.5; }
	li { overflow-wrap: anywhere; margin-bottom: 8px; }
	button { min-height: 48px; padding: 10px 18px; margin: 0 12px 8px 0; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
