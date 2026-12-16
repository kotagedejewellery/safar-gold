// Safar's reference price formula, laid out as in tab RUMUS of Safar's pricing sheet (16 December 2026). Four base
// prices typed by the admin each day drive every price; the rules below hold the sheet's own numbers and are kept by
// the admin. Shared by the admin page (live preview) and the server (which recomputes before storing).
// Amounts are rupiah held as BigInt tenths internally: a 0,5 gram price can end in ",5" and is kept exactly.
//
// Buyback (HARGA BUYBACK): per gram, the first type is typed; every other type = a chosen earlier type − an amount
// (the sheet chains each row from the one above). Price per piece = (per gram − cut for the weight) × weight.
// Sell (HARGA JUAL): 1 gram of the first type is typed; its 0,5 gram = 1 gram ÷ 2 + an amount. 0,5 gram of every other
// type = 0,5 gram of a chosen earlier type − an amount, and its 1 gram = 0,5 gram × 2 − an amount. From 2 grams up,
// price = (1 gram of the type − cut for the weight) × weight.

export type FormulaInputs = { jewelryBuyback: string; jewelryPure: string; lmBuyback: string; lmSell: string };
export type LmType = {
	id: string;
	label: string;
	buybackFrom: string | null;
	buybackMinus: string;
	halfFrom: string | null;
	halfAmount: string;
	oneGramMinus: string;
	sellCut: string[];
};
export type FormulaParameters = {
	version: 2;
	jewelryPercent: string;
	jewelryRoundTo: string;
	pureLabel: string;
	weights: string[];
	buybackCut: string[];
	lmTypes: LmType[];
	public: string[];
};
export type JewelryPrice = { key: string; label: string; purity: string; percent: string; amount: string };
export type LmPrices = { typeId: string; label: string; buybackPerGram: string; sell: string[]; buyback: string[] };
export type PriceTable = { jewelry: JewelryPrice[]; weights: string[]; lm: LmPrices[] };
export type PriceEntry = { name: string; unit: string; amount: string };

export const inputKeys = ['jewelryBuyback', 'jewelryPure', 'lmBuyback', 'lmSell'] as const;
export const maxPublic = 20;

// Karat 24 down to 6 with the purity range Safar reads for each (sheet column C).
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
export const lmKey = (side: 'sell' | 'buyback', typeId: string, weight: string) => `${side}:${typeId}:${weight}`;
/** 0,5 and 1 gram are the sheet's fixed first rows; further weights are the admin's. */
export const fixedWeights = ['0.5', '1'];

const otherCuts = ['120000', '170000', '170000', '240000', '250000', '250000', '250000'];
// The sheet's numbers, cell by cell.
export const defaultParameters: FormulaParameters = {
	version: 2,
	jewelryPercent: '80',
	jewelryRoundTo: '1000',
	pureLabel: 'K24 99,99%',
	weights: ['0.5', '1', '2', '3', '5', '10', '25', '50', '100'],
	buybackCut: ['0', '0', '0', '0', '50000', '130000', '150000', '150000', '150000'],
	lmTypes: [
		{ id: 'rm', label: 'RM 2024–2025', buybackFrom: null, buybackMinus: '0', halfFrom: null, halfAmount: '125000', oneGramMinus: '0', sellCut: ['0', '0', '50000', '150000', '190000', '240000', '240000', '240000', '245000'] },
		{ id: 'lama', label: '2023 ke bawah', buybackFrom: 'rm', buybackMinus: '125000', halfFrom: 'rm', halfAmount: '10000', oneGramMinus: '320000', sellCut: ['0', '0', ...otherCuts] },
		{ id: 'retro', label: 'Retro', buybackFrom: 'lama', buybackMinus: '100000', halfFrom: 'lama', halfAmount: '15000', oneGramMinus: '320000', sellCut: ['0', '0', ...otherCuts] },
		{ id: 'lain', label: 'Lainnya', buybackFrom: 'retro', buybackMinus: '200000', halfFrom: 'lama', halfAmount: '165000', oneGramMinus: '320000', sellCut: ['0', '0', ...otherCuts] }
	],
	public: ['sell:rm:1', 'sell:lama:1', 'sell:retro:1', 'sell:lain:1', 'buyback:rm:1', 'buyback:lama:1', 'buyback:retro:1', 'buyback:lain:1', 'jewelry:pure', 'jewelry:K24', 'jewelry:K23', 'jewelry:K22', 'jewelry:K20', 'jewelry:K18', 'jewelry:K17', 'jewelry:K16']
};

