import { describe, expect, it } from 'vitest';
import { groupPages } from './price-pages';

const rows = (count: number, prefix: string) => Array.from({ length: count }, (_, index) => ({ label: `${prefix}${index + 1}`, amount: '2550000' }));
const sizes = (pages: ReturnType<typeof groupPages>) => pages.map((page) => page.map((group) => `${group.key}:${group.rows.length}`).join(' '));

describe('TV price pages', () => {
	it('shows the default list (6 sell, 7 buyback, 7 karats) side by side on one page, one group at a time on short screens', () => {
		const groups = { sell: rows(6, 'S'), buyback: rows(7, 'B'), jewelry: rows(7, 'K') };
		expect(sizes(groupPages(groups, false))).toEqual(['sell:6 buyback:7 jewelry:7']);
		expect(sizes(groupPages(groups, true))).toEqual(['sell:6', 'buyback:7', 'jewelry:7']);
	});
	it('repeats the pages of a shorter group and pages long groups', () => {
		const groups = { sell: rows(12, 'S'), buyback: rows(3, 'B'), jewelry: [] };
		const pages = groupPages(groups, false);
		expect(sizes(pages)).toEqual(['sell:7 buyback:3', 'sell:5 buyback:3']);
		expect(pages[1][0].rows[0].label).toBe('S8');
		expect(sizes(groupPages(groups, true))).toEqual(['sell:8', 'sell:4', 'buyback:3']);
	});
	it('leaves out empty groups', () => {
		expect(groupPages({ sell: [], buyback: [], jewelry: [] }, false)).toEqual([]);
		expect(sizes(groupPages({ sell: [], buyback: [], jewelry: rows(2, 'K') }, false))).toEqual(['jewelry:2']);
	});
	it('adds the market rows chosen for the TV as a fourth list', () => {
		const groups = { sell: rows(6, 'S'), buyback: rows(7, 'B'), jewelry: rows(7, 'K'), market: rows(2, 'M') };
		expect(sizes(groupPages(groups, false))).toEqual(['sell:6 buyback:7 jewelry:7 market:2']);
		expect(sizes(groupPages(groups, true))).toEqual(['sell:6', 'buyback:7', 'jewelry:7', 'market:2']);
		expect(sizes(groupPages({ ...groups, market: [] }, false))).toEqual(['sell:6 buyback:7 jewelry:7']);
	});
});
