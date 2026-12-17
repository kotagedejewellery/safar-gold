import { describe, expect, it } from 'vitest';
import { holdLimitMs, holding, nextStep, queueStep, slideAt } from './slides';

describe('TV slides', () => {
	it('turns queue, price 1, queue, price 2, … and stays on the queue without prices', () => {
		const shown = [0, 1, 2, 3, 4].map((step) => slideAt(step, 2));
		expect(shown).toEqual([{ kind: 'queue' }, { kind: 'price', index: 0 }, { kind: 'queue' }, { kind: 'price', index: 1 }, { kind: 'queue' }]);
		expect([0, 1, 2, 3].map((step) => nextStep(step, 2))).toEqual([1, 2, 3, 0]);
		expect(slideAt(1, 0)).toEqual({ kind: 'queue' });
		expect(nextStep(5, 0)).toBe(0);
	});
	it('goes to the queue slide after the price slide on screen for a call', () => {
		expect(queueStep(2, 2)).toBe(2);
		expect(queueStep(1, 2)).toBe(2);
		expect(queueStep(3, 2)).toBe(0);
	});
	it('holds while a held call is not yet in service, for at most two minutes', () => {
		const hold = { since: 0, lanes: { lm: '12' } };
		expect(holding(hold, { lm: { key: '12', inService: false } }, 1000)).toBe(true);
		expect(holding(hold, { lm: { key: '12', inService: true } }, 1000)).toBe(false);
		expect(holding(hold, { lm: { key: '13', inService: false } }, 1000)).toBe(false);
		expect(holding(hold, { lm: undefined }, 1000)).toBe(false);
		expect(holding(hold, { lm: { key: '12', inService: false } }, holdLimitMs)).toBe(false);
		expect(holding({ since: 0, lanes: { lm: '12', perhiasan: '4' } }, { lm: { key: '12', inService: true }, perhiasan: { key: '4', inService: false } }, 1000)).toBe(true);
		expect(holding(null, {}, 0)).toBe(false);
	});
});
