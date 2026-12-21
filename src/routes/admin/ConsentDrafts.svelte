<script lang="ts">
	import { onMount } from 'svelte';
	import '#lib/dashboard-controls.css';
	import { akadPlaceholderHelp, akadPlaceholders, purchaseAkadPlaceholderHelp, purchaseAkadPlaceholders } from '../../lib/akad';
	// The recommended wording of each text (owner decision 2026-12-18) fills an empty draft; an administrator still
	// reviews it and publishes it.
	import { recommendedTexts } from '../../lib/recommended-texts';
	type Draft = { id: string; body: string; created_at: string; author: string };
	type Pending = { id: string; body: string };
	type Publication = { id: string; draft_id: string; body: string; published_at: string; publisher: string };
	type PendingPublication = { id: string; draftId: string; expectedId: string | null };
	type ConsentStatus = { ready: boolean; published_at: string | null };
	let drafts = $state<Draft[]>([]), body = $state(''), pending = $state<Pending | null>(null);
	let loading = $state(true), busy = $state(false), storageError = $state(false), problem = $state(''), message = $state('');
	let current = $state<Publication | null>(null), currentReady = $state(false), review = $state<{ draft: Draft; expectedId: string | null } | null>(null);
	let pendingPublication = $state<PendingPublication | null>(null), publicationStorageError = $state(false);
	// One component per kind of text; the inspection text keeps its original storage keys.
	let { kind = 'inspection', onStatus }: { kind?: 'inspection' | 'akad' | 'akad_buy' | 'declaration'; onStatus?: (status: ConsentStatus) => void } = $props();
	const copy = $derived({
		inspection: { intro: 'Siapkan dan tinjau redaksi Safar. Penetapan naskah tidak mencatat persetujuan pelanggan atau memberi izin memotong barang.', published: 'Naskah ditetapkan. CS dapat menyiapkan penjelasan pemeriksaan pada sesi yang memenuhi syarat.' },
		akad: { intro: 'Redaksi akad saat pelanggan menjual emasnya kepada Safar, dibacakan CS dan tampil di tablet pelanggan bersama rincian transaksi. Penetapan naskah tidak mencatat persetujuan pelanggan.', published: 'Naskah ditetapkan. Permintaan tanda tangan berikutnya memakai naskah ini; persetujuan yang sudah ada tetap merujuk naskah lamanya.' },
		akad_buy: { intro: 'Redaksi akad saat pelanggan membeli barang dari Safar, dibacakan CS dan tampil di tablet pelanggan bersama rincian transaksi. Penetapan naskah tidak mencatat persetujuan pelanggan.', published: 'Naskah ditetapkan. Permintaan tanda tangan pembelian berikutnya memakai naskah ini; persetujuan yang sudah ada tetap merujuk naskah lamanya.' },
		declaration: { intro: 'Pernyataan asal barang yang wajib dicentang pelanggan sebelum menandatangani penjualan barangnya kepada Safar. Penetapan naskah tidak mencatat pernyataan pelanggan.', published: 'Naskah ditetapkan. Permintaan tanda tangan penjualan berikutnya memakai pernyataan ini.' }
	}[kind]);
	const key = $derived(kind === 'inspection' ? 'safar-inspection-consent-draft-pending' : `safar-consent-${kind}-draft-pending`);
	const publicationKey = $derived(kind === 'inspection' ? 'safar-inspection-consent-publication-pending' : `safar-consent-${kind}-publication-pending`);
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	// Messages show next to what caused them: the published text and its review, the draft form, or the draft list.
	type Place = 'current' | 'draft' | 'list';
	let problemAt = $state<Place>('draft'), messageAt = $state<Place>('draft');
	const fail = (text: string, at: Place) => { problem = text; problemAt = at; };
	const done = (text: string, at: Place) => { message = text; messageAt = at; };
	// The list starts with the three newest drafts; long drafts start as three lines.
	const preview = 3;
	let showAll = $state(false), opened = $state<string[]>([]);
	const long = (text: string) => text.length > 240 || text.split('\n').length > 3;
	function when(value: string) {
		const date = new Date(value);
		const day = date.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
		return `${day} pukul ${date.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })} WIB`;
	}
	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Unavailable');
		return result.data;
	}
	async function load() {
		loading = true;
		try { drafts = (await graphql('query($kind: String) { adminInspectionConsentDrafts(kind: $kind) { id body created_at author } }', { kind })).adminInspectionConsentDrafts; }
		catch { drafts = []; fail('Daftar draf belum dapat dimuat. Periksa koneksi dan muat ulang.', 'list'); }
		finally { loading = false; }
	}
	async function loadCurrent() {
		currentReady = false;
		try { current = (await graphql('query($kind: String) { adminInspectionConsentPublication(kind: $kind) { id draft_id body published_at publisher } }', { kind })).adminInspectionConsentPublication; currentReady = true; }
		catch { current = null; fail('Naskah aktif belum dapat dipastikan. Periksa koneksi dan muat ulang.', 'current'); }
		onStatus?.({ ready: currentReady, published_at: current?.published_at ?? null });
	}
	async function publish() {
		if (busy || publicationStorageError || (!pendingPublication && (!review || !currentReady))) return;
		problem = ''; message = '';
		try {
			if (!pendingPublication && review) {
				const next = { id: crypto.randomUUID(), draftId: review.draft.id, expectedId: review.expectedId };
				sessionStorage.setItem(publicationKey, JSON.stringify(next)); pendingPublication = next;
			}
		} catch { publicationStorageError = true; fail('Penyimpanan browser tidak tersedia; penetapan belum dikirim.', 'current'); return; }
		busy = true;
		try {
			const result = (await graphql('mutation($id: ID!, $draftId: ID!, $expectedId: ID, $kind: String) { publishInspectionConsentDraft(id: $id, draftId: $draftId, expectedId: $expectedId, kind: $kind) }', { ...pendingPublication, kind })).publishInspectionConsentDraft;
			if (result !== 'published' && result !== 'conflict') throw new Error('Unavailable');
			sessionStorage.removeItem(publicationKey); pendingPublication = null; review = null;
			await loadCurrent();
			if (result === 'published') done(copy.published, 'current'); else fail('Naskah aktif berubah. Tinjau kembali sebelum menetapkan.', 'current');
		} catch { fail('Hasil penetapan belum dapat dipastikan. Coba lagi pada tab ini.', 'current'); }
		finally { busy = false; }
	}
	async function save(event: SubmitEvent) {
		event.preventDefault(); if (busy || storageError) return;
		problem = ''; message = '';
		if (!pending && (!body.trim() || body.length > 6000)) { fail('Isi naskah dengan maksimal 6.000 karakter.', 'draft'); return; }
		try {
			if (!pending) { const next = { id: crypto.randomUUID(), body }; sessionStorage.setItem(key, JSON.stringify(next)); pending = next; }
		} catch { storageError = true; fail('Penyimpanan browser tidak tersedia; draf belum dikirim.', 'draft'); return; }
		busy = true;
		try {
			await graphql('mutation($id: ID!, $body: String!, $kind: String) { saveInspectionConsentDraft(id: $id, body: $body, kind: $kind) { id } }', { ...pending, kind });
			sessionStorage.removeItem(key); pending = null; body = ''; done('Draf tersimpan untuk peninjauan.', 'draft'); await load();
		} catch { fail('Hasil penyimpanan belum dapat dipastikan. Coba lagi pada tab ini.', 'draft'); }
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
		} catch { storageError = true; fail('Draf tertunda tidak dapat dibaca. Hubungi administrator.', 'draft'); }
		try {
			const saved = sessionStorage.getItem(publicationKey);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !uuid.test(value.id) || typeof value.draftId !== 'string' || !uuid.test(value.draftId) || (value.expectedId !== null && (typeof value.expectedId !== 'string' || !uuid.test(value.expectedId)))) throw new Error('Invalid publication');
				pendingPublication = value;
			}
		} catch { publicationStorageError = true; fail('Penetapan tertunda tidak dapat dibaca. Hubungi administrator.', 'current'); }
		void load();
		void loadCurrent();
	});
