import { describe, expect, it } from 'vitest';
import { groupPages } from './price-pages';
import { sharedWeight } from '../../lib/reference-price-formula';

const lm = (count: number, weight = '1 gr') => Array.from({ length: count }, (_, index) => ({ type: `Jenis ${index + 1}`, weight, sell: '2980000', buyback: '2900000' }));
const jewelry = (count: number) => Array.from({ length: count }, (_, index) => ({ label: `K${24 - index}`, amount: '1680000' }));

describe('TV price pages', () => {
	it('shows the default list (4 LM types, 8 karats) on one page side by side, and as two pages on short screens', () => {
		const groups = { lm: lm(4), jewelry: jewelry(8) };
		expect(groupPages(groups, false)).toEqual([{ lm: groups.lm, jewelry: groups.jewelry }]);
		expect(groupPages(groups, true)).toEqual([{ lm: groups.lm, jewelry: null }, { lm: null, jewelry: groups.jewelry }]);
	});
	it('pages long groups and repeats the shorter side', () => {
		const groups = { lm: lm(7), jewelry: jewelry(3) };
		const pages = groupPages(groups, false);
		expect(pages.map((page) => [page.lm?.length, page.jewelry?.length])).toEqual([[5, 3], [2, 3]]);
		expect(groupPages(groups, true).map((page) => [page.lm?.length ?? 0, page.jewelry?.length ?? 0])).toEqual([[4, 0], [3, 0], [0, 3]]);
	});
	it('leaves out an empty group', () => {
		expect(groupPages({ lm: [], jewelry: jewelry(2) }, false)).toEqual([{ lm: null, jewelry: jewelry(2) }]);
		expect(groupPages({ lm: [], jewelry: [] }, false)).toEqual([]);
	});
	it('names the weight once only when every LM row shares it', () => {
		expect(sharedWeight({ lm: lm(3), jewelry: [] })).toBe('1 gr');
		expect(sharedWeight({ lm: [...lm(1), ...lm(1, '5 gr')], jewelry: [] })).toBeNull();
	});
});
