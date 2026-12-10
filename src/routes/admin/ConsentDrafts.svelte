<script lang="ts">
	import { onMount } from 'svelte';
	import '#lib/dashboard-controls.css';
	type Draft = { id: string; body: string; created_at: string; author: string };
	type Pending = { id: string; body: string };
	type Publication = { id: string; draft_id: string; body: string; published_at: string; publisher: string };
	type PendingPublication = { id: string; draftId: string; expectedId: string | null };
	let drafts = $state<Draft[]>([]), body = $state(''), pending = $state<Pending | null>(null);
	let loading = $state(true), busy = $state(false), storageError = $state(false), problem = $state(''), message = $state('');
	let current = $state<Publication | null>(null), currentReady = $state(false), review = $state<{ draft: Draft; expectedId: string | null } | null>(null);
	let pendingPublication = $state<PendingPublication | null>(null), publicationStorageError = $state(false);
	// One component per kind of text; the inspection text keeps its original storage keys.
	let { kind = 'inspection' }: { kind?: 'inspection' | 'akad' | 'declaration' } = $props();
	const copy = $derived({
		inspection: { intro: 'Siapkan dan tinjau redaksi Safar. Penetapan naskah tidak mencatat persetujuan pelanggan atau memberi izin memotong barang.', published: 'Naskah ditetapkan. CS dapat menyiapkan penjelasan pemeriksaan pada sesi yang memenuhi syarat.' },
		akad: { intro: 'Redaksi akad jual beli yang dibacakan CS dan tampil di tablet pelanggan bersama rincian transaksi. Penetapan naskah tidak mencatat persetujuan pelanggan.', published: 'Naskah ditetapkan. Permintaan tanda tangan berikutnya memakai naskah ini; persetujuan yang sudah ada tetap merujuk naskah lamanya.' },
		declaration: { intro: 'Pernyataan asal barang yang wajib dicentang pelanggan sebelum menandatangani penjualan barangnya kepada Safar. Penetapan naskah tidak mencatat pernyataan pelanggan.', published: 'Naskah ditetapkan. Permintaan tanda tangan penjualan berikutnya memakai pernyataan ini.' }
	}[kind]);
	const key = $derived(kind === 'inspection' ? 'safar-inspection-consent-draft-pending' : `safar-consent-${kind}-draft-pending`);
	const publicationKey = $derived(kind === 'inspection' ? 'safar-inspection-consent-publication-pending' : `safar-consent-${kind}-publication-pending`);
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Unavailable');
		return result.data;
	}
	async function load() {
		loading = true;
		try { drafts = (await graphql('query($kind: String) { adminInspectionConsentDrafts(kind: $kind) { id body created_at author } }', { kind })).adminInspectionConsentDrafts; }
		catch { drafts = []; problem = 'Daftar draf belum dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}
	async function loadCurrent() {
		currentReady = false;
		try { current = (await graphql('query($kind: String) { adminInspectionConsentPublication(kind: $kind) { id draft_id body published_at publisher } }', { kind })).adminInspectionConsentPublication; currentReady = true; }
		catch { current = null; problem = 'Naskah aktif belum dapat dipastikan. Periksa koneksi dan muat ulang.'; }
	}
	async function publish() {
		if (busy || publicationStorageError || (!pendingPublication && (!review || !currentReady))) return;
		problem = ''; message = '';
		try {
			if (!pendingPublication && review) {
				const next = { id: crypto.randomUUID(), draftId: review.draft.id, expectedId: review.expectedId };
				sessionStorage.setItem(publicationKey, JSON.stringify(next)); pendingPublication = next;
			}
		} catch { publicationStorageError = true; problem = 'Penyimpanan browser tidak tersedia; penetapan belum dikirim.'; return; }
		busy = true;
		try {
			const result = (await graphql('mutation($id: ID!, $draftId: ID!, $expectedId: ID, $kind: String) { publishInspectionConsentDraft(id: $id, draftId: $draftId, expectedId: $expectedId, kind: $kind) }', { ...pendingPublication, kind })).publishInspectionConsentDraft;
			if (result !== 'published' && result !== 'conflict') throw new Error('Unavailable');
			sessionStorage.removeItem(publicationKey); pendingPublication = null; review = null;
			await loadCurrent();
			message = result === 'published' ? copy.published : 'Naskah aktif berubah. Tinjau kembali sebelum menetapkan.';
		} catch { problem = 'Hasil penetapan belum dapat dipastikan. Coba lagi pada tab ini.'; }
		finally { busy = false; }
	}
	async function save(event: SubmitEvent) {
		event.preventDefault(); if (busy || storageError) return;
		problem = ''; message = '';
		if (!pending && (!body.trim() || body.length > 6000)) { problem = 'Isi naskah dengan maksimal 6.000 karakter.'; return; }
		try {
			if (!pending) { const next = { id: crypto.randomUUID(), body }; sessionStorage.setItem(key, JSON.stringify(next)); pending = next; }
		} catch { storageError = true; problem = 'Penyimpanan browser tidak tersedia; draf belum dikirim.'; return; }
		busy = true;
		try {
			await graphql('mutation($id: ID!, $body: String!, $kind: String) { saveInspectionConsentDraft(id: $id, body: $body, kind: $kind) { id } }', { ...pending, kind });
			sessionStorage.removeItem(key); pending = null; body = ''; message = 'Draf tersimpan untuk peninjauan.'; await load();
		} catch { problem = 'Hasil penyimpanan belum dapat dipastikan. Coba lagi pada tab ini.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || typeof value.body !== 'string' || !value.body.trim() || value.body.length > 6000) throw new Error('Invalid draft');
				pending = value; body = value.body;
			}
		} catch { storageError = true; problem = 'Draf tertunda tidak dapat dibaca. Hubungi administrator.'; }
		try {
			const saved = sessionStorage.getItem(publicationKey);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !uuid.test(value.id) || typeof value.draftId !== 'string' || !uuid.test(value.draftId) || (value.expectedId !== null && (typeof value.expectedId !== 'string' || !uuid.test(value.expectedId)))) throw new Error('Invalid publication');
				pendingPublication = value;
			}
		} catch { publicationStorageError = true; problem = 'Penetapan tertunda tidak dapat dibaca. Hubungi administrator.'; }
		void load();
		void loadCurrent();
	});
