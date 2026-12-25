import { describe, expect, it } from 'vitest';
import { belowK6, itemPrice } from './item-price';
import type { PriceTable } from './reference-price-formula';

const table: PriceTable = {
	jewelry: [
		{ key: 'jewelry:pure', label: 'K24 99,99%', purity: '99,99%', percent: '', amount: '2000000' },
		{ key: 'jewelry:K24', label: 'K24', purity: '99,90%–99,98%', percent: '80,00%', amount: '1840000' },
		{ key: 'jewelry:K17', label: 'K17', purity: '70,83%–74,99%', percent: '80,00%', amount: '1306000' },
		{ key: 'jewelry:K6', label: 'K6', purity: '25,00%–29,15%', percent: '80,00%', amount: '461000' }
	],
	sell: [],
	buyback: [{ id: 'rm-3-5', label: 'RM 3-5 gr', perGram: '1850001' }]
};

describe('itemPrice', () => {
	it('prices jewelry by the karat of its purity (the reference receipt: 3,55 gr K17)', () => {
		expect(itemPrice({ weight: '3.55', purity: '71.05', buybackKey: null }, table)).toEqual({ ok: true, key: 'jewelry:K17', label: 'Buyback perhiasan K17', karat: 17, per_gram: '1306000', amount: '4636000' });
		expect(itemPrice({ weight: '3,55', purity: '74,99', buybackKey: null }, table)).toMatchObject({ key: 'jewelry:K17' });
	});
	it('rounds every price to the nearest thousand rupiah, a half up (owner, 2026-12-24)', () => {
		// 3,55 × 1.306.000 = 4.636.300 → 4.636.000; 1,50 × 461.000 = 691.500 → 692.000; 1,49 × 461.000 = 686.890 → 687.000.
		expect(itemPrice({ weight: '1.50', purity: '25.00', buybackKey: null }, table)).toMatchObject({ key: 'jewelry:K6', amount: '692000' });
		expect(itemPrice({ weight: '1.49', purity: '25.00', buybackKey: null }, table)).toMatchObject({ amount: '687000' });
		expect(itemPrice({ weight: '0.01', purity: '25.00', buybackKey: null }, table)).toMatchObject({ amount: '5000' });
		// Below Rp500 the nearest thousand is nothing, so there is no price.
		expect(itemPrice({ weight: '0.01', purity: '25.00', buybackKey: null }, { ...table, jewelry: [{ ...table.jewelry[3], amount: '40000' }] })).toEqual({ ok: false, problem: 'no_price' });
	});
	it('uses the K24 99,99% row from 99,99% and the K24 row just below it', () => {
		expect(itemPrice({ weight: '1.00', purity: '99.99', buybackKey: null }, table)).toMatchObject({ key: 'jewelry:pure', karat: 24, amount: '2000000' });
		expect(itemPrice({ weight: '1.00', purity: '99.98', buybackKey: null }, table)).toMatchObject({ key: 'jewelry:K24', amount: '1840000' });
	});
	it('cuts an older purity with more decimals instead of rounding it up a karat', () => {
		expect(itemPrice({ weight: '1.00', purity: '70.829', buybackKey: null }, table)).toMatchObject({ ok: false, problem: 'no_price' });
		expect(itemPrice({ weight: '1.00', purity: '70.839', buybackKey: null }, table)).toMatchObject({ key: 'jewelry:K17' });
	});
	it('gives no automatic price below K6, without a purity, weight, table or price row', () => {
		expect(itemPrice({ weight: '1.00', purity: '24.99', buybackKey: null }, table)).toEqual({ ok: false, problem: 'below_range' });
		expect(belowK6(itemPrice({ weight: '1.00', purity: '24.99', buybackKey: null }, table))).toBe(true);
		expect(belowK6(itemPrice({ weight: '1.00', purity: null, buybackKey: null }, table))).toBe(false);
		expect(itemPrice({ weight: '1.00', purity: null, buybackKey: null }, table)).toEqual({ ok: false, problem: 'no_purity' });
		expect(itemPrice({ weight: null, purity: '71', buybackKey: null }, table)).toEqual({ ok: false, problem: 'no_weight' });
		expect(itemPrice({ weight: '1', purity: '71', buybackKey: null }, null)).toEqual({ ok: false, problem: 'no_table' });
		expect(itemPrice({ weight: '1', purity: '101', buybackKey: null }, table)).toEqual({ ok: false, problem: 'no_purity' });
	});
	it('prices logam mulia by its buyback row, rounded to the nearest thousand rupiah', () => {
		// 3,55 × 1.850.001 = 6.567.503,55 → 6.568.000
		expect(itemPrice({ weight: '3.55', purity: null, buybackKey: 'rm-3-5' }, table)).toEqual({ ok: true, key: 'buyback:rm-3-5', label: 'Buyback LM RM 3-5 gr', karat: null, per_gram: '1850001', amount: '6568000' });
		expect(itemPrice({ weight: '3.55', purity: null, buybackKey: 'retro' }, table)).toMatchObject({ ok: false, problem: 'no_price' });
	});
});
