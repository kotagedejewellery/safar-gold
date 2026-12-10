import { describe, expect, it } from 'vitest';
import { joinBank, otherBank, splitBank } from './bank-options';

describe('bank options', () => {
	it('opens listed banks as their choice and other names as Lainnya', () => {
		expect(splitBank('')).toEqual({ choice: '', detail: '' });
		expect(splitBank('BCA')).toEqual({ choice: 'BCA', detail: '' });
		expect(splitBank('Bank Kalbar')).toEqual({ choice: otherBank, detail: 'Bank Kalbar' });
	});
	it('stores the bank name itself', () => {
		expect(joinBank('BRI', 'ignored')).toBe('BRI');
		expect(joinBank(otherBank, 'Bank Kalbar')).toBe('Bank Kalbar');
		expect(joinBank('', '')).toBe('');
	});
});
