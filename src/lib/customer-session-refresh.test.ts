import { afterEach, expect, it, vi } from 'vitest';
import { watchCustomerSession } from './customer-session-refresh';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('hides a session on connection failure and restores it after a successful retry', async () => {
	vi.useFakeTimers();
	const document = new EventTarget();
	Object.assign(document, { visibilityState: 'visible' });
	vi.stubGlobal('document', document);
	vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(new Response(JSON.stringify({ number: 42 }))));
	const states: unknown[] = [];
	const stop = watchCustomerSession((state) => states.push(state));
	await vi.waitFor(() => expect(states).toEqual([{ view: null, offline: true, verifying: false }]));
	await vi.advanceTimersByTimeAsync(5000);
	expect(states.at(-1)).toEqual({ view: { number: 42 }, offline: false, verifying: false });
	stop();
});

it('verifies the session after returning to the foreground and ignores an older response', async () => {
	vi.useFakeTimers();
	const document = new EventTarget();
	Object.assign(document, { visibilityState: 'visible' });
	vi.stubGlobal('document', document);
	const requests: ((response: Response) => void)[] = [];
	const fetch = vi.fn(() => new Promise<Response>((resolve) => requests.push(resolve)));
	vi.stubGlobal('fetch', fetch);
	const states: unknown[] = [];
	const stop = watchCustomerSession((state) => states.push(state));
	Object.assign(document, { visibilityState: 'hidden' });
	document.dispatchEvent(new Event('visibilitychange'));
	expect(states.at(-1)).toEqual({ view: null, offline: false, verifying: true });
	Object.assign(document, { visibilityState: 'visible' });
	document.dispatchEvent(new Event('visibilitychange'));
	expect(fetch).toHaveBeenCalledTimes(2);
	requests[1](new Response('null'));
	await vi.waitFor(() => expect(states.at(-1)).toEqual({ view: null, offline: false, verifying: false }));
	requests[0](new Response(JSON.stringify({ number: 42 })));
	await vi.advanceTimersByTimeAsync(0);
	expect(states.at(-1)).toEqual({ view: null, offline: false, verifying: false });
	stop();
	document.dispatchEvent(new Event('visibilitychange'));
	await vi.advanceTimersByTimeAsync(5000);
	expect(fetch).toHaveBeenCalledTimes(2);
});

it('removes a revoked session and hides information when the server fails, then recovers', async () => {
	vi.useFakeTimers();
	const document = new EventTarget();
	Object.assign(document, { visibilityState: 'visible' });
	vi.stubGlobal('document', document);
	vi.stubGlobal('fetch', vi.fn()
		.mockResolvedValueOnce(new Response(JSON.stringify({ number: 42 })))
		.mockResolvedValueOnce(new Response('null'))
		.mockResolvedValueOnce(new Response('', { status: 503 }))
		.mockResolvedValueOnce(new Response(JSON.stringify({ number: 43 }))));
	const states: unknown[] = [];
	const stop = watchCustomerSession((state) => states.push(state));
	await vi.waitFor(() => expect(states.at(-1)).toEqual({ view: { number: 42 }, offline: false, verifying: false }));
	await vi.advanceTimersByTimeAsync(5000);
	expect(states.at(-1)).toEqual({ view: null, offline: false, verifying: false });
	await vi.advanceTimersByTimeAsync(5000);
	expect(states.at(-1)).toEqual({ view: null, offline: true, verifying: false });
	await vi.advanceTimersByTimeAsync(5000);
	expect(states.at(-1)).toEqual({ view: { number: 43 }, offline: false, verifying: false });
	stop();
});

it('ignores an in-flight response after the session watcher is stopped', async () => {
	vi.useFakeTimers();
	const document = new EventTarget();
	Object.assign(document, { visibilityState: 'visible' });
	vi.stubGlobal('document', document);
	let resolve!: (response: Response) => void;
	const fetch = vi.fn(() => new Promise<Response>((done) => { resolve = done; }));
	vi.stubGlobal('fetch', fetch);
	const states: unknown[] = [];
	const stop = watchCustomerSession((state) => states.push(state));
	stop();
	resolve(new Response(JSON.stringify({ number: 42 })));
	await vi.advanceTimersByTimeAsync(10000);
	expect(states).toEqual([]);
	expect(fetch).toHaveBeenCalledTimes(1);
});
