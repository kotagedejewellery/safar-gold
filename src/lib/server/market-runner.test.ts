import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';

const refresh = vi.fn();
vi.mock('./market-prices', () => ({ isConfigured: () => true, refreshMarketSource: refresh }));

describe('market schedule runner', () => {
	afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); refresh.mockReset(); });

	it('logs each scheduled fetch by source and outcome only, and stays silent on skipped minutes', async () => {
		// Wednesday 9 December 2026, 10.20 WIB: the 10.00 gold slot and the 08.30 Antam slot are due.
		vi.useFakeTimers({ now: new Date('2026-12-09T03:20:00Z') });
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		refresh
			.mockResolvedValueOnce({ status: 'ok', error_type: null })
			.mockResolvedValueOnce({ status: 'failed', error_type: 'parse_failed' })
			.mockResolvedValue({ status: 'skipped', error_type: null });
		const { startMarketSchedule } = await import('./market-runner');
		startMarketSchedule({} as Pool);

		await vi.advanceTimersByTimeAsync(15_000);
		expect(refresh.mock.calls.map(([, source, options]) => [source, options.trigger, options.slotStart.toISOString()])).toEqual([
			['metalpriceapi', 'schedule', '2026-12-09T03:00:00.000Z'],
			['antam', 'schedule', '2026-12-09T01:30:00.000Z']
		]);
		expect(log.mock.calls).toEqual([['[market] schedule ok', { source: 'metalpriceapi' }]]);
		expect(error.mock.calls).toEqual([['[market] schedule', { source: 'antam', errorType: 'parse_failed' }]]);

		await vi.advanceTimersByTimeAsync(60_000);
		expect(refresh).toHaveBeenCalledTimes(4);
		expect(log).toHaveBeenCalledTimes(1);
		expect(error).toHaveBeenCalledTimes(1);
	});
});
