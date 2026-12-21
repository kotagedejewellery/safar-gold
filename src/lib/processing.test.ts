import { describe, expect, it } from 'vitest';
import { estimateGrams, karatLabel, karatWithPercent, readDecimal, subtractDecimals, sumDecimals } from './processing';

describe('processing figures', () => {
	it('estimates fine gold as weight × purity, rounded half up to two decimals', () => {
		// Rows of the handover form: 1,25 g of 10K (41,667%) gives 0,52 g; 4,93 g of 17K (70,833%) gives 3,49 g.
		expect(estimateGrams('1.25', '41.667')).toBe('0.52');
		expect(estimateGrams('4.93', '70.833')).toBe('3.49');
		expect(estimateGrams('2', '75')).toBe('1.5');
		expect(estimateGrams('0.01', '50')).toBe('0.01');
		expect(estimateGrams('0.01', '49.9')).toBe('0');
		expect(estimateGrams('100', '99.99')).toBe('99.99');
	});
	it('reads typed decimals with a comma or a dot, within the allowed decimals', () => {
		expect(['2,5', ' 41.70 ', '0012', '1,23456', 'abc', '', '1.2.3', '-1'].map((value) => readDecimal(value, 4))).toEqual(['2.5', '41.7', '12', null, null, null, null, null]);
	});
	it('adds and subtracts exactly, and names the karat a purity stands for', () => {
		expect(sumDecimals(['0.1', '0.2', '1.25'])).toBe('1.55');
		expect(sumDecimals([])).toBe('0');
		expect(subtractDecimals('27.9', '28.21')).toBe('-0.31');
		expect(subtractDecimals('28.21', '28.21')).toBe('0');
		expect(['75', '41.7', '99.99', '58.5'].map(karatLabel)).toEqual(['K18', 'K10', 'K24 99,99%', 'K14']);
		// The ranges of Harga acuan, not rounding: 74% and 74,999% are K17 (70,83%–74,99%), though they round to K18.
		expect(['74', '74.999', '75.00', '99.98', '99.9', '99.89', '25', '24.999', '100'].map(karatLabel)).toEqual(['K17', 'K17', 'K18', 'K24', 'K24', 'K23', 'K6', 'Di bawah K6', 'K24 99,99%']);
		// Fine gold at 99,99% reads once; any other percentage follows its karat.
		expect([karatWithPercent('99.99', '99,99'), karatWithPercent('99.995', '99,995'), karatWithPercent('41.7', '41,7')]).toEqual(['K24 99,99%', 'K24 99,99% · 99,995%', 'K10 · 41,7%']);
	});
});
