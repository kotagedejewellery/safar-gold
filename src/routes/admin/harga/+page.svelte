<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import {
		computePriceTable, defaultParameters, inputKeys, karatKey, karats, lmKey, maxPublic, parametersProblem, pureKey, publicEntries, tableAmount, weightLabel,
		type FormulaInputs, type FormulaParameters, type PriceTable
	} from '../../../lib/reference-price-formula';
	type Entry = { name: string; unit: string; amount: string };
	type Prices = { id: string; published_at: string; entries: Entry[]; inputs: FormulaInputs | null; price_table: PriceTable | null };
	type Publication = { id: string; published_at: string; publisher_name: string; entries: Entry[]; inputs: FormulaInputs | null };
	type Formula = { id: string | null; saved_at: string | null; saved_by_name: string | null; parameters: FormulaParameters };
	type Pending = { id: string; expectedId: string | null; formulaId: string | null; inputs: FormulaInputs };
	type InputKey = (typeof inputKeys)[number];

	let current = $state<Prices | null>(null), currentReady = $state(false), loading = $state(true);
	let formula = $state<Formula | null>(null), formulaError = $state('');
	let pending = $state<Pending | null>(null);
	let review = $state(false), busy = $state(false), storageError = $state(false);
	let message = $state(''), error = $state('');
	let publications = $state<Publication[]>([]), historyCursors = $state<(string | null)[]>([null]);
	let historyNext = $state<string | null>(null), historyLoading = $state(true), historyError = $state('');
	let historyRequest = 0;

	// ---- Data pasar (unchanged) ----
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

	// ---- Amounts ----
	// Published amounts stay exactly as stored; these helpers only display them (grouped, decimal comma) and compare them.
	const amountPattern = /^(\d+)(?:[.,](\d+))?$/;
	const shown = (amount: string) => `Rp ${formatAmount(amount)}`;
	function scaled(amount: string, scale: number) {
		const [, whole, fraction = ''] = amountPattern.exec(amount.trim()) ?? [];
		return BigInt(whole + fraction.padEnd(scale, '0'));
	}
	function difference(next: string, previous: string) {
		const scale = Math.max(...[next, previous].map((value) => amountPattern.exec(value.trim())?.[2]?.length ?? 0));
		const delta = scaled(next, scale) - scaled(previous, scale), size = (delta < 0n ? -delta : delta).toString().padStart(scale + 1, '0');
		return { delta, text: formatAmount(scale ? `${size.slice(0, -scale)}.${size.slice(-scale)}` : size) };
	}
	/** Typed rupiah: thousands dots and spaces are allowed and dropped ("2.125.000" → "2125000"). */
	const digits = (value: string) => value.replace(/[.\s]/g, '');
	const signedDigits = (value: string) => value.replace(/[.\s]/g, '').replace(/^−/, '-');

	// ---- Harga hari ini: four base prices, each typed as a change from the last formula publication or as a new value ----
	const baseInfo: Record<InputKey, { title: string; help: (p: FormulaParameters) => string }> = {
		lmSell: { title: 'Jual logam mulia 1 gram', help: (p) => `Harga jual 1 gram ${p.lmTypes[0]?.label ?? ''}. Jenis dan berat lain mengikuti selisih di Pengaturan rumus.` },
		lmBuyback: { title: 'Buyback logam mulia per gram', help: (p) => `Buyback per gram ${p.lmTypes[0]?.label ?? ''}. Jenis dan berat lain mengikuti selisih di Pengaturan rumus.` },
		jewelryBuyback: { title: 'Dasar buyback perhiasan', help: (p) => `Buyback K24 sampai K6 = karat ÷ 24 × harga ini × ${p.jewelryPercent.replace('.', ',')}%, dibulatkan ke atas ke Rp ${formatAmount(p.jewelryRoundTo)}.` },
		jewelryPure: { title: 'Buyback perhiasan 99,99%', help: (p) => `Harga per gram "${p.pureLabel}", diisi langsung tanpa rumus.` }
	};
	const baseOrder: InputKey[] = ['lmSell', 'lmBuyback', 'jewelryBuyback', 'jewelryPure'];
	type Base = { direction: 'up' | 'down'; change: string; value: string };
	const emptyBase = (): Record<InputKey, Base> => ({ lmSell: { direction: 'up', change: '', value: '' }, lmBuyback: { direction: 'up', change: '', value: '' }, jewelryBuyback: { direction: 'up', change: '', value: '' }, jewelryPure: { direction: 'up', change: '', value: '' } });
	let bases = $state(emptyBase());
	const last = $derived(current?.inputs ?? null);
	const wholePattern = /^\d{1,13}$/;
	function fromChange(key: InputKey) {
		const base = bases[key], amount = digits(base.change);
		if (!last) return;
		if (amount === '') { base.value = last[key]; return; }
		if (!wholePattern.test(amount)) return;
		const next = BigInt(last[key]) + (base.direction === 'up' ? 1n : -1n) * BigInt(amount);
		base.value = next > 0n ? next.toString() : '0';
	}
	function fromValue(key: InputKey) {
		const base = bases[key], value = digits(base.value);
		if (!last || !wholePattern.test(value)) return;
		const delta = BigInt(value) - BigInt(last[key]);
		base.direction = delta < 0n ? 'down' : 'up';
		base.change = delta === 0n ? '' : (delta < 0n ? -delta : delta).toString();
	}
	function resetBases() {
		const next = emptyBase();
		if (last) for (const key of inputKeys) next[key].value = last[key];
		bases = next;
	}
	const draftInputs = $derived(Object.fromEntries(inputKeys.map((key) => [key, digits(bases[key].value)])) as FormulaInputs);
	const baseProblems = $derived(Object.fromEntries(inputKeys.map((key) => {
		const value = draftInputs[key], change = digits(bases[key].change);
		if (change && !wholePattern.test(change)) return [key, 'Perubahan harus rupiah bulat, tanpa koma.'];
		if (!value) return [key, 'Isi harga baru.'];
		if (!wholePattern.test(value) || !/[1-9]/.test(value)) return [key, 'Harga harus rupiah bulat lebih dari 0, tanpa koma.'];
		return [key, ''];
	})) as Record<InputKey, string>);
	function baseReadback(key: InputKey) {
		const value = draftInputs[key];
		if (baseProblems[key] || !value) return '';
		if (!last) return `Terbaca: ${shown(value)}`;
		const delta = BigInt(value) - BigInt(last[key]);
		return delta === 0n ? 'Tetap, sama dengan terbitan terakhir.' : `${delta > 0n ? 'Naik' : 'Turun'} Rp ${formatAmount((delta < 0n ? -delta : delta).toString())} dari terbitan terakhir.`;
	}
	const preview = $derived.by(() => {
		if (!formula || inputKeys.some((key) => baseProblems[key])) return { table: null, problem: '' };
		try { return { table: computePriceTable(draftInputs, formula.parameters), problem: '' }; }
		catch (problem) { return { table: null, problem: problem instanceof Error ? problem.message : 'Harga tidak dapat dihitung.' }; }
	});
	const changedBases = $derived(!!last && inputKeys.some((key) => draftInputs[key] !== last[key]));
	// A cell's change from the last formula publication; null when there is nothing to compare with.
	function movement(key: string, amount: string) {
		const before = current?.price_table ? tableAmount(current.price_table, key) : null;
		if (!before) return null;
		const { delta, text } = difference(amount, before);
		return delta === 0n ? null : { up: delta > 0n, text };
	}
	const cellCount = $derived(preview.table ? preview.table.jewelry.length + preview.table.lm.length * preview.table.weights.length * 2 : 0);
	const changedCount = $derived.by(() => {
		const table = preview.table;
		if (!table || !current?.price_table) return null;
		let count = 0;
		for (const row of table.jewelry) if (movement(row.key, row.amount)) count++;
		for (const type of table.lm) table.weights.forEach((w, i) => { if (movement(lmKey('sell', type.typeId, w), type.sell[i])) count++; if (movement(lmKey('buyback', type.typeId, w), type.buyback[i])) count++; });
		return count;
	});
	const publicNow = $derived(preview.table && formula ? publicEntries(preview.table, formula.parameters) : []);
	const rowKey = (entry: Entry) => `${entry.name.trim().toLowerCase()}|${entry.unit.trim().toLowerCase()}`;
	type Mark = { label: string; tone: 'new' | 'up' | 'down' | 'same' | 'gone' };
	const reviewMarks = $derived(current ? publicNow.map((entry): Mark => {
		const before = current!.entries.find((old) => rowKey(old) === rowKey(entry));
		if (!before || !amountPattern.test(before.amount.trim())) return { label: 'Baru', tone: 'new' };
		const change = difference(entry.amount, before.amount);
		return change.delta === 0n ? { label: 'Tetap', tone: 'same' } : { label: `${change.delta > 0n ? 'Naik' : 'Turun'} Rp ${change.text}`, tone: change.delta > 0n ? 'up' : 'down' };
	}) : null);
	const removedRows = $derived(review && current ? current.entries.filter((old) => !publicNow.some((entry) => rowKey(entry) === rowKey(old))) : []);

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const body = await response.json();
		if (!response.ok || body.errors) throw new Error('Unavailable');
		return body.data;
	}
	const tableFields = 'price_table { weights jewelry { key label purity amount } lm { typeId label sell buyback } }';
	const inputFields = 'inputs { jewelryBuyback jewelryPure lmBuyback lmSell }';
	const parameterFields = 'parameters { jewelryPercent jewelryRoundTo pureLabel weights buybackAdjust lmTypes { id label buybackOffset sellOffset sellAdjust } public }';
	async function loadCurrent() {
		loading = true;
		try {
			current = (await graphql(`query { adminReferencePrices { id published_at entries { name unit amount } ${inputFields} ${tableFields} } }`)).adminReferencePrices;
			currentReady = true;
		} catch { currentReady = false; error = 'Harga acuan tidak dapat dimuat. Periksa koneksi dan muat ulang.'; throw new Error('Unavailable'); }
		finally { loading = false; }
	}
	async function loadFormula() {
		formulaError = '';
		try { setFormula((await graphql(`query { adminReferenceFormula { id saved_at saved_by_name ${parameterFields} } }`)).adminReferenceFormula); }
		catch { formulaError = 'Pengaturan rumus tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
	}
	async function loadHistory(next: (string | null)[]) {
		const request = ++historyRequest;
		historyLoading = true; historyError = '';
		try {
			const result = await graphql(`query($after: ID) { adminReferencePriceHistory(after: $after) { publications { id published_at publisher_name entries { name unit amount } ${inputFields} } nextCursor } }`, { after: next[next.length - 1] });
			if (request !== historyRequest) return;
			publications = result.adminReferencePriceHistory.publications; historyNext = result.adminReferencePriceHistory.nextCursor; historyCursors = next;
		} catch { if (request === historyRequest) { publications = []; historyNext = null; historyError = 'Riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (request === historyRequest) historyLoading = false; }
	}

	const pendingKey = 'safar-formula-prices-pending';
	function prepare() {
		error = ''; message = '';
		if (!preview.table) { error = preview.problem || 'Lengkapi keempat harga dasar dengan rupiah bulat lebih dari 0.'; return; }
		review = true;
	}
	async function publish() {
		if (busy || storageError || loading || !formula || (!pending && !currentReady)) return;
		error = ''; message = '';
		try {
			if (!pending) {
				if (!review || !preview.table) return;
				const next: Pending = { id: crypto.randomUUID(), expectedId: current?.id ?? null, formulaId: formula.id, inputs: { ...draftInputs } };
				sessionStorage.setItem(pendingKey, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Harga belum dikirim.'; return; }
		busy = true;
		try {
			const result = (await graphql('mutation($id: ID!, $expectedId: ID, $formulaId: ID, $inputs: ReferencePriceInputsInput!) { publishFormulaPrices(id: $id, expectedId: $expectedId, formulaId: $formulaId, inputs: $inputs) { status } }', pending)).publishFormulaPrices;
			if (!['published', 'conflict', 'formula_changed'].includes(result.status)) throw new Error('Invalid response');
			sessionStorage.removeItem(pendingKey); pending = null; review = false;
			void loadHistory([null]);
			if (result.status === 'formula_changed') await loadFormula();
			await loadCurrent();
			if (result.status === 'published') resetBases();
			message = result.status === 'published' ? 'Harga acuan dipublikasikan.'
				: result.status === 'conflict' ? 'Harga acuan sudah berubah di sesi lain. Periksa harga terbaru dan tinjau kembali sebelum menerbitkan.'
				: 'Pengaturan rumus berubah di sesi lain. Periksa hasil perhitungan lalu tinjau kembali.';
		} catch { error = 'Hasil belum dapat dipastikan. Coba lagi pada tab ini atau hubungi administrator.'; }
		finally { busy = false; }
	}

	// ---- Pengaturan rumus: edited as a draft, saved as a new version; the preview uses the saved formula ----
	let settings = $state<FormulaParameters>(structuredClone(defaultParameters));
	let settingsOpen = $state(false), settingsBusy = $state(false), settingsMessage = $state(''), settingsError = $state('');
	let settingsAttempt: string | null = null;
	const clone = (p: FormulaParameters): FormulaParameters => JSON.parse(JSON.stringify(p));
	function setFormula(next: Formula) { formula = next; settings = clone(next.parameters); settingsAttempt = null; }
	const settingsDirty = $derived(!!formula && JSON.stringify(settings) !== JSON.stringify(formula.parameters));
	const settingsProblem = $derived(parametersProblem(settings));
	const publicSet = $derived(new Set(settings.public));
	function togglePublic(key: string) {
		settings.public = publicSet.has(key) ? settings.public.filter((k) => k !== key) : [...settings.public, key];
	}
	function renameWeight(index: number, raw: string) {
		const before = settings.weights[index], after = raw.trim().replace(',', '.');
		settings.weights[index] = after;
		settings.public = settings.public.map((key) => { const [side, id, w] = key.split(':'); return (side === 'sell' || side === 'buyback') && w === before ? `${side}:${id}:${after}` : key; });
	}
	function addWeight() {
		if (settings.weights.length >= 12) return;
		settings.weights.push(''); settings.buybackAdjust.push('0');
		for (const type of settings.lmTypes) type.sellAdjust.push('0');
	}
	function removeWeight(index: number) {
		const weight = settings.weights[index];
		settings.weights.splice(index, 1); settings.buybackAdjust.splice(index, 1);
		for (const type of settings.lmTypes) type.sellAdjust.splice(index, 1);
		settings.public = settings.public.filter((key) => !/^(sell|buyback):/.test(key) || key.split(':')[2] !== weight);
	}
	function addType() {
		if (settings.lmTypes.length >= 6) return;
		settings.lmTypes.push({ id: `j${Date.now().toString(36)}`, label: '', buybackOffset: '0', sellOffset: '0', sellAdjust: settings.weights.map(() => '0') });
	}
	function removeType(index: number) {
		const id = settings.lmTypes[index].id;
		settings.lmTypes.splice(index, 1);
		settings.public = settings.public.filter((key) => key.split(':')[1] !== id || key.startsWith('jewelry:'));
	}
	async function saveSettings() {
		if (settingsBusy || !formula) return;
		settingsMessage = ''; settingsError = '';
		if (settingsProblem) { settingsError = settingsProblem; return; }
		settingsAttempt ??= crypto.randomUUID();
		settingsBusy = true;
		try {
			const result = (await graphql(`mutation($id: ID!, $expectedId: ID, $parameters: ReferenceFormulaInput!) { saveReferenceFormula(id: $id, expectedId: $expectedId, parameters: $parameters) { status formula { id saved_at saved_by_name ${parameterFields} } } }`,
				{ id: settingsAttempt, expectedId: formula.id, parameters: settings })).saveReferenceFormula;
			if (result.status === 'saved') { setFormula(result.formula); review = false; settingsMessage = 'Pengaturan rumus tersimpan. Hasil perhitungan di atas kini memakai pengaturan ini.'; }
			else { setFormula(result.formula); settingsError = 'Pengaturan rumus sudah diubah di sesi lain. Isian di bawah kini menampilkan versi terbaru; ulangi perubahan Anda bila masih perlu.'; }
		} catch { settingsError = 'Pengaturan belum dapat dipastikan tersimpan. Coba lagi; menekan Simpan lagi tidak membuat salinan ganda.'; }
		finally { settingsBusy = false; }
	}

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(pendingKey);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || !value.inputs || inputKeys.some((key) => typeof value.inputs[key] !== 'string')) throw new Error('Invalid pending request');
				pending = value; review = true;
				for (const key of inputKeys) bases[key].value = value.inputs[key];
			}
		} catch { storageError = true; error = 'Permintaan sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
		void loadCurrent().then(() => { if (!pending) resetBases(); }, () => {});
		void loadFormula();
		void loadHistory([null]);
		void loadMarket();
	});
</script>

<svelte:head><title>Harga acuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(pending || changedBases || (!last && inputKeys.some((key) => bases[key].value)) || settingsDirty)}>

	<section class="admin-workspace">
		<h1>Harga acuan</h1>
		<p>Semua harga dihitung dari empat harga dasar dengan rumus Safar. Setiap hari cukup isi kenaikan atau penurunannya, periksa hasilnya, lalu terbitkan. Harga ini ditampilkan sebagai acuan dan belum dipakai untuk menghitung transaksi.</p>
		<div class="page-panel market-panel" aria-busy={marketLoading}>
			<div class="panel-heading"><div><h2>Data pasar</h2>
			<p>Acuan untuk menentukan kenaikan atau penurunan hari ini. Nilai terakhir yang berhasil diambil juga tampil di website sebagai harga pasar, terpisah dari harga yang Anda terbitkan, dan tidak tampil di TV.</p></div><button class="secondary" disabled={marketLoading} onclick={loadMarket}>Muat ulang data pasar</button></div>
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

		<div class="page-panel today-panel" aria-busy={loading || !formula}>
			<div class="panel-heading"><div><h2>Harga hari ini</h2>
			<p>{#if last && current}Dibandingkan dengan terbitan {wib(current.published_at)}. Pilih Naik atau Turun lalu isi selisihnya, atau ketik harga barunya langsung.{:else}Belum ada terbitan dengan rumus. Isi keempat harga dasar untuk terbitan pertama.{/if}</p></div></div>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			{#if message}<p class="notice" class:warn={message !== 'Harga acuan dipublikasikan.'} role="status">{message}</p>{/if}
			{#if formulaError}<p class="error" role="alert">{formulaError} <button class="secondary inline" onclick={loadFormula}>Muat ulang pengaturan</button></p>{/if}
			{#if loading || !formula}<p>{formulaError ? '' : 'Memuat harga dan pengaturan rumus…'}</p>{:else}
				<form class="base-grid" onsubmit={(event) => { event.preventDefault(); prepare(); }}>
					{#each baseOrder as key (key)}
						{@const base = bases[key]}
						<fieldset class="base" disabled={review}>
							<legend>{baseInfo[key].title}</legend>
							<p class="base-help">{baseInfo[key].help(formula.parameters)}</p>
							{#if last}
								<p class="base-last">Terbitan terakhir <strong>{shown(last[key])}</strong></p>
								<div class="change-row">
									<div class="direction" role="radiogroup" aria-label={`Arah perubahan ${baseInfo[key].title}`}>
										<label class:active={base.direction === 'up'}><input type="radio" name={`dir-${key}`} value="up" bind:group={base.direction} onchange={() => fromChange(key)} />Naik</label>
										<label class:active={base.direction === 'down'}><input type="radio" name={`dir-${key}`} value="down" bind:group={base.direction} onchange={() => fromChange(key)} />Turun</label>
									</div>
									<label class="field">Selisih<span class="money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="16" placeholder="0" value={base.change} oninput={(e) => { base.change = e.currentTarget.value; fromChange(key); }} /></span></label>
								</div>
							{/if}
							<label class="field">Harga baru<span class="money"><span aria-hidden="true">Rp</span><input required inputmode="numeric" maxlength="18" value={base.value} oninput={(e) => { base.value = e.currentTarget.value; fromValue(key); }} aria-invalid={!!baseProblems[key] && !!base.value} aria-describedby={`base-read-${key}`} /></span></label>
							<small class="base-read" class:bad={!!baseProblems[key] && !!base.value} class:up={baseReadback(key).startsWith('Naik')} class:down={baseReadback(key).startsWith('Turun')} id={`base-read-${key}`}>{base.value && baseProblems[key] ? baseProblems[key] : baseReadback(key)}</small>
						</fieldset>
					{/each}
					<div class="base-actions">
						{#if !review}
							<button disabled={loading || storageError || !currentReady || !preview.table}>Tinjau harga</button>
							{#if changedBases}<button type="button" class="secondary" onclick={resetBases}>Kembalikan ke terbitan terakhir</button>{/if}
						{/if}
					</div>
				</form>

				{#if preview.problem}<p class="error" role="alert">{preview.problem}</p>{/if}

				{#if review && preview.table}
					<div class="review-box" aria-labelledby="review-title">
						<h3 id="review-title">Tinjau sebelum menerbitkan</h3>
						<p>{changedCount === null ? `${cellCount} harga dihitung dari harga dasar di atas.` : changedCount === 0 ? `Tidak ada dari ${cellCount} harga yang berubah dibanding terbitan terakhir.` : `${changedCount} dari ${cellCount} harga berubah dibanding terbitan terakhir.`} Yang tampil di website dan TV:</p>
						{@render priceRows(publicNow, reviewMarks)}
						{#if removedRows.length}<p class="review-note">Tidak tampil lagi di website dan TV:</p>{@render priceRows(removedRows, removedRows.map(() => ({ label: 'Dihapus', tone: 'gone' as const })))}{/if}
						{#if pending}<p>Hasil penerbitan sebelumnya belum dipastikan. Gunakan Coba lagi pada tab ini.</p>{/if}
						<div class="actions"><button disabled={busy || loading || storageError || (!pending && !currentReady)} onclick={publish}>{pending ? 'Coba lagi' : busy ? 'Menerbitkan…' : 'Publikasikan harga'}</button><button class="secondary" disabled={busy || !!pending} onclick={() => review = false}>Ubah harga dasar</button></div>
					</div>
				{/if}

				{#if preview.table}
					{@const table = preview.table}
					<div class="results">
						<div class="results-head"><h3>Hasil perhitungan</h3><p class="legend"><span class="dot" aria-hidden="true"></span>Tampil di website dan TV. Selisih kecil di bawah harga dibanding terbitan terakhir.</p></div>
						<div class="results-grid">
							<div class="lm-tables">
								{#each [{ side: 'sell' as const, title: 'Jual logam mulia', note: 'Harga per keping' }, { side: 'buyback' as const, title: 'Buyback logam mulia', note: 'Harga per keping' }] as part (part.side)}
									<div class="table-wrap">
										<table>
											<caption>{part.title}<span>{part.note}</span></caption>
											<thead><tr><th scope="col">Berat</th>{#each table.lm as type (type.typeId)}<th scope="col">{type.label}</th>{/each}</tr></thead>
											<tbody>
												{#each table.weights as weight, index (weight)}
													<tr><th scope="row">{weightLabel(weight)}</th>
														{#each table.lm as type (type.typeId)}
															{@const amount = (part.side === 'sell' ? type.sell : type.buyback)[index]}
															{@const key = lmKey(part.side, type.typeId, weight)}
															{@render cell(key, amount, formula.parameters.public.includes(key))}
														{/each}
													</tr>
												{/each}
											</tbody>
										</table>
									</div>
								{/each}
							</div>
							<div class="table-wrap">
								<table>
									<caption>Buyback perhiasan<span>Harga per gram</span></caption>
									<thead><tr><th scope="col">Karat</th><th scope="col">Kadar</th><th scope="col" class="num">Harga</th></tr></thead>
									<tbody>
										{#each table.jewelry as row (row.key)}
											<tr><th scope="row">{row.label}</th><td class="purity">{row.purity}</td>{@render cell(row.key, row.amount, formula.parameters.public.includes(row.key))}</tr>
										{/each}
									</tbody>
								</table>
							</div>
						</div>
					</div>
				{/if}
			{/if}
		</div>

		<details class="page-panel settings-panel" bind:open={settingsOpen}>
			<summary><span class="summary-text"><span class="summary-title">Pengaturan rumus</span><span class="summary-sub">{#if !formula}Memuat…{:else if formula.saved_at}Terakhir diubah {wib(formula.saved_at)}, {formula.saved_by_name}{:else}Memakai nilai dari spreadsheet RUMUS, belum pernah diubah{/if}{settingsDirty ? '. Ada perubahan yang belum disimpan.' : ''}</span></span></summary>
			{#if formula}
				<form class="settings" onsubmit={(event) => { event.preventDefault(); void saveSettings(); }}>
					<p class="settings-intro">Perubahan di sini dipakai untuk hasil perhitungan dan terbitan berikutnya. Harga yang sudah terbit tidak berubah, dan setiap terbitan menyimpan pengaturan yang dipakainya.</p>

					<fieldset class="group">
						<legend>Buyback perhiasan</legend>
						<p class="group-help">Harga per gram = karat ÷ 24 × dasar buyback perhiasan × persentase, dibulatkan ke atas.</p>
						<div class="field-row">
							<label class="field">Persentase<span class="suffix"><input inputmode="decimal" maxlength="6" bind:value={settings.jewelryPercent} /><span aria-hidden="true">%</span></span></label>
							<label class="field">Dibulatkan ke atas ke kelipatan<span class="money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="9" value={settings.jewelryRoundTo} oninput={(e) => settings.jewelryRoundTo = digits(e.currentTarget.value)} /></span></label>
							<label class="field">Nama kadar 99,99%<input maxlength="40" bind:value={settings.pureLabel} /></label>
						</div>
					</fieldset>

					<fieldset class="group">
						<legend>Jenis logam mulia</legend>
						<p class="group-help">Harga per gram tiap jenis = harga dasar − selisihnya. Jenis pertama dipakai sebagai harga dasar, jadi selisihnya biasanya 0.</p>
						<div class="table-wrap">
							<table class="edit-table">
								<thead><tr><th scope="col">Nama jenis</th><th scope="col">Selisih jual per gram</th><th scope="col">Selisih buyback per gram</th><th scope="col"><span class="sr-only">Hapus</span></th></tr></thead>
								<tbody>
									{#each settings.lmTypes as type, index (type.id)}
										<tr>
											<td><input aria-label={`Nama jenis ${index + 1}`} maxlength="60" bind:value={type.label} /></td>
											<td><span class="money"><span aria-hidden="true">Rp</span><input aria-label={`Selisih jual ${type.label || `jenis ${index + 1}`}`} inputmode="numeric" maxlength="14" value={type.sellOffset} oninput={(e) => type.sellOffset = signedDigits(e.currentTarget.value)} /></span></td>
											<td><span class="money"><span aria-hidden="true">Rp</span><input aria-label={`Selisih buyback ${type.label || `jenis ${index + 1}`}`} inputmode="numeric" maxlength="14" value={type.buybackOffset} oninput={(e) => type.buybackOffset = signedDigits(e.currentTarget.value)} /></span></td>
											<td class="remove-cell">{#if settings.lmTypes.length > 1}<button type="button" class="secondary small" aria-label={`Hapus jenis ${type.label || index + 1}`} onclick={() => removeType(index)}>Hapus</button>{/if}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						<div class="actions"><button type="button" class="secondary" disabled={settings.lmTypes.length >= 6} onclick={addType}>Tambah jenis</button></div>
					</fieldset>

					<fieldset class="group">
						<legend>Penyesuaian per gram menurut berat</legend>
						<p class="group-help">Harga per keping = (harga per gram jenis − penyesuaian) × berat. Angka negatif menambah harga, misalnya untuk 0,5 gram. Buyback memakai satu penyesuaian untuk semua jenis.</p>
						<div class="table-wrap">
							<table class="edit-table">
								<thead><tr><th scope="col">Berat (gram)</th><th scope="col">Buyback, semua jenis</th>{#each settings.lmTypes as type (type.id)}<th scope="col">Jual {type.label}</th>{/each}<th scope="col"><span class="sr-only">Hapus</span></th></tr></thead>
								<tbody>
									{#each settings.weights as weight, index (index)}
										<tr>
											<td><input class="weight" aria-label={`Berat baris ${index + 1}`} inputmode="decimal" maxlength="7" value={weight.replace('.', ',')} onchange={(e) => renameWeight(index, e.currentTarget.value)} /></td>
											<td><span class="money"><span aria-hidden="true">Rp</span><input aria-label={`Penyesuaian buyback ${weight} gram`} inputmode="numeric" maxlength="14" value={settings.buybackAdjust[index]} oninput={(e) => settings.buybackAdjust[index] = signedDigits(e.currentTarget.value)} /></span></td>
											{#each settings.lmTypes as type (type.id)}
												<td><span class="money"><span aria-hidden="true">Rp</span><input aria-label={`Penyesuaian jual ${type.label} ${weight} gram`} inputmode="numeric" maxlength="14" value={type.sellAdjust[index]} oninput={(e) => type.sellAdjust[index] = signedDigits(e.currentTarget.value)} /></span></td>
											{/each}
											<td class="remove-cell">{#if settings.weights.length > 1}<button type="button" class="secondary small" aria-label={`Hapus berat ${weight} gram`} onclick={() => removeWeight(index)}>Hapus</button>{/if}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						<div class="actions"><button type="button" class="secondary" disabled={settings.weights.length >= 12} onclick={addWeight}>Tambah berat</button></div>
					</fieldset>

					<fieldset class="group">
						<legend>Tampil di website dan TV</legend>
						<p class="group-help" class:over={settings.public.length > maxPublic}>{settings.public.length} dari paling banyak {maxPublic} harga dipilih. Harga lain tetap terlihat di halaman ini dan di panel harga CS.</p>
						{#each settings.lmTypes as type (type.id)}
							{#each [{ side: 'sell' as const, word: 'Jual' }, { side: 'buyback' as const, word: 'Buyback' }] as part (part.side)}
								<div class="chip-row" role="group" aria-label={`${part.word} ${type.label}`}>
									<span class="chip-label">{part.word} {type.label || 'jenis baru'}</span>
									{#each settings.weights as weight, index (index)}
										{@const key = lmKey(part.side, type.id, weight)}
										<label class="chip" class:on={publicSet.has(key)}><input type="checkbox" checked={publicSet.has(key)} disabled={!weight || (!publicSet.has(key) && settings.public.length >= maxPublic)} onchange={() => togglePublic(key)} />{weightLabel(weight)}</label>
									{/each}
								</div>
							{/each}
						{/each}
						<div class="chip-row" role="group" aria-label="Buyback perhiasan">
							<span class="chip-label">Buyback perhiasan</span>
							{#each [{ key: pureKey, label: settings.pureLabel || '99,99%' }, ...karats.map((k) => ({ key: karatKey(k.karat), label: `K${k.karat}` }))] as item (item.key)}
								<label class="chip" class:on={publicSet.has(item.key)}><input type="checkbox" checked={publicSet.has(item.key)} disabled={!publicSet.has(item.key) && settings.public.length >= maxPublic} onchange={() => togglePublic(item.key)} />{item.label}</label>
							{/each}
						</div>
					</fieldset>

					{#if settingsError}<p class="error" role="alert">{settingsError}</p>{:else if settingsDirty && settingsProblem}<p class="hint-warn">{settingsProblem}</p>{/if}
					{#if settingsMessage}<p class="notice" role="status">{settingsMessage}</p>{/if}
					<div class="actions">
						<button disabled={settingsBusy || !settingsDirty}>{settingsBusy ? 'Menyimpan…' : 'Simpan pengaturan'}</button>
						<button type="button" class="secondary" disabled={settingsBusy || !settingsDirty} onclick={() => { settings = clone(formula!.parameters); settingsError = ''; settingsAttempt = null; }}>Batalkan perubahan</button>
						<button type="button" class="secondary" disabled={settingsBusy || JSON.stringify(settings) === JSON.stringify(defaultParameters)} onclick={() => { settings = clone(defaultParameters); settingsMessage = ''; }}>Isi nilai spreadsheet</button>
					</div>
				</form>
			{:else if formulaError}<p class="error" role="alert">{formulaError}</p>{/if}
		</details>

		<div class="page-grid"><div class="page-panel"><h2>Harga yang dipublikasikan</h2>
		{#if loading}<p>Memuat harga…</p>{:else if !currentReady}<p>Harga saat ini belum dapat dipastikan.</p>{:else if !current}<p class="empty">Belum ada harga acuan.</p>{:else}<p>Diperbarui {wib(current.published_at)}. Daftar ini yang tampil di website, TV dan panel CS.</p>{@render priceRows(current.entries)}{/if}
		{#if !loading && !currentReady}<button class="secondary" onclick={() => { error = ''; void loadCurrent().catch(() => {}); }}>Muat ulang harga</button>{/if}
		</div><div class="page-panel history-panel"><div class="panel-heading"><div><h2>Riwayat publikasi</h2>
		<p>Nama penerbit mengikuti nama akun saat ini. Harga dalam riwayat adalah daftar yang diterbitkan pada waktu tersebut.</p></div><button class="secondary" disabled={historyLoading} onclick={() => loadHistory([null])}>Muat ulang riwayat</button></div>
		{#if historyError}<p class="error" role="alert">{historyError}</p>{:else if historyLoading}<p>Memuat riwayat…</p>{:else if publications.length === 0}<p class="empty">Belum ada publikasi harga.</p>{:else}
			<ul class="history">{#each publications as publication (publication.id)}<li><p class="history-head"><strong>{wib(publication.published_at)}, {publication.publisher_name}</strong>{#if publication.id === current?.id}<span class="live">Berlaku</span>{/if}</p>
				{#if publication.inputs}<p class="history-inputs">Harga dasar: jual LM {shown(publication.inputs.lmSell)}, buyback LM {shown(publication.inputs.lmBuyback)}, perhiasan {shown(publication.inputs.jewelryBuyback)}, 99,99% {shown(publication.inputs.jewelryPure)}</p>{:else}<p class="history-inputs">Diisi manual, tanpa rumus.</p>{/if}
				{@render priceRows(publication.entries)}</li>{/each}</ul>
		{/if}
		{#if historyCursors.length > 1 || historyNext}<nav class="actions" aria-label="Halaman riwayat harga"><button class="secondary" disabled={historyLoading || historyCursors.length === 1} onclick={() => loadHistory(historyCursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {historyCursors.length}</span><button class="secondary" disabled={historyLoading || !historyNext} onclick={() => historyNext && loadHistory([...historyCursors, historyNext])}>Berikutnya</button></nav>{/if}
		</div></div>
	</section>
</main>

{#snippet priceRows(list: Entry[], marks: Mark[] | null = null)}
	<ul class="price-rows">{#each list as entry, index}<li class:gone={marks?.[index]?.tone === 'gone'}><span class="price-name">{entry.name}</span><span class="price-amount">{shown(entry.amount)} <small>per {entry.unit}</small></span>{#if marks?.[index]}<span class="mark {marks[index].tone}">{marks[index].label}</span>{/if}</li>{/each}</ul>
{/snippet}

{#snippet cell(key: string, amount: string, onPublic: boolean)}
	{@const move = movement(key, amount)}
	<td class="num" class:public={onPublic}>
		<span class="amount">{#if onPublic}<span class="dot" aria-hidden="true"></span>{/if}{shown(amount)}</span>{#if onPublic}<span class="sr-only"> (tampil di website dan TV)</span>{/if}
		{#if move}<span class="delta" class:up={move.up} class:down={!move.up}><span aria-hidden="true">{move.up ? '+' : '−'}</span><span class="sr-only">{move.up ? 'naik' : 'turun'} </span>{move.text}</span>{/if}
	</td>
{/snippet}

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	h1, h2 { font-family: 'Safar Playfair', Georgia, serif; }
	h2 { margin-top: 32px; font-size: 1.4rem; }
	h3 { margin: 0; color: #182332; font-size: 1rem; }
	p, li { color: #526070; line-height: 1.5; overflow-wrap: anywhere; }
	input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; font-variant-numeric: tabular-nums; }
	input[aria-invalid='true'] { border-color: #b42318 !important; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button.small { min-height: 40px; padding: 6px 12px; font-size: .875rem; }
	button.inline { min-height: 36px; margin-left: 8px; padding: 4px 12px; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	/* Hidden labels inside a scrolling table stay inside it instead of widening the page. */
	.table-wrap { position: relative; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.money { position: relative; display: block; }
	.money > span { position: absolute; top: 50%; left: 12px; transform: translateY(-50%); color: #526070; font-weight: 600; pointer-events: none; }
	.money input { padding-left: 40px; }
	.suffix { position: relative; display: block; }
	.suffix > span { position: absolute; top: 50%; right: 12px; transform: translateY(-50%); color: #526070; font-weight: 600; }
	.suffix input { padding-right: 32px; }
	.field { display: grid; gap: 6px; color: #182332; font-size: .875rem; font-weight: 650; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.notice { padding: 12px; border: 1px solid #b9d9c2; border-radius: 8px; background: #eef7f0; color: #22543a; font-weight: 650; }
	.notice.warn { border-color: #e2c873; background: #f6ecd0; color: #4d3808; }
	.hint-warn { margin: 0; padding: 10px 12px; border-radius: 8px; background: #fbf3df; color: #6b4b06; font-size: .875rem; }

	/* Harga hari ini */
	.today-panel { margin-top: 24px; }
	.base-grid { container: bases / inline-size; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
	@container admin-content (max-width: 1180px) { .base-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@container admin-content (max-width: 620px) { .base-grid { grid-template-columns: minmax(0, 1fr); } }
	.base { display: grid; align-content: start; gap: 10px; min-width: 0; margin: 0; padding: 18px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fff; }
	.base:disabled { background: #fbf9f4; }
	.base legend { float: left; width: 100%; padding: 0; color: #182332; font-weight: 700; }
	.base-help { margin: 0; font-size: .8rem; }
	.base-last { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; margin: 0; padding: 8px 10px; border-radius: 8px; background: #f8f4ea; font-size: .875rem; }
	.base-last strong { color: #182332; font-variant-numeric: tabular-nums; }
	.change-row { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: end; gap: 10px; }
	.direction { display: inline-grid; grid-template-columns: 1fr 1fr; height: 48px; padding: 3px; border: 1px solid #c9c5bb; border-radius: 8px; background: #f8f4ea; }
	.direction label { position: relative; display: grid; place-items: center; padding: 0 12px; border-radius: 6px; color: #526070; font-size: .875rem; font-weight: 650; cursor: pointer; }
	.direction input { position: absolute; inset: 0; width: 100%; min-height: 0; margin: 0; opacity: 0; cursor: pointer; }
	.direction label.active { background: #182332; color: #fff; }
	.direction label:has(input:focus-visible) { outline: 3px solid #9b7110; outline-offset: 2px; }
	.base-read { min-height: 1.2em; color: #22543a; font-size: .8rem; font-weight: 650; font-variant-numeric: tabular-nums; }
	.base-read.up { color: #6b4e0c; } .base-read.down { color: #8a3a12; } .base-read.bad { color: #b42318; }
	.base-actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 12px; }
	.base-actions:empty { display: none; }

	.review-box { display: grid; gap: 10px; margin-top: 20px; padding: 20px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf7e7; }
	.review-box p { margin: 0; color: #4d3808; }
	.review-box :global(.price-rows) { padding: 4px 14px; border-radius: 10px; background: #fff; }

	.results { margin-top: 24px; }
	.results-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; margin-bottom: 12px; }
	.legend { display: flex; align-items: center; gap: 8px; margin: 0; font-size: .8rem; }
	.dot { display: inline-block; flex: none; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: #c89116; vertical-align: middle; }
	.results-grid { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(300px, 1fr); gap: 16px; align-items: start; }
	@container admin-content (max-width: 1080px) { .results-grid { grid-template-columns: minmax(0, 1fr); } }
	.lm-tables { display: grid; gap: 16px; min-width: 0; }
	.results caption { padding: 14px 16px 10px; color: #182332; font-weight: 700; text-align: left; caption-side: top; }
	.results caption span { margin-left: 8px; color: #526070; font-size: .8rem; font-weight: 500; }
	.results :is(th, td) { padding: 9px 14px !important; white-space: nowrap; }
	.results thead th { background: #f8f4ea; vertical-align: bottom; white-space: normal; }
	.lm-tables thead th { min-width: 7.5rem; }
	.lm-tables thead th:first-child { min-width: 4.5rem; }
	@container admin-content (max-width: 520px) { .results :is(th, td) { padding: 8px 6px !important; } .results :is(th, td):first-child { padding-left: 12px !important; } .results :is(th, td):last-child { padding-right: 12px !important; } .purity { white-space: normal !important; font-size: .72rem; } .results tbody th { white-space: normal !important; } }
	.results tbody th { color: #182332; font-weight: 650; }
	.results tbody tr:last-child :is(th, td) { border-bottom: 0 !important; }
	td.num, th.num { text-align: right !important; }
	.purity { color: #526070; font-size: .8rem; }
	.amount { color: #1a1a1a; font-weight: 650; }
	td.public .amount { color: #182332; font-weight: 750; }
	.delta { display: block; font-size: .75rem; font-weight: 650; }
	.delta.up { color: #6b4e0c; } .delta.down { color: #8a3a12; }

	/* Pengaturan rumus */
	.settings-panel { margin-top: 24px; padding: 0; }
	.settings-panel > summary { display: flex; align-items: center; gap: 14px; padding: 22px 26px; border-radius: 16px; cursor: pointer; list-style: none; }
	.settings-panel > summary::-webkit-details-marker { display: none; }
	.settings-panel > summary::before { content: ''; flex: none; width: 10px; height: 10px; border-right: 2px solid #182332; border-bottom: 2px solid #182332; transform: rotate(-45deg); transition: transform .2s ease-out; }
	.settings-panel[open] > summary::before { transform: rotate(45deg); }
	.settings-panel > summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.summary-text { display: grid; gap: 4px; }
	.summary-title { color: #182332; font: 700 1.3rem/1.3 'Safar Playfair', Georgia, serif; }
	.summary-sub { color: #526070; font-size: .875rem; }
	.settings { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; padding: 0 26px 26px; }
	@container admin-content (max-width: 600px) { .settings { padding: 0 18px 18px; } .settings-panel > summary { padding: 18px; } }
	.settings-intro { margin: 0; }
	.group { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; margin: 0; padding: 18px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fff; }
	.group legend { padding: 0 6px; color: #182332; font-weight: 700; }
	.group-help { margin: 0; font-size: .875rem; }
	.group-help.over { color: #b42318; font-weight: 650; }
	.field-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
	@container admin-content (max-width: 760px) { .field-row { grid-template-columns: minmax(0, 1fr); } }
	.edit-table :is(th, td) { padding: 8px 10px !important; }
	.edit-table thead th { min-width: 9.5rem; white-space: normal; }
	.edit-table input { min-height: 42px; }
	.edit-table input.weight { width: 6rem; }
	.remove-cell { width: 1%; }
	.chip-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.chip-label { flex: 0 0 15rem; color: #182332; font-size: .875rem; font-weight: 650; }
	@container admin-content (max-width: 760px) { .chip-label { flex-basis: 100%; } }
	.chip { position: relative; display: inline-flex; align-items: center; min-height: 36px; padding: 4px 12px; border: 1px solid #c9c5bb; border-radius: 99px; background: #fff; color: #202b3a; font-size: .8rem; font-weight: 650; font-variant-numeric: tabular-nums; cursor: pointer; }
	.chip input { position: absolute; inset: 0; width: 100%; min-height: 0; margin: 0; opacity: 0; cursor: pointer; }
	.chip.on { border-color: #c89116; background: #f6e7b4; color: #182332; }
	.chip:has(input:disabled) { opacity: .5; cursor: not-allowed; }
	.chip:has(input:focus-visible) { outline: 3px solid #9b7110; outline-offset: 2px; }

	/* Harga yang dipublikasikan, riwayat */
	.history { margin: 0; padding: 0; list-style: none; }
	.history > li { padding: 14px 0; border-bottom: 1px solid #e8e4d8; }
	.history-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0 0 4px; }
	.history-head strong { color: #1a1a1a; }
	.history-inputs { margin: 0 0 6px; font-size: .8rem; }
	.live { padding: 2px 10px; border-radius: 99px; background: #dcefe0; color: #22543a; font-size: .75rem; font-weight: 700; }
	.price-rows { display: grid; margin: 8px 0 0; padding: 0; list-style: none; }
	.price-rows li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 2px 16px; padding: 9px 0; border-top: 1px solid #eee7d9; color: #1a1a1a; }
	.price-rows li:first-child { border-top: 0; }
	.price-amount { font-weight: 700; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.price-amount small { color: #526070; font-weight: 500; }
	.price-rows .mark { grid-column: 1 / -1; justify-self: end; padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 700; background: #efe9da; color: #3f4b5a; }
	.mark.new { background: #dfe7f4; color: #24406f; } .mark.up { background: #f6ecd0; color: #6b4e0c; } .mark.down { background: #f3e3d3; color: #6a3b12; } .mark.gone { background: #f8dada; color: #8e1e1e; }
	.price-rows li.gone .price-name, .price-rows li.gone .price-amount { color: #8a8478; text-decoration: line-through; }
	.review-note { margin: 8px 0 0; font-size: .875rem; }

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
	@media (prefers-reduced-motion: reduce) { .settings-panel > summary::before { transition: none; } }
</style>
