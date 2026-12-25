// Period shortcuts and figures for the Diskon page. Dates are Jakarta calendar dates, YYYY-MM-DD.
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

export type Preset = { key: string; label: string; from: string; to: string };
export function presets(today: string): Preset[] {
	return [
		{ key: 'today', label: 'Hari ini', from: today, to: today },
		{ key: 'week', label: '7 hari', from: shift(today, -6), to: today },
		{ key: 'month', label: 'Bulan ini', from: `${today.slice(0, 8)}01`, to: today }
	];
}

// A share as a percentage with one decimal, "–" when there is nothing to divide by.
export function percent(part: string | bigint, whole: string | bigint) {
	const top = BigInt(part), bottom = BigInt(whole);
	if (bottom <= 0n) return '–';
	const tenths = Number((top * 1000n + bottom / 2n) / bottom);
	return `${(tenths / 10).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

export type Totals = { sales: number; gross: bigint; discounted: number; discount: bigint; discountedGross: bigint; pending: number; pendingDiscount: bigint };
export function totals(people: { sales: number; gross: string; discounted: number; discount: string; discounted_gross: string; pending: number; pending_discount: string }[]): Totals {
	return people.reduce<Totals>((sum, person) => ({
		sales: sum.sales + person.sales, gross: sum.gross + BigInt(person.gross), discounted: sum.discounted + person.discounted, discount: sum.discount + BigInt(person.discount),
		discountedGross: sum.discountedGross + BigInt(person.discounted_gross), pending: sum.pending + person.pending, pendingDiscount: sum.pendingDiscount + BigInt(person.pending_discount)
	}), { sales: 0, gross: 0n, discounted: 0, discount: 0n, discountedGross: 0n, pending: 0, pendingDiscount: 0n });
}
