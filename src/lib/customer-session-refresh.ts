export function watchCustomerSession<T>(publish: (state: { view: T | null; offline: boolean; verifying: boolean }) => void) {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout>;
	let generation = 0;
	async function refresh() {
		const current = ++generation;
		try {
			const response = await fetch('/pelanggan/state', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
			if (!response.ok) throw new Error('Unavailable');
			const view: T | null = await response.json();
			if (!stopped && current === generation) publish({ view, offline: false, verifying: false });
		} catch { if (!stopped && current === generation) publish({ view: null, offline: true, verifying: false }); }
		if (!stopped && current === generation) timer = setTimeout(refresh, 5000);
	}
	function visibilityChanged() {
		clearTimeout(timer);
		generation++;
		publish({ view: null, offline: false, verifying: true });
		if (document.visibilityState === 'visible') void refresh();
	}
	document.addEventListener('visibilitychange', visibilityChanged);
	void refresh();
	return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', visibilityChanged); };
}
