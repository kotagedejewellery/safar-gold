import { describe, expect, it } from 'vitest';
import { computePriceTable, defaultParameters, inputsProblem, parametersProblem, publicEntries, publicGroups, upgradeParameters, type FormulaParameters } from './reference-price-formula';

// The sheet's own example (tab RUMUS): B4 2.100.000, K24* 1.800.000, D9 2.900.000, M18 2.980.000.
const inputs = { jewelryBuyback: '2100000', jewelryPure: '1800000', lmBuyback: '2900000', lmSell: '2980000' };
const clone = (): FormulaParameters => JSON.parse(JSON.stringify(defaultParameters));

describe('reference price formula', () => {
	const table = computePriceTable(inputs, defaultParameters);
	it('prices jewelry buyback as CEILING(karat/24 × base × 80%, 1000), with K24 99,99% typed by hand', () => {
		expect(table.jewelry.map((row) => [row.label, row.percent, row.amount])).toEqual([
			['K24 99,99%', '', '1800000'], ['K24', '100,00%', '1680000'], ['K23', '95,83%', '1610000'], ['K22', '91,67%', '1540000'], ['K21', '87,50%', '1470000'], ['K20', '83,33%', '1400000'],
			['K19', '79,17%', '1330000'], ['K18', '75,00%', '1260000'], ['K17', '70,83%', '1190000'], ['K16', '66,67%', '1120000'], ['K15', '62,50%', '1050000'], ['K14', '58,33%', '980000'],
			['K13', '54,17%', '910000'], ['K12', '50,00%', '840000'], ['K11', '45,83%', '770000'], ['K10', '41,67%', '700000'], ['K9', '37,50%', '630000'], ['K8', '33,33%', '560000'], ['K7', '29,17%', '490000'], ['K6', '25,00%', '420000']
		]);
	});
	it('chains the buyback per gram as the sheet does (D9:D12)', () => {
		expect(table.lm.map((type) => type.buybackPerGram)).toEqual(['2900000', '2775000', '2675000', '2475000']);
	});
	it('reproduces the sheet buyback table (L4:P12) for every type and weight', () => {
		expect(table.lm.map((type) => type.buyback)).toEqual([
			['1450000', '2900000', '5800000', '8700000', '14250000', '27700000', '68750000', '137500000', '275000000'],
			['1387500', '2775000', '5550000', '8325000', '13625000', '26450000', '65625000', '131250000', '262500000'],
			['1337500', '2675000', '5350000', '8025000', '13125000', '25450000', '63125000', '126250000', '252500000'],
			['1237500', '2475000', '4950000', '7425000', '12125000', '23450000', '58125000', '116250000', '232500000']
		]);
	});
	it('reproduces the sheet sell table (L17:P25) for every type and weight', () => {
		expect(table.lm.map((type) => type.sell)).toEqual([
			['1615000', '2980000', '5860000', '8490000', '13950000', '27400000', '68500000', '137000000', '273500000'],
			['1605000', '2890000', '5540000', '8160000', '13600000', '26500000', '66000000', '132000000', '264000000'],
			['1590000', '2860000', '5480000', '8070000', '13450000', '26200000', '65250000', '130500000', '261000000'],
			['1440000', '2560000', '4880000', '7170000', '11950000', '23200000', '57750000', '115500000', '231000000']
		]);
	});
	it('follows a daily change and keeps a half rupiah for 0,5 gram', () => {
		const up = computePriceTable({ ...inputs, lmBuyback: '2900001', lmSell: '2980001', jewelryBuyback: '2125000' }, defaultParameters);
		expect(up.lm[0].buyback[0]).toBe('1450000.5');
		expect(up.lm[0].sell[0]).toBe('1615000.5');
		expect(up.jewelry.find((row) => row.label === 'K18')!.amount).toBe('1275000');
	});
	it('lists the chosen public prices in a fixed order with names and units', () => {
		const entries = publicEntries(table, defaultParameters);
		expect(entries).toHaveLength(16);
		expect(entries[0]).toEqual({ name: 'Jual LM RM 2024–2025 1 gr', unit: 'keping', amount: '2980000' });
		expect(entries[7]).toEqual({ name: 'Buyback LM Lainnya 1 gr', unit: 'keping', amount: '2475000' });
		expect(entries[8]).toEqual({ name: 'Buyback perhiasan K24 99,99%', unit: 'gram', amount: '1800000' });
		expect(entries.at(-1)).toEqual({ name: 'Buyback perhiasan K16', unit: 'gram', amount: '1120000' });
	});
	it('groups the chosen public prices for the website and TV', () => {
		const groups = publicGroups(table, defaultParameters.public);
		expect(groups.lm).toEqual([
			{ type: 'RM 2024–2025', weight: '1 gr', sell: '2980000', buyback: '2900000' },
			{ type: '2023 ke bawah', weight: '1 gr', sell: '2890000', buyback: '2775000' },
			{ type: 'Retro', weight: '1 gr', sell: '2860000', buyback: '2675000' },
			{ type: 'Lainnya', weight: '1 gr', sell: '2560000', buyback: '2475000' }
		]);
		expect(groups.jewelry.map((row) => row.label)).toEqual(['K24 99,99%', 'K24', 'K23', 'K22', 'K20', 'K18', 'K17', 'K16']);
		expect(groups.jewelry[0].amount).toBe('1800000');
		const some = publicGroups(table, ['buyback:retro:5', 'sell:rm:0.5']);
		expect(some).toEqual({ lm: [{ type: 'RM 2024–2025', weight: '0,5 gr', sell: '1615000', buyback: null }, { type: 'Retro', weight: '5 gr', sell: null, buyback: '13125000' }], jewelry: [] });
	});
	it('rejects unusable inputs, parameters and non-positive results', () => {
		for (const value of ['0', '-1', '2.5', '1.000', '', 'abc']) expect(inputsProblem({ ...inputs, lmSell: value })).not.toBeNull();
		expect(parametersProblem(defaultParameters)).toBeNull();
		const cases: ((p: FormulaParameters) => void)[] = [
			(p) => { p.jewelryPercent = '0'; }, (p) => { p.jewelryPercent = '101'; }, (p) => { p.jewelryRoundTo = '0'; },
			(p) => { p.weights[1] = '2'; }, (p) => { p.weights[2] = '1'; }, (p) => { p.weights[2] = '0.75'; }, (p) => { p.buybackCut.pop(); },
			(p) => { p.lmTypes[1].label = p.lmTypes[0].label; }, (p) => { p.lmTypes[0].sellCut[3] = '-1'; },
			(p) => { p.lmTypes[1].buybackFrom = 'lain'; }, (p) => { p.lmTypes[0].halfFrom = 'rm'; },
			(p) => { p.public = []; }, (p) => { p.public.push('sell:none:1'); }, (p) => { p.public = [...p.public, ...p.public]; }
		];
		for (const change of cases) { const p = clone(); change(p); expect(parametersProblem(p)).not.toBeNull(); }
		const tooMany = clone(); tooMany.public = [...tooMany.public, 'jewelry:K6', 'jewelry:K7', 'jewelry:K8', 'jewelry:K9', 'jewelry:K10'];
		expect(parametersProblem(tooMany)).toContain('20');
		expect(() => computePriceTable({ ...inputs, lmSell: '200000' }, defaultParameters)).toThrow('0 atau negatif');
	});
	it('converts parameters saved in the first layout to the same prices', () => {
		const first = {
			jewelryPercent: '80', jewelryRoundTo: '1000', pureLabel: 'K24 99,99%', weights: defaultParameters.weights,
			buybackAdjust: ['0', '0', '0', '0', '50000', '130000', '150000', '150000', '150000'],
			lmTypes: [
				{ id: 'rm', label: 'LM Antam 2025–2026', buybackOffset: '0', sellOffset: '0', sellAdjust: ['-250000', '0', '50000', '150000', '190000', '240000', '240000', '240000', '245000'] },
				{ id: 'lama', label: 'LM Antam 2024 ke bawah', buybackOffset: '125000', sellOffset: '90000', sellAdjust: ['-320000', '0', '120000', '170000', '170000', '240000', '250000', '250000', '250000'] },
				{ id: 'retro', label: 'LM Antam Retro', buybackOffset: '225000', sellOffset: '120000', sellAdjust: ['-320000', '0', '120000', '170000', '170000', '240000', '250000', '250000', '250000'] },
				{ id: 'lain', label: 'LM lainnya 99,9%', buybackOffset: '425000', sellOffset: '420000', sellAdjust: ['-320000', '0', '120000', '170000', '170000', '240000', '250000', '250000', '250000'] }
			],
			public: defaultParameters.public
		};
		const upgraded = upgradeParameters(first);
		expect(parametersProblem(upgraded)).toBeNull();
		expect(upgraded.lmTypes[0].label).toBe('LM Antam 2025–2026');
		const again = computePriceTable(inputs, upgraded);
		expect(again.lm.map((t) => [t.sell, t.buyback])).toEqual(table.lm.map((t) => [t.sell, t.buyback]));
		expect(publicEntries(again, upgraded)[0].name).toBe('Jual LM Antam 2025–2026 1 gr');
		expect(upgradeParameters({ weights: ['1'] })).toEqual(defaultParameters);
		expect(upgradeParameters(defaultParameters)).toBe(defaultParameters);
	});
});
