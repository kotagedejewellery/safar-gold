<script lang="ts">
	import TransactionDetail, { type TransactionState } from './TransactionDetail.svelte';
	import SectionCard from './SectionCard.svelte';
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	let { ticketId, lane = null, intent, revision, active, graphql, onState }: { /** The Tinjau & akad tab is open: only then is the draft prepared by itself. */ active: boolean; onState?: (state: TransactionState | null) => void; ticketId: string; lane?: string | null; intent: string | null; revision: number; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();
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
	// Opening Tinjau & akad prepares the draft by itself (UAT 2026-12-25, T10). Not earlier: when the customer buys, a
	// draft with an item moves the tablet on to the review while they may still be choosing.
	$effect(() => { if (active && !draft && !loading && !busy && !error && intent && !readonly()) void open(); });
	$effect(() => { if (!draft) onState?.(null); });
	// Numbers read with a decimal comma, as everywhere else in the app.
	const comma = (value: string) => value.replace('.', ',');
</script>

<div class="order">
	{#if !draft}
		<SectionCard step={1} id="order-title-{ticketId}" title="Rincian transaksi" status={error ? { label: 'Belum siap', tone: 'warn' } : { label: intent ? 'Menyiapkan' : 'Menunggu jenis transaksi', tone: intent ? 'muted' : 'warn' }}>
			{#if error}<p class="error" role="alert">{error}</p><button disabled={busy || !intent || readonly()} onclick={open}>{busy ? 'Menyiapkan…' : 'Coba lagi'}</button>
			{:else if !intent}<p>Simpan jenis transaksi di tab Pelanggan terlebih dahulu.</p>
			{:else if readonly() && !loading}<p>Sesi ini ditutup sebelum rincian transaksinya dibuat.</p>
			{:else}<p role="status">Menyiapkan rincian transaksi…</p>{/if}
		</SectionCard>
	{:else}
		{#if error}<p class="error" role="alert">{error} <button class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang</button></p>{/if}
		<!-- Outside any loading branch so typed amounts survive the draft's refresh after each item or check. -->
		<TransactionDetail {ticketId} {lane} intent={draft.intent} items={draft.items} revision={reloads} {graphql} {onState} />
		<!-- Goods a customer buys come from stock and are not checked. -->
		{#if draft.intent !== 'customer_buys' && draft.items.length}
			<SectionCard folded id="checks-review-{ticketId}" title="Hasil pemeriksaan per barang" status={{ label: `${draft.items.length} barang`, tone: 'muted' }}>
				<ul>{#each draft.items as item (item.id)}<li><strong>{item.description}</strong>{#if item.inspections.length === 0}<p>Belum ada catatan pemeriksaan.</p>{:else}<ul>{#each item.inspections as entry (`${entry.phase}-${entry.kind}`)}<li>{lane === 'lm' && entry.phase === 'initial' ? 'Pemeriksaan' : entry.phase === 'initial' ? 'Awal' : 'Validasi'} · {kinds[entry.kind]} · {entry.status === 'pending' ? 'Tertunda' : 'Hasil dicatat'}{#if entry.weight_grams !== null}{' '}· {comma(entry.weight_grams)} gram{/if}{#if entry.purity_percent !== null}{' '}· {comma(entry.purity_percent)}%{/if}{#if entry.customer_result}{' '}· {entry.customer_result}{/if}</li>{/each}</ul>{/if}</li>{/each}</ul>
				<button class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang</button>
			</SectionCard>
		{/if}
	{/if}
</div>

<style>
	.order > :global(:first-child) { margin-top: 0; }
	p { color: #526070; line-height: 1.5; }
	li { overflow-wrap: anywhere; margin-bottom: 8px; }
	button { min-height: 48px; padding: 10px 18px; margin: 0 12px 8px 0; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