const whole = /^\d{1,13}$/;
const amount = /^\d{1,11}$/;
const gram = /^\d{1,5}(?:\.\d)?$/;
const percent = /^\d{1,3}(?:[.,]\d{1,2})?$/;
const typeId = /^[a-z0-9-]{1,20}$/;

/** "0.5" → "0,5 gr". */
export const weightLabel = (weight: string) => `${weight.replace('.', ',')} gr`;

/** Why the inputs cannot be used, or null. Every base price is a positive whole rupiah. */
export function inputsProblem(inputs: FormulaInputs): string | null {
	for (const key of inputKeys) {
		const value = inputs?.[key];
		if (typeof value !== 'string' || !whole.test(value) || !/[1-9]/.test(value)) return 'Setiap harga dasar harus rupiah bulat lebih dari 0, tanpa titik atau koma.';
	}
	return null;
}

/** Why the parameters cannot be used, or null. */
export function parametersProblem(p: FormulaParameters): string | null {
	if (!p || typeof p !== 'object' || p.version !== 2) return 'Pengaturan rumus tidak terbaca.';
	if (typeof p.jewelryPercent !== 'string' || !percent.test(p.jewelryPercent) || hundredths(p.jewelryPercent) < 1n || hundredths(p.jewelryPercent) > 10000n) return 'Persentase perhiasan harus antara 0,01 dan 100.';
	if (typeof p.jewelryRoundTo !== 'string' || !/^\d{1,7}$/.test(p.jewelryRoundTo) || BigInt(p.jewelryRoundTo) < 1n) return 'Pembulatan perhiasan harus rupiah bulat 1 atau lebih.';
	if (typeof p.pureLabel !== 'string' || !p.pureLabel.trim() || p.pureLabel.trim().length > 40) return 'Nama kadar 99,99% wajib diisi, paling banyak 40 karakter.';
	if (!Array.isArray(p.weights) || p.weights.length < 2 || p.weights.length > 12 || p.weights[0] !== '0.5' || p.weights[1] !== '1') return 'Berat 0,5 dan 1 gram wajib ada; paling banyak 12 berat.';
	if (!p.weights.slice(2).every((w) => typeof w === 'string' && gram.test(w) && tenths(w) > 10n)) return 'Berat tambahan ditulis dalam gram, lebih dari 1, paling banyak satu angka desimal (contoh 2,5).';
	if (new Set(p.weights.map((w) => tenths(w))).size !== p.weights.length) return 'Setiap berat hanya boleh ada satu kali.';
	if (!Array.isArray(p.buybackCut) || p.buybackCut.length !== p.weights.length || !p.buybackCut.every((v) => typeof v === 'string' && amount.test(v))) return 'Potongan buyback per berat harus rupiah bulat, 0 atau lebih.';
	if (!Array.isArray(p.lmTypes) || p.lmTypes.length < 1 || p.lmTypes.length > 6) return 'Isi 1 sampai 6 jenis logam mulia.';
	const seen: string[] = [];
	for (const [index, type] of p.lmTypes.entries()) {
		if (!type || typeof type.id !== 'string' || !typeId.test(type.id) || seen.includes(type.id)) return 'Jenis logam mulia tidak terbaca.';
		const name = typeof type.label === 'string' ? type.label.trim() : '';
		if (!name || name.length > 60) return 'Nama jenis logam mulia wajib diisi, paling banyak 60 karakter.';
		const numbers = [type.buybackMinus, type.halfAmount, type.oneGramMinus];
		if (!numbers.every((v) => typeof v === 'string' && amount.test(v))) return `Angka aturan "${name}" harus rupiah bulat, 0 atau lebih.`;
		if (!Array.isArray(type.sellCut) || type.sellCut.length !== p.weights.length || !type.sellCut.every((v) => typeof v === 'string' && amount.test(v))) return `Potongan jual "${name}" per berat harus rupiah bulat, 0 atau lebih.`;
		// The first type is typed; every other type is taken from an earlier one.
		if (index === 0 ? type.buybackFrom !== null || type.halfFrom !== null : !seen.includes(type.buybackFrom ?? '') || !seen.includes(type.halfFrom ?? '')) return `"${name}" harus dihitung dari jenis di atasnya.`;
		seen.push(type.id);
	}
	if (new Set(p.lmTypes.map((t) => t.label.trim().toLowerCase())).size !== p.lmTypes.length) return 'Nama jenis logam mulia harus berbeda.';
	if (!Array.isArray(p.public) || !p.public.every((key) => typeof key === 'string')) return 'Pilihan tampil di website tidak terbaca.';
	const known = new Set(allKeys(p));
	if (new Set(p.public).size !== p.public.length || !p.public.every((key) => known.has(key))) return 'Pilihan tampil di website memuat harga yang tidak ada.';
	if (p.public.length < 1 || p.public.length > maxPublic) return `Pilih 1 sampai ${maxPublic} harga untuk website dan TV.`;
	return null;
}

