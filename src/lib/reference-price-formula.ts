// Safar's reference price formula (tab RUMUS of Safar's pricing sheet, 16 December 2026). Four base prices typed by the
// admin each day drive every price; the parameters below are kept by the admin in Pengaturan rumus. Shared by the admin
// page (live preview) and the server (which recomputes before storing, never trusting the browser's numbers).
// Amounts are whole rupiah held as BigInt; a 0,5 gram price can end in ",5" and is kept exactly.

export type FormulaInputs = { jewelryBuyback: string; jewelryPure: string; lmBuyback: string; lmSell: string };
export type LmType = { id: string; label: string; buybackOffset: string; sellOffset: string; sellAdjust: string[] };
export type FormulaParameters = {
	jewelryPercent: string;
	jewelryRoundTo: string;
	pureLabel: string;
	weights: string[];
	buybackAdjust: string[];
	lmTypes: LmType[];
	public: string[];
};
export type JewelryPrice = { key: string; label: string; purity: string; amount: string };
export type LmPrices = { typeId: string; label: string; sell: string[]; buyback: string[] };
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

// The sheet's values: per-gram gaps between the four LM types and the per-gram adjustment by weight
// (negative adds, as for 0,5 gram, which the sheet prices above half a gram).
export const defaultParameters: FormulaParameters = {
	jewelryPercent: '80',
	jewelryRoundTo: '1000',
	pureLabel: 'K24 99,99%',
	weights: ['0.5', '1', '2', '3', '5', '10', '25', '50', '100'],
	buybackAdjust: ['0', '0', '0', '0', '50000', '130000', '150000', '150000', '150000'],
	lmTypes: [
		{ id: 'rm', label: 'LM Antam 2025–2026', buybackOffset: '0', sellOffset: '0', sellAdjust: ['-250000', '0', '50000', '150000', '190000', '240000', '240000', '240000', '245000'] },
		{ id: 'lama', label: 'LM Antam 2024 ke bawah', buybackOffset: '125000', sellOffset: '90000', sellAdjust: ['-320000', '0', '120000', '170000', '170000', '240000', '250000', '250000', '250000'] },
		{ id: 'retro', label: 'LM Antam Retro', buybackOffset: '225000', sellOffset: '120000', sellAdjust: ['-320000', '0', '120000', '170000', '170000', '240000', '250000', '250000', '250000'] },
		{ id: 'lain', label: 'LM lainnya 99,9%', buybackOffset: '425000', sellOffset: '420000', sellAdjust: ['-320000', '0', '120000', '170000', '170000', '240000', '250000', '250000', '250000'] }
	],
	public: ['sell:rm:1', 'sell:lama:1', 'sell:retro:1', 'sell:lain:1', 'buyback:rm:1', 'buyback:lama:1', 'buyback:retro:1', 'buyback:lain:1', 'jewelry:pure', 'jewelry:K24', 'jewelry:K23', 'jewelry:K22', 'jewelry:K20', 'jewelry:K18', 'jewelry:K17', 'jewelry:K16']
};

