import { describe, expect, it } from 'vitest';
import { percent, presets, totals } from './discount-format';

describe('Diskon page figures', () => {
	it('builds the period shortcuts from the Jakarta date', () => {
		expect(presets('2026-12-03')).toEqual([
			{ key: 'today', label: 'Hari ini', from: '2026-12-03', to: '2026-12-03' },
			{ key: 'week', label: '7 hari', from: '2026-11-27', to: '2026-12-03' },
			{ key: 'month', label: 'Bulan ini', from: '2026-12-01', to: '2026-12-03' }
		]);
	});
	it('rounds shares to one decimal and shows a dash without a base', () => {
		expect(percent('13000', '8413000')).toBe('0,2%');
		expect(percent('100000', '4250000')).toBe('2,4%');
		expect(percent('1', '3')).toBe('33,3%');
		expect(percent('5', '0')).toBe('–');
	});
	it('adds the CS rows together', () => {
		const row = { sales: 2, gross: '5000000', discounted: 1, discount: '50000', discounted_gross: '3000000', pending: 1, pending_discount: '10000' };
		expect(totals([row, row])).toEqual({ sales: 4, gross: 10000000n, discounted: 2, discount: 100000n, discountedGross: 6000000n, pending: 2, pendingDiscount: 20000n });
	});
});
