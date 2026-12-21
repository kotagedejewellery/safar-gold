import { describe, expect, it } from 'vitest';
import { recommendedTexts } from './recommended-texts';
import { akadPlaceholders, purchaseAkadPlaceholders } from './akad';

const used = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);

describe('recommended texts', () => {
	it('fill the akad only with the placeholders each akad offers, and keep the other texts free of placeholders', () => {
		expect(new Set(used(recommendedTexts.akad))).toEqual(new Set(akadPlaceholders));
		expect(new Set(used(recommendedTexts.akad_buy))).toEqual(new Set(purchaseAkadPlaceholders));
		expect(used(recommendedTexts.inspection)).toEqual([]);
		expect(used(recommendedTexts.declaration)).toEqual([]);
		for (const text of Object.values(recommendedTexts)) expect(text.length).toBeLessThanOrEqual(6000);
	});
});