function hundredths(value: string) {
	const [whole, fraction = ''] = value.replace(',', '.').split('.');
	return BigInt(whole + fraction.padEnd(2, '0'));
}
function tenths(value: string) {
	const [whole, fraction = ''] = value.split('.');
	return BigInt(whole + fraction.padEnd(1, '0'));
}
/** Tenths of a rupiah → "1450000" or "1450000.5". */
function rupiahFromTenths(value: bigint) {
	const integer = value / 10n, rest = value % 10n;
	return rest === 0n ? integer.toString() : `${integer}.${rest}`;
}
function allKeys(p: FormulaParameters) {
	return [pureKey, ...karats.map((k) => karatKey(k.karat)), ...p.lmTypes.flatMap((t) => p.weights.flatMap((w) => [lmKey('sell', t.id, w), lmKey('buyback', t.id, w)]))];
}

/** Every price from the four base prices. Throws when inputs or parameters are unusable or a price would not be positive. */
export function computePriceTable(inputs: FormulaInputs, p: FormulaParameters): PriceTable {
	const problem = inputsProblem(inputs) ?? parametersProblem(p);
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
	// All LM arithmetic in tenths of a rupiah.
	const ten = (value: string) => BigInt(value) * 10n;
	const index = new Map(p.lmTypes.map((t, i) => [t.id, i]));
	const perGram: bigint[] = [], half: bigint[] = [], one: bigint[] = [];
	p.lmTypes.forEach((type, i) => {
		perGram[i] = i === 0 ? ten(inputs.lmBuyback) : perGram[index.get(type.buybackFrom!)!] - ten(type.buybackMinus);
		half[i] = i === 0 ? ten(inputs.lmSell) / 2n + ten(type.halfAmount) : half[index.get(type.halfFrom!)!] - ten(type.halfAmount);
		one[i] = i === 0 ? ten(inputs.lmSell) : half[i] * 2n - ten(type.oneGramMinus);
	});
	const times = (value: bigint, weight: string) => (value * tenths(weight)) / 10n;
	const lm = p.lmTypes.map((type, i) => ({
		typeId: type.id, label: type.label.trim(), perGram: perGram[i],
		sell: p.weights.map((w, j) => (j === 0 ? half[i] : j === 1 ? one[i] : times(one[i] - ten(type.sellCut[j]), w))),
		buyback: p.weights.map((w, j) => times(perGram[i] - ten(p.buybackCut[j]), w))
	}));
	if (lm.some((t) => t.perGram <= 0n || [...t.sell, ...t.buyback].some((v) => v <= 0n))) throw new Error('Rumus menghasilkan harga logam mulia 0 atau negatif. Periksa harga dasar dan aturannya.');
	return { jewelry, weights: [...p.weights], lm: lm.map((t) => ({ typeId: t.typeId, label: t.label, buybackPerGram: rupiahFromTenths(t.perGram), sell: t.sell.map(rupiahFromTenths), buyback: t.buyback.map(rupiahFromTenths) })) };
}

/** Name of a price for its key, e.g. "Jual LM Retro 1 gr". */
export function priceName(key: string, p: FormulaParameters) {
	if (key === pureKey) return `Buyback perhiasan ${p.pureLabel.trim()}`;
	if (key.startsWith('jewelry:')) return `Buyback perhiasan ${key.slice(8)}`;
	const [side, id, weight] = key.split(':');
	const label = p.lmTypes.find((t) => t.id === id)?.label.trim() ?? '';
	return `${side === 'sell' ? 'Jual' : 'Buyback'} ${/^lm\b/i.test(label) ? label : `LM ${label}`} ${weightLabel(weight)}`;
}

/** The amount of one price in a table, or null. */
export function tableAmount(table: PriceTable, key: string): string | null {
	if (key.startsWith('jewelry:')) return table.jewelry.find((row) => row.key === key)?.amount ?? null;
	const [side, id, weight] = key.split(':');
	const type = table.lm.find((t) => t.typeId === id), index = table.weights.indexOf(weight);
	if (!type || index < 0) return null;
	return (side === 'sell' ? type.sell : type.buyback)[index] ?? null;
}

