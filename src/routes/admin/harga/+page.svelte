<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount, tick } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import PriceGroups from './PriceGroups.svelte';
	import { changeSummary, difference, rowKey, summaryText } from './price-groups';
	import {
		buybackKey, chosenEntries, computePriceTable, defaultInputs, defaultParameters, jewelryInputKeys, karatKey, karats, otherKey, parametersProblem, pureKey, publicEntries, sellKey, tableAmount, weightLabel,
		type FormulaInputs, type FormulaParameters, type PriceTable
	} from '../../../lib/reference-price-formula';
	type Entry = { name: string; unit: string; amount: string };
	// Inputs of an earlier layout carry lmBuyback/lmSell instead of the per gram lists.
	type StoredInputs = { jewelryBuyback: string; jewelryPure: string; sellPerGram?: string[] | null; buybackPerGram?: string[] | null; otherPrices?: string[] | null; lmBuyback?: string | null; lmSell?: string | null };
	type Prices = { id: string; published_at: string; entries: Entry[]; inputs: StoredInputs | null; price_table: PriceTable | null };
	// previous_entries: the list of the publication before it, to show what changed (none for the oldest).
	type Publication = { id: string; published_at: string; publisher_name: string; entries: Entry[]; previous_entries: Entry[] | null; inputs: StoredInputs | null };
	type Formula = { id: string | null; saved_at: string | null; saved_by_name: string | null; parameters: FormulaParameters };
	// The prices the website and the TV show, chosen in "Tampilan harga".
	type Display = { website: { prices: string[] }; tv: { prices: string[] } };
	type Pending = { id: string; expectedId: string | null; formulaId: string | null; inputs: FormulaInputs; weights: string[]; rowIds: string[]; otherIds?: string[] };
	type InputKey = (typeof jewelryInputKeys)[number];
	// The daily fields typed as Naik/Turun from a starting price: both jewelry inputs and the top logam mulia buyback row.
	type BaseKey = InputKey | 'buybackTop';
	const baseKeys: BaseKey[] = [...jewelryInputKeys, 'buybackTop'];

	let current = $state<Prices | null>(null), currentReady = $state(false), loading = $state(true);
	let formula = $state<Formula | null>(null), formulaError = $state('');
	let display = $state<Display | null>(null);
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
	// The history table's time on two short lines: the day, then the time.
	const wibDay = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long' });
	const wibTime = (value: string) => `pukul ${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })} WIB`;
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
	const shown = (amount: string) => `Rp ${formatAmount(amount)}`;
	/** Typed rupiah: thousands dots and spaces are allowed and dropped ("2.125.000" → "2125000"). */
	const digits = (value: string) => value.replace(/[.\s]/g, '');
	const signedDigits = (value: string) => value.replace(/[.\s]/g, '').replace(/^−/, '-');
	/** A whole rupiah shown with thousands dots ("2125000" → "2.125.000", "-50000" → "-50.000"); anything else unchanged. */
	function group(value: string) {
		const raw = signedDigits(value);
		return /^-?\d{1,13}$/.test(raw) ? `${raw.startsWith('-') ? '-' : ''}${BigInt(raw.replace('-', '')).toLocaleString('id-ID')}` : value;
	}
	/** "+20.000" → up 20000, "-20.000" or "−20.000" → down; null without a sign. */
	function signed(value: string) {
		const match = /^([+\-−])\s*([\d.\s]*)$/.exec(value.trim());
		return match ? { direction: (match[1] === '+' ? 'up' : 'down') as 'up' | 'down', amount: digits(match[2]) } : null;
	}

	// ---- Pengaturan tabel: the saved settings, or the draft while "Ubah susunan" is on ----
	// "Ubah susunan" changes the table itself (weights, buyback rows, the jewelry rule); it applies to prices from the next
	// publication. Which prices the website and the TV show is chosen on its own page, "Tampilan harga".
	type Mode = 'layout';
	let mode = $state<Mode | null>(null);
	const editing = $derived(mode === 'layout');
	let settings = $state<FormulaParameters>(structuredClone(defaultParameters));
	let settingsBusy = $state(false), settingsMessage = $state(''), settingsError = $state('');
	let settingsAttempt: string | null = null;
	const clone = (p: FormulaParameters): FormulaParameters => JSON.parse(JSON.stringify(p));
	function setFormula(next: Formula) {
		// The API leaves the version out; the shared formula code checks it.
		formula = { ...next, parameters: { version: 3 as const, ...(next.parameters as Omit<FormulaParameters, 'version'>) } };
		settings = clone(formula.parameters); settingsAttempt = null;
	}
	const settingsDirty = $derived(!!formula && JSON.stringify(settings) !== JSON.stringify(formula.parameters));
	const settingsProblem = $derived(parametersProblem(settings));
	// What the tables show: the draft while it is being edited, the saved settings otherwise.
	const shownRules = $derived(mode ? settings : formula?.parameters ?? null);
	// What the prices are computed with: the draft as soon as it is valid, so a changed row shows its effect at once.
	const rules = $derived(mode && !settingsProblem ? settings : formula?.parameters ?? null);

	// ---- Harga hari ini ----
	// Jewelry: today's buyback base and K24 99,99%; logam mulia: the top buyback row (RM 1-2 gr). Each is typed as a
	// change from its starting price or as a new price.
	type Base = { direction: 'up' | 'down'; change: string; value: string };
	const emptyBase = (): Base => ({ direction: 'up', change: '', value: '' });
	let bases = $state<Record<BaseKey, Base>>({ jewelryBuyback: emptyBase(), jewelryPure: emptyBase(), buybackTop: emptyBase() });
	const last = $derived(current?.inputs ?? null);
	const wholePattern = /^\d{1,13}$/;
	// The price a base field moves from: the last publication's jewelry inputs, and for the top buyback row its starting
	// per gram (the last publication). Before there is one, both start from the sheet's example numbers.
	const baseFrom = (key: BaseKey): string | null => (key === 'buybackTop' ? (topId && startBuyback[topId]) || null : last?.[key] || defaultInputs[key]);
	function fromChange(key: BaseKey) {
		// A sign typed in front of the change sets Naik or Turun.
		const sign = signed(bases[key].change);
		if (sign) { bases[key].direction = sign.direction; bases[key].change = sign.amount; }
		const base = bases[key], amount = digits(base.change), from = baseFrom(key);
		if (!from) return;
		if (amount === '') { base.value = group(from); return; }
		if (!wholePattern.test(amount)) return;
		const next = BigInt(from) + (base.direction === 'up' ? 1n : -1n) * BigInt(amount);
		base.value = next > 0n ? group(next.toString()) : '0';
	}
	function fromValue(key: BaseKey) {
		const base = bases[key], value = digits(base.value), from = baseFrom(key);
		if (!from || !wholePattern.test(value)) return;
		const delta = BigInt(value) - BigInt(from);
		base.direction = delta < 0n ? 'down' : 'up';
		base.change = delta === 0n ? '' : group((delta < 0n ? -delta : delta).toString());
	}
	function priceProblem(value: string) {
		if (!value) return 'Isi harga.';
		return wholePattern.test(value) && /[1-9]/.test(value) ? '' : 'Harga harus rupiah bulat lebih dari 0, tanpa koma.';
	}
	const baseProblems = $derived(Object.fromEntries(baseKeys.map((key) => {
		const change = digits(bases[key].change);
		return [key, change && !wholePattern.test(change) ? 'Selisih harus rupiah bulat, tanpa koma.' : priceProblem(digits(bases[key].value))];
	})) as Record<BaseKey, string>);
	// Where a starting price comes from: the last publication, or the sheet's example numbers (not today's prices).
	const isExample = (key: BaseKey) => (key === 'buybackTop' ? !hasLastLists : !last?.[key]);
	const baseSource = (key: BaseKey) => (isExample(key) ? 'angka contoh' : 'terbitan terakhir');
	function baseReadback(key: BaseKey) {
		const value = digits(bases[key].value), from = baseFrom(key);
		if (baseProblems[key] || !value) return '';
		if (!from) return `Terbaca: ${shown(value)}`;
		return movementText(value, from, baseSource(key));
	}
	function movementText(value: string, before: string, source = 'terbitan terakhir') {
		const delta = BigInt(value) - BigInt(before);
		return delta === 0n ? `Tetap, sama dengan ${source}.` : `${delta > 0n ? 'Naik' : 'Turun'} Rp ${formatAmount((delta < 0n ? -delta : delta).toString())} dari ${source}.`;
	}

	// Logam mulia sell: the price per gram of every weight, as in the sheet. One change ("Geser semua") moves the whole list
	// from its starting values (the last publication, or the sheet's numbers before the first daily-sheet publication). A
	// row typed by itself is set apart ("Diatur sendiri") and keeps its own price when the shift changes, until "Ikuti
	// geser" puts it back. Values are kept by weight, so adding or removing a weight keeps what was typed in the others.
	type ListKind = 'sell';
	type Shift = { direction: 'up' | 'down'; change: string };
	let sellValues = $state<Record<string, string>>({});
	let shifts = $state<Record<ListKind, Shift>>({ sell: { direction: 'up', change: '' } });
	let starts = $state<Record<ListKind, Record<string, string>>>({ sell: {} });
	let custom = $state<Record<ListKind, Record<string, boolean>>>({ sell: {} });
	// Logam mulia buyback: the top row (RM 1-2 gr) is a daily field with Naik/Turun; every row below is the row above
	// minus its "selisih" (50.000 in the sheet). "Selisih antar jenis" sets the selisih of every row at once; a row's
	// selisih can still be typed by itself. The selisih start from the last publication's steps.
	let startBuyback = $state<Record<string, string>>({});
	let gaps = $state<Record<string, string>>({}), gapAll = $state('');
	const topId = $derived(rules?.buybackRows[0]?.id ?? shownRules?.buybackRows[0]?.id ?? null);
	const gapPattern = /^-?\d{1,13}$/;
	const gapProblem = (value: string) => (gapPattern.test(signedDigits(value)) ? '' : 'Selisih harus rupiah bulat, tanpa koma.');
	function setAllGaps(value: string) {
		gapAll = value;
		const amount = signedDigits(value);
		if (!gapPattern.test(amount)) return;
		for (const row of (shownRules?.buybackRows ?? []).slice(1)) gaps[row.id] = group(amount);
	}
	// Per gram of every buyback row from the top price down; '' where a price or a selisih is missing (that row and the
	// rows below it then show "—").
	const buybackChain = $derived.by(() => {
		const rows = rules?.buybackRows ?? [], list: string[] = [];
		let above: bigint | null = null;
		rows.forEach((row, i) => {
			if (i === 0) { const top = digits(bases.buybackTop.value); above = priceProblem(top) || baseProblems.buybackTop ? null : BigInt(top); }
			else { const gap = signedDigits(gaps[row.id] ?? ''); above = above !== null && gapPattern.test(gap) ? above - BigInt(gap) : null; }
			list.push(above !== null && above > 0n ? above.toString() : '');
		});
		return list;
	});
	function gapReadback() {
		const rows = (shownRules?.buybackRows ?? []).slice(1), values = rows.map((row) => signedDigits(gaps[row.id] ?? ''));
		if (!rows.length) return '';
		if (values.some((value) => !gapPattern.test(value))) return 'Isi selisih setiap jenis di tabel.';
		const top = shownRules?.buybackRows[0]?.label ?? '';
		return new Set(values).size === 1 ? `Setiap jenis di bawah ${top} Rp ${formatAmount(values[0].replace('-', ''))} ${values[0].startsWith('-') ? 'lebih tinggi' : 'lebih rendah'} dari jenis di atasnya.` : 'Selisih berbeda per jenis; lihat kolom Selisih di tabel.';
	}
	const lastSell = $derived(new Map((current?.price_table?.sell ?? []).map((row) => [row.weight, row.perGram])));
	const lastBuyback = $derived(new Map((current?.price_table?.buyback ?? []).map((row) => [row.id, row.perGram])));
	const hasLastLists = $derived(Boolean(current?.price_table?.sell));
	// Buyback & jasa lainnya (palladium, perak, XRF): typed each day, by row id; empty means no price that day. They start
	// from the last publication's prices.
	let otherValues = $state<Record<string, string>>({});
	const lastOther = $derived(new Map((current?.price_table?.other ?? []).map((row) => [row.id, row.amount])));
	const otherProblem = (value: string) => (value === '' || (wholePattern.test(value) && /[1-9]/.test(value)) ? '' : 'Harga harus rupiah bulat lebih dari 0, atau kosong.');
	const listKeys = (_kind: ListKind, p: FormulaParameters | null) => p?.weights ?? [];
	const listValues = (_kind: ListKind) => sellValues;
	function applyShift(kind: ListKind) {
		const sign = signed(shifts[kind].change);
		if (sign) { shifts[kind].direction = sign.direction; shifts[kind].change = sign.amount; }
		const shift = shifts[kind], amount = digits(shift.change);
		if (amount !== '' && !wholePattern.test(amount)) return;
		const step = (shift.direction === 'up' ? 1n : -1n) * BigInt(amount || '0');
		for (const key of listKeys(kind, shownRules)) {
			const start = starts[kind][key];
			if (!start || custom[kind][key] || !wholePattern.test(start)) continue;
			const next = BigInt(start) + step;
			listValues(kind)[key] = next > 0n ? group(next.toString()) : '0';
		}
	}
	const shiftProblem = (kind: ListKind) => { const amount = digits(shifts[kind].change); return amount && !wholePattern.test(amount) ? 'Selisih harus rupiah bulat, tanpa koma.' : ''; };
	function shiftReadback(kind: ListKind) {
		const keys = listKeys(kind, shownRules), noun = 'berat', from = hasLastLists ? 'terbitan terakhir' : 'angka contoh';
		const changed = keys.filter((key) => { const start = starts[kind][key], value = digits(listValues(kind)[key] ?? ''); return start && value !== start; }).length;
		const own = keys.filter((key) => custom[kind][key]).length;
		const moved = changed === 0 ? `Semua ${noun} tetap, sama dengan ${from}` : `${changed} dari ${keys.length} ${noun} berubah dari ${from}`;
		return `${moved}${own ? `; ${own} ${noun} diatur sendiri` : ''}.`;
	}
	function typeRow(kind: ListKind, key: string, value: string) { listValues(kind)[key] = value; custom[kind][key] = true; }
	// "+20.000" or "-20.000" in a row, once the field is left, moves that row from its shifted price.
	function finishRow(kind: ListKind, key: string) {
		const sign = signed(listValues(kind)[key] ?? '');
		if (!sign || !wholePattern.test(sign.amount)) return;
		const start = starts[kind][key], shift = shifts[kind], step = digits(shift.change);
		if (!start || !wholePattern.test(start)) return;
		const shifted = BigInt(start) + (wholePattern.test(step) ? (shift.direction === 'up' ? 1n : -1n) * BigInt(step) : 0n);
		const next = shifted + (sign.direction === 'up' ? 1n : -1n) * BigInt(sign.amount);
		listValues(kind)[key] = next > 0n ? group(next.toString()) : '0';
	}
	function followShift(kind: ListKind, key: string) { delete custom[kind][key]; applyShift(kind); }
	// Starting values: the last publication, or for what it does not have (a publication typed by hand has no inputs),
	// the sheet's example numbers, the same way for jewelry and logam mulia.
	function resetBases() {
		const p = formula?.parameters ?? defaultParameters;
		for (const key of jewelryInputKeys) bases[key] = { direction: 'up', change: '', value: group(last?.[key] || defaultInputs[key]) };
		const sell: Record<string, string> = {}, buyback: Record<string, string> = {};
		p.weights.forEach((weight) => { sell[weight] = lastSell.get(weight) ?? defaultInputs.sellPerGram[defaultParameters.weights.indexOf(weight)] ?? ''; });
		p.buybackRows.forEach((row) => { buyback[row.id] = lastBuyback.get(row.id) ?? defaultInputs.buybackPerGram[defaultParameters.buybackRows.findIndex((d) => d.id === row.id)] ?? ''; });
		sellValues = Object.fromEntries(Object.entries(sell).map(([weight, value]) => [weight, group(value)]));
		starts = { sell: { ...sell } };
		custom = { sell: {} };
		shifts = { sell: { direction: 'up', change: '' } };
		fillBuyback(p.buybackRows.map((row) => row.id), p.buybackRows.map((row) => buyback[row.id]));
		startBuyback = buyback;
		otherValues = Object.fromEntries((p.otherRows ?? []).map((row) => [row.id, group(lastOther.get(row.id) ?? '')]));
	}
	// The buyback fields from a list of per gram prices: the top price and each row's step from the row above.
	function fillBuyback(ids: string[], perGram: string[]) {
		bases.buybackTop = { direction: 'up', change: '', value: group(perGram[0] ?? '') };
		const next: Record<string, string> = {};
		ids.slice(1).forEach((id, i) => { const above = perGram[i], value = perGram[i + 1]; next[id] = wholePattern.test(above ?? '') && wholePattern.test(value ?? '') ? group((BigInt(above) - BigInt(value)).toString()) : ''; });
		gaps = next;
		const values = Object.values(next);
		gapAll = values.length && values.every((value) => value === values[0]) ? values[0] : '';
	}
	const draftInputs = $derived<FormulaInputs | null>(rules ? {
		jewelryBuyback: digits(bases.jewelryBuyback.value), jewelryPure: digits(bases.jewelryPure.value),
		sellPerGram: rules.weights.map((weight) => digits(sellValues[weight] ?? '')),
		buybackPerGram: buybackChain,
		otherPrices: (rules.otherRows ?? []).map((row) => digits(otherValues[row.id] ?? ''))
	} : null);
	const changedInputs = $derived.by(() => {
		if (!draftInputs || !rules) return false;
		if (jewelryInputKeys.some((key) => last && draftInputs[key] !== last[key])) return true;
		if (!hasLastLists) return false;
		return rules.weights.some((w, i) => draftInputs.sellPerGram[i] !== lastSell.get(w)) || rules.buybackRows.some((row, i) => draftInputs.buybackPerGram[i] !== lastBuyback.get(row.id)) || (rules.otherRows ?? []).some((row, i) => (draftInputs.otherPrices?.[i] ?? '') !== (lastOther.get(row.id) ?? ''));
	});

	function startMode(next: Mode) {
		if (!formula) return;
		settings = clone(formula.parameters); settingsAttempt = null;
		mode = next; review = false; settingsMessage = ''; settingsError = ''; message = '';
	}
	function stopMode() {
		if (formula) settings = clone(formula.parameters);
		mode = null; settingsError = ''; settingsAttempt = null;
	}
	// A renamed or removed row keeps the formula's own lists in step (used before anything is chosen in Tampilan harga).
	const mapChoices = (change: (key: string) => string | null) => {
		for (const channel of ['public', 'tv'] as const) settings[channel] = settings[channel].map(change).filter((key): key is string => key !== null);
	};
	function renameWeight(index: number, raw: string) {
		const before = settings.weights[index], after = raw.trim().replace(',', '.');
		settings.weights[index] = after;
		mapChoices((key) => (key === sellKey(before) ? sellKey(after) : key));
		if (sellValues[after] === undefined) sellValues[after] = sellValues[before] ?? '';
	}
	function addWeight() { if (settings.weights.length < 12) settings.weights.push(''); }
	function removeWeight(index: number) {
		const weight = settings.weights[index];
		settings.weights.splice(index, 1);
		mapChoices((key) => (key === sellKey(weight) ? null : key));
	}
	function addRow() { if (settings.buybackRows.length < 12) settings.buybackRows.push({ id: `j${Date.now().toString(36)}`, label: '' }); }
	function addOther() { if (settings.otherRows.length < 12) settings.otherRows.push({ id: `l${Date.now().toString(36)}`, label: '', unit: 'gram' }); }
	function removeOther(index: number) {
		const id = settings.otherRows[index].id;
		settings.otherRows.splice(index, 1);
		mapChoices((key) => (key === otherKey(id) ? null : key));
	}
	function removeRow(index: number) {
		const id = settings.buybackRows[index].id;
		settings.buybackRows.splice(index, 1);
		mapChoices((key) => (key === buybackKey(id) ? null : key));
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
			if (result.status === 'saved') {
				mode = null;
				settingsMessage = 'Susunan tersimpan. Harga di bawah memakai susunan ini; terbitkan untuk menampilkan harganya. Berat atau jenis baru dipilih untuk website dan TV di Tampilan harga.';
			} else settingsError = 'Pengaturan sudah diubah di sesi lain. Tabel kini menampilkan versi terbaru; ulangi perubahan Anda bila masih perlu.';
		} catch { settingsError = 'Pengaturan belum dapat dipastikan tersimpan. Coba lagi; menyimpan lagi tidak membuat salinan ganda.'; }
		finally { settingsBusy = false; }
	}

	// ---- Hasil ----
	// A field that is not a price yet (empty, a typo) hides only the prices that depend on it; every other price stays.
	const preview = $derived.by(() => {
		const hidden = new Set<string>();
		if (!rules || !draftInputs) return { table: null, problem: '', hidden };
		const usable = (value: string) => !priceProblem(value);
		const inputs: FormulaInputs = {
			jewelryBuyback: usable(draftInputs.jewelryBuyback) && !baseProblems.jewelryBuyback ? draftInputs.jewelryBuyback : (karats.forEach((k) => hidden.add(karatKey(k.karat))), '1'),
			jewelryPure: usable(draftInputs.jewelryPure) && !baseProblems.jewelryPure ? draftInputs.jewelryPure : (hidden.add(pureKey), '1'),
			sellPerGram: draftInputs.sellPerGram.map((value, i) => (usable(value) ? value : (hidden.add(sellKey(rules.weights[i])), '1'))),
			buybackPerGram: draftInputs.buybackPerGram.map((value, i) => (usable(value) ? value : (hidden.add(buybackKey(rules.buybackRows[i].id)), '1'))),
			otherPrices: (draftInputs.otherPrices ?? []).map((value, i) => (!otherProblem(value) ? value : (hidden.add(otherKey(rules.otherRows[i].id)), '')))
		};
		try { return { table: computePriceTable(inputs, rules), problem: '', hidden }; }
		catch (problem) { return { table: null, problem: problem instanceof Error ? problem.message : 'Harga tidak dapat dihitung.', hidden }; }
	});
	// A price's change from the last publication; null when there is nothing to compare with.
	const lastAmount = (key: string) => (current?.price_table ? tableAmount(current.price_table, key) : null);
	function movement(key: string, amount: string) {
		const before = lastAmount(key);
		if (!before) return null;
		const { delta, text } = difference(amount, before);
		return delta === 0n ? null : { up: delta > 0n, text };
	}
	const amountOf = (key: string) => (preview.table && !preview.hidden.has(key) ? tableAmount(preview.table, key) : null);
	const tableKeys = (table: PriceTable) => [...table.jewelry.map((row) => row.key), ...table.sell.map((row) => sellKey(row.weight)), ...table.buyback.map((row) => buybackKey(row.id)), ...(table.other ?? []).map((row) => otherKey(row.id))];
	const cellCount = $derived(preview.table ? tableKeys(preview.table).length : 0);
	// A price without an earlier value (a new weight or row, or the first daily-sheet publication) counts as changed.
	const changedCount = $derived(preview.table && current?.price_table ? tableKeys(preview.table).filter((key) => !lastAmount(key) || movement(key, tableAmount(preview.table!, key)!)).length : null);
	const webKeys = $derived(display?.website.prices ?? formula?.parameters.public ?? []), tvKeys = $derived(display?.tv.prices ?? formula?.parameters.tv ?? []);
	// The website list a publication stores, as the server makes it: the Tampilan harga choice, else the formula's list.
	const websiteList = (table: PriceTable, p: FormulaParameters) => { const list = chosenEntries(table, webKeys); return list.length ? list : publicEntries(table, p); };
	const publicNow = $derived(preview.table && rules ? websiteList(preview.table, rules) : []);
	const tvNow = $derived(preview.table ? chosenEntries(preview.table, tvKeys).length : 0);
	// What the website shows now: a daily-sheet publication with the current choice, an older one with its stored list.
	const currentShown = $derived(current?.price_table?.sell ? chosenEntries(current.price_table, webKeys) : current?.entries ?? []);
	// The prices the TV shows of the current publication, marked "TV" in Harga berlaku.
	const currentTv = $derived(current?.price_table?.sell ? new Set(chosenEntries(current.price_table, tvKeys).map(rowKey)) : null);
	const publisherOfCurrent = $derived(publications.find((publication) => publication.id === current?.id)?.publisher_name ?? null);
	const removedRows = $derived(review && current ? currentShown.filter((old) => !publicNow.some((entry) => rowKey(entry) === rowKey(old))) : []);

	// ---- Tinjau harga: a dialog over the sheet ----
	// It is open exactly while the review is (also when a pending publication is restored after a reload). It closes back
	// to the sheet with Esc, the backdrop or "Ubah isian harian", except while publishing or while a result is uncertain.
	// The browser may still close it on a repeated Esc (cancel is only preventable after user activation); it opens again then.
	let reviewDialog = $state<HTMLDialogElement>();
	let reviewAll = $state(false);
	const reviewSummary = $derived(review && current ? changeSummary(publicNow, currentShown) : null);
	const reviewMoved = $derived(!!reviewSummary && reviewSummary.up + reviewSummary.down + reviewSummary.new > 0);
	$effect(() => {
		if (!reviewDialog) return;
		const open = review && !!preview.table;
		if (open && !reviewDialog.open) reviewDialog.showModal();
		else if (!open && reviewDialog.open) reviewDialog.close();
	});
	function closeReview() { if (!busy && !pending) review = false; }
	// The daily fields as typed against the last publication, so a mistyped field shows before its 36 prices do.
	const reviewInputs = $derived.by(() => {
		if (!review || !draftInputs || !rules) return [];
		const top = rules.buybackRows[0];
		const rows: { label: string; before: string | null; after: string | null; text?: string }[] = [
			{ label: 'Buyback perhiasan hari ini', before: last?.jewelryBuyback ?? null, after: draftInputs.jewelryBuyback },
			{ label: `Buyback perhiasan ${rules.pureLabel || 'K24 99,99%'}`, before: last?.jewelryPure ?? null, after: draftInputs.jewelryPure }
		];
		if (top) rows.push({ label: `Buyback LM ${top.label} per gram`, before: hasLastLists ? lastBuyback.get(top.id) ?? null : null, after: draftInputs.buybackPerGram[0] || null });
		rows.push({ label: 'Harga jual LM per gram', before: null, after: null, text: shiftReadback('sell') });
		if (rules.buybackRows.length > 1) rows.push({ label: 'Selisih antar jenis buyback', before: null, after: null, text: gapReadback() });
		return rows;
	});

	// ---- Riwayat: one row per publication; "Lihat" opens it in a side drawer compared with the one before ----
	let historyDrawer = $state<HTMLDialogElement>();
	let viewing = $state<Publication | null>(null), viewingAll = $state(false);
	let viewingHeading = $state<HTMLHeadingElement>();
	async function viewPublication(publication: Publication) {
		viewing = publication; viewingAll = !publication.previous_entries;
		if (!historyDrawer?.open) historyDrawer?.showModal();
		await tick(); viewingHeading?.focus();
	}
	const historyEntry = (publication: Publication, name: string) => publication.entries.find((entry) => entry.name.trim().toLowerCase() === name.toLowerCase()) ?? null;
	const topBuyback = (publication: Publication) => publication.entries.find((entry) => /^buyback lm /i.test(entry.name.trim())) ?? null;
	const removedFrom = (publication: Publication) => (publication.previous_entries ?? []).filter((old) => !publication.entries.some((entry) => rowKey(entry) === rowKey(old)));

	// After publishing, Harga berlaku is brought into view and marked for a moment.
	let currentPanel = $state<HTMLDivElement>();
	let justPublished = $state(false), freshTimer: ReturnType<typeof setTimeout> | undefined;

	const rp = (value: string) => `Rp ${formatAmount(value)}`;
	const grams = (weight: string) => weight.replace('.', ',');

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const body = await response.json();
		if (!response.ok || body.errors) throw new Error('Unavailable');
		return body.data;
	}
	const tableFields = 'price_table { jewelry { key label purity percent amount } sell { weight perGram amount } buyback { id label perGram } other { id label unit amount } }';
	const inputFields = 'inputs { jewelryBuyback jewelryPure sellPerGram buybackPerGram otherPrices lmBuyback lmSell }';
	const parameterFields = 'parameters { jewelryPercent jewelryRoundTo pureLabel weights buybackRows { id label } otherRows { id label unit } public tv }';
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
		catch { formulaError = 'Pengaturan tabel tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
	}
	async function loadDisplay() {
		try { display = (await graphql('query { adminPriceDisplay { settings { website { prices } tv { prices } } } }')).adminPriceDisplay.settings; }
		catch { display = null; }
	}
	async function loadHistory(next: (string | null)[]) {
		const request = ++historyRequest;
		historyLoading = true; historyError = '';
		try {
			const result = await graphql(`query($after: ID) { adminReferencePriceHistory(after: $after) { publications { id published_at publisher_name entries { name unit amount } previous_entries { name unit amount } ${inputFields} } nextCursor } }`, { after: next[next.length - 1] });
			if (request !== historyRequest) return;
			publications = result.adminReferencePriceHistory.publications; historyNext = result.adminReferencePriceHistory.nextCursor; historyCursors = next;
		} catch { if (request === historyRequest) { publications = []; historyNext = null; historyError = 'Riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (request === historyRequest) historyLoading = false; }
	}

	const pendingKey = 'safar-formula-prices-pending';
	function prepare() {
		error = ''; message = ''; settingsMessage = '';
		if (mode) { error = 'Simpan atau batalkan perubahan susunan dulu.'; return; }
		if (!preview.table) { error = preview.problem || 'Lengkapi isian harian dengan rupiah bulat lebih dari 0.'; return; }
		if (preview.hidden.size) { error = `${preview.hidden.size} harga belum dapat dihitung (tampil "—"). Isi per gram atau harga barunya dengan rupiah bulat lebih dari 0; harga lainnya boleh dikosongkan.`; return; }
		reviewAll = false; review = true;
	}
	async function publish() {
		if (busy || storageError || loading || !formula || (!pending && !currentReady)) return;
		error = ''; message = '';
		try {
			if (!pending) {
				if (!review || !preview.table || !draftInputs || !rules) return;
				const next: Pending = { id: crypto.randomUUID(), expectedId: current?.id ?? null, formulaId: formula.id, inputs: $state.snapshot(draftInputs), weights: [...rules.weights], rowIds: rules.buybackRows.map((row) => row.id), otherIds: (rules.otherRows ?? []).map((row) => row.id) };
				sessionStorage.setItem(pendingKey, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Harga belum dikirim.'; return; }
		busy = true;
		try {
			const result = (await graphql('mutation($id: ID!, $expectedId: ID, $formulaId: ID, $inputs: ReferencePriceInputsInput!) { publishFormulaPrices(id: $id, expectedId: $expectedId, formulaId: $formulaId, inputs: $inputs) { status } }', { id: pending.id, expectedId: pending.expectedId, formulaId: pending.formulaId, inputs: pending.inputs })).publishFormulaPrices;
			if (!['published', 'conflict', 'formula_changed'].includes(result.status)) throw new Error('Invalid response');
			sessionStorage.removeItem(pendingKey); pending = null; review = false;
			void loadHistory([null]);
			if (result.status === 'formula_changed') await loadFormula();
			await loadCurrent();
			if (result.status === 'published') {
				resetBases();
				justPublished = true; clearTimeout(freshTimer); freshTimer = setTimeout(() => justPublished = false, 8000);
				await tick(); currentPanel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
			}
			message = result.status === 'published' ? 'Harga acuan dipublikasikan.'
				: result.status === 'conflict' ? 'Harga acuan sudah berubah di sesi lain. Periksa harga terbaru dan tinjau kembali sebelum menerbitkan.'
				: 'Susunan tabel diubah di sesi lain. Periksa tabel lalu tinjau kembali.';
		} catch { error = 'Hasil belum dapat dipastikan. Coba lagi pada tab ini atau hubungi administrator.'; }
		finally { busy = false; }
	}

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(pendingKey);
			if (saved) {
				const value = JSON.parse(saved);
				const strings = (list: unknown) => Array.isArray(list) && list.every((item) => typeof item === 'string');
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || !value.inputs || jewelryInputKeys.some((key) => typeof value.inputs[key] !== 'string')
					|| !strings(value.inputs.sellPerGram) || !strings(value.inputs.buybackPerGram) || !strings(value.weights) || !strings(value.rowIds)
					|| value.weights.length !== value.inputs.sellPerGram.length || value.rowIds.length !== value.inputs.buybackPerGram.length) throw new Error('Invalid pending request');
				pending = value; review = true;
				for (const key of jewelryInputKeys) bases[key].value = value.inputs[key];
				sellValues = Object.fromEntries(value.weights.map((weight: string, i: number) => [weight, value.inputs.sellPerGram[i]]));
				fillBuyback(value.rowIds, value.inputs.buybackPerGram);
				if (strings(value.otherIds) && strings(value.inputs.otherPrices) && value.otherIds.length === value.inputs.otherPrices.length) otherValues = Object.fromEntries(value.otherIds.map((id: string, i: number) => [id, value.inputs.otherPrices[i]]));
			}
		} catch { storageError = true; error = 'Permintaan sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
		// The starting values need both the last publication and the rows of the formula.
		void Promise.all([loadCurrent(), loadFormula()]).then(() => { if (!pending) resetBases(); }, () => {});
		void loadHistory([null]);
		void loadMarket();
		void loadDisplay();
	});
</script>

<svelte:head><title>Harga acuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(pending || changedInputs || (mode && settingsDirty))}>

	<section class="admin-workspace">
		<h1>Harga acuan</h1>
		<p>Susunannya sama dengan lembar harga harian Safar. Setiap hari cukup isi kenaikan atau penurunannya, periksa hasilnya, lalu terbitkan. Harga ini ditampilkan sebagai acuan dan belum dipakai untuk menghitung transaksi.</p>
		<div class="page-panel market-panel" aria-busy={marketLoading}>
			<div class="panel-heading"><div><h2>Data pasar</h2>
			<p>Acuan untuk menentukan kenaikan atau penurunan hari ini. Nilai terakhir yang berhasil diambil dapat tampil di website dan TV sebagai harga pasar, terpisah dari harga yang Anda terbitkan; atur di <a href="/admin/tampilan-harga">Tampilan harga</a>.</p></div><button class="secondary" disabled={marketLoading} onclick={loadMarket}>Muat ulang data pasar</button></div>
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

		<div class="page-panel today-panel" class:editing={!!mode} aria-busy={loading || !formula}>
			<div class="panel-heading"><div><h2>Harga hari ini</h2>
			<p>{#if editing}Berat, jenis buyback dan aturan perhiasan kini bisa diubah; harga langsung dihitung ulang. Susunan baru berlaku untuk harga mulai terbitan berikutnya.{:else}Isi kotak bertanda Isian harian. Perhiasan dan buyback {shownRules?.buybackRows[0]?.label ?? 'logam mulia teratas'} diisi Naik atau Turun dan selisihnya; harga jual logam mulia digeser bersama dengan Geser semua, dan tiap berat tetap bisa diketik sendiri; buyback jenis lain mengikuti selisih antar jenis.{#if hasLastLists && current}{' '}Kolom Sebelum berisi terbitan {wib(current.published_at)}.{/if}{/if}</p></div>
			{#if formula && !loading && !mode}<div class="actions heading-actions"><a class="text-link" href="/admin/tampilan-harga">Atur yang tampil di website dan TV <span aria-hidden="true">→</span></a><button class="secondary" disabled={review || !!pending} onclick={() => startMode('layout')}>Ubah susunan</button></div>{/if}</div>
			{#if !mode && !loading && formula && !hasLastLists}<p class="example-note" role="note"><strong>Angka contoh lembar, bukan harga hari ini.</strong> {current ? `Terbitan terakhir (${wib(current.published_at)}) diisi manual tanpa lembar harga harian, jadi` : 'Belum ada terbitan, jadi'} isian di bawah terisi angka contoh dari lembar harga. Ganti setiap isian dengan harga hari ini sebelum meninjau.</p>{/if}
			{#if error && !review}<p class="error" role="alert">{error}</p>{/if}
			{#if message}<p class="notice" class:warn={message !== 'Harga acuan dipublikasikan.'} role="status">{message}</p>{/if}
			{#if settingsMessage}<p class="notice" role="status">{settingsMessage}</p>{/if}
			{#if formulaError}<p class="error" role="alert">{formulaError} <button class="secondary inline" onclick={loadFormula}>Muat ulang pengaturan</button></p>{/if}
			{#if loading || !formula || !shownRules}<p>{formulaError ? '' : 'Memuat harga dan pengaturan…'}</p>{:else}
				{@const p = shownRules}
				<form class="sheet" onsubmit={(event) => { event.preventDefault(); prepare(); }}>
					<section class="sheet-col" aria-labelledby="sheet-beli">
						<h3 id="sheet-beli" class="sheet-title">Harga beli Safar Gold</h3>
						<div class="inputs-pair">
							{@render inputCell('jewelryBuyback', 'Harga buyback hari ini')}
							{@render inputCell('jewelryPure', `Buyback ${p.pureLabel || 'K24 99,99%'}`)}
						</div>
						<p class="rule-line">
							{#if editing}
								Harga per gram = karat ÷ 24 × harga buyback hari ini ×
								<span class="suffix inline-field"><input aria-label="Persentase buyback perhiasan" inputmode="decimal" maxlength="6" value={settings.jewelryPercent} oninput={(e) => settings.jewelryPercent = e.currentTarget.value.trim()} /><span aria-hidden="true">%</span></span>,
								dibulatkan ke atas ke kelipatan {@render ruleMoney(settings.jewelryRoundTo, 'Pembulatan perhiasan', (v) => settings.jewelryRoundTo = v)}.
							{:else}
								Harga per gram = karat ÷ 24 × harga buyback hari ini × {p.jewelryPercent.replace('.', ',')}%, dibulatkan ke atas ke kelipatan {rp(p.jewelryRoundTo)}.
							{/if}
						</p>
						<div class="table-wrap">
							<table class="sheet-table">
								<thead><tr><th scope="col">Kadar karat perhiasan</th><th scope="col">Persentase (%)</th><th scope="col" class="num">Harga /gram</th></tr></thead>
								<tbody>
									<tr>
										<th scope="row">{#if editing}<input class="edit-text" aria-label="Nama kadar 99,99%" maxlength="40" value={settings.pureLabel} oninput={(e) => settings.pureLabel = e.currentTarget.value} />{:else}{p.pureLabel}{/if}</th>
										<td class="purity">99,99% <span class="tag-input">Isian harian</span></td>
										{@render priceCell(pureKey)}
									</tr>
									{#each karats as row (row.karat)}
										<tr><th scope="row">K{row.karat}</th><td class="purity">{row.purity}</td>{@render priceCell(karatKey(row.karat))}</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</section>

					<section class="sheet-col" aria-labelledby="sheet-jual">
						<h3 id="sheet-jual" class="sheet-title">Harga jual logam mulia</h3>
						{@render shiftCell('sell', 'Geser semua harga jual per gram')}
						<div class="table-wrap">
							<table class="sheet-table list-table" aria-labelledby="sheet-jual">
								<thead><tr><th scope="col">Berat</th><th scope="col" class="num">Sebelum</th><th scope="col" class="num">Sesudah</th><th scope="col" class="num">Per gram</th>{#if editing}<th scope="col"><span class="sr-only">Hapus</span></th>{/if}</tr></thead>
								<tbody>
									{#each p.weights as weight, j (j)}
										{@const before = lastAmount(sellKey(weight))}
										<tr>
											<th scope="row">{#if editing}<span class="suffix inline-field weight-field"><input aria-label={`Berat baris ${j + 1}`} inputmode="decimal" maxlength="7" value={grams(weight)} onchange={(e) => renameWeight(j, e.currentTarget.value)} /><span aria-hidden="true">gr</span></span>{:else}{weightLabel(weight)}{/if}</th>
											<td class="num before">{before ? shown(before) : '—'}</td>
											{@render priceCell(sellKey(weight))}
											<td class="num">{@render perGramInput('sell', weight, `Harga jual per gram ${grams(weight) || 'berat baru'} gram`)}{@render ownRow('sell', weight, `${grams(weight)} gram`)}</td>
											{#if editing}<td class="remove-cell"><button type="button" class="secondary small" aria-label={`Hapus berat ${grams(weight)} gram`} disabled={p.weights.length <= 1} onclick={() => removeWeight(j)}>Hapus</button></td>{/if}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						{#if editing}<div class="actions"><button type="button" class="secondary small" disabled={settings.weights.length >= 12} onclick={addWeight}>Tambah berat</button></div>{/if}

						<h3 id="sheet-buyback" class="sheet-title">Buyback logam mulia</h3>
						<div class="inputs-pair">
							{@render inputCell('buybackTop', `Buyback ${p.buybackRows[0]?.label ?? ''} per gram`)}
							<fieldset class="input-cell" disabled={review}>
								<legend>Selisih antar jenis<span class="tag-input">Isian harian</span></legend>
								<p class="cell-last">Setiap jenis = jenis di atasnya − selisih. Mengisi di sini mengubah selisih semua jenis; selisih satu jenis tetap bisa diubah di tabel.</p>
								<label class="field">Selisih per gram<span class="money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="16" placeholder="Berbeda per jenis" value={gapAll} aria-invalid={!!gapAll && !!gapProblem(gapAll)} oninput={(e) => setAllGaps(e.currentTarget.value)} onblur={() => gapAll = group(gapAll)} /></span></label>
								<small class="base-read" class:bad={!!gapAll && !!gapProblem(gapAll)}>{gapAll && gapProblem(gapAll) ? gapProblem(gapAll) : gapReadback()}</small>
							</fieldset>
						</div>
						<div class="table-wrap">
							<table class="sheet-table list-table" aria-labelledby="sheet-buyback">
								<thead><tr><th scope="col">Jenis</th><th scope="col" class="num">Sebelum</th><th scope="col" class="num">Selisih dari atas</th><th scope="col" class="num">Sesudah, per gram</th>{#if editing}<th scope="col"><span class="sr-only">Hapus</span></th>{/if}</tr></thead>
								<tbody>
									{#each p.buybackRows as row, i (row.id)}
										{@const key = buybackKey(row.id)}
										{@const before = lastAmount(key)}
										<tr>
											<th scope="row">{#if editing}<input class="edit-text" aria-label={`Nama jenis buyback ${i + 1}`} maxlength="60" value={row.label} oninput={(e) => row.label = e.currentTarget.value} />{:else}{row.label}{/if}</th>
											<td class="num before">{before ? shown(before) : '—'}</td>
											<td class="num">
												{#if i === 0}<span class="gap-note">Isian {row.label || 'baris pertama'} di atas</span>
												{:else}<span class="money row-money gap-money"><span aria-hidden="true">−Rp</span><input inputmode="numeric" maxlength="17" aria-label={`Selisih ${row.label || 'jenis baru'} dari jenis di atasnya`} disabled={review} value={gaps[row.id] ?? ''} aria-invalid={!!gapProblem(gaps[row.id] ?? '')} oninput={(e) => { gaps[row.id] = e.currentTarget.value; gapAll = ''; }} onblur={() => gaps[row.id] = group(gaps[row.id] ?? '')} /></span>{/if}
											</td>
											{@render priceCell(key)}
											{#if editing}<td class="remove-cell"><button type="button" class="secondary small" aria-label={`Hapus jenis ${row.label || i + 1}`} disabled={p.buybackRows.length <= 1} onclick={() => removeRow(i)}>Hapus</button></td>{/if}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						{#if editing}<div class="actions"><button type="button" class="secondary small" disabled={settings.buybackRows.length >= 12} onclick={addRow}>Tambah jenis</button></div>{/if}

						<h3 id="sheet-other" class="sheet-title">Buyback &amp; jasa lainnya</h3>
						<p class="rule-line">Diketik setiap hari, misalnya buyback palladium, perak dan jasa lab XRF. Kosongkan bila hari ini tidak ada harganya; baris itu tidak tampil.</p>
						{#if p.otherRows.length}
							<div class="table-wrap">
								<table class="sheet-table list-table other-table" aria-labelledby="sheet-other">
									<thead><tr><th scope="col">Nama</th><th scope="col" class="num">Sebelum</th><th scope="col" class="num">Hari ini</th>{#if editing}<th scope="col"><span class="sr-only">Hapus</span></th>{/if}</tr></thead>
									<tbody>
										{#each p.otherRows as row, i (row.id)}
											{@const before = lastAmount(otherKey(row.id))}
											{@const value = otherValues[row.id] ?? ''}
											{@const amount = amountOf(otherKey(row.id))}
											<tr>
												<th scope="row">{#if editing}<input class="edit-text" aria-label={`Nama harga lainnya ${i + 1}`} maxlength="60" value={row.label} oninput={(e) => row.label = e.currentTarget.value} /><span class="unit-line">per <input class="edit-text unit-field" aria-label={`Satuan ${row.label || `harga lainnya ${i + 1}`}`} maxlength="20" value={row.unit} oninput={(e) => row.unit = e.currentTarget.value} /></span>{:else}{row.label}<span class="purity">per {row.unit}</span>{/if}</th>
												<td class="num before">{before ? shown(before) : '—'}</td>
												<td class="num"><span class="money row-money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="18" aria-label={`Harga hari ini ${row.label || `harga lainnya ${i + 1}`}, boleh kosong`} disabled={review} value={value} aria-invalid={!!otherProblem(digits(value))} oninput={(e) => otherValues[row.id] = e.currentTarget.value} onblur={() => otherValues[row.id] = group(otherValues[row.id] ?? '')} /></span>{#if amount}{@render delta(movement(otherKey(row.id), amount))}{/if}</td>
												{#if editing}<td class="remove-cell"><button type="button" class="secondary small" aria-label={`Hapus ${row.label || `harga lainnya ${i + 1}`}`} onclick={() => removeOther(i)}>Hapus</button></td>{/if}
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						{:else}<p class="empty">Belum ada harga lainnya.</p>{/if}
						{#if editing}<div class="actions"><button type="button" class="secondary small" disabled={settings.otherRows.length >= 12} onclick={addOther}>Tambah harga lain</button></div>{/if}
					</section>

{#if mode}
						<div class="edit-bar" role="region" aria-label="Ubah susunan">
							<div class="edit-text-block">
								<strong>Mengubah susunan tabel</strong>
								<span>Berlaku untuk harga mulai terbitan berikutnya. Berat atau jenis baru, atau berat yang diganti, belum tampil di website dan TV; pilih di Tampilan harga setelah menyimpan.</span>
								{#if settingsError}<span class="bar-error" role="alert">{settingsError}</span>{:else if settingsProblem}<span class="bar-error">{settingsProblem}</span>{/if}
							</div>
							<div class="actions">
								<button type="button" disabled={settingsBusy || !settingsDirty || !!settingsProblem} onclick={saveSettings}>{settingsBusy ? 'Menyimpan…' : 'Simpan susunan'}</button>
								<button type="button" class="secondary" disabled={settingsBusy} onclick={stopMode}>{settingsDirty ? 'Batalkan perubahan' : 'Selesai'}</button>
							</div>
						</div>
					{:else}
						<div class="sheet-actions">
							{#if preview.problem}<p class="error" role="alert">{preview.problem}</p>{/if}
							{#if !review}
								<div class="actions">
									<button disabled={loading || storageError || !currentReady || !preview.table}>Tinjau harga</button>
									{#if changedInputs}<button type="button" class="secondary" onclick={resetBases}>Kembalikan ke terbitan terakhir</button>{/if}
								</div>
							{/if}
						</div>
					{/if}
				</form>

			{/if}
		</div>

		<div class="page-panel current-panel" class:fresh={justPublished} bind:this={currentPanel} aria-busy={loading}>
			<div class="panel-heading"><div><h2>Harga berlaku {#if justPublished}<span class="live" role="status">Baru dipublikasikan</span>{/if}</h2>
			{#if current && currentReady}<p>Terbit {wib(current.published_at)}{#if publisherOfCurrent}{` oleh ${publisherOfCurrent}`}{/if}. {currentShown.length} harga tampil di website dan panel CS{#if currentTv}; {currentShown.filter((entry) => currentTv.has(rowKey(entry))).length} di antaranya juga di TV, bertanda <span class="tv-key" aria-hidden="true">TV</span>{:else}{" "}dan TV{/if}.</p>{/if}</div></div>
			{#if loading}<p>Memuat harga…</p>{:else if !currentReady}<p>Harga saat ini belum dapat dipastikan.</p><button class="secondary" onclick={() => { error = ''; void loadCurrent().catch(() => {}); }}>Muat ulang harga</button>{:else if !current}<p class="empty">Belum ada harga acuan.</p>{:else}
				<PriceGroups entries={currentShown} tv={currentTv} label="harga berlaku" />
			{/if}
		</div>

		<div class="page-panel history-panel"><div class="panel-heading"><div><h2>Riwayat publikasi</h2>
		<p>Satu baris per terbitan; Perubahan dibanding terbitan sebelumnya. Lihat membuka daftar lengkapnya. Nama penerbit mengikuti nama akun saat ini.</p></div><button class="secondary" disabled={historyLoading} onclick={() => loadHistory([null])}>Muat ulang riwayat</button></div>
		{#if historyError}<p class="error" role="alert">{historyError}</p>{:else if historyLoading}<p>Memuat riwayat…</p>{:else if publications.length === 0}<p class="empty">Belum ada publikasi harga.</p>{:else}
			<div class="table-wrap"><table class="history-table">
				<thead><tr><th scope="col">Waktu</th><th scope="col">Penerbit</th><th scope="col" class="num">Buyback perhiasan</th><th scope="col" class="num">99,99%</th><th scope="col" class="num">Jual LM 1 gr</th><th scope="col" class="num">Buyback LM teratas</th><th scope="col">Perubahan</th><th scope="col"><span class="sr-only">Lihat</span></th></tr></thead>
				<tbody>{#each publications as publication (publication.id)}
					{@const sell1 = historyEntry(publication, 'Jual LM 1 gr')}
					{@const top = topBuyback(publication)}
					<tr class:live-row={publication.id === current?.id}>
						<td data-label="Waktu"><strong class="day">{wibDay(publication.published_at)}</strong><small>{wibTime(publication.published_at)}</small>{#if publication.id === current?.id}{" "}<span class="live">Berlaku</span>{/if}</td>
						<td data-label="Penerbit">{publication.publisher_name}</td>
						<td data-label="Buyback perhiasan" class="num">{publication.inputs?.jewelryBuyback ? shown(publication.inputs.jewelryBuyback) : '—'}</td>
						<td data-label="99,99%" class="num">{publication.inputs?.jewelryPure ? shown(publication.inputs.jewelryPure) : '—'}</td>
						<td data-label="Jual LM 1 gr" class="num">{sell1 ? shown(sell1.amount) : '—'}</td>
						<td data-label="Buyback LM teratas" class="num">{#if top}{shown(top.amount)}<small>{top.name.trim().replace(/^buyback lm /i, '')}</small>{:else}—{/if}</td>
						<td data-label="Perubahan">{publication.previous_entries ? summaryText(changeSummary(publication.entries, publication.previous_entries)) : 'Terbitan pertama'}</td>
						<td class="view-cell"><button class="secondary small" aria-label={`Lihat terbitan ${wib(publication.published_at)}`} onclick={() => viewPublication(publication)}>Lihat</button></td>
					</tr>
				{/each}</tbody>
			</table></div>
		{/if}
		{#if historyCursors.length > 1 || historyNext}<nav class="actions pager" aria-label="Halaman riwayat harga"><button class="secondary" disabled={historyLoading || historyCursors.length === 1} onclick={() => loadHistory(historyCursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {historyCursors.length}</span><button class="secondary" disabled={historyLoading || !historyNext} onclick={() => historyNext && loadHistory([...historyCursors, historyNext])}>Berikutnya</button></nav>{/if}
		</div>

		<!-- Tinjau harga: over the sheet, closing back to it; not while publishing or while a result is uncertain. -->
		<dialog class="review-dialog" bind:this={reviewDialog} aria-labelledby="review-title" oncancel={(event) => { event.preventDefault(); closeReview(); }} onclose={() => { if (review && preview.table) reviewDialog?.showModal(); }} onclick={(event) => { if (event.target === reviewDialog) closeReview(); }}>
			{#if review && preview.table}
				<header class="review-head">
					<div><h2 id="review-title">Tinjau sebelum menerbitkan</h2>
					<p>{#if reviewSummary}{summaryText(reviewSummary)} di website, dari {publicNow.length} harga.{:else}{publicNow.length} harga tampil di website.{/if} {changedCount === null ? `${cellCount} harga dihitung dari isian harian.` : `${changedCount} dari ${cellCount} harga di tabel berubah.`} TV menampilkan {tvNow} harga (diatur di Tampilan harga).</p></div>
					<button type="button" class="secondary close" aria-label="Tutup dan ubah isian harian" disabled={busy || !!pending} onclick={closeReview}>✕</button>
				</header>
				<div class="review-body">
					{#if !hasLastLists}<p class="example-note" role="note"><strong>Terbitan pertama dengan lembar harga harian.</strong> Pastikan setiap isian sudah harga hari ini, bukan angka contoh lembar.</p>{/if}
					<section aria-labelledby="review-inputs-title">
						<h3 id="review-inputs-title">Isian harian</h3>
						<dl class="review-inputs">{#each reviewInputs as row (row.label)}{@const move = row.before && row.after ? difference(row.after, row.before) : null}
							<div><dt>{row.label}</dt><dd>{#if row.text}{row.text}{:else}{#if row.before}<span class="was">{shown(row.before)}</span> <span aria-hidden="true">→</span><span class="sr-only"> menjadi </span>{/if}<strong>{row.after ? shown(row.after) : '—'}</strong>{#if move && move.delta !== 0n}<span class="change" class:up={move.delta > 0n} class:down={move.delta < 0n}>{move.delta > 0n ? 'Naik' : 'Turun'} Rp {move.text}</span>{:else if move}<span class="change">Tetap</span>{/if}{/if}</dd></div>
						{/each}</dl>
					</section>
					<section aria-labelledby="review-prices-title">
						<div class="review-prices-head"><h3 id="review-prices-title">Harga di website dan panel CS</h3>
						{#if current && reviewMoved}<div class="filters" role="group" aria-label="Harga yang ditampilkan"><button type="button" class="secondary chip" aria-pressed={!reviewAll} onclick={() => reviewAll = false}>Hanya yang berubah</button><button type="button" class="secondary chip" aria-pressed={reviewAll} onclick={() => reviewAll = true}>Semua {publicNow.length} harga</button></div>{/if}</div>
						<PriceGroups entries={publicNow} before={current ? currentShown : null} onlyChanged={!!current && reviewMoved && !reviewAll} label="harga yang akan diterbitkan" />
					</section>
					{#if removedRows.length}<section aria-labelledby="review-removed-title"><h3 id="review-removed-title">Tidak tampil lagi di website</h3><PriceGroups entries={removedRows} label="harga yang tidak tampil lagi" /></section>{/if}
				</div>
				<footer class="review-foot">
					{#if error}<p class="error" role="alert">{error}</p>{/if}
					{#if pending}<p class="pending-note">Hasil penerbitan sebelumnya belum dipastikan. Gunakan Coba lagi; menerbitkan lagi tidak membuat salinan ganda.</p>{/if}
					<div class="actions"><button type="button" class="secondary" disabled={busy || !!pending} onclick={closeReview}>Ubah isian harian</button><button type="button" disabled={busy || loading || storageError || (!pending && !currentReady)} onclick={publish}>{pending ? 'Coba lagi' : busy ? 'Menerbitkan…' : 'Publikasikan harga'}</button></div>
				</footer>
			{/if}
		</dialog>

		<!-- One publication of the history, compared with the one before it. -->
		<dialog class="drawer" bind:this={historyDrawer} aria-labelledby="publication-title" onclose={() => viewing = null} onclick={(event) => { if (event.target === historyDrawer) historyDrawer?.close(); }}>
			{#if viewing}{@const removed = removedFrom(viewing)}
				<div class="drawer-body">
					<div class="drawer-head"><div><span class="eyebrow">Riwayat publikasi</span><h2 id="publication-title" bind:this={viewingHeading} tabindex="-1">{wib(viewing.published_at)}</h2>
						<p>Oleh {viewing.publisher_name}{#if viewing.id === current?.id}{" "}<span class="live">Berlaku</span>{/if}</p></div>
						<button type="button" class="secondary close" aria-label="Tutup riwayat" onclick={() => historyDrawer?.close()}>✕</button></div>
					{#if viewing.inputs?.sellPerGram}<p class="history-inputs">Isian harian: buyback perhiasan {shown(viewing.inputs.jewelryBuyback)}, 99,99% {shown(viewing.inputs.jewelryPure)}, harga per gram {viewing.inputs.sellPerGram.length} berat jual dan {viewing.inputs.buybackPerGram?.length ?? 0} jenis buyback logam mulia{#if viewing.inputs.otherPrices?.some(Boolean)}, {viewing.inputs.otherPrices.filter(Boolean).length} harga lainnya{/if}.</p>
					{:else if viewing.inputs}<p class="history-inputs">Susunan sebelumnya. Harga dasar: jual LM {viewing.inputs.lmSell ? shown(viewing.inputs.lmSell) : '—'}, buyback LM {viewing.inputs.lmBuyback ? shown(viewing.inputs.lmBuyback) : '—'}, perhiasan {shown(viewing.inputs.jewelryBuyback)}, 99,99% {shown(viewing.inputs.jewelryPure)}.</p>{:else}<p class="history-inputs">Diisi manual, tanpa rumus.</p>{/if}
					<div class="review-prices-head"><p class="summary"><strong>{viewing.previous_entries ? summaryText(changeSummary(viewing.entries, viewing.previous_entries)) : 'Terbitan pertama; tidak ada pembanding.'}</strong>{#if viewing.previous_entries}{" "}dibanding terbitan sebelumnya.{/if}</p>
					{#if viewing.previous_entries}<div class="filters" role="group" aria-label="Harga yang ditampilkan"><button type="button" class="secondary chip" aria-pressed={!viewingAll} onclick={() => viewingAll = false}>Hanya yang berubah</button><button type="button" class="secondary chip" aria-pressed={viewingAll} onclick={() => viewingAll = true}>Semua {viewing.entries.length} harga</button></div>{/if}</div>
					<PriceGroups entries={viewing.entries} before={viewing.previous_entries} onlyChanged={!!viewing.previous_entries && !viewingAll} label="harga terbitan ini" />
					{#if removed.length}<h3 class="removed-title">Tidak tampil lagi dibanding terbitan sebelumnya</h3><PriceGroups entries={removed} label="harga yang tidak tampil lagi" />{/if}
				</div>
			{/if}
		</dialog>
	</section>
</main>

{#snippet inputCell(key: BaseKey, title: string)}
	{@const base = bases[key]}
	{@const from = baseFrom(key)}
	<fieldset class="input-cell" disabled={review}>
		<legend>{title}<span class="tag-input">Isian harian</span></legend>
		{#if from}<p class="cell-last">{isExample(key) ? 'Angka contoh lembar' : 'Terbitan terakhir'} <strong>{shown(from)}</strong></p>{/if}
		<div class="cell-row" class:single={!from}>
			{#if from}
				<div class="direction" role="radiogroup" aria-label={`Arah perubahan ${title}`}>
					<label class:active={base.direction === 'up'}><input type="radio" name={`dir-${key}`} value="up" checked={base.direction === 'up'} onchange={() => { base.direction = 'up'; fromChange(key); }} />Naik</label>
					<label class:active={base.direction === 'down'}><input type="radio" name={`dir-${key}`} value="down" checked={base.direction === 'down'} onchange={() => { base.direction = 'down'; fromChange(key); }} />Turun</label>
				</div>
				<label class="field">Selisih<span class="money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="16" value={base.change} oninput={(e) => { base.change = e.currentTarget.value; fromChange(key); }} onblur={() => base.change = group(base.change)} /></span></label>
			{/if}
			<label class="field">Harga baru<span class="money"><span aria-hidden="true">Rp</span><input required inputmode="numeric" maxlength="18" value={base.value} oninput={(e) => { base.value = e.currentTarget.value; fromValue(key); }} onblur={() => base.value = group(base.value)} aria-invalid={!!baseProblems[key] && !!base.value} aria-describedby={`base-read-${key}`} /></span></label>
		</div>
		<small class="base-read" class:bad={!!baseProblems[key] && !!base.value} class:up={baseReadback(key).startsWith('Naik')} class:down={baseReadback(key).startsWith('Turun')} id={`base-read-${key}`}>{base.value && baseProblems[key] ? baseProblems[key] : baseReadback(key)}</small>
	</fieldset>
{/snippet}

{#snippet priceCell(key: string)}
	{@const amount = amountOf(key)}
	<td class="num price">
		<span class="amount-line"><span class="amount" class:muted={!amount}>{amount ? shown(amount) : '—'}</span></span>
		{#if amount}{@render delta(movement(key, amount))}{/if}
	</td>
{/snippet}

{#snippet perGramInput(kind: ListKind, key: string, label: string)}
	{@const values = listValues(kind)}
	{@const value = values[key] ?? ''}
	<span class="money row-money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="18" aria-label={label} disabled={review} value={value} aria-invalid={!!priceProblem(digits(value))} oninput={(e) => typeRow(kind, key, e.currentTarget.value)} onchange={() => finishRow(kind, key)} onblur={() => values[key] = group(values[key] ?? '')} /></span>
{/snippet}

{#snippet ownRow(kind: ListKind, key: string, name: string)}
	{#if custom[kind][key]}<span class="own-row">Diatur sendiri <button type="button" class="link-button" disabled={review} aria-label={`Ikuti geser semua: ${name}`} onclick={() => followShift(kind, key)}>Ikuti geser</button></span>{/if}
{/snippet}

{#snippet shiftCell(kind: ListKind, title: string)}
	{@const shift = shifts[kind]}
	<fieldset class="input-cell" disabled={review}>
		<legend>{title}<span class="tag-input">Isian harian</span></legend>
		<p class="cell-last">{hasLastLists ? 'Dari harga per gram terbitan terakhir.' : 'Dari angka contoh lembar di tabel, bukan harga hari ini; belum ada terbitan dengan susunan ini.'} Per gram tiap baris tetap bisa diketik sendiri untuk harga khusus; baris itu tidak ikut bergeser.</p>
		<div class="cell-row shift-row">
			<div class="direction" role="radiogroup" aria-label={`Arah perubahan: ${title}`}>
				<label class:active={shift.direction === 'up'}><input type="radio" name={`shift-${kind}`} value="up" checked={shift.direction === 'up'} onchange={() => { shift.direction = 'up'; applyShift(kind); }} />Naik</label>
				<label class:active={shift.direction === 'down'}><input type="radio" name={`shift-${kind}`} value="down" checked={shift.direction === 'down'} onchange={() => { shift.direction = 'down'; applyShift(kind); }} />Turun</label>
			</div>
			<label class="field">Selisih per gram<span class="money"><span aria-hidden="true">Rp</span><input inputmode="numeric" maxlength="16" value={shift.change} aria-invalid={!!shiftProblem(kind)} oninput={(e) => { shift.change = e.currentTarget.value; applyShift(kind); }} onblur={() => shift.change = group(shift.change)} /></span></label>
		</div>
		<small class="base-read" class:bad={!!shiftProblem(kind)}>{shiftProblem(kind) || shiftReadback(kind)}</small>
	</fieldset>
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
	p { color: #526070; line-height: 1.5; overflow-wrap: anywhere; }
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

	/* Harga hari ini: laid out as the daily price sheet (left: Harga beli Safar Gold; right: logam mulia sell and buyback) */
	.today-panel { margin-top: 24px; }
	.today-panel.editing { border-color: #c89116; box-shadow: 0 0 0 1px #c89116 inset; }
	.sheet { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 20px 28px; align-items: start; }
	@container admin-content (max-width: 1240px) { .sheet { grid-template-columns: minmax(0, 1fr); } }
	.sheet-col { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; }
	.sheet-title { margin: 6px 0 0; padding-bottom: 8px; border-bottom: 2px solid #c89116; color: #182332; font: 700 1.15rem/1.3 'Safar Playfair', Georgia, serif; }
	.sheet-col .sheet-title ~ .sheet-title { margin-top: 18px; }
	/* A row priced by itself: it keeps its price when the shift changes. */
	.own-row { display: flex; justify-content: flex-end; align-items: center; gap: 6px; margin-top: 4px; color: #6b4e0c; font-size: .72rem; font-weight: 650; }
	.link-button { min-height: 0 !important; padding: 0 !important; border: 0 !important; background: none !important; color: #182332 !important; font-size: .72rem !important; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; }
	.link-button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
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
	.list-table { min-width: 30rem; }
	.before { color: #526070; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.row-money { display: inline-block; width: 10.5rem; }
	.gap-money { width: 9.5rem; }
	.gap-money > span { font-size: .8rem; }
	.gap-note { color: #6b6458; font-size: .75rem; }
	.row-money input { min-height: 40px; padding: 6px 10px 6px 36px; text-align: right; }
	.shift-row { grid-template-columns: auto minmax(0, 1fr); }
	.sheet-table tbody th { color: #182332; font-weight: 650; white-space: nowrap; }
	.sheet-table tbody tr:last-child :is(th, td) { border-bottom: 0 !important; }
	td.num, th.num { text-align: right !important; }
	.purity { color: #526070; font-size: .8rem; white-space: nowrap; }
	.price { white-space: nowrap; }
	.amount-line { display: inline-flex; align-items: center; gap: 6px; }
	.amount { color: #1a1a1a; font-weight: 650; font-variant-numeric: tabular-nums; }
	.amount.muted { color: #8a8478; }
	.delta { display: block; font-size: .75rem; font-weight: 650; font-variant-numeric: tabular-nums; }
	.delta.up { color: #6b4e0c; } .delta.down { color: #8a3a12; }
	.rule-line { margin: 0; font-size: .8rem; line-height: 1.9; }

	/* Ubah susunan: weights, names and the jewelry rule become fields in place. */
	.edit-text { min-height: 38px !important; min-width: 9rem; padding: 6px 10px !important; font-size: .875rem; }
	.rule-money { display: inline-block; width: 8.5rem; }
	.rule-money > span { left: 9px; font-size: .75rem; }
	.rule-money input { min-height: 36px; padding: 4px 8px 4px 30px; font-size: .8rem; }
	.inline-field { display: inline-block; width: 6rem; vertical-align: middle; }
	.inline-field input { min-height: 36px; padding: 4px 26px 4px 8px; font-size: .8rem; }
	.weight-field { width: 5.5rem; }
	.other-table .purity { display: block; margin-top: 2px; font-weight: 500; }
	.unit-line { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-weight: 500; }
	.unit-field { width: 6rem; }
	/* The way to Tampilan harga, and the note on the sheet's example numbers before the first daily-sheet publication. */
	.text-link { display: inline-flex; align-items: center; min-height: 48px; color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	.text-link:focus-visible, .market-panel a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; border-radius: 4px; }
	.market-panel a { color: #71520b; font-weight: 650; text-underline-offset: 3px; }
	.example-note { padding: 12px 14px; border: 1px solid #e2c873; border-radius: 8px; background: #f6ecd0; color: #4d3808; }
	.example-note strong { color: #4d3808; }
	.remove-cell { width: 1%; }
	.edit-bar { position: sticky; bottom: 12px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; padding: 14px 18px; border: 1px solid #c89116; border-radius: 12px; background: #182332; box-shadow: 0 8px 24px rgba(24, 35, 50, .18); }
	.edit-text-block { display: grid; gap: 2px; color: #e7dcc2; font-size: .875rem; }
	.edit-text-block strong { color: #fff; }
	.bar-error { color: #ffb4a8; font-weight: 650; }
	.edit-bar button.secondary { border-color: #5b6878; background: transparent; color: #fff; }
	.edit-bar button.secondary:hover:not(:disabled) { background: #26354a; }

	@container admin-content (max-width: 520px) { .sheet-table :is(th, td) { padding: 8px 6px !important; } .sheet-table :is(th, td):first-child { padding-left: 12px !important; } .sheet-table :is(th, td):last-child { padding-right: 12px !important; } .purity { white-space: normal; font-size: .72rem; } .sheet-table tbody th { white-space: normal; } }

	/* Harga berlaku: the published list grouped as the sheet, the full width of the page. */
	.current-panel, .history-panel { margin-top: 24px; }
	.current-panel h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
	.current-panel.fresh { border-color: #6aa57b; box-shadow: 0 0 0 1px #6aa57b inset; transition: box-shadow .3s ease-out, border-color .3s ease-out; }
	.tv-key { display: inline-block; padding: 0 6px; border-radius: 4px; background: #182332; color: #f0d79c; font-size: .62rem; font-weight: 750; letter-spacing: .04em; vertical-align: 1px; }
	.live { padding: 2px 10px; border-radius: 99px; background: #dcefe0; color: #22543a; font: 700 .75rem 'Safar Manrope', system-ui, sans-serif; white-space: nowrap; }

	/* Riwayat publikasi: one row per publication; cards on a narrow page. */
	.history-table { min-width: 0; }
	.history-table th.num, .history-table td.num { text-align: right; white-space: nowrap; }
	.admin-workspace .history-table th.num { white-space: normal; }
	.history-table td { vertical-align: top; color: #1a1a1a; font-size: .875rem; }
	.history-table td strong { font-weight: 650; }
	.history-table td small { display: block; color: #526070; font-size: .72rem; }
	.history-table td strong.day { white-space: nowrap; }
	/* Eight columns: tighter than the admin table default so a publication stays one row at desktop width. */
	.admin-workspace .history-table :is(th, td) { padding: 12px 10px; }
	.admin-workspace .history-table :is(th, td):first-child { padding-left: 16px; }
	.admin-workspace .history-table :is(th, td):last-child { padding-right: 16px; }
	.history-table td[data-label="Perubahan"] { min-width: 9.5rem; }
	.history-table tr.live-row td { background: #fbfaf4; }
	.view-cell { width: 1%; text-align: right; }
	.pager { justify-content: flex-end; margin-top: 12px; }
	.pager span { color: #526070; font-size: .875rem; }
	@container admin-content (max-width: 900px) {
		.admin-workspace .history-table thead { display: none; }
		.admin-workspace .history-table, .admin-workspace .history-table tbody, .admin-workspace .history-table tr { display: block; }
		.admin-workspace .history-table tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 16px; padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
		.admin-workspace .history-table tr.live-row { background: #fbfaf4; }
		/* Left as a card reads; the page sets numbers right with !important. */
		.admin-workspace .history-table tr :is(td, td.num) { display: block; min-width: 0; padding: 0; border: 0; background: none; text-align: left !important; }
		.admin-workspace .history-table td[data-label]::before { content: attr(data-label); display: block; color: #526070; font-size: .72rem; font-weight: 650; }
		.admin-workspace .history-table td:first-child { grid-column: 1 / -1; }
		.admin-workspace .history-table .view-cell { grid-column: 1 / -1; width: auto; text-align: left; }
	}
	.history-inputs { margin: 0 0 12px; font-size: .8rem; }

	/* Tinjau harga: a dialog with its summary and actions always in view; a full screen on phones. */
	.review-dialog { width: min(980px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 48px); padding: 0; border: 1px solid #e2c873; border-radius: 16px; background: #fffcf6; color: #1a1a1a; box-shadow: 0 24px 64px rgb(15 23 35 / .28); }
	.review-dialog[open] { display: flex; flex-direction: column; }
	.review-dialog::backdrop { background: rgb(15 23 35 / .5); }
	.review-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 22px 26px 16px; border-bottom: 1px solid #efe6d2; }
	.review-head h2 { margin: 0; font-size: 1.45rem; }
	.review-head p { margin: 6px 0 0; font-size: .875rem; }
	.review-body { display: grid; gap: 22px; padding: 20px 26px; overflow: auto; overscroll-behavior: contain; }
	.review-body h3, .removed-title { margin: 0 0 10px; color: #182332; font: 700 1.05rem 'Safar Playfair', Georgia, serif; }
	.review-inputs { display: grid; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); gap: 8px; margin: 0; }
	.review-inputs div { display: grid; gap: 2px; padding: 10px 14px; border: 1px solid #ecdfb9; border-radius: 10px; background: #fdf7e7; }
	.review-inputs dt { color: #4d3808; font-size: .8rem; font-weight: 650; }
	.review-inputs dd { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; margin: 0; color: #1a1a1a; font-size: .875rem; font-variant-numeric: tabular-nums; }
	.review-inputs .was { color: #6b6458; }
	.review-inputs .change { color: #526070; font-size: .75rem; font-weight: 700; }
	.review-inputs .change.up { color: #6b4e0c; } .review-inputs .change.down { color: #8a3a12; }
	.review-prices-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 10px; }
	.review-prices-head h3 { margin: 0; }
	.review-foot { display: grid; gap: 10px; padding: 14px 26px 18px; border-top: 1px solid #efe6d2; background: #fdf7e7; border-radius: 0 0 16px 16px; }
	.review-foot .error { margin: 0; }
	.review-foot .actions { justify-content: flex-end; }
	.pending-note { margin: 0; color: #4d3808; font-size: .875rem; }
	.close { min-width: 48px; padding: 8px 12px; font-size: 1.1rem; line-height: 1; }
	.filters { display: flex; flex-wrap: wrap; gap: 6px; }
	.chip { min-height: 40px; padding: 4px 14px; border-radius: 99px; font-size: .85rem; font-weight: 600; }
	.admin-workspace .chip.secondary[aria-pressed='true'] { border-color: #182332; background: #182332; color: #fff9ef; }
	@media (max-width: 640px) {
		.review-dialog { width: 100vw; height: 100dvh; max-height: none; border: 0; border-radius: 0; }
		.review-head, .review-body, .review-foot { padding-left: 16px; padding-right: 16px; }
		.review-foot { border-radius: 0; }
		.review-foot .actions > * { flex: 1 1 12rem; }
	}

	/* One publication of the history: a side drawer (a sheet from the bottom on phones), as Riwayat stok. */
	.drawer { position: fixed; inset: 0 0 0 auto; width: min(820px, 100vw); max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; border: 0; border-left: 1px solid #e0d5c1; background: #fbf8f1; color: #1a1a1a; box-shadow: -12px 0 32px rgb(15 23 35 / .18); }
	.drawer::backdrop { background: rgb(15 23 35 / .45); }
	.drawer-body { padding: 24px clamp(18px, 3vw, 32px) 40px; }
	.drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
	.drawer-head h2 { margin: 2px 0 0; font-size: 1.4rem; }
	.drawer-head h2:focus { outline: none; }
	.drawer-head p { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 4px 0 0; }
	.eyebrow { color: #765713; font-size: .75rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
	.summary { margin: 0; font-size: .875rem; }
	.summary strong { color: #182332; }
	.removed-title { margin-top: 20px; }
	@media (max-width: 640px) { .drawer { inset: auto 0 0 0; width: 100vw; height: 92dvh; border-left: 0; border-top: 1px solid #e0d5c1; border-radius: 16px 16px 0 0; } }
	@media (prefers-reduced-motion: reduce) { .current-panel.fresh { transition: none; } }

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
