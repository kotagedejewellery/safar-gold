import { karatOf } from './karat';
import { buybackKey, karatKey, lmName, pureKey, type PriceTable } from './reference-price-formula';

// The price of one item a customer sells, from a Harga acuan table (specs/modul-cs-pelanggan.md, bagian 4):
// jewelry by the karat its purity falls in ("Buyback perhiasan K17"), logam mulia by the buyback row the CS chose.
// Amount = weight (grams, two decimals) × price per gram, rounded to the nearest thousand rupiah, a half (Rp500) up
// (owner, 2026-12-24): Rp1.712.040 → Rp1.712.000, Rp1.712.500 → Rp1.713.000.

export type PriceInput = { weight: string | null; purity: string | null; buybackKey: string | null };
export type ItemPrice =
	| { ok: true; key: string; label: string; karat: number | null; per_gram: string; amount: string }
	| { ok: false; problem: 'no_table' | 'no_weight' | 'no_purity' | 'below_range' | 'no_price' };

// Two decimals as a whole number of hundredths; more decimals (older XRF notes) are cut, not rounded, so a purity
// never moves up into the next karat. Null when the value is not a positive decimal.
export function hundredthsOf(value: string | null): bigint | null {
	const match = value == null ? null : /^(\d{1,12})(?:[.,](\d+))?$/.exec(value.trim());
	if (!match) return null;
	return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').slice(0, 2).padEnd(2, '0'));
}
const decimal = (value: bigint) => `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;

export function itemPrice(input: PriceInput, table: PriceTable | null): ItemPrice {
	if (!table || !Array.isArray(table.jewelry)) return { ok: false, problem: 'no_table' };
	const weight = hundredthsOf(input.weight);
	if (weight === null || weight <= 0n) return { ok: false, problem: 'no_weight' };
	let key: string, label: string, perGram: string | null | undefined, karat: number | null = null;
	if (input.buybackKey) {
		const row = table.buyback?.find((entry) => buybackKey(entry.id) === buybackKey(input.buybackKey!));
		key = buybackKey(input.buybackKey); label = `Buyback ${lmName(row?.label.trim() ?? input.buybackKey)}`; perGram = row?.perGram;
	} else {
		const purity = hundredthsOf(input.purity);
		if (purity === null || purity > 10000n) return { ok: false, problem: 'no_purity' };
		karat = purity >= 9999n ? 24 : karatOf(decimal(purity));
		if (karat === null) return { ok: false, problem: 'below_range' };
		key = purity >= 9999n ? pureKey : karatKey(karat);
		const row = table.jewelry.find((entry) => entry.key === key);
		label = `Buyback perhiasan ${row?.label.trim() ?? `K${karat}`}`; perGram = row?.amount;
	}
	if (!perGram || !/^\d+$/.test(perGram) || BigInt(perGram) <= 0n) return { ok: false, problem: 'no_price' };
	// weight is in hundredths of a gram, so the product is in hundredths of a rupiah; 100.000 of them make Rp1.000.
	const amount = (weight * BigInt(perGram) + 50000n) / 100000n * 1000n;
	if (amount <= 0n) return { ok: false, problem: 'no_price' };
	return { ok: true, key, label, karat, per_gram: perGram, amount: amount.toString() };
}

/** A jewelry item below K6, which Safar does not buy (owner, 2026-12-24): its price is Rp 0 and it must leave the transaction. */
export const belowK6 = (price: { ok: boolean; problem?: string | null }) => !price.ok && price.problem === 'below_range';

export const priceProblemText: Record<Exclude<ItemPrice, { ok: true }>['problem'], string> = {
	no_table: 'Harga acuan yang berlaku belum memuat tabel harga.',
	no_weight: 'Berat belum dicatat.',
	no_purity: 'Kadar belum diisi.',
	below_range: 'Kadar di bawah K6: Safar tidak menerima barang ini, harganya Rp 0. Keluarkan barang dari transaksi untuk melanjutkan.',
	no_price: 'Harga untuk golongan ini belum ada di Harga acuan.'
};