/** The list shown on the website, TV and API: the chosen prices in a fixed order (LM sell, LM buyback, jewelry). */
export function publicEntries(table: PriceTable, p: FormulaParameters): PriceEntry[] {
	const chosen = new Set(p.public);
	const order = [
		...p.lmTypes.flatMap((t) => p.weights.map((w) => lmKey('sell', t.id, w))),
		...p.lmTypes.flatMap((t) => p.weights.map((w) => lmKey('buyback', t.id, w))),
		pureKey, ...karats.map((k) => karatKey(k.karat))
	];
	return order.filter((key) => chosen.has(key)).map((key) => ({ name: priceName(key, p), unit: key.startsWith('jewelry:') ? 'gram' : 'keping', amount: tableAmount(table, key)! }));
}

export type PublicLmRow = { type: string; weight: string; sell: string | null; buyback: string | null };
export type PublicGroups = { lm: PublicLmRow[]; jewelry: { label: string; amount: string }[] };

/**
 * The chosen public prices grouped for the website and TV: logam mulia as one row per type and weight with its sell and
 * buyback side (null when that side is not shown), jewelry as one row per karat. Reads only the stored table and the
 * chosen keys, so it works for every saved formula version.
 */
export function publicGroups(table: PriceTable, chosenKeys: string[]): PublicGroups {
	const chosen = new Set(chosenKeys);
	const lm = table.lm.flatMap((type) => table.weights.flatMap((weight, index) => {
		const sell = chosen.has(lmKey('sell', type.typeId, weight)) ? type.sell[index] ?? null : null;
		const buyback = chosen.has(lmKey('buyback', type.typeId, weight)) ? type.buyback[index] ?? null : null;
		return sell || buyback ? [{ type: type.label.trim(), weight: weightLabel(weight), sell, buyback }] : [];
	}));
	const jewelry = table.jewelry.filter((row) => chosen.has(row.key)).map((row) => ({ label: row.label.trim(), amount: row.amount }));
	return { lm, jewelry };
}

/** The one weight every public LM row shares ("1 gr"), named once in the heading, or null when rows differ. */
export function sharedWeight(groups: PublicGroups) {
	const weights = new Set(groups.lm.map((row) => row.weight));
	return weights.size === 1 ? [...weights][0] : null;
}

/**
 * Parameters saved before the sheet layout (16 December 2026, first version: per-gram offsets from the base and signed
 * per-weight adjustments) converted to the same prices in the sheet layout. Anything that cannot be converted exactly
 * gives the sheet's values instead.
 */
export function upgradeParameters(stored: unknown): FormulaParameters {
	const p = stored as Record<string, unknown> & { lmTypes?: Record<string, unknown>[] };
	if (p?.version === 2) return p as unknown as FormulaParameters;
	try {
		const weights = p.weights as string[], types = p.lmTypes as { id: string; label: string; buybackOffset: string; sellOffset: string; sellAdjust: string[] }[];
		if (weights[0] !== '0.5' || weights[1] !== '1' || types[0].buybackOffset !== '0' || types[0].sellOffset !== '0' || types[0].sellAdjust[1] !== '0') return defaultParameters;
		const n = (v: string) => BigInt(v);
		const adjust = (t: (typeof types)[number], j: number) => n(t.sellAdjust[j]);
		const halfGap = (t: (typeof types)[number]) => n(t.sellOffset) + adjust(t, 0) - adjust(types[0], 0);
		if ([adjust(types[0], 0), ...types.map(halfGap)].some((v) => v % 2n !== 0n)) return defaultParameters;
		const next: FormulaParameters = {
			version: 2, jewelryPercent: p.jewelryPercent as string, jewelryRoundTo: p.jewelryRoundTo as string, pureLabel: p.pureLabel as string,
			weights: [...weights], buybackCut: [...(p.buybackAdjust as string[])],
			lmTypes: types.map((t, i) => ({
				id: t.id, label: t.label,
				buybackFrom: i === 0 ? null : types[0].id, buybackMinus: i === 0 ? '0' : (n(t.buybackOffset) - n(types[0].buybackOffset)).toString(),
				halfFrom: i === 0 ? null : types[0].id, halfAmount: i === 0 ? (-adjust(t, 0) / 2n).toString() : (halfGap(t) / 2n).toString(),
				oneGramMinus: i === 0 ? '0' : (adjust(t, 1) - adjust(t, 0)).toString(),
				sellCut: weights.map((_, j) => (j < 2 ? '0' : (adjust(t, j) - adjust(t, 1)).toString()))
			})),
			public: [...(p.public as string[])]
		};
		return parametersProblem(next) ? defaultParameters : next;
	} catch {
		return defaultParameters;
	}
}
