import { describe, expect, it } from 'vitest';
import { discoverySources, goldOwnerships, joinChoice, maxDetailLength, splitChoice, validChoice } from './intake-options';

describe('intake options', () => {
	it('round-trips options, "Lainnya" details and legacy free text', () => {
		expect(splitChoice('Instagram', discoverySources)).toEqual({ choice: 'Instagram', detail: '' });
		expect(splitChoice('Lainnya: Pameran', discoverySources)).toEqual({ choice: 'Lainnya', detail: 'Pameran' });
		expect(splitChoice('Teman', discoverySources)).toEqual({ choice: 'Lainnya', detail: 'Teman' });
		expect(splitChoice(null, goldOwnerships)).toEqual({ choice: '', detail: '' });
		expect(joinChoice('Warisan', 'ignored')).toBe('Warisan');
		expect(joinChoice('Lainnya', '  Pameran  ')).toBe('Lainnya: Pameran');
		expect(joinChoice('Lainnya', ' ')).toBe('Lainnya');
		expect(joinChoice('', 'x')).toBeNull();
		expect(joinChoice('Lainnya', 'x'.repeat(300))).toHaveLength(309);
		expect(validChoice(joinChoice('Lainnya', 'x'.repeat(maxDetailLength)), discoverySources)).toBe(true);
		expect(validChoice(joinChoice('Lainnya', 'x'.repeat(maxDetailLength + 1)), discoverySources)).toBe(false);
	});
	it('accepts only listed options, "Lainnya" and "Lainnya: <detail>"', () => {
		for (const value of [null, 'Instagram', 'Lainnya', 'Lainnya: Pameran']) expect(validChoice(value, discoverySources)).toBe(true);
		for (const value of ['Teman', 'Lainnya: ', 'Warisan', 'Lainnya: ' + 'x'.repeat(200)]) expect(validChoice(value, discoverySources)).toBe(false);
		expect(validChoice('Warisan', goldOwnerships)).toBe(true);
	});
});
