import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The "Lainnya" menu renders `{@const ticket = moreFor}`; closeMore() clears moreFor, so an action that reads
// ticket after closing the menu gets null and does nothing (Batalkan nomor, Tandai tidak hadir, Panggil ulang).
describe('queue row menu', () => {
	const source = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
	const menu = source.slice(source.indexOf('{#if moreFor}'), source.indexOf('</div>{/if}', source.indexOf('{#if moreFor}')));

	it('reads the ticket before closing the menu in every action', () => {
		expect(menu).toContain('Batalkan nomor');
		expect(menu).not.toMatch(/closeMore\(\);[^}]*\bticket\./);
	});
});
