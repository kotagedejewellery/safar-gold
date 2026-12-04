import { describe, expect, it } from 'vitest';
import { nextPriceIndex } from './price-rotation';

describe('price rotation', () => {
	it('cycles through every published price and handles an empty list', () => {
		let index = 0;
		const seen = new Set([index]);
		for (let i = 1; i < 20; i++) { index = nextPriceIndex(index, 20); seen.add(index); }
		expect(seen.size).toBe(20);
		expect(nextPriceIndex(index, 20)).toBe(0);
		expect(nextPriceIndex(0, 1)).toBe(0);
		expect(nextPriceIndex(0, 0)).toBe(0);
	});
});
