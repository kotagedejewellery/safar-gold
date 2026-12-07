<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	type Entry = { name: string; unit: string; amount: string };
	type Prices = { id: string; published_at: string; entries: Entry[] };
	type Publication = Prices & { publisher_name: string };
	type Pending = { id: string; expectedId: string | null; entries: Entry[] };
	let entries = $state<Entry[]>([{ name: '', unit: '', amount: '' }]);
	let savedEntries = $state('');
	let current = $state<Prices | null>(null);
	let pending = $state<Pending | null>(null);
	let review = $state(false), loading = $state(true), busy = $state(false), storageError = $state(false);
	let currentReady = $state(false);
	let message = $state(''), error = $state('');
	let publications = $state<Publication[]>([]), historyCursors = $state<(string | null)[]>([null]);
	let historyNext = $state<string | null>(null), historyLoading = $state(true), historyError = $state('');
	let historyRequest = 0;
	const key = 'safar-reference-prices-pending';
	const valid = (entry: Entry) => typeof entry.name === 'string' && !!entry.name.trim() && entry.name.trim().length <= 100 && typeof entry.unit === 'string' && !!entry.unit.trim() && entry.unit.trim().length <= 40 && typeof entry.amount === 'string' && entry.amount.trim().length <= 30 && /^\d+(?:[.,]\d+)?$/.test(entry.amount.trim()) && /[1-9]/.test(entry.amount);
	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const body = await response.json();
		if (!response.ok || body.errors) throw new Error('Unavailable');
		return body.data;
	}
	async function loadCurrent() {
		loading = true;
		try { current = (await graphql('query { adminReferencePrices { id published_at entries { name unit amount } } }')).adminReferencePrices; currentReady = true; }
		catch { currentReady = false; error = 'Harga acuan tidak dapat dimuat. Periksa koneksi dan muat ulang.'; throw new Error('Unavailable'); }
		finally { loading = false; }
	}
	async function loadHistory(next: (string | null)[]) {
		const request = ++historyRequest;
		historyLoading = true; historyError = '';
		try {
			const result = await graphql('query($after: ID) { adminReferencePriceHistory(after: $after) { publications { id published_at publisher_name entries { name unit amount } } nextCursor } }', { after: next[next.length - 1] });
			if (request !== historyRequest) return;
			publications = result.adminReferencePriceHistory.publications; historyNext = result.adminReferencePriceHistory.nextCursor; historyCursors = next;
		} catch { if (request === historyRequest) { publications = []; historyNext = null; historyError = 'Riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (request === historyRequest) historyLoading = false; }
	}
	function prepare() {
		error = ''; message = '';
		if (entries.length < 1 || entries.length > 20 || !entries.every(valid)) { error = 'Lengkapi nama, satuan, dan harga positif untuk setiap baris.'; return; }
		review = true;
	}
	async function publish() {
		if (busy || storageError || loading || (!pending && !currentReady)) return;
		error = ''; message = '';
		try {
			if (!pending) {
				if (!review || !entries.every(valid)) return;
				const next = { id: crypto.randomUUID(), expectedId: current?.id ?? null, entries: entries.map((entry) => ({ name: entry.name.trim(), unit: entry.unit.trim(), amount: entry.amount.trim() })) };
				sessionStorage.setItem(key, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Harga belum dikirim.'; return; }
		busy = true;
		try {
			const result = (await graphql('mutation($id: ID!, $expectedId: ID, $entries: [ReferencePriceInput!]!) { publishReferencePrices(id: $id, expectedId: $expectedId, entries: $entries) { status publication { id published_at entries { name unit amount } } } }', pending)).publishReferencePrices;
			if (!['published', 'conflict'].includes(result.status)) throw new Error('Invalid response');
			if (result.status === 'published') savedEntries = JSON.stringify(entries);
			sessionStorage.removeItem(key); pending = null; review = false;
			void loadHistory([null]);
			await loadCurrent();
			message = result.status === 'published' ? 'Harga acuan dipublikasikan.' : 'Harga acuan sudah berubah di sesi lain. Periksa harga terbaru dan tinjau kembali sebelum menerbitkan.';
		} catch { error = 'Hasil belum dapat dipastikan. Coba lagi pada tab ini atau hubungi administrator.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || (value.expectedId !== null && (typeof value.expectedId !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.expectedId))) || !Array.isArray(value.entries) || value.entries.length < 1 || value.entries.length > 20 || !value.entries.every(valid)) throw new Error('Invalid pending request');
				pending = value; entries = value.entries; review = true;
			}
		} catch { storageError = true; error = 'Permintaan sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
		void loadCurrent().catch(() => {});
		void loadHistory([null]);
	});
</script>

<svelte:head><title>Harga acuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(pending || (entries.some((entry) => entry.name || entry.unit || entry.amount) && JSON.stringify(entries) !== savedEntries))}>

	<section class="admin-workspace">
		<h1>Harga acuan</h1>
		<p>Masukkan harga dalam rupiah dan satuannya. Harga ini ditampilkan sebagai acuan dan belum digunakan untuk menghitung transaksi.</p>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		{#if message}<p role="status">{message}</p>{/if}
		<div class="page-grid"><div class="page-panel"><h2>Harga yang dipublikasikan</h2>
		{#if loading}<p>Memuat harga…</p>{:else if !currentReady}<p>Harga saat ini belum dapat dipastikan.</p>{:else if !current}<p class="empty">Belum ada harga acuan.</p>{:else}<p>Diperbarui {new Date(current.published_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p><ul>{#each current.entries as entry}<li>{entry.name}: Rp {entry.amount} / {entry.unit}</li>{/each}</ul>{/if}
		{#if !loading && !currentReady}<button class="secondary" onclick={() => { error = ''; void loadCurrent().catch(() => {}); }}>Muat ulang harga</button>{/if}
		</div><div class="page-panel"><h2>Siapkan harga baru</h2>
		<p>Daftar baru menggantikan seluruh daftar yang ditampilkan. Periksa setiap baris sebelum menerbitkan.</p>
		{#if review}
			<h3>Tinjau harga</h3><ul>{#each entries as entry}<li>{entry.name}: Rp {entry.amount} / {entry.unit}</li>{/each}</ul>
			{#if pending}<p>Hasil penerbitan sebelumnya belum dipastikan. Gunakan Coba lagi pada tab ini.</p>{/if}
			<div class="actions"><button disabled={busy || loading || storageError || (!pending && !currentReady)} onclick={publish}>{pending ? 'Coba lagi' : 'Publikasikan harga'}</button><button class="secondary" disabled={busy || !!pending} onclick={() => review = false}>Ubah daftar</button></div>
		{:else}
			<form onsubmit={(event) => { event.preventDefault(); prepare(); }}>
				{#each entries as entry, index}
					<fieldset><legend>Harga {index + 1}</legend><label>Nama<input required maxlength="100" bind:value={entry.name} /></label><label>Satuan<input required maxlength="40" bind:value={entry.unit} placeholder="Contoh: gram" /></label><label>Harga rupiah<input required maxlength="30" inputmode="decimal" bind:value={entry.amount} aria-describedby="amount-help" /></label>{#if entries.length > 1}<button type="button" class="secondary" onclick={() => entries = entries.filter((_, i) => i !== index)}>Hapus baris {index + 1}</button>{/if}</fieldset>
				{/each}
				<p id="amount-help">Gunakan angka dan titik atau koma desimal, tanpa pemisah ribuan. Nilai tidak dibulatkan.</p>
				<div class="actions"><button type="button" class="secondary" disabled={entries.length >= 20} onclick={() => entries = [...entries, { name: '', unit: '', amount: '' }]}>Tambah harga</button><button disabled={loading || storageError || !currentReady}>Tinjau harga</button></div>
			</form>
		{/if}
		</div></div><div class="page-panel history-panel"><div class="panel-heading"><div><h2>Riwayat publikasi</h2>
		<p>Nama penerbit mengikuti nama akun saat ini. Harga dalam riwayat adalah daftar yang diterbitkan pada waktu tersebut.</p></div><button class="secondary" disabled={historyLoading} onclick={() => loadHistory([null])}>Muat ulang riwayat</button></div>
		{#if historyError}<p class="error" role="alert">{historyError}</p>{:else if historyLoading}<p>Memuat riwayat…</p>{:else if publications.length === 0}<p class="empty">Belum ada publikasi harga.</p>{:else}
			<ol class="history">{#each publications as publication (publication.id)}<li><strong>{new Date(publication.published_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB · {publication.publisher_name}</strong><ul>{#each publication.entries as entry}<li>{entry.name}: Rp {entry.amount} / {entry.unit}</li>{/each}</ul></li>{/each}</ol>
		{/if}
		{#if historyCursors.length > 1 || historyNext}<nav class="actions" aria-label="Halaman riwayat harga"><button class="secondary" disabled={historyLoading || historyCursors.length === 1} onclick={() => loadHistory(historyCursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {historyCursors.length}</span><button class="secondary" disabled={historyLoading || !historyNext} onclick={() => historyNext && loadHistory([...historyCursors, historyNext])}>Berikutnya</button></nav>{/if}
		</div>
	</section>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	section { max-width: 760px; margin: auto; padding: 36px clamp(20px, 4vw, 48px); }
	h1, h2 { font-family: 'Safar Playfair', Georgia, serif; }
	h1 { font-size: 2rem; }
	h2 { margin-top: 32px; font-size: 1.4rem; }
	p, li { color: #606060; line-height: 1.5; overflow-wrap: anywhere; }
	form, fieldset, label { display: grid; gap: 12px; }
	fieldset { padding: 16px; border: 1px solid #e8e4d8; border-radius: 8px; }
	label { gap: 6px; font-weight: 600; }
	input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	.history { padding-left: 24px; font-variant-numeric: tabular-nums; }
	.history > li { padding: 12px 0; border-bottom: 1px solid #e8e4d8; }
	.history strong { color: #1a1a1a; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }


	.history-panel { margin-top: 24px; }

</style>