const whole = /^\d{1,13}$/;
const signed = /^-?\d{1,11}$/;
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
	if (!p || typeof p !== 'object') return 'Pengaturan rumus tidak terbaca.';
	if (typeof p.jewelryPercent !== 'string' || !percent.test(p.jewelryPercent) || hundredths(p.jewelryPercent) < 1n || hundredths(p.jewelryPercent) > 10000n) return 'Persentase perhiasan harus antara 0,01 dan 100.';
	if (typeof p.jewelryRoundTo !== 'string' || !/^\d{1,7}$/.test(p.jewelryRoundTo) || BigInt(p.jewelryRoundTo) < 1n) return 'Pembulatan perhiasan harus rupiah bulat 1 atau lebih.';
	if (typeof p.pureLabel !== 'string' || !p.pureLabel.trim() || p.pureLabel.trim().length > 40) return 'Nama kadar murni wajib diisi, paling banyak 40 karakter.';
	if (!Array.isArray(p.weights) || p.weights.length < 1 || p.weights.length > 12) return 'Isi 1 sampai 12 berat logam mulia.';
	if (!p.weights.every((w) => typeof w === 'string' && gram.test(w) && tenths(w) > 0n)) return 'Berat ditulis dalam gram, lebih dari 0, paling banyak satu angka desimal (contoh 0.5).';
	if (new Set(p.weights.map((w) => tenths(w))).size !== p.weights.length) return 'Setiap berat hanya boleh ada satu kali.';
	if (!Array.isArray(p.buybackAdjust) || p.buybackAdjust.length !== p.weights.length || !p.buybackAdjust.every((v) => typeof v === 'string' && signed.test(v))) return 'Penyesuaian buyback per berat harus rupiah bulat (boleh negatif).';
	if (!Array.isArray(p.lmTypes) || p.lmTypes.length < 1 || p.lmTypes.length > 6) return 'Isi 1 sampai 6 jenis logam mulia.';
	for (const type of p.lmTypes) {
		if (!type || typeof type.id !== 'string' || !typeId.test(type.id)) return 'Jenis logam mulia tidak terbaca.';
		if (typeof type.label !== 'string' || !type.label.trim() || type.label.trim().length > 60) return 'Nama jenis logam mulia wajib diisi, paling banyak 60 karakter.';
		if (typeof type.buybackOffset !== 'string' || !signed.test(type.buybackOffset) || typeof type.sellOffset !== 'string' || !signed.test(type.sellOffset)) return `Selisih harga "${type.label.trim()}" harus rupiah bulat (boleh negatif).`;
		if (!Array.isArray(type.sellAdjust) || type.sellAdjust.length !== p.weights.length || !type.sellAdjust.every((v) => typeof v === 'string' && signed.test(v))) return `Penyesuaian jual "${type.label.trim()}" per berat harus rupiah bulat (boleh negatif).`;
	}
	if (new Set(p.lmTypes.map((t) => t.id)).size !== p.lmTypes.length) return 'Jenis logam mulia tidak terbaca.';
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
		{ key: pureKey, label: p.pureLabel.trim(), purity: '99,99%', amount: inputs.jewelryPure },
		...karats.map(({ karat, purity }) => {
			const numerator = BigInt(karat) * base * share, denominator = 24n * 10000n * roundTo;
			return { key: karatKey(karat), label: `K${karat}`, purity, amount: (((numerator + denominator - 1n) / denominator) * roundTo).toString() };
		})
	];
	// (per-gram price of the type − adjustment for the weight) × weight.
	const price = (perGram: bigint, adjust: string, weight: string) => (perGram - BigInt(adjust)) * tenths(weight);
	const lm = p.lmTypes.map((type) => {
		const sellPerGram = BigInt(inputs.lmSell) - BigInt(type.sellOffset), buybackPerGram = BigInt(inputs.lmBuyback) - BigInt(type.buybackOffset);
		return {
			typeId: type.id, label: type.label.trim(),
			sell: p.weights.map((w, i) => price(sellPerGram, type.sellAdjust[i], w)),
			buyback: p.weights.map((w, i) => price(buybackPerGram, p.buybackAdjust[i], w))
		};
	});
	if (lm.some((t) => [...t.sell, ...t.buyback].some((v) => v <= 0n))) throw new Error('Rumus menghasilkan harga logam mulia 0 atau negatif. Periksa harga dasar dan selisihnya.');
	return { jewelry, weights: [...p.weights], lm: lm.map((t) => ({ ...t, sell: t.sell.map(rupiahFromTenths), buyback: t.buyback.map(rupiahFromTenths) })) };
}

/** Name of a price for its key, e.g. "Jual LM Antam Retro 1 gr". */
export function priceName(key: string, p: FormulaParameters) {
	if (key === pureKey) return `Buyback perhiasan ${p.pureLabel.trim()}`;
	if (key.startsWith('jewelry:')) return `Buyback perhiasan ${key.slice(8)}`;
	const [side, id, weight] = key.split(':');
	const type = p.lmTypes.find((t) => t.id === id);
	return `${side === 'sell' ? 'Jual' : 'Buyback'} ${type?.label.trim() ?? ''} ${weightLabel(weight)}`;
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
