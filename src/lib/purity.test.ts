import { describe, expect, it } from 'vitest';
import { validPurity } from './purity';

describe('XRF purity validation', () => {
	it('accepts exact percentages from zero to one hundred without floating-point conversion', () => {
		for (const value of ['0', '000.000', '75,1234567890123456789', '99.999999999999999999', '100.000', '00100']) expect(validPurity(value)).toBe(true);
		for (const value of ['', '-1', '101', '100.000000000000000001', '1e2', 'NaN', '1.2.3', '1'.repeat(101)]) expect(validPurity(value)).toBe(false);
	});
});
