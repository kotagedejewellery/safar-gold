// Weights, purities and their sums for Barang masuk and Serah terima pengolahan, computed exactly on decimal strings
// (never floating point): the same figures on the page, in the stored handover and on its PDF.
import { karats } from './reference-price-formula';

const decimalPattern = /^(\d+)(?:\.(\d+))?$/;
const scaled = (value: string) => {
	const match = decimalPattern.exec(value.trim());
	if (!match) throw new Error(`Invalid decimal: ${value}`);
	return { digits: BigInt(`${match[1]}${match[2] ?? ''}`), scale: (match[2] ?? '').length };
};
const pow10 = (n: number) => 10n ** BigInt(n);
const text = (digits: bigint, scale: number) => {
	const negative = digits < 0n, abs = negative ? -digits : digits;
	const whole = (abs / pow10(scale)).toString(), part = scale ? (abs % pow10(scale)).toString().padStart(scale, '0').replace(/0+$/, '') : '';
	return `${negative ? '-' : ''}${whole}${part ? `.${part}` : ''}`;
};

/** A typed weight or purity ("2,5", "41.7") as a plain decimal string, or null when it is not one. */
export function readDecimal(value: string, maxScale: number): string | null {
	const normal = value.trim().replace(',', '.');
	const match = /^(\d{1,6})(?:\.(\d+))?$/.exec(normal);
	if (!match || (match[2] ?? '').length > maxScale) return null;
	const { digits, scale } = scaled(normal);
	return text(digits, scale);
}

/**
 * Estimated fine gold of an item: weight × purity / 100, rounded half up to two decimals (as on the handover form,
 * e.g. 1,25 gram at 41,7% gives 0,52 gram).
 */
export function estimateGrams(weight: string, purity: string) {
	const w = scaled(weight), p = scaled(purity);
	const product = w.digits * p.digits, divisor = pow10(w.scale + p.scale);
	const quotient = product / divisor, remainder = product % divisor;
	return text(quotient + (2n * remainder >= divisor ? 1n : 0n), 2);
}

/** The exact sum of decimal strings. */
export function sumDecimals(values: string[]) {
	const parts = values.map(scaled), scale = Math.max(0, ...parts.map((part) => part.scale));
	return text(parts.reduce((total, part) => total + part.digits * pow10(scale - part.scale), 0n), scale);
}

/** a − b, exactly (negative when b is larger). */
export function subtractDecimals(a: string, b: string) {
	const x = scaled(a), y = scaled(b), scale = Math.max(x.scale, y.scale);
	return text(x.digits * pow10(scale - x.scale) - y.digits * pow10(scale - y.scale), scale);
}

export type KaratGroup = { key: string; label: string; rank: number };
/** The groups of Harga acuan, highest first: K24 99,99% (fine gold), K24 down to K6, then anything below K6. */
export const karatGroups: KaratGroup[] = [
	{ key: 'pure', label: 'K24 99,99%', rank: 25 },
	...karats.map(({ karat }) => ({ key: `K${karat}`, label: `K${karat}`, rank: karat })),
	{ key: 'below', label: 'Di bawah K6', rank: 0 }
];
// Lowest purity (in hundredths of a percent) of each karat, from the ranges of Harga acuan ("75,00%–79,16%" is K18).
const lowest = karats.map(({ karat, purity }) => ({ karat, from: Number(purity.split('%')[0].replace(',', '')) }));
/**
 * The Harga acuan group a measured purity falls in: 99,99% and above is fine gold, otherwise the karat whose range holds
 * it (74,99% is K17, 75% is K18), and below 25% is under K6. The same grouping as the jewelry buyback prices.
 */
export function karatGroup(purity: string): KaratGroup {
	const { digits, scale } = scaled(purity);
	const hundredths = Number(scale <= 2 ? digits * pow10(2 - scale) : digits / pow10(scale - 2));
	if (hundredths >= 9999) return karatGroups[0];
	const karat = lowest.find((entry) => hundredths >= entry.from)?.karat;
	return karatGroups.find((group) => group.key === (karat ? `K${karat}` : 'below'))!;
}
/** The karat a measured purity stands for, for reading beside the percentage. */
export const karatLabel = (purity: string) => karatGroup(purity).label;
/** The karat with the measured percentage typed out ("K10 · 41,7%"); fine gold at 99,99% reads once ("K24 99,99%"). */
export const karatWithPercent = (purity: string, percent: string) => { const label = karatLabel(purity), text = `${percent}%`; return label.endsWith(` ${text}`) ? label : `${label} · ${text}`; };
