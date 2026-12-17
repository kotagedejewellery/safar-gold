import { describe, expect, it } from 'vitest';
import { formatAmount, formatChange } from './price-format';

describe('TV price format', () => {
	it('words a price\'s change from the previous publication, and shows none when it did not move', () => {
		expect(formatChange('20000')).toEqual({ trend: 'up', text: 'naik Rp 20.000' });
		expect(formatChange('-1250000.5')).toEqual({ trend: 'down', text: 'turun Rp 1.250.000,5' });
		expect([formatChange('0'), formatChange('-0.0'), formatChange(undefined), formatChange('abc')]).toEqual([null, null, null, null]);
	});
	it('groups rupiah digits and keeps the published decimals', () => {
		expect(formatAmount('2813000')).toBe('2.813.000');
		expect(formatAmount('950')).toBe('950');
		expect(formatAmount('1250000.5')).toBe('1.250.000,5');
		expect(formatAmount('1250000,25')).toBe('1.250.000,25');
		expect(formatAmount('0012000')).toBe('12.000');
		expect(formatAmount('9'.repeat(30))).toBe('999.'.repeat(9) + '999');
		expect(formatAmount('abc')).toBe('abc');
	});
});
