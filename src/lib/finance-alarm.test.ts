import { describe, expect, it } from 'vitest';
import { trackPending } from './finance-alarm';

describe('trackPending', () => {
	it('records the first poll as the baseline without ringing', () => {
		expect(trackPending(null, [], ['a', 'b'])).toEqual({ known: new Set(['a', 'b']), fresh: [], unseen: [] });
	});
	it('rings for a new id, including a resubmission while the count stays the same', () => {
		const next = trackPending(new Set(['a', 'b']), [], ['c', 'b']);
		expect(next.fresh).toEqual(['c']);
		expect(next.unseen).toEqual(['c']);
	});
	it('drops unseen requests that are no longer pending and keeps the others once', () => {
		const next = trackPending(new Set(['c', 'd']), ['c', 'd'], ['e', 'd']);
		expect(next.fresh).toEqual(['e']);
		expect(next.unseen).toEqual(['d', 'e']);
	});
});
