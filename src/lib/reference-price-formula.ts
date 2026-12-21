// Safar's reference prices, laid out as Safar's daily price sheet ("Harga beli Safar Gold", the sell list and the buyback
// list). Shared by the admin page (live preview) and the server (which recomputes before storing).
//
// - Jewelry buyback per gram: K24* 99,99% is typed; K24 down to K6 = CEILING(karat/24 × base × percent, roundTo), the
//   base being today's jewelry buyback price.
// - Logam mulia sell: the price per gram of every weight is typed (usually moved together by one change); the price per
//   piece = per gram × weight.
// - Logam mulia buyback: one price per gram per row (RM 1-2 gr, RM 3-5 gr, …, Non RM, Retro, Lainnya), typed (usually
//   moved together by one change).
// - Lainnya: other prices typed by hand each day (buyback palladium and perak per gram, the XRF lab service per test);
//   a row left empty has no price that day and is not shown.
// Amounts are rupiah held as BigInt tenths internally: a 0,5 gram price can end in ",5" and is kept exactly.

export type FormulaInputs = { jewelryBuyback: string; jewelryPure: string; sellPerGram: string[]; buybackPerGram: string[]; otherPrices?: string[] };
export type BuybackRow = { id: string; label: string };
export type OtherRow = { id: string; label: string; unit: string };
export type FormulaParameters = {
	version: 3;
	jewelryPercent: string;
	jewelryRoundTo: string;
	pureLabel: string;
	weights: string[];
	buybackRows: BuybackRow[];
	otherRows: OtherRow[];
	/** Prices on the website (and the CS price list) before anything is chosen in Tampilan harga. */
	public: string[];
	/** Prices on the queue TV, which turns pages and may show more. */
	tv: string[];
};
export type JewelryPrice = { key: string; label: string; purity: string; percent: string; amount: string };
export type SellPrice = { weight: string; perGram: string; amount: string };
export type BuybackPrice = { id: string; label: string; perGram: string };
export type OtherPrice = { id: string; label: string; unit: string; amount: string };
/** `other` holds only the rows priced that day; tables stored before it existed (17 December 2026) have none. */
export type PriceTable = { jewelry: JewelryPrice[]; sell: SellPrice[]; buyback: BuybackPrice[]; other?: OtherPrice[] };
export type PriceEntry = { name: string; unit: string; amount: string };

export const jewelryInputKeys = ['jewelryBuyback', 'jewelryPure'] as const;

// Karat 24 down to 6 with the purity range Safar reads for each (the sheet's "Persentase (%)" column).
export const karats: { karat: number; purity: string }[] = [
	{ karat: 24, purity: '99,90%–99,98%' }, { karat: 23, purity: '95,83%–99,89%' }, { karat: 22, purity: '91,67%–95,82%' },
	{ karat: 21, purity: '87,50%–91,66%' }, { karat: 20, purity: '83,33%–87,49%' }, { karat: 19, purity: '79,17%–83,32%' },
	{ karat: 18, purity: '75,00%–79,16%' }, { karat: 17, purity: '70,83%–74,99%' }, { karat: 16, purity: '66,67%–70,82%' },
	{ karat: 15, purity: '62,50%–66,66%' }, { karat: 14, purity: '58,33%–62,49%' }, { karat: 13, purity: '54,16%–58,32%' },
	{ karat: 12, purity: '50,00%–54,15%' }, { karat: 11, purity: '45,83%–49,99%' }, { karat: 10, purity: '41,67%–45,82%' },
	{ karat: 9, purity: '37,50%–41,66%' }, { karat: 8, purity: '33,33%–37,49%' }, { karat: 7, purity: '29,16%–33,32%' },
	{ karat: 6, purity: '25,00%–29,15%' }
];
export const pureKey = 'jewelry:pure';
export const karatKey = (karat: number) => `jewelry:K${karat}`;
export const sellKey = (weight: string) => `sell:${weight}`;
export const buybackKey = (id: string) => `buyback:${id}`;
export const otherKey = (id: string) => `other:${id}`;
export const defaultOtherRows: OtherRow[] = [
	{ id: 'palladium', label: 'Buyback palladium', unit: 'gram' }, { id: 'perak', label: 'Buyback perak', unit: 'gram' }, { id: 'xrf', label: 'Jasa lab XRF logam', unit: 'tes' }
];