</script>

<div class="dashboard-tool" data-unsaved={Boolean(body || pending || pendingPublication)}>
	<div class="tool-body">
	<p>{copy.intro}</p>
	<h3>Naskah yang ditetapkan</h3>
	{#if !currentReady}<p>Naskah aktif belum dapat dipastikan.</p>{:else if !current}<p>Belum ada naskah yang ditetapkan.</p>{:else}
		<p>Oleh {current.publisher} pada {new Date(current.published_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p><p class="text">{current.body}</p>
	{/if}
	<button type="button" onclick={loadCurrent} disabled={busy}>Muat ulang naskah</button>
	{#if pendingPublication}
		<p>Hasil penetapan sebelumnya belum dipastikan. Coba kembali pada tab ini.</p>
		<button type="button" onclick={publish} disabled={busy || publicationStorageError}>Coba penetapan lagi</button>
	{:else if review}
		<h3>Tinjau naskah sebelum menetapkan</h3><p class="text">{review.draft.body}</p>
		<p>Pastikan redaksi telah ditinjau oleh pihak Safar yang berwenang.</p>
		<button type="button" onclick={publish} disabled={busy || !currentReady || publicationStorageError}>Saya sudah meninjau, tetapkan naskah</button>
		<button type="button" onclick={() => review = null} disabled={busy}>Kembali</button>
	{/if}
	<form onsubmit={save}>
		<label for="consent-draft-{kind}">Naskah draf</label>
		<textarea id="consent-draft-{kind}" bind:value={body} maxlength="6000" required disabled={busy || !!pending || storageError} rows="8"></textarea>
		{#if pending}<p>Hasil sebelumnya belum dipastikan. Coba simpan kembali pada tab ini.</p>{/if}
		<button type="submit" disabled={busy || storageError}>{pending ? 'Coba simpan lagi' : 'Simpan draf'}</button>
	</form>
	{#if problem}<p class="error" role="alert">{problem}</p>{/if}{#if message}<p role="status">{message}</p>{/if}
	<h3>Draf terbaru</h3>
	<button type="button" onclick={load} disabled={loading || busy}>Muat ulang draf</button>
	{#if loading}<p>Memuat draf…</p>{:else if drafts.length === 0}<p>Belum ada draf yang dapat ditampilkan.</p>{:else}
		<p>Menampilkan paling banyak 20 draf terbaru.</p>
		{#each drafts as draft (draft.id)}
			<article><p>Oleh {draft.author} pada {new Date(draft.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p><p class="text">{draft.body}</p><button type="button" onclick={() => { problem = ''; message = ''; review = { draft, expectedId: current?.id ?? null }; }} disabled={busy || !currentReady || !!pendingPublication || publicationStorageError}>Tinjau untuk ditetapkan</button></article>
		{/each}
	{/if}
	</div>
</div>
<style>
	p { color: #606060; line-height: 1.5; }
	form { display: grid; gap: 12px; }
	textarea { width: 100%; box-sizing: border-box; padding: 12px; font: inherit; border: 1px solid #c9c5bb; border-radius: 8px; resize: vertical; }
	button { justify-self: start; min-height: 44px; padding: 10px 16px; background: white; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, textarea:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	article { border-bottom: 1px solid #e8e4d8; padding: 8px 0; }
	.text { white-space: pre-wrap; overflow-wrap: anywhere; color: #1a1a1a; }
	.error { color: #8e1e1e; }
</style>
