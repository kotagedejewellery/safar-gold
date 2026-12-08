export type CustomerSessionState<T> = { view: T | null; offline: boolean; verifying: boolean; reconnecting: boolean };

// The desk tablet reads its service every 3 seconds. A short network drop keeps the last service on screen with a
// "reconnecting" mark instead of blanking it; after 10 seconds without an answer the service is hidden as offline.
// A server that no longer knows the tablet (signed out, account changed) sends it to the login page.
export const refreshInterval = 3000;
export const reconnectGrace = 10000;

export function watchCustomerSession<T>(publish: (state: CustomerSessionState<T>) => void, onSignedOut: () => void = () => window.location.assign('/login')) {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout>;
	let generation = 0;
	let last: T | null = null;
	let failingSince: number | null = null;
	async function refresh() {
		const current = ++generation;
		try {
			const response = await fetch('/pelanggan/state', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
			if (response.status === 401) { if (!stopped && current === generation) { stopped = true; onSignedOut(); } return; }
			if (!response.ok) throw new Error('Unavailable');
			const view: T | null = await response.json();
			if (!stopped && current === generation) { last = view; failingSince = null; publish({ view, offline: false, verifying: false, reconnecting: false }); }
		} catch {
			if (!stopped && current === generation) {
				failingSince ??= Date.now();
				if (last !== null && Date.now() - failingSince < reconnectGrace) publish({ view: last, offline: false, verifying: false, reconnecting: true });
				else { last = null; publish({ view: null, offline: true, verifying: false, reconnecting: false }); }
			}
		}
		if (!stopped && current === generation) timer = setTimeout(refresh, refreshInterval);
	}
	function visibilityChanged() {
		clearTimeout(timer);
		generation++;
		last = null; failingSince = null;
		publish({ view: null, offline: false, verifying: true, reconnecting: false });
		if (document.visibilityState === 'visible') void refresh();
	}
	document.addEventListener('visibilitychange', visibilityChanged);
	void refresh();
	return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', visibilityChanged); };
}
