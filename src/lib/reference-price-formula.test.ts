import { describe, expect, it } from 'vitest';
import { allKeys, amountDifference, chosenEntries, computePriceTable, defaultInputs, defaultParameters, inputsProblem, parametersProblem, publicEntries, publicGroups, upgradeParameters, type FormulaParameters } from './reference-price-formula';

// The daily sheet ("Harga beli Safar Gold", Rabu, 26 Agustus 2026): buyback base 2.100.000, K24* 1.800.000, the sell
// prices per gram per weight and the buyback per gram per row ("after" columns).
const inputs = defaultInputs;
const clone = (): FormulaParameters => JSON.parse(JSON.stringify(defaultParameters));

describe('reference price formula', () => {
	const table = computePriceTable(inputs, defaultParameters);
	it('prices jewelry buyback as CEILING(karat/24 × base × 80%, 1000), with K24 99,99% typed by hand', () => {
		expect(table.jewelry.map((row) => [row.label, row.purity, row.amount])).toEqual([
			['K24 99,99%', '99,99%', '1800000'], ['K24', '99,90%–99,98%', '1680000'], ['K23', '95,83%–99,89%', '1610000'], ['K22', '91,67%–95,82%', '1540000'], ['K21', '87,50%–91,66%', '1470000'], ['K20', '83,33%–87,49%', '1400000'],
			['K19', '79,17%–83,32%', '1330000'], ['K18', '75,00%–79,16%', '1260000'], ['K17', '70,83%–74,99%', '1190000'], ['K16', '66,67%–70,82%', '1120000'], ['K15', '62,50%–66,66%', '1050000'], ['K14', '58,33%–62,49%', '980000'],
			['K13', '54,16%–58,32%', '910000'], ['K12', '50,00%–54,15%', '840000'], ['K11', '45,83%–49,99%', '770000'], ['K10', '41,67%–45,82%', '700000'], ['K9', '37,50%–41,66%', '630000'], ['K8', '33,33%–37,49%', '560000'],
			['K7', '29,16%–33,32%', '490000'], ['K6', '25,00%–29,15%', '420000']
		]);
	});
	it('prices logam mulia sell per piece as per gram × weight (the sheet\'s "after" column)', () => {
		expect(table.sell.map((row) => [row.weight, row.amount])).toEqual([
			['0.5', '1362500'], ['1', '2550000'], ['2', '5080000'], ['3', '7560000'], ['5', '12300000'], ['10', '24500000'], ['25', '60750000'], ['50', '121000000'], ['100', '241000000']
		]);
		const odd = computePriceTable({ ...inputs, sellPerGram: ['2725001', ...inputs.sellPerGram.slice(1)] }, defaultParameters);
		expect(odd.sell[0].amount).toBe('1362500.5');
	});
	it('keeps logam mulia buyback per gram per row', () => {
		expect(table.buyback.map((row) => [row.label, row.perGram])).toEqual([
			['RM 1-2 gr', '2200000'], ['RM 3-5 gr', '2150000'], ['RM 10-25 gr', '2100000'], ['RM 50-100 gr', '2050000'], ['Non RM', '2000000'], ['Retro', '1950000'], ['Lainnya', '1900000']
		]);
	});
	it('lists and groups the chosen public prices in the sheet\'s order', () => {
		const entries = publicEntries(table, defaultParameters);
		expect(entries).toHaveLength(20);
		expect(entries[0]).toEqual({ name: 'Jual LM 0,5 gr', unit: 'keping', amount: '1362500' });
		expect(entries[6]).toEqual({ name: 'Buyback LM RM 1-2 gr', unit: 'gram', amount: '2200000' });
		expect(entries[12]).toEqual({ name: 'Buyback LM Lainnya', unit: 'gram', amount: '1900000' });
		expect(entries[13]).toEqual({ name: 'Buyback perhiasan K24 99,99%', unit: 'gram', amount: '1800000' });
		const groups = publicGroups(table, defaultParameters.public)!;
		expect(groups.sell.map((row) => row.label)).toEqual(['0,5 gr', '1 gr', '2 gr', '3 gr', '5 gr', '10 gr']);
		expect(groups.buyback[4]).toEqual({ label: 'Non RM', amount: '2000000' });
		expect(groups.jewelry.map((row) => row.label)).toEqual(['K24 99,99%', 'K24', 'K23', 'K22', 'K20', 'K18', 'K17']);
		expect(publicGroups({ jewelry: [], weights: ['1'], lm: [] } as never, ['sell:1'])).toBeNull();
		const tv = publicGroups(table, defaultParameters.tv)!;
		expect([tv.sell.length, tv.buyback.length, tv.jewelry.length]).toEqual([9, 7, 7]);
		// Keys a table does not have (a weight added after it was published) are left out.
		expect(chosenEntries(table, ['sell:7', 'buyback:retro'])).toEqual([{ name: 'Buyback LM Retro', unit: 'gram', amount: '1950000' }]);
	});
	it('rejects unusable inputs and parameters', () => {
		for (const value of ['0', '-1', '2.5', '1.000', '', 'abc']) {
			expect(inputsProblem({ ...inputs, jewelryPure: value }, defaultParameters)).not.toBeNull();
			expect(inputsProblem({ ...inputs, sellPerGram: [value, ...inputs.sellPerGram.slice(1)] }, defaultParameters)).not.toBeNull();
			expect(inputsProblem({ ...inputs, buybackPerGram: [...inputs.buybackPerGram.slice(1), value] }, defaultParameters)).not.toBeNull();
		}
		expect(inputsProblem({ ...inputs, sellPerGram: inputs.sellPerGram.slice(1) }, defaultParameters)).not.toBeNull();
		expect(parametersProblem(defaultParameters)).toBeNull();
		const cases: ((p: FormulaParameters) => void)[] = [
			(p) => { p.jewelryPercent = '0'; }, (p) => { p.jewelryPercent = '101'; }, (p) => { p.jewelryRoundTo = '0'; }, (p) => { p.pureLabel = ' '; },
			(p) => { p.weights[1] = '0.5'; }, (p) => { p.weights[2] = '0.75'; }, (p) => { p.weights[0] = '0'; }, (p) => { p.weights = []; },
			(p) => { p.buybackRows[1].label = p.buybackRows[0].label; }, (p) => { p.buybackRows[0].id = 'X'; }, (p) => { p.buybackRows = []; },
			(p) => { p.public = []; }, (p) => { p.public.push('sell:7'); }, (p) => { p.public = [...p.public, ...p.public]; }, 
			(p) => { p.tv = []; }, (p) => { p.tv.push('sell:7'); }, (p) => { p.tv = [...p.tv, ...p.tv]; }, (p) => { delete (p as Partial<FormulaParameters>).tv; },
			(p) => { p.otherRows[1].label = p.otherRows[0].label; }, (p) => { p.otherRows[0].id = 'X'; }, (p) => { p.otherRows[0].unit = ' '; },
			(p) => { p.otherRows = Array.from({ length: 13 }, (_, i) => ({ id: `l${i}`, label: `Harga ${i}`, unit: 'gram' })); }
		];
		for (const change of cases) { const p = clone(); change(p); expect(parametersProblem(p)).not.toBeNull(); }
		// Any number of known prices may be public, all of them included; other prices may be left empty.
		expect(parametersProblem({ ...clone(), public: allKeys(defaultParameters) })).toBeNull();
		expect(inputsProblem({ ...inputs, otherPrices: ['', '15000', ''] }, defaultParameters)).toBeNull();
		expect(inputsProblem({ ...inputs, otherPrices: undefined }, defaultParameters)).toBeNull();
		for (const value of ['0', '-1', '2.5', 'abc']) expect(inputsProblem({ ...inputs, otherPrices: [value, '', ''] }, defaultParameters)).not.toBeNull();
		expect(inputsProblem({ ...inputs, otherPrices: [''] }, defaultParameters)).not.toBeNull();
	});
	it('prices the other rows typed that day, leaving out the empty ones', () => {
		const priced = computePriceTable({ ...inputs, otherPrices: ['900000', '', '50000'] }, defaultParameters);
		expect(priced.other).toEqual([{ id: 'palladium', label: 'Buyback palladium', unit: 'gram', amount: '900000' }, { id: 'xrf', label: 'Jasa lab XRF logam', unit: 'tes', amount: '50000' }]);
		expect(table.other).toEqual([]);
		expect(chosenEntries(priced, ['other:xrf', 'other:perak', 'sell:1'])).toEqual([{ name: 'Jual LM 1 gr', unit: 'keping', amount: '2550000' }, { name: 'Jasa lab XRF logam', unit: 'tes', amount: '50000' }]);
		expect(publicGroups(priced, defaultParameters.public)!.other).toEqual([{ label: 'Buyback palladium', amount: '900000', unit: 'gram' }, { label: 'Jasa lab XRF logam', amount: '50000', unit: 'tes' }]);
		expect(publicEntries(priced, defaultParameters)).toHaveLength(22);
	});
	it('gives the website rows their change from the previous publication', () => {
		const earlier = computePriceTable({ ...inputs, sellPerGram: ['2700000', '2530000', ...inputs.sellPerGram.slice(2)], otherPrices: ['', '', '45000'] }, defaultParameters);
		const now = computePriceTable({ ...inputs, otherPrices: ['900000', '', '50000'] }, defaultParameters);
		const groups = publicGroups(now, defaultParameters.public, earlier)!;
		// 0,5 gr: 1.362.500 now, 1.350.000 before; 1 gr: 2.550.000 now, 2.530.000 before; unchanged rows say 0.
		expect(groups.sell.slice(0, 3).map((row) => row.change)).toEqual(['12500', '20000', '0']);
		// Palladium had no price before, so it carries no change; XRF went up by 5.000.
		expect(groups.other).toEqual([{ label: 'Buyback palladium', amount: '900000', unit: 'gram' }, { label: 'Jasa lab XRF logam', amount: '50000', unit: 'tes', change: '5000' }]);
		expect(publicGroups(now, defaultParameters.public)!.sell[0]).toEqual({ label: '0,5 gr', amount: '1362500' });
		expect(publicGroups(now, defaultParameters.public, { jewelry: [] } as never)!.sell[0].change).toBeUndefined();
		expect([amountDifference('1362500.5', '1362500'), amountDifference('100', '250'), amountDifference('2', '2.5'), amountDifference('7', '7')]).toEqual(['0.5', '-150', '-0.5', '0']);
	});
	it('carries the jewelry settings of an earlier layout over to the daily sheet\'s rows', () => {
		const earlier = { version: 2, jewelryPercent: '75', jewelryRoundTo: '500', pureLabel: 'Emas murni', weights: ['0.5', '1'], buybackCut: ['0', '0'], lmTypes: [], public: ['jewelry:pure'] };
		expect(upgradeParameters(earlier)).toEqual({ ...defaultParameters, jewelryPercent: '75', jewelryRoundTo: '500', pureLabel: 'Emas murni' });
		expect(upgradeParameters({ version: 1, jewelryPercent: 'x' })).toEqual(defaultParameters);
		expect(upgradeParameters(defaultParameters)).toBe(defaultParameters);
		// Daily-sheet settings saved before the other prices existed get the three default rows.
		const { otherRows: _other, ...withoutOther } = defaultParameters;
		expect(upgradeParameters(withoutOther).otherRows).toEqual(defaultParameters.otherRows);
		// Daily-sheet settings saved before the TV had its own choice get every weight and row and the website's karats.
		const { tv: _tv, ...withoutTv } = defaultParameters;
		expect(upgradeParameters({ ...withoutTv, weights: ['1', '5'], public: ['sell:1', 'jewelry:K18'] }).tv).toEqual(['sell:1', 'sell:5', ...defaultParameters.buybackRows.map((row) => `buyback:${row.id}`), 'jewelry:K18']);
	});
});
