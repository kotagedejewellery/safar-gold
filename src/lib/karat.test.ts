import { describe, expect, it } from 'vitest';
import { karatChoices, karatChoicePercent, karatChoiceText, karatOf } from './karat';

describe('karat choices', () => {
	it('lists Murni then K24 down to K6, each lower bound falling in its own karat', () => {
		expect(karatChoices.map((choice) => choice.value)).toEqual(['pure', ...Array.from({ length: 19 }, (_, index) => `K${24 - index}`), 'below']);
		for (const choice of karatChoices.slice(1, -1)) expect(karatOf(choice.low)).toBe(Number(choice.value.slice(1)));
		expect(karatChoicePercent('pure')).toBe('99.99');
		expect(karatChoicePercent('K17')).toBe('70.83');
		expect(karatChoices.find((choice) => choice.value === 'K17')?.label).toBe('K17 (70,83–74,99%)');
		expect(karatChoicePercent('K5')).toBeNull();
		expect(karatChoiceText('K17')).toBe('17 karat');
		expect(karatChoiceText('pure')).toBe('Murni');
		// Below K6 (owner, 2026-12-24): its lower bound falls in no karat, so the price gives below_range.
		expect(karatChoicePercent('below')).toBe('0.00');
		expect(karatOf('0.00')).toBeNull();
		expect(karatChoiceText('below')).toBe('Di bawah K6');
	});
});
