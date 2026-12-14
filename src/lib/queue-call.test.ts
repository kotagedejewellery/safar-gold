import { describe, expect, it } from 'vitest';
import { callSummary, waitedSeconds } from './queue-call';

describe('queue call summary', () => {
	it('counts the first call and every recall', () => {
		expect(callSummary(0, 30)).toBe('Dipanggil 1×, baru saja');
		expect(callSummary(2, 150)).toBe('Dipanggil 3×, terakhir 2 menit lalu');
		expect(callSummary(null, null)).toBe('Dipanggil 1×');
		expect(callSummary(0, 18_840)).toBe('Dipanggil 1×, terakhir 5 jam lalu');
	});
	it('adds the time since the list was loaded to the server count', () => {
		expect(waitedSeconds(100, 1_000, 31_000)).toBe(130);
		expect(waitedSeconds(100, 5_000, 1_000)).toBe(100);
		expect(waitedSeconds(null, 0, 10_000)).toBeNull();
	});
});
