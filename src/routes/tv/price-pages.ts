import type { PublicGroups } from '../../lib/reference-price-formula';

export type PricePage = { lm: PublicGroups['lm'] | null; jewelry: PublicGroups['jewelry'] | null };

const chunk = <T>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));

/**
 * The TV's pages for a list published from the formula. Tall screens show logam mulia and jewelry side by side
 * (up to five LM rows and ten karats a page); short 720p/768p screens show one group at a time (four LM rows or eight
 * karats a page). A group with fewer pages than the other repeats its pages so both sides always show something.
 */
export function groupPages(groups: PublicGroups, short: boolean): PricePage[] {
	const lm = chunk(groups.lm, short ? 4 : 5), jewelry = chunk(groups.jewelry, short ? 8 : 10);
	if (short) return [...lm.map((rows) => ({ lm: rows, jewelry: null })), ...jewelry.map((rows) => ({ lm: null, jewelry: rows }))];
	return Array.from({ length: Math.max(lm.length, jewelry.length) }, (_, index) => ({
		lm: lm.length ? lm[index % lm.length] : null,
		jewelry: jewelry.length ? jewelry[index % jewelry.length] : null
	}));
}