// The sheet's rows and its numbers ("after" column).
export const defaultParameters: FormulaParameters = {
	version: 3,
	jewelryPercent: '80',
	jewelryRoundTo: '1000',
	pureLabel: 'K24 99,99%',
	weights: ['0.5', '1', '2', '3', '5', '10', '25', '50', '100'],
	buybackRows: [
		{ id: 'rm-1-2', label: 'RM 1-2 gr' }, { id: 'rm-3-5', label: 'RM 3-5 gr' }, { id: 'rm-10-25', label: 'RM 10-25 gr' }, { id: 'rm-50-100', label: 'RM 50-100 gr' },
		{ id: 'non-rm', label: 'Non RM' }, { id: 'retro', label: 'Retro' }, { id: 'lainnya', label: 'Lainnya' }
	],
	otherRows: defaultOtherRows,
	public: [
		'sell:0.5', 'sell:1', 'sell:2', 'sell:3', 'sell:5', 'sell:10',
		'buyback:rm-1-2', 'buyback:rm-3-5', 'buyback:rm-10-25', 'buyback:rm-50-100', 'buyback:non-rm', 'buyback:retro', 'buyback:lainnya',
		'jewelry:pure', 'jewelry:K24', 'jewelry:K23', 'jewelry:K22', 'jewelry:K20', 'jewelry:K18', 'jewelry:K17',
		'other:palladium', 'other:perak', 'other:xrf'
	],
	// Every weight and every buyback row; the same karats as the website.
	tv: [
		'sell:0.5', 'sell:1', 'sell:2', 'sell:3', 'sell:5', 'sell:10', 'sell:25', 'sell:50', 'sell:100',
		'buyback:rm-1-2', 'buyback:rm-3-5', 'buyback:rm-10-25', 'buyback:rm-50-100', 'buyback:non-rm', 'buyback:retro', 'buyback:lainnya',
		'jewelry:pure', 'jewelry:K24', 'jewelry:K23', 'jewelry:K22', 'jewelry:K20', 'jewelry:K18', 'jewelry:K17',
		'other:palladium', 'other:perak', 'other:xrf'
	]
};
export const defaultInputs: FormulaInputs = {
	jewelryBuyback: '2100000',
	jewelryPure: '1800000',
	sellPerGram: ['2725000', '2550000', '2540000', '2520000', '2460000', '2450000', '2430000', '2420000', '2410000'],
	buybackPerGram: ['2200000', '2150000', '2100000', '2050000', '2000000', '1950000', '1900000'],
	// The sheet has no example for these; they are typed on the day.
	otherPrices: ['', '', '']
};

const whole = /^\d{1,13}$/;
const gram = /^\d{1,5}(?:\.\d)?$/;
const percent = /^\d{1,3}(?:[.,]\d{1,2})?$/;
const rowId = /^[a-z0-9-]{1,30}$/;
const positiveWhole = (value: unknown) => typeof value === 'string' && whole.test(value) && /[1-9]/.test(value);

/** "0.5" → "0,5 gr". */
export const weightLabel = (weight: string) => `${weight.replace('.', ',')} gr`;

/** Why the inputs cannot be used with these rows, or null. Every price is a positive whole rupiah. */
export function inputsProblem(inputs: FormulaInputs, p: FormulaParameters): string | null {
	if (!positiveWhole(inputs?.jewelryBuyback) || !positiveWhole(inputs?.jewelryPure)) return 'Harga perhiasan harus rupiah bulat lebih dari 0, tanpa titik atau koma.';
	if (!Array.isArray(inputs.sellPerGram) || inputs.sellPerGram.length !== p.weights.length || !inputs.sellPerGram.every(positiveWhole)) return 'Isi harga jual per gram setiap berat dengan rupiah bulat lebih dari 0.';
	if (!Array.isArray(inputs.buybackPerGram) || inputs.buybackPerGram.length !== p.buybackRows.length || !inputs.buybackPerGram.every(positiveWhole)) return 'Isi harga buyback per gram setiap jenis dengan rupiah bulat lebih dari 0.';
	const other = otherValues(inputs, p);
	if (!other || !other.every((value) => value === '' || positiveWhole(value))) return 'Harga lainnya harus rupiah bulat lebih dari 0, atau dikosongkan bila tidak ada.';
	return null;
}

/** The typed other prices, '' for each row when none were sent (an earlier client); null when they do not fit the rows. */
function otherValues(inputs: FormulaInputs, p: FormulaParameters): string[] | null {
	const rows = p.otherRows ?? [];
	if (inputs.otherPrices === undefined || inputs.otherPrices === null) return rows.map(() => '');
	return Array.isArray(inputs.otherPrices) && inputs.otherPrices.length === rows.length && inputs.otherPrices.every((value) => typeof value === 'string') ? inputs.otherPrices : null;
}

