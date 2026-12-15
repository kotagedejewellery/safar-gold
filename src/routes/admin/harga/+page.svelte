<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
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
	type SourceStatus = { configured: boolean; last_attempt_at: string | null; last_status: string | null; last_error: string | null; next_run_at: string | null; behind: boolean };
	type Market = {
		gold: { fetched_at: string; xau_usd_oz: string; xag_usd_oz: string | null; xpd_usd_oz: string | null; usd_idr: string; usd_idr_source: string; idr_per_gram: string; previous_idr_per_gram: string | null } | null;
		antam: { fetched_at: string; idr_per_gram: string; previous_idr_per_gram: string | null; buyback_idr_per_gram: string | null; previous_buyback_idr_per_gram: string | null; source_updated_at: string | null; previous_source_updated_at: string | null; change_idr_per_gram: string | null; buyback_change_idr_per_gram: string | null } | null;
		goldStatus: SourceStatus; antamStatus: SourceStatus;
	};
	type MarketSource = 'metalpriceapi' | 'antam';
	const marketFields = 'gold { fetched_at xau_usd_oz xag_usd_oz xpd_usd_oz usd_idr usd_idr_source idr_per_gram previous_idr_per_gram } antam { fetched_at idr_per_gram previous_idr_per_gram buyback_idr_per_gram previous_buyback_idr_per_gram source_updated_at previous_source_updated_at change_idr_per_gram buyback_change_idr_per_gram } goldStatus { configured last_attempt_at last_status last_error next_run_at behind } antamStatus { configured last_attempt_at last_status last_error next_run_at behind }';
	let market = $state<Market | null>(null), marketLoading = $state(true), marketError = $state('');
	let refreshing = $state<MarketSource | null>(null);
	let marketNotice = $state<Record<MarketSource, string>>({ metalpriceapi: '', antam: '' });
	const marketErrors: Record<string, string> = {
		not_configured: 'Kunci API belum diatur di server.',
		network: 'Server tidak dapat terhubung ke penyedia.',
		timeout: 'Penyedia tidak menjawab tepat waktu.',
		provider_http: 'Penyedia menolak permintaan. Periksa kunci API dan kuota paket.',
		provider_rejected: 'Penyedia tidak mengirim data. Periksa kunci API dan kuota paket.',
		invalid_data: 'Data dari penyedia tidak wajar sehingga tidak disimpan.',
		source_blocked: 'Logam Mulia menolak akses Firecrawl. Coba lagi nanti.',
		parse_failed: 'Harga tidak ditemukan di halaman Logam Mulia. Tampilan situsnya mungkin berubah.'
	};
	const refreshNotices: Record<string, string> = { ok: 'Data diperbarui.', cooldown: 'Data baru saja diambil. Coba lagi beberapa menit lagi.', busy: 'Pengambilan sedang berjalan. Muat ulang sebentar lagi.' };
	const wib = (value: string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} WIB`;
	const rupiah = (value: string) => `Rp ${BigInt(value).toLocaleString('id-ID')}`;
	const decimal = (value: string) => Number(value).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	// Antam's change is against its previous published price (named by its time); world gold against the previous fetch.
	function change(current: string, previous: string | null, previousAntamTime: string | null = null) {
		if (previous === null) return null;
		const reference = previousAntamTime ? `harga Antam ${wib(previousAntamTime)}` : 'pengambilan sebelumnya';
		const difference = BigInt(current) - BigInt(previous);
		if (difference === 0n) return `Sama dengan ${reference}`;
		return `${difference > 0n ? 'Naik' : 'Turun'} Rp ${(difference > 0n ? difference : -difference).toLocaleString('id-ID')} dari ${reference}`;
	}
	// Antam's own change as its page states it; without it, the comparison above.
	function antamChange(official: string | null, current: string, previous: string | null, previousAntamTime: string | null) {
		if (official === null) return change(current, previous, previousAntamTime);
		const amount = BigInt(official);
		if (amount === 0n) return 'Tidak berubah menurut Logam Mulia';
		return `${amount > 0n ? 'Naik' : 'Turun'} Rp ${(amount > 0n ? amount : -amount).toLocaleString('id-ID')} menurut Logam Mulia`;
	}
	async function loadMarket() {
		marketLoading = true; marketError = '';
		try { market = (await graphql(`query { adminMarketPrices { ${marketFields} } }`)).adminMarketPrices; }
		catch { marketError = 'Data pasar tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { marketLoading = false; }
	}
	async function refreshMarket(source: MarketSource) {
		if (refreshing) return;
		refreshing = source; marketNotice[source] = '';
		try {
			const result = (await graphql(`mutation($source: MarketSource!) { refreshMarketPrices(source: $source) { status error_type prices { ${marketFields} } } }`, { source })).refreshMarketPrices;
			market = result.prices;
			marketNotice[source] = refreshNotices[result.status] ?? `Pengambilan gagal. ${marketErrors[result.error_type] ?? ''}`.trim();
		} catch { marketNotice[source] = 'Permintaan tidak dapat dikirim. Periksa koneksi dan coba lagi.'; }
		finally { refreshing = null; }
	}
	const key = 'safar-reference-prices-pending';
	// Fills the draft from the latest Antam or world-gold data. Matching rows get the new amount, other rows stay; nothing is
	// published: the admin adjusts the rows to Safar's own prices, then reviews and publishes as usual.
	const antamRows = ['Harga beli emas Antam', 'Buyback emas Antam'];
	let antamNote = $state('');
	function fillRows(rows: { name: string; unit: string; amount: string }[], note: string) {
		const next = entries.filter((entry) => entry.name || entry.unit || entry.amount);
		for (const row of rows) {
			const index = next.findIndex((entry) => entry.name.trim() === row.name);
			if (index >= 0) next[index] = { ...next[index], amount: row.amount };
			else if (next.length < 20) next.push(row);
		}
		entries = next;
		antamNote = note;
	}
	function fillFromAntam() {
		const antam = market?.antam;
		if (!antam) return;
		fillRows([{ name: antamRows[0], unit: 'gram', amount: antam.idr_per_gram }, ...(antam.buyback_idr_per_gram ? [{ name: antamRows[1], unit: 'gram', amount: antam.buyback_idr_per_gram }] : [])],
			`Diisi dari data Antam yang diambil ${wib(antam.fetched_at)}. Sesuaikan nama dan harga dengan harga Safar sebelum meninjau.`);
	}
	function fillFromGold() {
		const gold = market?.gold;
		if (!gold) return;
		fillRows([{ name: 'Harga emas dunia', unit: 'gram', amount: gold.idr_per_gram }],
			`Diisi dari data emas dunia yang diambil ${wib(gold.fetched_at)}. Sesuaikan nama dan harga dengan harga Safar sebelum meninjau.`);
	}
	// Amounts stay exactly as typed; these helpers only display them (grouped, decimal comma) and compare them.
	const amountPattern = /^(\d+)(?:[.,](\d+))?$/;
	const shown = (amount: string) => `Rp ${formatAmount(amount)}`;
	function scaled(amount: string, scale: number) {
		const [, whole, fraction = ''] = amountPattern.exec(amount.trim()) ?? [];
		return BigInt(whole + fraction.padEnd(scale, '0'));
	}
	function difference(next: string, previous: string) {
		const scale = Math.max(...[next, previous].map((value) => amountPattern.exec(value.trim())?.[2]?.length ?? 0));
		const delta = scaled(next, scale) - scaled(previous, scale), size = (delta < 0n ? -delta : delta).toString().padStart(scale + 1, '0');
		return { delta, text: shown(scale ? `${size.slice(0, -scale)}.${size.slice(-scale)}` : size) };
	}
	const rowKey = (entry: Entry) => `${entry.name.trim().toLowerCase()}|${entry.unit.trim().toLowerCase()}`;
	type Mark = { label: string; tone: 'new' | 'up' | 'down' | 'same' | 'gone' };
	// The review compares each row with the published list (matched by name and unit); rows left out are listed as removed.
	const reviewMarks = $derived(review && current ? entries.map((entry): Mark => {
		const before = current!.entries.find((old) => rowKey(old) === rowKey(entry));
		if (!before || !amountPattern.test(entry.amount.trim()) || !amountPattern.test(before.amount.trim())) return { label: 'Baru', tone: 'new' };
		const change = difference(entry.amount, before.amount);
		return change.delta === 0n ? { label: 'Tetap', tone: 'same' } : { label: `${change.delta > 0n ? 'Naik' : 'Turun'} ${change.text}`, tone: change.delta > 0n ? 'up' : 'down' };
	}) : null);
	const removedRows = $derived(review && current ? current.entries.filter((old) => !entries.some((entry) => rowKey(entry) === rowKey(old))) : []);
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
		void loadMarket();
	});
</script>

<svelte:head><title>Harga acuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(pending || (entries.some((entry) => entry.name || entry.unit || entry.amount) && JSON.stringify(entries) !== savedEntries))}>

	<section class="admin-workspace">
		<h1>Harga acuan</h1>
		<p>Masukkan harga dalam rupiah dan satuannya. Harga ini ditampilkan sebagai acuan dan belum digunakan untuk menghitung transaksi.</p>
		<div class="page-panel market-panel" aria-busy={marketLoading}>
			<div class="panel-heading"><div><h2>Data pasar</h2>
			<p>Acuan untuk menyiapkan harga. Nilai terakhir yang berhasil diambil juga tampil di website sebagai harga pasar, terpisah dari harga yang Anda terbitkan, dan tidak tampil di TV.</p></div><button class="secondary" disabled={marketLoading} onclick={loadMarket}>Muat ulang data pasar</button></div>
			{#if marketError}<p class="error" role="alert">{marketError}</p>{:else if !market}<p>Memuat data pasar…</p>{:else}
				<div class="market-grid">
					{#each [{ source: 'metalpriceapi' as const, title: 'Emas dunia', status: market.goldStatus, value: market.gold }, { source: 'antam' as const, title: 'Logam Mulia Antam', status: market.antamStatus, value: market.antam }] as card (card.source)}
						<article class="market-card" aria-labelledby={`market-${card.source}`}>
							<h3 id={`market-${card.source}`}>{card.title}</h3>
							{#if card.value}
								{#if card.source === 'antam'}<p class="market-label">Harga beli emas</p>{/if}
								<p class="market-value"><strong>{rupiah(card.value.idr_per_gram)}</strong> per gram</p>
								{@const movement = card.source === 'antam' && market.antam ? antamChange(market.antam.change_idr_per_gram, market.antam.idr_per_gram, market.antam.previous_idr_per_gram, market.antam.previous_source_updated_at) : change(card.value.idr_per_gram, card.value.previous_idr_per_gram)}
								{#if movement}<p class="market-change">{movement}</p>{/if}
								{#if card.source === 'metalpriceapi' && market.gold}
									<dl class="market-facts">
										<div><dt>Emas</dt><dd>USD {decimal(market.gold.xau_usd_oz)} / troy ounce</dd></div>
										<div><dt>Kurs</dt><dd>Rp {decimal(market.gold.usd_idr)} per USD ({market.gold.usd_idr_source === 'frankfurter' ? 'kurs acuan ECB via Frankfurter' : 'MetalpriceAPI'})</dd></div>
										{#if market.gold.xag_usd_oz}<div><dt>Perak</dt><dd>USD {decimal(market.gold.xag_usd_oz)} / troy ounce</dd></div>{/if}
										{#if market.gold.xpd_usd_oz}<div><dt>Palladium</dt><dd>USD {decimal(market.gold.xpd_usd_oz)} / troy ounce</dd></div>{/if}
									</dl>
								{:else if market.antam}
									{@const buybackMovement = market.antam.buyback_idr_per_gram ? antamChange(market.antam.buyback_change_idr_per_gram, market.antam.buyback_idr_per_gram, market.antam.previous_buyback_idr_per_gram, market.antam.previous_source_updated_at) : null}
									<dl class="market-facts">
										<div><dt>Buyback</dt><dd>{market.antam.buyback_idr_per_gram ? `${rupiah(market.antam.buyback_idr_per_gram)} per gram` : 'Tidak tercantum di halaman Antam'}{#if buybackMovement}<span class="market-sub">{buybackMovement}</span>{/if}</dd></div>
										{#if market.antam.source_updated_at}<div><dt>Diperbarui Antam</dt><dd>{wib(market.antam.source_updated_at)}</dd></div>{/if}
									</dl>
									<p class="market-note">Harga beli: yang dibayar pelanggan ke Antam per gram. Buyback: yang dibayar Antam saat pelanggan menjual.</p>
								{/if}
								<p class="market-time">Diambil {wib(card.value.fetched_at)}{card.source === 'metalpriceapi' ? ' dari MetalpriceAPI' : ' dari logammulia.com'}</p>
								{#if card.status.behind}<p class="market-warning">Jadwal pengambilan terakhir belum menghasilkan data baru.</p>{/if}
							{:else}
								<p class="empty">Belum ada data yang berhasil diambil.</p>
							{/if}
							{#if card.status.last_status === 'failed' && card.status.last_attempt_at}
								<p class="market-warning">Pengambilan {wib(card.status.last_attempt_at)} gagal. {marketErrors[card.status.last_error ?? ''] ?? ''}{card.value ? ' Angka di atas adalah data terakhir yang berhasil.' : ''}</p>
							{/if}
							{#if !card.status.configured}<p class="market-warning">{marketErrors.not_configured} Pengambilan otomatis tidak berjalan.</p>{:else if card.status.next_run_at}<p class="market-time">Pengambilan otomatis berikutnya {wib(card.status.next_run_at)}.</p>{/if}
							<div class="actions"><button class="secondary" disabled={!!refreshing || !card.status.configured} onclick={() => refreshMarket(card.source)}>{refreshing === card.source ? 'Mengambil data…' : 'Perbarui sekarang'}</button></div>
							{#if marketNotice[card.source]}<p role="status" class="market-notice">{marketNotice[card.source]}</p>{/if}
						</article>
					{/each}
				</div>
			{/if}
		</div>
		<div class="page-grid"><div class="page-panel"><h2>Harga yang dipublikasikan</h2>
		{#if loading}<p>Memuat harga…</p>{:else if !currentReady}<p>Harga saat ini belum dapat dipastikan.</p>{:else if !current}<p class="empty">Belum ada harga acuan.</p>{:else}<p>Diperbarui {wib(current.published_at)}</p>{@render priceRows(current.entries)}{/if}
		{#if !loading && !currentReady}<button class="secondary" onclick={() => { error = ''; void loadCurrent().catch(() => {}); }}>Muat ulang harga</button>{/if}
		</div><div class="page-panel"><h2>Siapkan harga baru</h2>
		<p>Daftar baru menggantikan seluruh daftar yang ditampilkan. Periksa setiap baris sebelum menerbitkan.</p>
		<!-- Results and problems show here, next to the buttons that caused them. -->
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		{#if message}<p class="notice" class:warn={message !== 'Harga acuan dipublikasikan.'} role="status">{message}</p>{/if}
		{#if review}
			<h3>Tinjau harga</h3>
			{#if current}<p class="review-note">Dibandingkan dengan harga yang dipublikasikan.</p>{/if}
			{@render priceRows(entries, reviewMarks)}
			{#if removedRows.length}<p class="review-note">Tidak ada lagi di daftar baru:</p>{@render priceRows(removedRows, removedRows.map(() => ({ label: 'Dihapus', tone: 'gone' as const })))}{/if}
			{#if pending}<p>Hasil penerbitan sebelumnya belum dipastikan. Gunakan Coba lagi pada tab ini.</p>{/if}
			<div class="actions"><button disabled={busy || loading || storageError || (!pending && !currentReady)} onclick={publish}>{pending ? 'Coba lagi' : 'Publikasikan harga'}</button><button class="secondary" disabled={busy || !!pending} onclick={() => review = false}>Ubah daftar</button></div>
		{:else}
			<form onsubmit={(event) => { event.preventDefault(); prepare(); }}>
				{#each entries as entry, index}
					<fieldset class="price-row"><legend>Harga {index + 1}</legend><label>Nama<input required maxlength="100" bind:value={entry.name} /></label><label>Satuan<input required maxlength="40" bind:value={entry.unit} placeholder="Contoh: gram" /></label><label>Harga rupiah<span class="money"><span aria-hidden="true">Rp</span><input required maxlength="30" inputmode="decimal" bind:value={entry.amount} aria-describedby={`amount-help amount-read-${index}`} /></span>
						<small class="amount-read" id={`amount-read-${index}`}>{amountPattern.test(entry.amount.trim()) && /[1-9]/.test(entry.amount) ? `Terbaca: ${shown(entry.amount)}` : ''}</small></label>{#if entries.length > 1}<button type="button" class="secondary remove" aria-label={`Hapus baris ${index + 1}`} onclick={() => entries = entries.filter((_, i) => i !== index)}>Hapus</button>{/if}</fieldset>
				{/each}
				<p id="amount-help">Gunakan angka dan titik atau koma desimal, tanpa pemisah ribuan. Nilai tidak dibulatkan.</p>
				{#if antamNote}<p role="status" class="market-notice">{antamNote}</p>{/if}
				{#if market && !market.antam}<p class="hint">"Isi dari harga Antam terbaru" tersedia setelah data Antam berhasil diambil.</p>{/if}
				{#if market && !market.gold}<p class="hint">"Isi dari harga emas dunia terbaru" tersedia setelah data emas dunia berhasil diambil.</p>{/if}
				<div class="actions"><button type="button" class="secondary" disabled={!market?.antam} onclick={fillFromAntam}>Isi dari harga Antam terbaru</button><button type="button" class="secondary" disabled={!market?.gold} onclick={fillFromGold}>Isi dari harga emas dunia terbaru</button><button type="button" class="secondary" disabled={entries.length >= 20} onclick={() => entries = [...entries, { name: '', unit: '', amount: '' }]}>Tambah harga</button><button disabled={loading || storageError || !currentReady}>Tinjau harga</button></div>
			</form>
		{/if}
		</div></div><div class="page-panel history-panel"><div class="panel-heading"><div><h2>Riwayat publikasi</h2>
		<p>Nama penerbit mengikuti nama akun saat ini. Harga dalam riwayat adalah daftar yang diterbitkan pada waktu tersebut.</p></div><button class="secondary" disabled={historyLoading} onclick={() => loadHistory([null])}>Muat ulang riwayat</button></div>
		{#if historyError}<p class="error" role="alert">{historyError}</p>{:else if historyLoading}<p>Memuat riwayat…</p>{:else if publications.length === 0}<p class="empty">Belum ada publikasi harga.</p>{:else}
			<ul class="history">{#each publications as publication (publication.id)}<li><p class="history-head"><strong>{wib(publication.published_at)}, {publication.publisher_name}</strong>{#if publication.id === current?.id}<span class="live">Berlaku</span>{/if}</p>{@render priceRows(publication.entries)}</li>{/each}</ul>
		{/if}
		{#if historyCursors.length > 1 || historyNext}<nav class="actions" aria-label="Halaman riwayat harga"><button class="secondary" disabled={historyLoading || historyCursors.length === 1} onclick={() => loadHistory(historyCursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {historyCursors.length}</span><button class="secondary" disabled={historyLoading || !historyNext} onclick={() => historyNext && loadHistory([...historyCursors, historyNext])}>Berikutnya</button></nav>{/if}
		</div>
	</section>
</main>

{#snippet priceRows(list: Entry[], marks: Mark[] | null = null)}
	<ul class="price-rows">{#each list as entry, index}<li class:gone={marks?.[index]?.tone === 'gone'}><span class="price-name">{entry.name}</span><span class="price-amount">{shown(entry.amount)} <small>per {entry.unit}</small></span>{#if marks?.[index]}<span class="mark {marks[index].tone}">{marks[index].label}</span>{/if}</li>{/each}</ul>
{/snippet}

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
	.history { margin: 0; padding: 0; list-style: none; }
	.history > li { padding: 14px 0; border-bottom: 1px solid #e8e4d8; }
	.history-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0 0 8px; }
	.history-head strong { color: #1a1a1a; }
	.live { padding: 2px 10px; border-radius: 99px; background: #dcefe0; color: #22543a; font-size: .75rem; font-weight: 700; }
	.price-rows { display: grid; margin: 8px 0 0; padding: 0; list-style: none; }
	.price-rows li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 2px 16px; padding: 9px 0; border-top: 1px solid #eee7d9; color: #1a1a1a; }
	.price-rows li:first-child { border-top: 0; }
	.price-amount { font-weight: 700; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.price-amount small { color: #606060; font-weight: 500; }
	.price-rows .mark { grid-column: 1 / -1; justify-self: end; padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 700; background: #efe9da; color: #3f4b5a; }
	.mark.new { background: #dfe7f4; color: #24406f; } .mark.up { background: #f6ecd0; color: #6b4e0c; } .mark.down { background: #f3e3d3; color: #6a3b12; } .mark.gone { background: #f8dada; color: #8e1e1e; }
	.price-rows li.gone .price-name, .price-rows li.gone .price-amount { color: #8a8478; text-decoration: line-through; }
	.review-note, .hint { margin: 8px 0 0; font-size: .875rem; }
	.notice { padding: 12px; border: 1px solid #b9d9c2; border-radius: 8px; background: #eef7f0; color: #22543a; font-weight: 650; }
	.notice.warn { border-color: #e2c873; background: #f6ecd0; color: #4d3808; }
	form { container: price-form / inline-size; }
	.money { position: relative; display: block; }
	.money > span { position: absolute; top: 50%; left: 12px; transform: translateY(-50%); color: #606060; font-weight: 600; pointer-events: none; }
	.money input { padding-left: 40px; font-variant-numeric: tabular-nums; }
	.amount-read { min-height: 1.2em; white-space: nowrap; color: #22543a; font-size: .8rem; font-weight: 600; font-variant-numeric: tabular-nums; }
	/* Wide forms: one line per price (name, unit, amount, remove); narrow forms keep the fields stacked. */
	@container price-form (min-width: 560px) {
		.price-row { grid-template-columns: minmax(0, 1.3fr) minmax(8.5rem, .9fr) minmax(0, 1.2fr) auto; align-items: start; }
		.price-row .remove { margin-top: 28px; }
	}
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }


	.history-panel { margin-top: 24px; }
	.market-panel { margin-top: 24px; }
	.market-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
	.market-card { container: market-card / inline-size; display: grid; align-content: start; gap: 8px; min-width: 0; padding: 18px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.market-card h3 { margin: 0; font-size: 1rem; }
	.market-card p { margin: 0; }
	.market-value { font-variant-numeric: tabular-nums; }
	.market-value strong { color: #1a1a1a; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.6rem; font-variant-numeric: lining-nums tabular-nums; }
	.market-change, .market-time, .market-note, .market-label { font-size: .875rem; }
	.market-label { color: #1a1a1a; font-weight: 600; }
	.market-sub { display: block; }
	.market-facts { display: grid; gap: 4px; margin: 4px 0; font-size: .875rem; font-variant-numeric: tabular-nums; }
	.market-facts div { display: grid; grid-template-columns: 9rem minmax(0, 1fr); gap: 2px 8px; }
	.market-facts dt { color: #1a1a1a; font-weight: 600; }
	@container market-card (max-width: 360px) { .market-facts div { grid-template-columns: minmax(0, 1fr); } }
	.market-facts dd { margin: 0; color: #606060; }
	.market-warning { padding: 8px 10px; border-radius: 8px; background: #fbf3df; color: #6b4b06; font-size: .875rem; }
	.market-notice { font-size: .875rem; }
	@media (max-width: 720px) { .market-grid { grid-template-columns: minmax(0, 1fr); } }

</style>
