import { describe, expect, it } from 'vitest';
import { discoverySources, goldOwnerships, joinChoice, maxDetailLength, splitChoice, storedDiscoverySources, validChoice } from './intake-options';

describe('intake options', () => {
	it('round-trips options, "Lainnya" details and legacy free text', () => {
		expect(splitChoice('Organik Instagram', discoverySources)).toEqual({ choice: 'Organik Instagram', detail: '' });
		expect(splitChoice('Lainnya: Pameran', discoverySources)).toEqual({ choice: 'Lainnya', detail: 'Pameran' });
		expect(splitChoice('Kenalan di pasar', discoverySources)).toEqual({ choice: 'Lainnya', detail: 'Kenalan di pasar' });
		// A value from the earlier list stays itself when read with it (P8).
		expect(splitChoice('Instagram', storedDiscoverySources)).toEqual({ choice: 'Instagram', detail: '' });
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
		for (const value of [null, 'Organik KOL', 'Teman', 'Lainnya', 'Lainnya: Pameran']) expect(validChoice(value, discoverySources)).toBe(true);
		for (const value of ['Instagram', 'Lainnya: ', 'Warisan', 'Lainnya: ' + 'x'.repeat(200)]) expect(validChoice(value, discoverySources)).toBe(false);
		expect(validChoice('Instagram', storedDiscoverySources)).toBe(true);
		expect(validChoice('Warisan', goldOwnerships)).toBe(true);
	});
});