/** Why the parameters cannot be used, or null. */
export function parametersProblem(p: FormulaParameters): string | null {
	if (!p || typeof p !== 'object' || p.version !== 3) return 'Pengaturan rumus tidak terbaca.';
	if (typeof p.jewelryPercent !== 'string' || !percent.test(p.jewelryPercent) || hundredths(p.jewelryPercent) < 1n || hundredths(p.jewelryPercent) > 10000n) return 'Persentase perhiasan harus antara 0,01 dan 100.';
	if (typeof p.jewelryRoundTo !== 'string' || !/^\d{1,7}$/.test(p.jewelryRoundTo) || BigInt(p.jewelryRoundTo) < 1n) return 'Pembulatan perhiasan harus rupiah bulat 1 atau lebih.';
	if (typeof p.pureLabel !== 'string' || !p.pureLabel.trim() || p.pureLabel.trim().length > 40) return 'Nama kadar 99,99% wajib diisi, paling banyak 40 karakter.';
	if (!Array.isArray(p.weights) || p.weights.length < 1 || p.weights.length > 12) return 'Isi 1 sampai 12 berat logam mulia.';
	if (!p.weights.every((w) => typeof w === 'string' && gram.test(w) && tenths(w) > 0n)) return 'Berat ditulis dalam gram, lebih dari 0, paling banyak satu angka desimal (contoh 0,5).';
	if (p.weights.some((w, i) => i > 0 && tenths(w) <= tenths(p.weights[i - 1]))) return 'Urutkan berat dari yang paling ringan; setiap berat hanya sekali.';
	if (!Array.isArray(p.buybackRows) || p.buybackRows.length < 1 || p.buybackRows.length > 12) return 'Isi 1 sampai 12 jenis buyback logam mulia.';
	for (const row of p.buybackRows) {
		if (!row || typeof row.id !== 'string' || !rowId.test(row.id)) return 'Jenis buyback logam mulia tidak terbaca.';
		if (typeof row.label !== 'string' || !row.label.trim() || row.label.trim().length > 60) return 'Nama jenis buyback wajib diisi, paling banyak 60 karakter.';
	}
	if (new Set(p.buybackRows.map((r) => r.id)).size !== p.buybackRows.length || new Set(p.buybackRows.map((r) => r.label.trim().toLowerCase())).size !== p.buybackRows.length) return 'Nama jenis buyback harus berbeda.';
	if (!Array.isArray(p.otherRows) || p.otherRows.length > 12) return 'Isi paling banyak 12 harga lainnya.';
	for (const row of p.otherRows) {
		if (!row || typeof row.id !== 'string' || !rowId.test(row.id)) return 'Harga lainnya tidak terbaca.';
		if (typeof row.label !== 'string' || !row.label.trim() || row.label.trim().length > 60) return 'Nama harga lainnya wajib diisi, paling banyak 60 karakter.';
		if (typeof row.unit !== 'string' || !row.unit.trim() || row.unit.trim().length > 20) return 'Satuan harga lainnya wajib diisi (misalnya gram atau tes), paling banyak 20 karakter.';
	}
	if (new Set(p.otherRows.map((r) => r.id)).size !== p.otherRows.length || new Set(p.otherRows.map((r) => r.label.trim().toLowerCase())).size !== p.otherRows.length) return 'Nama harga lainnya harus berbeda.';
	const known = new Set(allKeys(p));
	for (const [list, place] of [[p.public, 'website'], [p.tv, 'TV']] as const) {
		if (!Array.isArray(list) || !list.every((key) => typeof key === 'string')) return `Pilihan tampil di ${place} tidak terbaca.`;
		if (new Set(list).size !== list.length || !list.every((key) => known.has(key))) return `Pilihan tampil di ${place} memuat harga yang tidak ada.`;
	}
	if (p.public.length < 1) return 'Pilih paling sedikit 1 harga untuk website.';
	if (p.tv.length < 1) return 'Pilih paling sedikit 1 harga untuk TV.';
	return null;
}

function hundredths(value: string) {
	const [integer, fraction = ''] = value.replace(',', '.').split('.');
	return BigInt(integer + fraction.padEnd(2, '0'));
}
function tenths(value: string) {
	const [integer, fraction = ''] = value.split('.');
	return BigInt(integer + fraction.padEnd(1, '0'));
}
/** Tenths of a rupiah → "1450000" or "1450000.5". */
function rupiahFromTenths(value: bigint) {
	const integer = value / 10n, rest = value % 10n;
	return rest === 0n ? integer.toString() : `${integer}.${rest}`;
}
/** Every price key of a formula, in the sheet's order (sell, buyback, jewelry). */
export function allKeys(p: FormulaParameters) {
	return [...p.weights.map(sellKey), ...p.buybackRows.map((r) => buybackKey(r.id)), pureKey, ...karats.map((k) => karatKey(k.karat)), ...(p.otherRows ?? []).map((r) => otherKey(r.id))];
}

