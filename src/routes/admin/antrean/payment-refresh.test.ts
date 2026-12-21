import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The CS payment status refreshed only while Finance had a pending request, so a confirmation Finance cancelled
// kept showing "Dibayar" to the CS until a manual reload.
describe('CS payment status refresh', () => {
	const source = readFileSync(new URL('./TransactionDetail.svelte', import.meta.url), 'utf8');
	const start = source.indexOf('// While Finance has the request, the status refreshes by itself');
	const effect = source.slice(start, source.indexOf('});', start));

	it('keeps refreshing a paid, not yet completed payment and a held one', () => {
		expect(effect).toContain('setInterval');
		expect(effect).toContain("payment.status === 'pending'");
		expect(effect).toContain("payment.status === 'payout_changed'");
		expect(effect).toMatch(/payment\.status === 'paid' && !payment\.completed_at/);
	});
});
