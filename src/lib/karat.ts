import { karats } from './reference-price-formula';

// Purity percent ("69,58" or "69.58") in hundredths; null when it is not a percent with at most two decimals.
function hundredths(value: string): number | null {
	const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(value.trim());
	if (!match) return null;
	const result = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
	return result <= 10000 ? result : null;
}
const ranges = karats.map(({ karat, purity }) => {
	const [low] = purity.replace(/%/g, '').split('–');
	return { karat, low: hundredths(low)! };
});

/**
 * The karat group a purity falls in, read from Safar's reference price table (K24 99,90% down to K6 25,00%).
 * 99,99% and above reads as 24; below K6, or not a purity, gives null.
 */
export function karatOf(percent: string | null | undefined): number | null {
	if (percent == null) return null;
	const value = hundredths(percent);
	if (value === null) return null;
	return ranges.find((range) => value >= range.low)?.karat ?? null;
}

/**
 * The karat the CS picks as an item's Kadar final (owner, 2026-12-24): Murni or K24 down to K6, the jewelry rows of
 * Harga acuan. It is stored as the karat itself, not as a percent; the price and the processing fine weight read the
 * lower bound of its range (Murni 99,99%), which falls in the same karat.
 */
export const karatChoices: { value: string; label: string; low: string }[] = [
	{ value: 'pure', label: 'Murni (99,99%)', low: '99.99' },
	...karats.map(({ karat, purity }) => ({ value: `K${karat}`, label: `K${karat} (${purity.replace(/%/g, '')}%)`, low: purity.split('–')[0].replace('%', '').replace(',', '.') })),
	// Below K6 Safar does not buy the item (owner, 2026-12-24): its price is Rp 0 and the item leaves the transaction.
	{ value: 'below', label: 'Di bawah K6 (tidak diterima)', low: '0.00' }
];
export const isKaratChoice = (value: unknown): value is string => typeof value === 'string' && karatChoices.some((choice) => choice.value === value);
/** The lower bound of a chosen karat as a percent ("70.83"), what the price and the fine weight are computed from. */
export const karatChoicePercent = (value: string) => karatChoices.find((choice) => choice.value === value)?.low ?? null;
/** A chosen karat as text: "Murni", "17 karat" or "Di bawah K6". */
export const karatChoiceText = (value: string) => value === 'pure' ? 'Murni' : value === 'below' ? 'Di bawah K6' : isKaratChoice(value) ? `${value.slice(1)} karat` : value;
