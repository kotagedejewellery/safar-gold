import { describe, expect, it } from 'vitest';
import { waitingBarWidth } from './waitingBarWidth';

describe('waitingBarWidth', () => {
	it('shows no bars when both lanes have zero waiting', () => {
		expect(waitingBarWidth(0, [{ waiting: 0 }, { waiting: 0 }])).toBe(0);
	});
	it('compares the waiting counts against the largest lane', () => {
		const lanes = [{ waiting: 2 }, { waiting: 8 }];
		expect(waitingBarWidth(2, lanes)).toBe(25);
		expect(waitingBarWidth(8, lanes)).toBe(100);
	});
});
