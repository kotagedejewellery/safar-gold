import { describe, expect, it } from 'vitest';
import { priceStamp, wibDay } from './price-stamp';

describe('TV price stamp', () => {
	it('reads the WIB day, not the UTC day', () => {
		expect(wibDay(new Date('2026-12-16T18:30:00Z'))).toBe('2026-12-17');
		expect(wibDay(new Date('2026-12-16T16:59:00Z'))).toBe('2026-12-16');
	});

	it('names the update time for prices published today', () => {
		expect(priceStamp('2026-12-17T02:10:00Z', '2026-12-17')).toEqual({ stale: false, text: 'Diperbarui 17 Desember 2026 pukul 09.10 WIB' });
	});

	it('names the day of prices published on an earlier day', () => {
		expect(priceStamp('2026-12-15T02:10:00Z', '2026-12-17')).toEqual({ stale: true, text: 'Harga per Selasa, 15 Desember 2026, belum diperbarui hari ini' });
	});
});
