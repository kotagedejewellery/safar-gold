<script lang="ts">
	import SignatureImage from '#lib/SignatureImage.svelte';
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount } from 'svelte';
	import SectionCard from './SectionCard.svelte';
	import type { StepStatus } from './StepHeading.svelte';
	import InspectionConsentHistory from './InspectionConsentHistory.svelte';
	let { ticketId, items, graphql, step, consents, onAnswered }: { step: number; /** The newest answer per item (agree, decline, waiting, none). */ consents: Record<string, string>; /** A request was sent or answered. */ onAnswered: () => void; ticketId: string; items: { id: string; description: string }[]; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();
	type Context = { lane: string; publication: { id: string; body: string } | null; request: { id: string; item_description: string; action_description: string; connected: boolean | null; decision: 'agree' | 'decline' | null; decided_at: string | null; signature: string | null } | null };
	type Pending = { id: string; itemId: string; publicationId: string; action: string };
	// The action is filled with the usual one and stays editable; with one item that item is chosen (owner, 2026-12-24).
	// Only a changed action counts as unsaved, so the prefilled form never holds the CS back when leaving.
	const defaultAction = 'Pemotongan kecil untuk uji kadar';
	let context = $state<Context | null>(null), pending = $state<Pending | null>(null), itemId = $state(''), action = $state(defaultAction);
	$effect(() => { if (!pending && items.length === 1 && itemId !== items[0].id) itemId = items[0].id; });
	let loading = $state(true), busy = $state(false), storageError = $state(false), problem = $state(''), message = $state('');
	const answers = $derived(items.map((item) => consents[item.id] ?? 'none'));
	const status = $derived<StepStatus>(!items.length ? { label: 'Belum ada barang', tone: 'muted' } : answers.includes('waiting') ? { label: 'Menunggu pelanggan', tone: 'warn' } : answers.includes('decline') ? { label: 'Ada yang tidak setuju', tone: 'warn' }
		: answers.every((value) => value === 'agree') ? { label: 'Disetujui', tone: 'ok' } : { label: `${answers.filter((value) => value === 'agree').length} dari ${items.length} barang disetujui`, tone: 'warn' });
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	let key = $derived(`safar-inspection-consent-request-${ticketId}`);
	async function load(quiet = false) {
		if (!quiet) loading = true;
		if (!storageError) problem = '';
		try { context = (await graphql('query($ticketId: ID!) { inspectionConsentContext(ticketId: $ticketId) { lane publication { id body } request { id item_description action_description created_at connected decision decided_at signature } } }', { ticketId })).inspectionConsentContext; }
		catch { context = null; problem = 'Informasi permintaan tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; onAnswered(); }
	}
	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (busy || storageError) return;
		problem = ''; message = '';
		if (!pending && (!context?.publication || !items.some((item) => item.id === itemId) || !action.trim() || action.length > 500)) { problem = 'Pilih barang dan jelaskan tindakan pemeriksaan.'; return; }
		try {
			if (!pending && context?.publication) { const next = { id: crypto.randomUUID(), itemId, publicationId: context.publication.id, action: action.trim() }; sessionStorage.setItem(key, JSON.stringify(next)); pending = next; }
		} catch { storageError = true; problem = 'Penyimpanan browser tidak tersedia; permintaan belum dikirim.'; return; }
		busy = true;
		try {
			await graphql('mutation($id: ID!, $ticketId: ID!, $itemId: ID!, $publicationId: ID!, $action: String!) { createInspectionConsentRequest(id: $id, ticketId: $ticketId, itemId: $itemId, publicationId: $publicationId, action: $action) { id } }', { ticketId, ...pending });
			sessionStorage.removeItem(key); pending = null; itemId = ''; action = defaultAction; message = 'Permintaan tampil di tablet pelanggan.'; await load();
		} catch { problem = 'Hasil permintaan belum dapat dipastikan. Periksa sambungan tablet dan naskah, lalu coba lagi pada tab ini.'; }
		finally { busy = false; }
	}
	async function resolve() {
		if (!pending || busy || storageError) return;
		busy = true; problem = ''; message = '';
		try {
			const result = (await graphql('mutation($id: ID!, $ticketId: ID!) { resolveInspectionConsentRequest(id: $id, ticketId: $ticketId) }', { id: pending.id, ticketId })).resolveInspectionConsentRequest;
			if (result !== 'saved' && result !== 'cancelled') throw new Error('Unavailable');
			sessionStorage.removeItem(key); pending = null; itemId = ''; action = defaultAction;
			message = result === 'saved' ? 'Permintaan sudah tersimpan. Periksa keputusan terbaru di bawah.' : 'Permintaan yang belum tersimpan telah dihentikan.';
			await load();
		} catch { problem = 'Hasil belum dapat dipastikan. Periksa koneksi dan coba lagi pada tab ini.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) { const value = JSON.parse(saved); if (![value.id, value.itemId, value.publicationId].every((v) => typeof v === 'string' && uuid.test(v)) || typeof value.action !== 'string' || !value.action.trim() || value.action.length > 500) throw new Error(); pending = value; itemId = value.itemId; action = value.action; }
		} catch { storageError = true; problem = 'Permintaan tersimpan tidak dapat dibaca. Hubungi administrator.'; }
		void load();
		// While the customer has not answered on the connected tablet, the decision appears here by itself.
		const timer = setInterval(() => {
			const request = context?.request;
			if (!busy && !loading && !pending && request && request.connected && request.decision === null && document.visibilityState === 'visible') void load(true);
		}, 5000);
		return () => clearInterval(timer);
	});
	// The decision time as the CS reads it, in WIB.
	const decidedAt = (value: string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' })} WIB`;
</script>

{#if context?.lane === 'perhiasan' || pending || problem || loading}
	<SectionCard {step} id="consent-title-{ticketId}" title="Persetujuan potong" {status} data-unsaved={Boolean((action.trim() && action.trim() !== defaultAction) || pending)}>
		<p>Bacakan naskahnya kepada pelanggan, lalu kirim ke tablet untuk disetujui dan ditandatangani. Barang hanya dipotong setelah pelanggan setuju.</p>
		{#if problem}<p class="error" role="alert">{problem}</p>{/if}{#if message}<p role="status">{message}</p>{/if}
		{#if loading}<p>Memuat informasi…</p>{:else if context?.request}<p>Permintaan terakhir: {context.request.item_description} · {context.request.action_description.replace(/\.+\s*$/, '')}. {context.request.connected ? 'Tablet yang sama masih terhubung.' : 'Tablet terkait tidak lagi terhubung.'}</p>{/if}
		{#if context?.request}<p role="status">Keputusan pelanggan: {context.request.decision === 'agree' ? 'Setuju' : context.request.decision === 'decline' ? 'Tidak setuju' : 'Belum ada keputusan'}.{#if context.request.decided_at}{' '}Dicatat {decidedAt(context.request.decided_at)}.{/if}</p>{#if context.request.decision === 'decline'}<p class="declined">Jangan lakukan tindakan itu pada barang ini. Lanjutkan pemeriksaan tanpa tindakan tersebut, keluarkan barang di daftar barang dengan alasan "Pelanggan batal menjual barang ini", atau batalkan pelayanan dengan alasan "Tidak berkenan perhiasan dipotong" bila tidak ada barang lain.</p>{/if}{#if context.request.decision === 'agree' && context.request.signature}<SignatureImage value={context.request.signature} label="Tanda tangan pelanggan untuk {context.request.action_description}" />{/if}{/if}
		{#if !pending && context && !context.publication}<p>Admin belum menetapkan naskah untuk ditinjau.</p>{/if}
		{#if context?.publication || pending}
			{#if !pending && context?.publication}<p>Naskah yang akan ditampilkan:</p><p class="text">{context.publication.body}</p>{/if}
			<form onsubmit={send}>
				<label>Barang<select bind:value={itemId} required disabled={busy || !!pending || storageError || readonly()}><option value="">Pilih barang</option>{#each items as item (item.id)}<option value={item.id}>{item.description}</option>{/each}</select></label>
				<label>Tindakan yang akan dijelaskan<textarea bind:value={action} required maxlength="500" rows="3" disabled={busy || !!pending || storageError || readonly()}></textarea></label>
				{#if pending}<p>Hasil sebelumnya belum dipastikan. Coba lagi pada tab ini.</p>{/if}
				<button disabled={busy || storageError || readonly() || (!pending && (loading || !context?.publication))}>{pending ? 'Coba lagi' : 'Kirim ke tablet'}</button>
				{#if pending}<button type="button" class="secondary" disabled={busy || storageError} onclick={resolve}>Periksa dan hentikan jika belum tersimpan</button>{/if}
			</form>
		{/if}
		<button type="button" class="secondary" disabled={loading || busy} onclick={() => load()}>Muat ulang informasi</button>
		<!-- Reloaded when a request is sent or answered, so the history never lags behind the status above. -->
		{#if context?.lane === 'perhiasan'}<details class="history"><summary>Riwayat permintaan</summary>{#key `${context.request?.id ?? ''}:${context.request?.decision ?? ''}`}<InspectionConsentHistory {ticketId} {graphql} />{/key}</details>{/if}
	</SectionCard>
{/if}
<style>
	.history { margin-top: 16px; } .history summary { min-height: 44px; padding: 10px 0; color: #71520b; font-weight: 650; cursor: pointer; } .history summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	p { color: #526070; line-height: 1.5; } .text { white-space: pre-wrap; overflow-wrap: anywhere; color: #1a1a1a; }
	form, label { display: grid; gap: 12px; } select, textarea { width: 100%; padding: 12px; font: inherit; border: 1px solid #c9c5bb; border-radius: 8px; } label { font-weight: 600; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; } .secondary { margin-top: 12px; background: white; border: 1px solid #c9c5bb; }
	button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; } .error { color: #8e1e1e; }
	.declined { padding: 10px 14px; border-radius: 8px; background: #fbf1ea; color: #5c3420; }
</style>
