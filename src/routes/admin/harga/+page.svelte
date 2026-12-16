<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import type { Snippet } from 'svelte';
	import {
		computePriceTable, defaultParameters, inputKeys, karatKey, karats, lmKey, maxPublic, parametersProblem, priceName, pureKey, publicEntries, tableAmount, weightLabel,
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
		if (change && !wholePattern.test(change)) return [key, 'Selisih harus rupiah bulat, tanpa koma.'];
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
	const changedBases = $derived(!!last && inputKeys.some((key) => draftInputs[key] !== last[key]));

	// ---- Rumus: the saved formula, or the draft while "Ubah rumus" is on ----
	let editing = $state(false);
	let settings = $state<FormulaParameters>(structuredClone(defaultParameters));
	let settingsBusy = $state(false), settingsMessage = $state(''), settingsError = $state('');
	let settingsAttempt: string | null = null;
	const clone = (p: FormulaParameters): FormulaParameters => JSON.parse(JSON.stringify(p));
	function setFormula(next: Formula) {
		// The API leaves the version out; the shared formula code checks it.
		formula = { ...next, parameters: { version: 2 as const, ...(next.parameters as Omit<FormulaParameters, 'version'>) } };
		settings = clone(formula.parameters); settingsAttempt = null;
	}
	const settingsDirty = $derived(!!formula && JSON.stringify(settings) !== JSON.stringify(formula.parameters));
	const settingsProblem = $derived(parametersProblem(settings));
	// What the tables show: the draft while it is being edited (its rule fields), the saved formula otherwise.
	const shownRules = $derived(editing ? settings : formula?.parameters ?? null);
	// What the prices are computed with: the draft as soon as it is valid, so a changed rule shows its effect at once.
	const rules = $derived(editing && !settingsProblem ? settings : formula?.parameters ?? null);
	const publicKeys = $derived(new Set(shownRules?.public ?? []));
	function startEditing() {
		if (!formula) return;
		settings = clone(formula.parameters); settingsAttempt = null;
		editing = true; review = false; settingsMessage = ''; settingsError = ''; message = '';
	}
	function stopEditing() {
		if (formula) settings = clone(formula.parameters);
		editing = false; settingsError = ''; settingsAttempt = null;
	}
	function togglePublic(key: string) {
		settings.public = settings.public.includes(key) ? settings.public.filter((k) => k !== key) : [...settings.public, key];
	}
	function renameWeight(index: number, raw: string) {
		const before = settings.weights[index], after = raw.trim().replace(',', '.');
		settings.weights[index] = after;
		settings.public = settings.public.map((key) => { const [side, id, w] = key.split(':'); return (side === 'sell' || side === 'buyback') && w === before ? `${side}:${id}:${after}` : key; });
	}
	function addWeight() {
		if (settings.weights.length >= 12) return;
		settings.weights.push(''); settings.buybackCut.push('0');
		for (const type of settings.lmTypes) type.sellCut.push('0');
	}
	function removeWeight(index: number) {
		const weight = settings.weights[index];
		settings.weights.splice(index, 1); settings.buybackCut.splice(index, 1);
		for (const type of settings.lmTypes) type.sellCut.splice(index, 1);
		settings.public = settings.public.filter((key) => !/^(sell|buyback):/.test(key) || key.split(':')[2] !== weight);
	}
	function addType() {
		if (settings.lmTypes.length >= 6) return;
		const previous = settings.lmTypes[settings.lmTypes.length - 1].id;
		settings.lmTypes.push({ id: `j${Date.now().toString(36)}`, label: '', buybackFrom: previous, buybackMinus: '0', halfFrom: previous, halfAmount: '0', oneGramMinus: '0', sellCut: settings.weights.map(() => '0') });
	}
	function removeType(index: number) {
		const id = settings.lmTypes[index].id;
		settings.lmTypes.splice(index, 1);
		// A type taken from the removed one is taken from the type above it instead.
		settings.lmTypes.forEach((type, i) => {
			if (i === 0) return;
			if (type.buybackFrom === id) type.buybackFrom = settings.lmTypes[i - 1].id;
			if (type.halfFrom === id) type.halfFrom = settings.lmTypes[i - 1].id;
		});
		settings.public = settings.public.filter((key) => key.startsWith('jewelry:') || key.split(':')[1] !== id);
	}
	async function saveSettings() {
		if (settingsBusy || !formula) return;
		settingsMessage = ''; settingsError = '';
		if (settingsProblem) { settingsError = settingsProblem; return; }
		settingsAttempt ??= crypto.randomUUID();
		settingsBusy = true;
		const { version: _version, ...parameters } = settings;
		try {
			const result = (await graphql(`mutation($id: ID!, $expectedId: ID, $parameters: ReferenceFormulaInput!) { saveReferenceFormula(id: $id, expectedId: $expectedId, parameters: $parameters) { status formula { id saved_at saved_by_name ${parameterFields} } } }`,
				{ id: settingsAttempt, expectedId: formula.id, parameters })).saveReferenceFormula;
			setFormula(result.formula);
			if (result.status === 'saved') { editing = false; settingsMessage = 'Rumus tersimpan. Harga di bawah memakai rumus ini; terbitkan untuk menampilkannya di website dan TV.'; }
			else settingsError = 'Rumus sudah diubah di sesi lain. Tabel kini menampilkan versi terbaru; ulangi perubahan Anda bila masih perlu.';
		} catch { settingsError = 'Rumus belum dapat dipastikan tersimpan. Coba lagi; menyimpan lagi tidak membuat salinan ganda.'; }
		finally { settingsBusy = false; }
	}

	// ---- Hasil ----
	const preview = $derived.by(() => {
		if (!rules || inputKeys.some((key) => baseProblems[key])) return { table: null, problem: '' };
		try { return { table: computePriceTable(draftInputs, rules), problem: '' }; }
		catch (problem) { return { table: null, problem: problem instanceof Error ? problem.message : 'Harga tidak dapat dihitung.' }; }
	});
	// A price's change from the last formula publication; null when there is nothing to compare with.
	function movement(key: string, amount: string) {
		const before = current?.price_table ? tableAmount(current.price_table, key) : null;
		if (!before) return null;
		const { delta, text } = difference(amount, before);
		return delta === 0n ? null : { up: delta > 0n, text };
	}
	function perGramMovement(typeId: string, amount: string) {
		const before = current?.price_table?.lm.find((t) => t.typeId === typeId)?.buybackPerGram;
		if (!before) return null;
		const { delta, text } = difference(amount, before);
		return delta === 0n ? null : { up: delta > 0n, text };
	}
	const amountOf = (key: string) => (preview.table ? tableAmount(preview.table, key) : null);
	const cellCount = $derived(preview.table ? preview.table.jewelry.length + preview.table.lm.length * preview.table.weights.length * 2 : 0);
	const changedCount = $derived.by(() => {
		const table = preview.table;
		if (!table || !current?.price_table) return null;
		let count = 0;
		for (const row of table.jewelry) if (movement(row.key, row.amount)) count++;
		for (const type of table.lm) table.weights.forEach((w, i) => { if (movement(lmKey('sell', type.typeId, w), type.sell[i])) count++; if (movement(lmKey('buyback', type.typeId, w), type.buyback[i])) count++; });
		return count;
	});
	const publicNow = $derived(preview.table && rules ? publicEntries(preview.table, rules) : []);
	const rowKey = (entry: Entry) => `${entry.name.trim().toLowerCase()}|${entry.unit.trim().toLowerCase()}`;
	type Mark = { label: string; tone: 'new' | 'up' | 'down' | 'same' | 'gone' };
	const reviewMarks = $derived(current ? publicNow.map((entry): Mark => {
		const before = current!.entries.find((old) => rowKey(old) === rowKey(entry));
		if (!before || !amountPattern.test(before.amount.trim())) return { label: 'Baru', tone: 'new' };
		const change = difference(entry.amount, before.amount);
		return change.delta === 0n ? { label: 'Tetap', tone: 'same' } : { label: `${change.delta > 0n ? 'Naik' : 'Turun'} Rp ${change.text}`, tone: change.delta > 0n ? 'up' : 'down' };
	}) : null);
	const removedRows = $derived(review && current ? current.entries.filter((old) => !publicNow.some((entry) => rowKey(entry) === rowKey(old))) : []);

	// The rules in the sheet's own words.
	const rp = (value: string) => `Rp ${formatAmount(value)}`;
	const grams = (weight: string) => weight.replace('.', ',');
	const typeName = (p: FormulaParameters, id: string | null) => p.lmTypes.find((t) => t.id === id)?.label || 'jenis baru';
	const perGramRule = (p: FormulaParameters, i: number) => (i === 0 ? 'Isian harian' : `${typeName(p, p.lmTypes[i].buybackFrom)} − ${rp(p.lmTypes[i].buybackMinus)}`);
	function buybackRule(p: FormulaParameters, j: number) {
		const cut = p.buybackCut[j], weight = p.weights[j];
		if (cut === '0') return weight === '0.5' ? 'Per gram ÷ 2' : weight === '1' ? 'Sama dengan per gram' : `Per gram × ${grams(weight)}`;
		return `(Per gram − ${rp(cut)}) × ${grams(weight)}`;
	}
	function sellRule(p: FormulaParameters, i: number, j: number) {
		const type = p.lmTypes[i];
		if (j === 0) return i === 0 ? `1 gr ÷ 2 + ${rp(type.halfAmount)}` : `0,5 gr ${typeName(p, type.halfFrom)} − ${rp(type.halfAmount)}`;
		if (j === 1) return i === 0 ? 'Isian harian' : `0,5 gr × 2 − ${rp(type.oneGramMinus)}`;
		return `(1 gr − ${rp(type.sellCut[j])}) × ${grams(p.weights[j])}`;
	}

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const body = await response.json();
		if (!response.ok || body.errors) throw new Error('Unavailable');
		return body.data;
	}
	const tableFields = 'price_table { weights jewelry { key label purity percent amount } lm { typeId label buybackPerGram sell buyback } }';
	const inputFields = 'inputs { jewelryBuyback jewelryPure lmBuyback lmSell }';
	const parameterFields = 'parameters { jewelryPercent jewelryRoundTo pureLabel weights buybackCut lmTypes { id label buybackFrom buybackMinus halfFrom halfAmount oneGramMinus sellCut } public }';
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
		catch { formulaError = 'Rumus tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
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
		error = ''; message = ''; settingsMessage = '';
		if (editing) { error = 'Simpan atau batalkan perubahan rumus dulu.'; return; }
		if (!preview.table) { error = preview.problem || 'Lengkapi keempat isian harian dengan rupiah bulat lebih dari 0.'; return; }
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
				: 'Rumus berubah di sesi lain. Periksa tabel lalu tinjau kembali.';
		} catch { error = 'Hasil belum dapat dipastikan. Coba lagi pada tab ini atau hubungi administrator.'; }
		finally { busy = false; }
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
<main data-unsaved={Boolean(pending || changedBases || (!last && inputKeys.some((key) => bases[key].value)) || (editing && settingsDirty))}>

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

		<div class="page-panel today-panel" class:editing aria-busy={loading || !formula}>
			<div class="panel-heading"><div><h2>Harga hari ini</h2>
			<p>{#if editing}Angka aturan di tabel kini bisa diubah; harga langsung dihitung ulang. Simpan rumus untuk memakainya.{:else if last && current}Susunannya sama dengan tab RUMUS. Isi kotak emas (isian harian) dengan Naik atau Turun dan selisihnya, atau ketik harga barunya. Dibandingkan dengan terbitan {wib(current.published_at)}.{:else}Susunannya sama dengan tab RUMUS. Belum ada terbitan dengan rumus: isi keempat kotak emas (isian harian) untuk terbitan pertama.{/if}</p></div>
			{#if formula && !loading && !editing}<button class="secondary" disabled={review || !!pending} onclick={startEditing}>Ubah rumus</button>{/if}</div>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			{#if message}<p class="notice" class:warn={message !== 'Harga acuan dipublikasikan.'} role="status">{message}</p>{/if}
			{#if settingsMessage}<p class="notice" role="status">{settingsMessage}</p>{/if}
			{#if formulaError}<p class="error" role="alert">{formulaError} <button class="secondary inline" onclick={loadFormula}>Muat ulang rumus</button></p>{/if}
			{#if loading || !formula || !shownRules}<p>{formulaError ? '' : 'Memuat harga dan rumus…'}</p>{:else}
				{@const p = shownRules}
				<form class="sheet" onsubmit={(event) => { event.preventDefault(); prepare(); }}>
					<section class="sheet-col" aria-labelledby="sheet-beli">
						<h3 id="sheet-beli" class="sheet-title">Harga beli Safar Gold</h3>

						<h4 class="block-title">Logam mulia per gram</h4>
						{@render inputCell('lmBuyback', `Buyback ${p.lmTypes[0]?.label || 'jenis pertama'} per gram`)}
						<div class="table-wrap">
							<table class="sheet-table">
								<thead><tr><th scope="col">Jenis</th><th scope="col">Aturan</th><th scope="col" class="num">Harga per gram</th>{#if editing}<th scope="col"><span class="sr-only">Hapus</span></th>{/if}</tr></thead>
								<tbody>
									{#each p.lmTypes as type, i (type.id)}
										{@const perGram = preview.table?.lm.find((t) => t.typeId === type.id)?.buybackPerGram ?? null}
										<tr>
											<th scope="row">{#if editing}<input class="edit-text" aria-label={`Nama jenis ${i + 1}`} maxlength="60" value={type.label} oninput={(e) => type.label = e.currentTarget.value} />{:else}{type.label}{/if}</th>
											<td class="rule">
												{#if i === 0}<span class="tag-input">Isian harian</span>
												{:else if editing}
													<span class="rule-edit"><select aria-label={`${type.label || 'Jenis'} dihitung dari`} value={type.buybackFrom} onchange={(e) => type.buybackFrom = e.currentTarget.value}>{#each p.lmTypes.slice(0, i) as from (from.id)}<option value={from.id}>{from.label || 'jenis baru'}</option>{/each}</select><span aria-hidden="true">−</span>{@render ruleMoney(type.buybackMinus, `Selisih buyback ${type.label}`, (v) => type.buybackMinus = v)}</span>
												{:else}{perGramRule(p, i)}{/if}
											</td>
											<td class="num">{#if perGram}<span class="amount">{shown(perGram)}</span>{@render delta(perGramMovement(type.id, perGram))}{:else}<span class="amount muted">—</span>{/if}</td>
											{#if editing}<td class="remove-cell">{#if i > 0}<button type="button" class="secondary small" aria-label={`Hapus jenis ${type.label || i + 1}`} onclick={() => removeType(i)}>Hapus</button>{/if}</td>{/if}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						{#if editing}<div class="actions"><button type="button" class="secondary small" disabled={settings.lmTypes.length >= 6} onclick={addType}>Tambah jenis</button></div>{/if}

						<h4 class="block-title">Perhiasan per gram</h4>
						<div class="inputs-pair">
							{@render inputCell('jewelryBuyback', 'Harga buyback hari ini')}
							{@render inputCell('jewelryPure', `Buyback ${p.pureLabel || 'K24 99,99%'}`)}
						</div>
						<p class="rule-line">
							{#if editing}
								Harga per gram = persentase × harga buyback hari ini ×
								<span class="suffix inline-field"><input aria-label="Persentase buyback perhiasan" inputmode="decimal" maxlength="6" value={settings.jewelryPercent} oninput={(e) => settings.jewelryPercent = e.currentTarget.value.trim()} /><span aria-hidden="true">%</span></span>,
								dibulatkan ke atas ke kelipatan {@render ruleMoney(settings.jewelryRoundTo, 'Pembulatan perhiasan', (v) => settings.jewelryRoundTo = v)}.
							{:else}
								Harga per gram = persentase × harga buyback hari ini × {p.jewelryPercent.replace('.', ',')}%, dibulatkan ke atas ke kelipatan {rp(p.jewelryRoundTo)}.
							{/if}
						</p>
						<div class="table-wrap">
							<table class="sheet-table">
								<thead><tr><th scope="col">Karat</th><th scope="col">Kadar</th><th scope="col" class="num">Persentase</th><th scope="col" class="num">Harga per gram</th></tr></thead>
								<tbody>
									<tr>
										<th scope="row">{#if editing}<input class="edit-text" aria-label="Nama kadar 99,99%" maxlength="40" value={settings.pureLabel} oninput={(e) => settings.pureLabel = e.currentTarget.value} />{:else}{p.pureLabel}{/if}</th>
										<td class="purity">99,99%</td><td class="num"><span class="tag-input">Isian harian</span></td>
										{@render priceCell(pureKey, null)}
									</tr>
									{#each karats as row (row.karat)}
										{@const percent = preview.table?.jewelry.find((j) => j.key === karatKey(row.karat))?.percent ?? ''}
										<tr><th scope="row">K{row.karat}</th><td class="purity">{row.purity}</td><td class="num purity">{percent}</td>{@render priceCell(karatKey(row.karat), null)}</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</section>

					<section class="sheet-col" aria-labelledby="sheet-buyback">
						<h3 id="sheet-buyback" class="sheet-title">Harga buyback</h3>
						<p class="block-note">Logam mulia per keping, dari harga per gram tiap jenis di kiri.</p>
						<div class="table-wrap">
							<table class="sheet-table grid-table">
								<thead><tr><th scope="col">Berat</th><th scope="col">Aturan</th>{#each p.lmTypes as type (type.id)}<th scope="col" class="num">{type.label || 'Jenis baru'}</th>{/each}{#if editing}<th scope="col"><span class="sr-only">Hapus</span></th>{/if}</tr></thead>
								<tbody>
									{#each p.weights as weight, j (j)}
										<tr>
											<th scope="row">{#if editing && j >= 2}<span class="suffix inline-field weight-field"><input aria-label={`Berat baris ${j + 1}`} inputmode="decimal" maxlength="7" value={grams(weight)} onchange={(e) => renameWeight(j, e.currentTarget.value)} /><span aria-hidden="true">gr</span></span>{:else}{weightLabel(weight)}{/if}</th>
											<td class="rule">
												{#if editing}<span class="rule-edit">(Per gram −{@render ruleMoney(settings.buybackCut[j], `Potongan buyback ${grams(weight)} gram`, (v) => settings.buybackCut[j] = v)}) × {grams(weight) || '…'}</span>
												{:else}{buybackRule(p, j)}{/if}
											</td>
											{#each p.lmTypes as type (type.id)}{@render priceCell(lmKey('buyback', type.id, weight), null)}{/each}
											{#if editing}<td class="remove-cell">{#if j >= 2}<button type="button" class="secondary small" aria-label={`Hapus berat ${grams(weight)} gram`} onclick={() => removeWeight(j)}>Hapus</button>{/if}</td>{/if}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						{#if editing}<div class="actions"><button type="button" class="secondary small" disabled={settings.weights.length >= 12} onclick={addWeight}>Tambah berat</button></div>{/if}

						<h3 class="sheet-title">Harga jual</h3>
						{@render inputCell('lmSell', `Jual ${p.lmTypes[0]?.label || 'jenis pertama'} 1 gram`)}
						<div class="table-wrap">
							<table class="sheet-table grid-table" class:with-rules={editing}>
								<thead><tr><th scope="col">Berat</th>{#each p.lmTypes as type (type.id)}<th scope="col" class="num">{type.label || 'Jenis baru'}</th>{/each}</tr></thead>
								<tbody>
									{#each p.weights as weight, j (j)}
										<tr>
											<th scope="row">{weightLabel(weight)}</th>
											{#each p.lmTypes as type, i (type.id)}
												{#snippet sellEditor()}
													{#if j === 0 && i === 0}<span class="rule-edit">1 gr ÷ 2 +{@render ruleMoney(type.halfAmount, `Tambahan 0,5 gram ${type.label}`, (v) => type.halfAmount = v)}</span>
													{:else if j === 0}<span class="rule-edit">0,5 gr <select aria-label={`0,5 gram ${type.label} dihitung dari`} value={type.halfFrom} onchange={(e) => type.halfFrom = e.currentTarget.value}>{#each p.lmTypes.slice(0, i) as from (from.id)}<option value={from.id}>{from.label || 'jenis baru'}</option>{/each}</select> −{@render ruleMoney(type.halfAmount, `Selisih 0,5 gram ${type.label}`, (v) => type.halfAmount = v)}</span>
													{:else if j === 1 && i === 0}<span class="tag-input">Isian harian</span>
													{:else if j === 1}<span class="rule-edit">0,5 gr × 2 −{@render ruleMoney(type.oneGramMinus, `Selisih 1 gram ${type.label}`, (v) => type.oneGramMinus = v)}</span>
													{:else}<span class="rule-edit">(1 gr −{@render ruleMoney(type.sellCut[j], `Potongan jual ${type.label} ${grams(weight)} gram`, (v) => type.sellCut[j] = v)}) × {grams(weight) || '…'}</span>{/if}
												{/snippet}
												{@render priceCell(lmKey('sell', type.id, weight), editing ? sellEditor : null, sellRule(p, i, j))}
											{/each}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</section>

					{#if editing}
						<div class="edit-bar" role="region" aria-label="Ubah rumus">
							<div class="edit-text-block">
								<strong>Mengubah rumus</strong>
								<span class:over={settings.public.length > maxPublic}>{settings.public.length} dari paling banyak {maxPublic} harga tampil di website dan TV. Tekan titik di samping harga untuk memilih.</span>
								{#if settingsError}<span class="bar-error" role="alert">{settingsError}</span>{:else if settingsProblem}<span class="bar-error">{settingsProblem}</span>{/if}
							</div>
							<div class="actions">
								<button type="button" disabled={settingsBusy || !settingsDirty || !!settingsProblem} onclick={saveSettings}>{settingsBusy ? 'Menyimpan…' : 'Simpan rumus'}</button>
								<button type="button" class="secondary" disabled={settingsBusy} onclick={stopEditing}>{settingsDirty ? 'Batalkan perubahan' : 'Selesai'}</button>
								<button type="button" class="secondary" disabled={settingsBusy || JSON.stringify(settings) === JSON.stringify(defaultParameters)} onclick={() => { settings = clone(defaultParameters); }}>Isi nilai spreadsheet</button>
							</div>
						</div>
					{:else}
						<div class="sheet-actions">
							{#if preview.problem}<p class="error" role="alert">{preview.problem}</p>{/if}
							{#if !review}
								<div class="actions">
									<button disabled={loading || storageError || !currentReady || !preview.table}>Tinjau harga</button>
									{#if changedBases}<button type="button" class="secondary" onclick={resetBases}>Kembalikan ke terbitan terakhir</button>{/if}
								</div>
							{/if}
						</div>
					{/if}
				</form>

				{#if review && preview.table}
					<div class="review-box" aria-labelledby="review-title">
						<h3 id="review-title">Tinjau sebelum menerbitkan</h3>
						<p>{changedCount === null ? `${cellCount} harga dihitung dari isian harian.` : changedCount === 0 ? `Tidak ada dari ${cellCount} harga yang berubah dibanding terbitan terakhir.` : `${changedCount} dari ${cellCount} harga berubah dibanding terbitan terakhir.`} Yang tampil di website dan TV:</p>
						{@render priceRows(publicNow, reviewMarks)}
						{#if removedRows.length}<p class="review-note">Tidak tampil lagi di website dan TV:</p>{@render priceRows(removedRows, removedRows.map(() => ({ label: 'Dihapus', tone: 'gone' as const })))}{/if}
						{#if pending}<p>Hasil penerbitan sebelumnya belum dipastikan. Gunakan Coba lagi pada tab ini.</p>{/if}
						<div class="actions"><button disabled={busy || loading || storageError || (!pending && !currentReady)} onclick={publish}>{pending ? 'Coba lagi' : busy ? 'Menerbitkan…' : 'Publikasikan harga'}</button><button class="secondary" disabled={busy || !!pending} onclick={() => review = false}>Ubah isian harian</button></div>
					</div>
				{/if}
			{/if}
		</div>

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

{#snippet inputCell(key: InputKey, title: string)}
	{@const base = bases[key]}
	<fieldset class="input-cell" disabled={review}>
		<legend>{title}<span class="tag-input">Isian harian</span></legend>
		{#if last}<p class="cell-last">Terbitan terakhir <strong>{shown(last[key])}</strong></p>{/if}
		<div class="cell-row" class:single={!last}>
			{#if last}
				<div class="direction" role="radiogroup" aria-label={`Arah perubahan ${title}`}>
					<label class:active={base.direction === 'up'}><input type="radio" name={`dir-${key}`} value="up" checked={base.direction === 'up'} onchange={() => { base.direction = 'up'; fromChange(key); }} />Naik</label>
					<label class:active={base.direction === 'down'}><input type="radio" name={`dir-${key}`} value="down" checked={base.direction === 'down'} onchange={() => { base.direction = 'down'; fromChange(key); }} />Turun</label>
				</div>
				<label class="field">Selisih<span class="money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="16" placeholder="0" value={base.change} oninput={(e) => { base.change = e.currentTarget.value; fromChange(key); }} /></span></label>
			{/if}
			<label class="field">Harga baru<span class="money"><span aria-hidden="true">Rp</span><input required inputmode="numeric" maxlength="18" value={base.value} oninput={(e) => { base.value = e.currentTarget.value; fromValue(key); }} aria-invalid={!!baseProblems[key] && !!base.value} aria-describedby={`base-read-${key}`} /></span></label>
		</div>
		<small class="base-read" class:bad={!!baseProblems[key] && !!base.value} class:up={baseReadback(key).startsWith('Naik')} class:down={baseReadback(key).startsWith('Turun')} id={`base-read-${key}`}>{base.value && baseProblems[key] ? baseProblems[key] : baseReadback(key)}</small>
	</fieldset>
{/snippet}

{#snippet priceCell(key: string, editor: Snippet | null, rule: string | null = null)}
	{@const amount = amountOf(key)}
	{@const onPublic = publicKeys.has(key)}
	<td class="num price" class:public={onPublic} title={!editing && rule ? rule : undefined}>
		<span class="amount-line">
			{#if editing}<button type="button" class="web-toggle" class:on={onPublic} aria-pressed={onPublic} aria-label={`Tampil di website dan TV: ${priceName(key, settings)}`} disabled={!onPublic && settings.public.length >= maxPublic} onclick={() => togglePublic(key)}><span class="dot" aria-hidden="true"></span></button>{:else if onPublic}<span class="dot" aria-hidden="true"></span>{/if}
			<span class="amount" class:muted={!amount}>{amount ? shown(amount) : '—'}</span>
		</span>
		{#if onPublic && !editing}<span class="sr-only"> (tampil di website dan TV)</span>{/if}
		{#if amount}{@render delta(movement(key, amount))}{/if}
		{#if editor}<span class="cell-rule">{@render editor()}</span>{/if}
	</td>
{/snippet}

{#snippet delta(move: { up: boolean; text: string } | null)}
	{#if move}<span class="delta" class:up={move.up} class:down={!move.up}><span aria-hidden="true">{move.up ? '+' : '−'}</span><span class="sr-only">{move.up ? 'naik' : 'turun'} </span>{move.text}</span>{/if}
{/snippet}

{#snippet ruleMoney(value: string, label: string, set: (value: string) => void)}
	<span class="money rule-money"><span aria-hidden="true">Rp</span><input aria-label={label} inputmode="numeric" maxlength="14" value={value} oninput={(e) => set(digits(e.currentTarget.value))} /></span>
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

	/* Harga hari ini: laid out as tab RUMUS (left: Harga beli Safar Gold; right: Harga buyback and Harga jual) */
	.today-panel { margin-top: 24px; }
	.today-panel.editing { border-color: #c89116; box-shadow: 0 0 0 1px #c89116 inset; }
	.sheet { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.3fr); gap: 20px 28px; align-items: start; }
	@container admin-content (max-width: 1240px) { .sheet { grid-template-columns: minmax(0, 1fr); } }
	.sheet-col { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; }
	.sheet-title { margin: 6px 0 0; padding-bottom: 8px; border-bottom: 2px solid #c89116; color: #182332; font: 700 1.15rem/1.3 'Safar Playfair', Georgia, serif; }
	.sheet-col .sheet-title ~ .sheet-title { margin-top: 18px; }
	.block-title { margin: 8px 0 0; color: #182332; font-size: .95rem; }
	.block-note { margin: 0; font-size: .8rem; }
	.sheet-actions, .edit-bar { grid-column: 1 / -1; }

	/* Isian harian: the gold cells of the sheet. */
	.input-cell { display: grid; gap: 8px; min-width: 0; margin: 0; padding: 14px 16px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf6e1; }
	.input-cell:disabled { background: #f8f4ea; }
	.input-cell legend { float: left; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; width: 100%; padding: 0; color: #182332; font-weight: 700; }
	.cell-last { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; margin: 0; font-size: .8rem; }
	.cell-last strong { color: #182332; font-variant-numeric: tabular-nums; }
	.cell-row { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, 1.2fr); align-items: end; gap: 10px; }
	.cell-row.single { grid-template-columns: minmax(0, 1fr); }
	@container admin-content (max-width: 560px) { .cell-row { grid-template-columns: auto minmax(0, 1fr); } .cell-row > :last-child { grid-column: 1 / -1; } }
	.inputs-pair { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
	.tag-input { display: inline-block; padding: 1px 8px; border-radius: 99px; background: #f6e7b4; color: #5c430a; font-size: .7rem; font-weight: 700; white-space: nowrap; }
	.direction { display: inline-grid; grid-template-columns: 1fr 1fr; height: 48px; padding: 3px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; }
	.direction label { position: relative; display: grid; place-items: center; padding: 0 12px; border-radius: 6px; color: #526070; font-size: .875rem; font-weight: 650; cursor: pointer; }
	.direction input { position: absolute; inset: 0; width: 100%; min-height: 0; margin: 0; opacity: 0; cursor: pointer; }
	.direction label.active { background: #182332; color: #fff; }
	.direction label:has(input:focus-visible) { outline: 3px solid #9b7110; outline-offset: 2px; }
	.base-read { min-height: 1.2em; color: #22543a; font-size: .8rem; font-weight: 650; font-variant-numeric: tabular-nums; }
	.base-read.up { color: #6b4e0c; } .base-read.down { color: #8a3a12; } .base-read.bad { color: #b42318; }

	/* Tables */
	.sheet-table :is(th, td) { padding: 8px 12px !important; vertical-align: top; }
	.sheet-table thead th { background: #f8f4ea; vertical-align: bottom; }
	.grid-table thead th.num { min-width: 8.5rem; }
	.grid-table.with-rules thead th.num { min-width: 12rem; }
	.sheet-table tbody th { color: #182332; font-weight: 650; white-space: nowrap; }
	.sheet-table tbody tr:last-child :is(th, td) { border-bottom: 0 !important; }
	td.num, th.num { text-align: right !important; }
	.rule { color: #526070; font-size: .8rem; }
	.purity { color: #526070; font-size: .8rem; white-space: nowrap; }
	.price { white-space: nowrap; }
	.amount-line { display: inline-flex; align-items: center; gap: 6px; }
	.amount { color: #1a1a1a; font-weight: 650; font-variant-numeric: tabular-nums; }
	.amount.muted { color: #8a8478; }
	td.public .amount { color: #182332; font-weight: 750; }
	.dot { display: inline-block; flex: none; width: 7px; height: 7px; border-radius: 50%; background: #c89116; }
	.delta { display: block; font-size: .75rem; font-weight: 650; font-variant-numeric: tabular-nums; }
	.delta.up { color: #6b4e0c; } .delta.down { color: #8a3a12; }
	.rule-line { margin: 0; font-size: .8rem; line-height: 1.9; }

	/* Ubah rumus: rule numbers become fields in place. */
	.edit-text { min-height: 38px !important; min-width: 9rem; padding: 6px 10px !important; font-size: .875rem; }
	.rule-edit { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 6px; color: #526070; font-size: .8rem; white-space: nowrap; }
	td.rule .rule-edit { justify-content: flex-start; }
	.rule-edit select { min-height: 36px; max-width: 10rem; padding: 4px 8px; border: 1px solid #bfc6ce; border-radius: 8px; background: #fff; font: inherit; color: #202b3a; }
	.rule-money { display: inline-block; width: 8.5rem; }
	.rule-money > span { left: 9px; font-size: .75rem; }
	.rule-money input { min-height: 36px; padding: 4px 8px 4px 30px; font-size: .8rem; }
	.inline-field { display: inline-block; width: 6rem; vertical-align: middle; }
	.inline-field input { min-height: 36px; padding: 4px 26px 4px 8px; font-size: .8rem; }
	.weight-field { width: 5.5rem; }
	.cell-rule { display: block; margin-top: 6px; }
	.web-toggle { display: inline-grid; place-items: center; width: 28px; min-height: 28px !important; height: 28px; padding: 0 !important; border: 1px solid #c9c5bb !important; border-radius: 50% !important; background: #fff !important; }
	.web-toggle .dot { background: #d9d3c4; }
	.web-toggle.on { border-color: #c89116 !important; background: #f6e7b4 !important; }
	.web-toggle.on .dot { background: #c89116; }
	.web-toggle:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.remove-cell { width: 1%; }
	.edit-bar { position: sticky; bottom: 12px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; padding: 14px 18px; border: 1px solid #c89116; border-radius: 12px; background: #182332; box-shadow: 0 8px 24px rgba(24, 35, 50, .18); }
	.edit-text-block { display: grid; gap: 2px; color: #e7dcc2; font-size: .875rem; }
	.edit-text-block strong { color: #fff; }
	.edit-text-block .over, .bar-error { color: #ffb4a8; font-weight: 650; }
	.edit-bar button.secondary { border-color: #5b6878; background: transparent; color: #fff; }
	.edit-bar button.secondary:hover:not(:disabled) { background: #26354a; }

	.review-box { display: grid; gap: 10px; margin-top: 20px; padding: 20px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf7e7; }
	.review-box p { margin: 0; color: #4d3808; }
	.review-box :global(.price-rows) { padding: 4px 14px; border-radius: 10px; background: #fff; }
	@container admin-content (max-width: 520px) { .sheet-table :is(th, td) { padding: 8px 6px !important; } .sheet-table :is(th, td):first-child { padding-left: 12px !important; } .sheet-table :is(th, td):last-child { padding-right: 12px !important; } .purity { white-space: normal; font-size: .72rem; } .sheet-table tbody th { white-space: normal; } }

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
</style>
