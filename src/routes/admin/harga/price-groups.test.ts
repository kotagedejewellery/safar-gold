import { describe, expect, it } from 'vitest';
import { byKey, changeOf, changeSummary, groupEntries, summaryText, type Entry } from './price-groups';

const entry = (name: string, amount: string, unit = 'gram'): Entry => ({ name, unit, amount });

describe('Harga acuan price groups', () => {
	it('groups a published list as the daily sheet, by name, keeping its order and dropping empty groups', () => {
		const groups = groupEntries([
			entry('Jual LM 0,5 gr', '1362500', 'keping'), entry('Jual LM 1 gr', '2550000', 'keping'),
			entry('Buyback LM RM 1-2 gr', '2200000'), entry('Buyback perhiasan K24 99,99%', '1800000'), entry('Buyback perhiasan K24', '1680000'),
			entry('Jasa lab XRF', '50000', 'tes'), entry('Buyback palladium', '900000')
		]);
		expect(groups.map((group) => [group.id, group.unit, group.rows.map((row) => row.label)])).toEqual([
			['sell', 'keping', ['0,5 gr', '1 gr']],
			['buyback', 'gram', ['RM 1-2 gr']],
			['jewelry', 'gram', ['K24 99,99%', 'K24']],
			// Units differ in Lainnya, so each row shows its own.
			['other', null, ['Jasa lab XRF', 'Buyback palladium']]
		]);
		// A list typed by hand before the daily sheet lands in Lainnya; a bare prefix is not a group row.
		expect(groupEntries([entry('Emas Antam 1 gram', '1000'), entry('Jual LM ', '5')]).map((group) => group.id)).toEqual(['other']);
		expect(groupEntries([])).toEqual([]);
	});

	it('compares each price with the same name and unit in an earlier list, exactly', () => {
		const before = byKey([entry('Jual LM 1 gr', '2550000', 'keping'), entry('Buyback perhiasan K24', '1680000'), entry('Lama', '10'), entry('Desimal', '123.450')]);
		expect(changeOf(entry('Jual LM 1 gr', '2570000', 'keping'), before)).toEqual({ tone: 'up', before: '2550000', text: '20.000' });
		expect(changeOf(entry('buyback perhiasan k24 ', '1670000'), before)).toEqual({ tone: 'down', before: '1680000', text: '10.000' });
		expect(changeOf(entry('Desimal', '123.45'), before)).toMatchObject({ tone: 'same' });
		// The same name with another unit, or a new name, is new.
		expect(changeOf(entry('Jual LM 1 gr', '2550000', 'gram'), before)).toEqual({ tone: 'new', before: null, text: '' });
		expect(changeOf(entry('Baru', '1'), before).tone).toBe('new');
	});

	it('summarizes how a list moved from the one before it', () => {
		const earlier = [entry('A', '100'), entry('B', '100'), entry('C', '100'), entry('D', '100')];
		const counts = changeSummary([entry('A', '120'), entry('B', '90'), entry('C', '100'), entry('E', '5')], earlier);
		expect(counts).toEqual({ up: 1, down: 1, same: 1, new: 1, removed: 1 });
		expect(summaryText(counts)).toBe('1 naik · 1 turun · 1 baru · 1 tidak tampil lagi');
		expect(summaryText(changeSummary(earlier, earlier))).toBe('Tidak ada perubahan');
	});
});
