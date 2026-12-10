import { describe, expect, it } from 'vitest';
import { formatAmount } from './price-format';

describe('TV price format', () => {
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
