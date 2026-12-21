import { describe, expect, it } from 'vitest';
import { formatAmount, formatChange, marketMove } from './price-format';

describe('TV price format', () => {
	it('words a price\'s change from the previous publication, and shows none when it did not move', () => {
		expect(formatChange('20000')).toEqual({ trend: 'up', text: 'naik Rp 20.000' });
		expect(formatChange('-1250000.5')).toEqual({ trend: 'down', text: 'turun Rp 1.250.000,5' });
		expect([formatChange('0'), formatChange('-0.0'), formatChange(undefined), formatChange('abc')]).toEqual([null, null, null, null]);
	});
	it('words a market price\'s move with its share of the value before', () => {
		expect(marketMove('1712400', '12300')).toEqual({ trend: 'up', amount: 'Rp 12.300', percent: '0,72%' });
		expect(marketMove('2351000', '-8000')).toEqual({ trend: 'down', amount: 'Rp 8.000', percent: '0,34%' });
		expect(marketMove('2180000', '0')).toEqual({ trend: 'flat', amount: 'Tetap', percent: '' });
		expect([marketMove('2180000', undefined), marketMove('2180000', '1.5'), marketMove('abc', '100')]).toEqual([null, null, null]);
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
