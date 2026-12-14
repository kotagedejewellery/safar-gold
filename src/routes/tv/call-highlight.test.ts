import { describe, expect, it } from 'vitest';
import { detectNewCalls, serviceDay } from './call-highlight';

const day = '2026-12-04';

describe('TV call highlight', () => {
	it('treats the first snapshot as a baseline', () => {
		expect(detectNewCalls(null, { lm: 5, perhiasan: undefined }, day).lanes).toEqual([]);
	});

	it('highlights only the lane whose call is a number not shown before', () => {
		let seen = detectNewCalls(null, { lm: 5, perhiasan: 2 }, day).seen;
		const step = detectNewCalls(seen, { lm: 6, perhiasan: 2 }, day);
		expect(step.lanes).toEqual(['lm']);
		seen = step.seen;
		expect(detectNewCalls(seen, { lm: 6, perhiasan: 2 }, day).lanes).toEqual([]);
	});

	it('highlights each recall of the number already shown, but not the same recall twice', () => {
		let seen = detectNewCalls(null, { lm: 5 }, day).seen;
		let step = detectNewCalls(seen, { lm: '5#1' }, day);
		expect(step.lanes).toEqual(['lm']); seen = step.seen;
		expect(detectNewCalls(seen, { lm: '5#1' }, day).lanes).toEqual([]);
		step = detectNewCalls(seen, { lm: '5#2' }, day);
		expect(step.lanes).toEqual(['lm']);
	});

	it('does not highlight an older number that reappears after the latest call is marked absent', () => {
		let seen = detectNewCalls(null, { lm: 5 }, day).seen;
		seen = detectNewCalls(seen, { lm: 6 }, day).seen;
		expect(detectNewCalls(seen, { lm: 5 }, day).lanes).toEqual([]);
	});

	it('highlights restarted numbers after a lane has had no call', () => {
		let seen = detectNewCalls(null, { lm: 1 }, day).seen;
		seen = detectNewCalls(seen, { lm: 2 }, day).seen;
		seen = detectNewCalls(seen, { lm: undefined }, day).seen;
		expect(detectNewCalls(seen, { lm: 1 }, day).lanes).toEqual(['lm']);
	});

	it('highlights a restarted number on a new service day even without an empty snapshot in between', () => {
		const seen = detectNewCalls(null, { lm: 1 }, day).seen;
		expect(detectNewCalls(seen, { lm: 1 }, '2026-12-05').lanes).toEqual(['lm']);
	});

	it('uses the Jakarta date for the service day', () => {
		expect(serviceDay(new Date('2026-12-04T16:59:59Z'))).toBe('2026-12-04');
		expect(serviceDay(new Date('2026-12-04T17:00:00Z'))).toBe('2026-12-05');
	});
});
