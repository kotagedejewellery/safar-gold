import type { PublicGroups, PublicRow } from '../../lib/reference-price-formula';

export const priceGroups = [
	{ key: 'sell', title: 'Jual logam mulia', unit: 'per keping' },
	{ key: 'buyback', title: 'Buyback logam mulia', unit: 'per gram' },
	{ key: 'jewelry', title: 'Buyback perhiasan', unit: 'per gram' },
	{ key: 'market', title: 'Harga pasar', unit: 'per gram' }
] as const;
/** The TV's lists: Safar's three, and the market rows when "Tampilan harga" puts any on the TV. */
export type TvGroups = PublicGroups & { market?: PublicRow[] };
export type GroupKey = (typeof priceGroups)[number]['key'];
export type PricePage = { key: GroupKey; rows: PublicRow[] }[];

const chunk = <T>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));

/**
 * The TV's pages for a list published from the formula. Tall screens show the groups side by side, up to seven rows of
 * each a page (a group with fewer pages repeats its pages so every column always shows something); short 720p/768p
 * screens show one group at a time, up to eight rows a page (four columns of two).
 */
export function groupPages(groups: TvGroups, short: boolean): PricePage[] {
	const shown = priceGroups.filter((group) => groups[group.key]?.length);
	if (short) return shown.flatMap((group) => chunk(groups[group.key] ?? [], 8).map((rows) => [{ key: group.key, rows }]));
	const pages = shown.map((group) => chunk(groups[group.key] ?? [], 7));
	return Array.from({ length: Math.max(0, ...pages.map((list) => list.length)) }, (_, index) => shown.map((group, i) => ({ key: group.key, rows: pages[i][index % pages[i].length] })));
}
