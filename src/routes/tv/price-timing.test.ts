import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { nextPriceIndex } from './price-rotation';
import { priceStamp, wibDay } from './price-stamp';

describe('TV price timing', () => {
	it('shows the first page of prices for ten seconds after a new publication and recovery', async () => {
		vi.useFakeTimers();
		try {
			let publication: { published_at: string; entries: { name: string; unit: string; amount: string }[] } | null = null;
			let offline = false;
			const fetchMock = vi.fn(async (url: string) => {
				if (url.includes('queue-display')) return { ok: true, json: async () => [] };
				if (offline) throw new Error('offline');
				return { ok: true, json: async () => publication };
			});
			const source = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8').split('<script lang="ts">')[1].split('</script>')[0].replace(/^\s*import .*;\s*$/gm, '');
			const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
			let mounted: () => () => void = () => () => {};
			const getIndex = new Function('onMount', '$state', '$derived', 'fetch', 'nextPriceIndex', 'priceStamp', 'wibDay', `${js}; return () => priceIndex;`)(
				(fn: () => () => void) => { mounted = fn; }, (value: unknown) => value, (value: unknown) => value, fetchMock, nextPriceIndex, priceStamp, wibDay
			) as () => number;
			const cleanup = mounted();
			await vi.advanceTimersByTimeAsync(14000);
			// Seven prices make two pages of six; the index counts pages.
			publication = { published_at: 'new', entries: Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, unit: 'g', amount: String(i + 1) })) };
			await vi.advanceTimersByTimeAsync(1000);
			expect(getIndex()).toBe(0);
			await vi.advanceTimersByTimeAsync(9000);
			expect(getIndex()).toBe(0);
			await vi.advanceTimersByTimeAsync(1000);
			expect(getIndex()).toBe(1);
			offline = true;
			await vi.advanceTimersByTimeAsync(5000);
			offline = false;
			await vi.advanceTimersByTimeAsync(5000);
			expect(getIndex()).toBe(0);
			await vi.advanceTimersByTimeAsync(9000);
			expect(getIndex()).toBe(0);
			await vi.advanceTimersByTimeAsync(1000);
			expect(getIndex()).toBe(1);
			cleanup();
		} finally { vi.useRealTimers(); }
	});
});