</script>

{#snippet note(place: Place)}
	{#if problem && problemAt === place}<p class="error" role="alert">{problem}</p>{/if}
	{#if message && messageAt === place}<p class="ok" role="status">{message}</p>{/if}
{/snippet}

<div class="dashboard-tool" data-unsaved={Boolean(body || pending || pendingPublication)}>
	<div class="tool-body split">
	<div class="editor">
	<p>{copy.intro}</p>
	<div class="block-head"><h3>Naskah yang ditetapkan</h3><button type="button" class="secondary small" onclick={loadCurrent} disabled={busy}>Muat ulang naskah</button></div>
	{#if !currentReady}<p>Naskah aktif belum dapat dipastikan.</p>{:else if !current}<p class="empty">Belum ada naskah yang ditetapkan.</p>{:else}
		<p class="byline">{when(current.published_at)}, oleh {current.publisher}</p><div class="doc"><p class="text">{current.body}</p></div>
	{/if}
	{@render note('current')}
	{#if pendingPublication}
		<div class="review" role="status">
			<p>Hasil penetapan sebelumnya belum dipastikan. Coba kembali pada tab ini.</p>
			<div class="actions"><button type="button" onclick={publish} disabled={busy || publicationStorageError}>Coba penetapan lagi</button></div>
		</div>
	{:else if review}
		<div class="review" aria-labelledby={`review-title-${kind}`}>
			<h3 id={`review-title-${kind}`}>Tinjau naskah sebelum menetapkan</h3>
			<p class="byline">Draf {when(review.draft.created_at)}, oleh {review.draft.author}</p>
			<div class="doc"><p class="text">{review.draft.body}</p></div>
			<p>Pastikan redaksi telah ditinjau oleh pihak Safar yang berwenang.</p>
			<div class="actions"><button type="button" onclick={publish} disabled={busy || !currentReady || publicationStorageError}>Saya sudah meninjau, tetapkan naskah</button>
			<button type="button" class="secondary" onclick={() => review = null} disabled={busy}>Kembali</button></div>
		</div>
	{/if}
	<form onsubmit={save}>
		<label for="consent-draft-{kind}">Naskah draf</label>
		<textarea id="consent-draft-{kind}" bind:value={body} maxlength="6000" required disabled={busy || !!pending || storageError} rows="8" aria-describedby="consent-count-{kind}"></textarea>
		<p class="count" id="consent-count-{kind}">{body.length.toLocaleString('id-ID')} / 6.000 karakter</p>
		{#if kind === 'akad' || kind === 'akad_buy'}
			{@const keys = kind === 'akad' ? akadPlaceholders : purchaseAkadPlaceholders}
			{@const help = (kind === 'akad' ? akadPlaceholderHelp : purchaseAkadPlaceholderHelp) as Record<string, string>}
			<details class="placeholders">
				<summary>Isian otomatis dari transaksi</summary>
				<p>Tulis penanda berikut di naskah; sistem mengisinya dari rincian yang dikirim ke tablet, sehingga yang dibacakan CS, tampil di tablet dan tercetak di PDF selalu sama. Basmalah tampil otomatis di tablet. Pisahkan paragraf dengan baris kosong.</p>
				<dl>{#each keys as key (key)}<div><dt><code>{`{${key}}`}</code></dt><dd>{help[key]}</dd></div>{/each}</dl>
			</details>
		{/if}
		{#if !body.trim() && !pending}<div class="recommend"><button type="button" class="secondary" disabled={busy || storageError} onclick={() => body = recommendedTexts[kind]}>Pakai teks rekomendasi</button><p class="hint">Mengisi draf dengan redaksi yang disarankan. Baca dan sesuaikan, lalu simpan dan tetapkan seperti biasa.</p></div>{/if}
		{#if pending}<p>Hasil sebelumnya belum dipastikan. Coba simpan kembali pada tab ini.</p>{/if}
		<button type="submit" disabled={busy || storageError}>{pending ? 'Coba simpan lagi' : 'Simpan draf'}</button>
		{@render note('draft')}
	</form>
	</div>
	<section class="history" aria-label="Draf terbaru">
	<div class="block-head"><h3>Draf terbaru</h3><button type="button" class="secondary small" onclick={load} disabled={loading || busy}>Muat ulang draf</button></div>
	{@render note('list')}
	{#if loading}<p>Memuat draf…</p>{:else if drafts.length === 0}<p class="empty">Belum ada draf yang dapat ditampilkan.</p>{:else}
		<p class="count">{drafts.length > preview && !showAll ? `Menampilkan ${preview} dari ${drafts.length} draf terbaru.` : 'Menampilkan paling banyak 20 draf terbaru.'}</p>
		{#each showAll ? drafts : drafts.slice(0, preview) as draft (draft.id)}
			{@const open = opened.includes(draft.id) || !long(draft.body)}
			<!-- "Tinjau untuk ditetapkan" stays the first button of each draft. -->
			<article>
				<p class="byline">{when(draft.created_at)}, oleh {draft.author}{#if currentReady && current && current.body === draft.body}<span class="same">Sama dengan naskah yang ditetapkan</span>{/if}</p>
				<div class="doc"><p class="text" class:clamp={!open}>{draft.body}</p></div>
				<div class="actions"><button type="button" class="secondary" onclick={() => { problem = ''; message = ''; review = { draft, expectedId: current?.id ?? null }; }} disabled={busy || !currentReady || !!pendingPublication || publicationStorageError}>Tinjau untuk ditetapkan</button>
				{#if long(draft.body)}<button type="button" class="link" aria-expanded={opened.includes(draft.id)} onclick={() => opened = opened.includes(draft.id) ? opened.filter((id) => id !== draft.id) : [...opened, draft.id]}>{opened.includes(draft.id) ? 'Ringkas' : 'Baca lengkap'}</button>{/if}</div>
			</article>
		{/each}
		{#if drafts.length > preview}<button type="button" class="secondary" aria-expanded={showAll} onclick={() => showAll = !showAll}>{showAll ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${drafts.length})`}</button>{/if}
	{/if}
	</section>
	</div>
</div>
<style>
	p { color: #606060; line-height: 1.5; }
	form { display: grid; gap: 8px; margin-top: 24px; }
	textarea { width: 100%; box-sizing: border-box; padding: 12px; font: inherit; border: 1px solid #c9c5bb; border-radius: 8px; resize: vertical; }
	button { justify-self: start; min-height: 44px; padding: 10px 16px; border-radius: 8px; font: inherit; cursor: pointer; }
	/* Gold stays for saving and publishing; reloads, going back and opening a review are secondary. */
	button.secondary { border: 1px solid #c9c5bb; background: #fffdf6; color: #202b3a; font-weight: 650; }
	button.secondary:hover:not(:disabled) { border-color: #c9c5bb; background: #f5efe2; }
	button.small { min-height: 40px; padding: 6px 14px; font-size: .875rem; }
	/* Repeated class: the shared admin rule paints every non-secondary button gold. */
	button.link.link.link { min-height: 40px; padding: 6px 4px; border: 0; background: none; color: #71520b; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }
	button.link.link.link:hover:not(:disabled) { border: 0; background: none; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, textarea:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.block-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin: 24px 0 8px; }
	.block-head h3 { margin: 0; }
	.editor > p:first-child { margin-top: 0; }
	.editor > p:first-child + .block-head { margin-top: 16px; }
	/* The editor on the left and the latest drafts on the right when the workspace is wide, stacked otherwise. */
	.tool-body.split { max-width: none; }
	@container admin-content (min-width: 1100px) {
		.tool-body.split { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(320px, .85fr); align-items: start; gap: 40px; }
		.history { padding-left: 40px; border-left: 1px solid #e9e1d2; }
		.history > .block-head:first-child { margin-top: 0; }
	}
	.byline { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0 0 8px; font-size: .875rem; }
	.same { padding: 2px 10px; border-radius: 99px; background: #dcefe0; color: #22543a; font-size: .75rem; font-weight: 700; }
	/* The text itself reads as a document, apart from the grey guidance around it. */
	.doc { max-width: 68ch; padding: 14px 18px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; }
	.text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; color: #1a1a1a; }
	.text.clamp { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
	.review { margin-top: 16px; padding: 16px 18px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf6e3; }
	.review h3 { margin: 0 0 4px; } .review > p:last-of-type { margin-bottom: 0; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
	article { padding: 14px 0; border-top: 1px solid #e8e4d8; }
	.count { margin: 0; font-size: .82rem; font-variant-numeric: tabular-nums; }
	.recommend { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .recommend .hint { margin: 0; color: #526070; font-size: .9rem; }
	.placeholders { margin: 8px 0; padding: 12px 14px; border: 1px solid #e8e4d8; border-radius: 10px; background: #fffcf5; }
	.placeholders summary { font-weight: 700; cursor: pointer; } .placeholders p { margin: 8px 0; }
	.placeholders dl { display: grid; gap: 4px; margin: 0 0 8px; } .placeholders dl div { display: grid; grid-template-columns: 130px 1fr; gap: 8px; }
	.placeholders dt code { font-weight: 700; } .placeholders dd { margin: 0; }
	.empty { padding: 12px 14px; border: 1px dashed #d8cbb0; border-radius: 8px; }
	.error { color: #8e1e1e; }
	.ok { margin: 4px 0 0; padding: 10px 12px; border: 1px solid #b9d9c2; border-radius: 8px; background: #eef7f0; color: #22543a; font-weight: 650; }
</style>
