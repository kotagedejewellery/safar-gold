import { describe, expect, it } from 'vitest';
import { average, reviewTime, storeSummary } from './review-format';

describe('Penilaian CS formatting', () => {
	it('writes averages with a comma and a dash when empty', () => {
		expect(average('4.6')).toBe('4,6');
		expect(average(null)).toBe('–');
	});

	it('names today and yesterday in WIB', () => {
		const now = new Date('2026-12-14T05:00:00Z'); // 12.00 WIB
		expect(reviewTime('2026-12-14T02:41:00Z', now)).toBe('Hari ini, 09.41');
		expect(reviewTime('2026-12-13T09:38:00Z', now)).toBe('Kemarin, 16.38');
		expect(reviewTime('2026-12-11T09:38:00Z', now)).toBe('11 Des 2026, 16.38');
		// 23.30 WIB on the 13th is yesterday even though it is the 13th in UTC too; 00.30 WIB on the 14th is today.
		expect(reviewTime('2026-12-13T16:30:00Z', now)).toBe('Kemarin, 23.30');
		expect(reviewTime('2026-12-13T17:30:00Z', now)).toBe('Hari ini, 00.30');
	});

	it('sums the store from the CS rows', () => {
		const summary = storeSummary([
			{ recent_count: 3, skipped_count: 1, low_count: 1, spread: [1, 0, 0, 0, 2], completed_count: 5 },
			{ recent_count: 1, skipped_count: 0, low_count: 0, spread: [0, 0, 0, 1, 0], completed_count: 2 }
		]);
		expect(summary).toEqual({ scored: 4, skipped: 1, low: 1, completed: 7, answered: 5, average: '3,8', speedAverage: '–', appearanceAverage: '–', responseRate: '71%' });
		expect(storeSummary([])).toMatchObject({ scored: 0, average: '–', speedAverage: '–', appearanceAverage: '–', responseRate: '–' });
	});
	it('averages Kecepatan and Penampilan over the reviews that carry them', () => {
		const base = { skipped_count: 0, low_count: 0, completed_count: 3 };
		const summary = storeSummary([
			{ ...base, recent_count: 3, spread: [0, 0, 0, 1, 2], recent_aspect_count: 2, recent_speed_sum: 9, recent_appearance_sum: 7 },
			{ ...base, recent_count: 1, spread: [0, 0, 1, 0, 0], recent_aspect_count: 1, recent_speed_sum: 4, recent_appearance_sum: 2 }
		]);
		expect(summary).toMatchObject({ average: '4,3', speedAverage: '4,3', appearanceAverage: '3,0' });
	});
});