/** Every price from today's inputs. Throws when inputs or parameters are unusable. */
export function computePriceTable(inputs: FormulaInputs, p: FormulaParameters): PriceTable {
	const problem = parametersProblem(p) ?? inputsProblem(inputs, p);
	if (problem) throw new Error(problem);
	const base = BigInt(inputs.jewelryBuyback), roundTo = BigInt(p.jewelryRoundTo), share = hundredths(p.jewelryPercent);
	// CEILING(karat/24 × base × percent, roundTo), as in the sheet.
	const jewelry: JewelryPrice[] = [
		{ key: pureKey, label: p.pureLabel.trim(), purity: '99,99%', percent: '', amount: inputs.jewelryPure },
		...karats.map(({ karat, purity }) => {
			const numerator = BigInt(karat) * base * share, denominator = 24n * 10000n * roundTo;
			const shown = ((BigInt(karat) * 20000n + 24n) / 48n).toString().padStart(3, '0');
			return { key: karatKey(karat), label: `K${karat}`, purity, percent: `${shown.slice(0, -2)},${shown.slice(-2)}%`, amount: (((numerator + denominator - 1n) / denominator) * roundTo).toString() };
		})
	];
	const sell = p.weights.map((weight, i) => ({ weight, perGram: inputs.sellPerGram[i], amount: rupiahFromTenths(BigInt(inputs.sellPerGram[i]) * tenths(weight)) }));
	const buyback = p.buybackRows.map((row, i) => ({ id: row.id, label: row.label.trim(), perGram: inputs.buybackPerGram[i] }));
	const typed = otherValues(inputs, p)!;
	const other = p.otherRows.flatMap((row, i) => (typed[i] ? [{ id: row.id, label: row.label.trim(), unit: row.unit.trim(), amount: typed[i] }] : []));
	return { jewelry, sell, buyback, other };
}

export const lmName = (label: string) => (/^lm\b/i.test(label) ? label : `LM ${label}`);

/** Name of a price for its key, e.g. "Jual LM 1 gr" or "Buyback LM Retro". */
export function priceName(key: string, p: FormulaParameters) {
	if (key === pureKey) return `Buyback perhiasan ${p.pureLabel.trim()}`;
	if (key.startsWith('jewelry:')) return `Buyback perhiasan ${key.slice(8)}`;
	if (key.startsWith('sell:')) return `Jual LM ${weightLabel(key.slice(5))}`;
	if (key.startsWith('other:')) return p.otherRows?.find((r) => otherKey(r.id) === key)?.label.trim() ?? '';
	return `Buyback ${lmName(p.buybackRows.find((r) => buybackKey(r.id) === key)?.label.trim() ?? '')}`;
}

/** The amount of one price in a table (per piece for sell, per gram otherwise), or null. */
export function tableAmount(table: PriceTable, key: string): string | null {
	if (key.startsWith('jewelry:')) return table.jewelry?.find((row) => row.key === key)?.amount ?? null;
	if (key.startsWith('sell:')) return table.sell?.find((row) => sellKey(row.weight) === key)?.amount ?? null;
	if (key.startsWith('other:')) return table.other?.find((row) => otherKey(row.id) === key)?.amount ?? null;
	return table.buyback?.find((row) => buybackKey(row.id) === key)?.perGram ?? null;
}

/**
 * The chosen prices of a table as a plain list in the sheet's order (sell, buyback, jewelry), named from the table's own
 * rows; keys the table does not have are left out.
 */
export function chosenEntries(table: PriceTable, keys: string[]): PriceEntry[] {
	const chosen = new Set(keys);
	return [
		...table.sell.filter((row) => chosen.has(sellKey(row.weight))).map((row) => ({ name: `Jual LM ${weightLabel(row.weight)}`, unit: 'keping', amount: row.amount })),
		...table.buyback.filter((row) => chosen.has(buybackKey(row.id))).map((row) => ({ name: `Buyback ${lmName(row.label.trim())}`, unit: 'gram', amount: row.perGram })),
		...table.jewelry.filter((row) => chosen.has(row.key)).map((row) => ({ name: `Buyback perhiasan ${row.label.trim()}`, unit: 'gram', amount: row.amount })),
		...(table.other ?? []).filter((row) => chosen.has(otherKey(row.id))).map((row) => ({ name: row.label.trim(), unit: row.unit.trim(), amount: row.amount }))
	];
}

