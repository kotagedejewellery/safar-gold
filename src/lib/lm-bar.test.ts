import { describe, expect, it } from 'vitest';
import { barSize, barWeightLabel, barsFor } from './lm-bar';

describe('drawn logam mulia bar', () => {
	it('sizes the bar from the weight, held at both ends', () => {
		expect(barSize('5', 4)).toEqual({ width: 60, height: 100 });
		expect(barSize('100', 3)).toEqual({ width: 93, height: 165 });
		expect(barSize('0.1', 1)).toEqual({ width: 8, height: 13 });
		expect(barSize('5000', 1)).toEqual({ width: 60, height: 115 });
		const three = barSize('3', 10);
		expect(three.width).toBeGreaterThan(110); expect(three.width).toBeLessThan(150);
		expect(barSize('abc', 1)).toEqual(barSize('5', 1));
	});
	it('labels the weight the Indonesian way', () => {
		expect(barWeightLabel('5')).toBe('5 gr');
		expect(barWeightLabel('0.5')).toBe('0,5 gr');
	});
	it('lists one bar per keping, capped, and counts the rest', () => {
		expect(barsFor([{ weight: '5', quantity: '2' }, { weight: null, quantity: '1' }, { weight: '10', quantity: 1 }])).toEqual({ bars: ['5', '5', '10'], more: 0, total: 3 });
		expect(barsFor([{ weight: '1', quantity: '10' }], 8)).toEqual({ bars: Array(8).fill('1'), more: 2, total: 10 });
		expect(barsFor([{ weight: '1', quantity: null }])).toEqual({ bars: ['1'], more: 0, total: 1 });
	});
});
