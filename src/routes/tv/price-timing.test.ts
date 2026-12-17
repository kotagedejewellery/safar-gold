import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { priceSlides, slideColumns } from './price-pages';
import { holding, nextStep, queueStep, slideAt } from './slides';
import { priceStamp, wibDay } from './price-stamp';
import { detectNewCalls, serviceDay } from './call-highlight';
import { laneNames } from '../../lib/lanes';

describe('TV slide timing', () => {
	it('turns between the queue and price slides, and a call holds the queue slide until the session starts', async () => {
		vi.useFakeTimers();
		try {
			const publication = { published_at: 'p1', entries: [{ name: 'Emas', unit: 'gram', amount: '2000000' }], tv_timing: { queueSeconds: 15, priceSeconds: 10 } };
			let queue: { lane: string; number: number; status: string; desk: string; recalls?: number; in_service?: boolean }[] = [];
			const fetchMock = vi.fn(async (url: string) => (url.includes('queue-display') ? { ok: true, json: async () => queue } : { ok: true, json: async () => publication }));
			const source = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8').split('<script lang="ts">')[1].split('</script>')[0].replace(/^\s*import .*;\s*$/gm, '');
			const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
			let mounted: () => () => void = () => () => {};
			const names = { priceSlides, slideColumns, holding, nextStep, queueStep, slideAt, priceStamp, wibDay, detectNewCalls, serviceDay, laneNames };
			const getStep = new Function('onMount', '$state', '$derived', 'fetch', ...Object.keys(names), `${js}; return () => step;`)(
				(fn: () => () => void) => { mounted = fn; }, (value: unknown) => value, (value: unknown) => value, fetchMock, ...Object.values(names)
			) as () => number;
			const cleanup = mounted();
			const at = async (seconds: number) => { await vi.advanceTimersByTimeAsync(seconds * 1000 - Date.now() + start); return getStep(); };
			const start = Date.now();
			// One price slide: queue 15 s, price 10 s, queue again.
			expect(await at(14)).toBe(0);
			expect(await at(16)).toBe(1);
			expect(await at(24)).toBe(1);
			expect(await at(26)).toBe(0);
			expect(await at(42)).toBe(1);
			// A call during the price slide brings the queue slide at the next poll (every 5 s) and holds it.
			queue = [{ lane: 'lm', number: 5, status: 'called', desk: 'Meja 1' }];
			expect(await at(46)).toBe(0);
			expect(await at(75)).toBe(0);
			// The CS opens the session: the turn goes on, a full queue slide first.
			queue = [{ ...queue[0], in_service: true }];
			expect(await at(81)).toBe(0);
			expect(await at(93)).toBe(0);
			expect(await at(97)).toBe(1);
			// A recall nobody answers holds for two minutes at most.
			queue = [{ lane: 'lm', number: 5, status: 'called', desk: 'Meja 1', recalls: 1 }];
			expect(await at(101)).toBe(0);
			expect(await at(215)).toBe(0);
			expect(await at(240)).toBe(1);
			cleanup();
		} finally { vi.useRealTimers(); }
	});
});