/** The website list of a table (what a publication stores as its entries). */
export const publicEntries = (table: PriceTable, p: FormulaParameters): PriceEntry[] => chosenEntries(table, p.public);

/**
 * unit is set only where rows of one list differ (Lainnya: per gram, per tes). change is the difference from the previous
 * publication's price of the same key ("20000", "-15000", "0"), set only when the website's list is given one to compare.
 */
export type PublicRow = { label: string; amount: string; unit?: string; change?: string; updated_at?: string };
export type PublicGroups = { sell: PublicRow[]; buyback: PublicRow[]; jewelry: PublicRow[]; other?: PublicRow[] };

/**
 * The chosen public prices grouped for the website and TV: logam mulia sell per weight (per piece), logam mulia buyback
 * per gram per row, jewelry buyback per gram per karat. Null for a table stored before this layout (16 December 2026),
 * which then shows as its plain list.
 */
export function publicGroups(table: PriceTable, chosenKeys: string[], previous?: PriceTable | null): PublicGroups | null {
	if (!Array.isArray(table?.sell) || !Array.isArray(table?.buyback) || !Array.isArray(table?.jewelry)) return null;
	const chosen = new Set(chosenKeys);
	// With an earlier table to compare, each row carries its change from it (rows the earlier table lacks carry none).
	const compared = Array.isArray(previous?.sell) ? previous : null;
	const withChange = <R extends PublicRow>(key: string, row: R): R => {
		const before = compared ? tableAmount(compared, key) : null;
		return before === null ? row : { ...row, change: amountDifference(row.amount, before) };
	};
	return {
		sell: table.sell.filter((row) => chosen.has(sellKey(row.weight))).map((row) => withChange(sellKey(row.weight), { label: weightLabel(row.weight), amount: row.amount })),
		buyback: table.buyback.filter((row) => chosen.has(buybackKey(row.id))).map((row) => withChange(buybackKey(row.id), { label: row.label.trim(), amount: row.perGram })),
		jewelry: table.jewelry.filter((row) => chosen.has(row.key)).map((row) => withChange(row.key, { label: row.label.trim(), amount: row.amount })),
		other: (table.other ?? []).filter((row) => chosen.has(otherKey(row.id))).map((row) => withChange(otherKey(row.id), { label: row.label.trim(), amount: row.amount, unit: row.unit.trim() }))
	};
}

/** now − before for two rupiah amounts with up to three decimals, as a plain decimal string ("20000", "-0.5"). */
export function amountDifference(now: string, before: string): string {
	const thousandths = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole) * 1000n + BigInt((fraction + '000').slice(0, 3)); };
	const diff = thousandths(now) - thousandths(before), size = diff < 0n ? -diff : diff;
	const fraction = (size % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
	return `${diff < 0n ? '-' : ''}${size / 1000n}${fraction ? `.${fraction}` : ''}`;
}

/** The TV list for parameters saved before the TV had its own (17 December 2026): every weight and row, the website's karats. */
function defaultTv(p: Omit<FormulaParameters, 'tv'>) {
	const jewelry = Array.isArray(p.public) ? p.public.filter((key) => key.startsWith('jewelry:')) : [];
	return [...(p.weights ?? []).map(sellKey), ...(p.buybackRows ?? []).map((row) => buybackKey(row.id)), ...jewelry];
}

/**
 * Parameters saved in an earlier layout (16 December 2026): the jewelry settings carry over; logam mulia takes the daily
 * sheet's rows. Anything unreadable gives the sheet's values. Daily-sheet parameters without a TV list get one.
 */
export function upgradeParameters(stored: unknown): FormulaParameters {
	const p = stored as Partial<FormulaParameters> | null;
	// Lists saved before "Lainnya" (17 December 2026) get its rows, not yet chosen for the website or the TV.
	if (p?.version === 3) {
		const withTv = Array.isArray(p.tv) ? (p as FormulaParameters) : { ...(p as FormulaParameters), tv: defaultTv(p as FormulaParameters) };
		return Array.isArray(withTv.otherRows) ? withTv : { ...withTv, otherRows: defaultOtherRows };
	}
	const next: FormulaParameters = { ...defaultParameters, jewelryPercent: p?.jewelryPercent ?? '', jewelryRoundTo: p?.jewelryRoundTo ?? '', pureLabel: p?.pureLabel ?? '' };
	return parametersProblem(next) ? defaultParameters : next;
}
