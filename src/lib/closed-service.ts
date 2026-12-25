// A service that was just finished or cancelled, handed from the session page to the CS dashboard once.
const key = 'safar-service-closed';
export type ClosedService = { ticket_id: string; label: string; outcome: 'completed' | 'cancelled' };

export function rememberClosedService(service: ClosedService) {
	try { sessionStorage.setItem(key, JSON.stringify(service)); } catch { /* the dashboard simply shows no note */ }
}

export function takeClosedService(): ClosedService | null {
	try {
		const value = JSON.parse(sessionStorage.getItem(key) ?? 'null');
		sessionStorage.removeItem(key);
		return value && /^[0-9a-f-]{36}$/i.test(value.ticket_id) && typeof value.label === 'string' && ['completed', 'cancelled'].includes(value.outcome) ? value : null;
	} catch { return null; }
}
