import type { PublicGroups, PublicRow } from '../../lib/reference-price-formula';

// The TV's price slides, one list at a time in the daily pricelist's style: gold cards, up to twelve a slide. Safar's
// lists first (sell, buyback, jewelry, other prices), then the market rows chosen for the TV in "Tampilan harga".
export const priceGroups = [
	{ key: 'sell', title: 'Jual logam mulia', unit: 'keping' },
	{ key: 'buyback', title: 'Buyback logam mulia', unit: 'gram' },
	{ key: 'jewelry', title: 'Buyback perhiasan', unit: 'gram' },
	{ key: 'other', title: 'Buyback & jasa lainnya', unit: 'gram' },
	{ key: 'market', title: 'Harga pasar', unit: 'gram' },
	{ key: 'list', title: 'Harga acuan', unit: '' }
] as const;
export type GroupKey = (typeof priceGroups)[number]['key'];
/** `change`: the amount's change from the previous publication (Safar's lists only), as the API gives it. */
export type SlideRow = { label: string; amount: string; unit: string; change?: string };
export type PriceSlide = { key: GroupKey; title: string; rows: SlideRow[]; page: number; pages: number };
export const cardsPerSlide = 12;
/** The TV's lists: Safar's, and the market rows when "Tampilan harga" puts any on the TV. */
export type TvGroups = PublicGroups & { market?: PublicRow[] };

const chunk = <T>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));

/**
 * The price slides: each list of the publication split into slides of up to twelve cards. A list typed by hand
 * (no groups) shows its entries as one list "Harga acuan", followed by the market rows.
 */
export function priceSlides(groups: TvGroups | null, entries: { name: string; unit: string; amount: string }[], market: PublicRow[] = []): PriceSlide[] {
	const lists: { key: GroupKey; rows: SlideRow[] }[] = groups
		? priceGroups.filter((group) => group.key !== 'list').map((group) => ({ key: group.key, rows: (group.key === 'market' ? market : groups[group.key as keyof TvGroups] ?? []).map((row) => ({ label: row.label, amount: row.amount, unit: row.unit ?? group.unit, ...(row.change ? { change: row.change } : {}) })) }))
		: [{ key: 'list', rows: entries.map((entry) => ({ label: entry.name, amount: entry.amount, unit: entry.unit })) }, { key: 'market', rows: market.map((row) => ({ label: row.label, amount: row.amount, unit: 'gram' })) }];
	return lists.filter((list) => list.rows.length).flatMap((list) => {
		const pages = chunk(list.rows, cardsPerSlide);
		return pages.map((rows, page) => ({ key: list.key, title: priceGroups.find((group) => group.key === list.key)!.title, rows, page, pages: pages.length }));
	});
}

/** Columns for a slide's cards: 3 × 3 for nine, otherwise up to four a row. */
export const slideColumns = (count: number) => (count <= 4 ? count : count <= 6 || count === 9 ? 3 : 4);
