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
