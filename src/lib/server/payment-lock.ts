import type { Pool, PoolClient } from 'pg';

// True while the session's latest payment request is confirmed by Finance (its latest event is a confirmation).
export async function isSessionPaid(client: Pool | PoolClient, ticketId: string) {
	const result = await client.query(`SELECT 1 FROM payment_requests r WHERE r.ticket_id = $1
		AND (SELECT e.action FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) = 'confirmed'`, [ticketId]);
	return Boolean(result.rowCount);
}

// Changes that alter what Finance confirmed (items, intent, checks, payout account) wait for the session row, then
// refuse while it is paid. The check is its own statement, so it sees a confirmation committed while waiting.
export async function refuseWhenPaid(client: PoolClient, ticketId: string) {
	await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 FOR NO KEY UPDATE', [ticketId]);
	if (await isSessionPaid(client, ticketId)) throw new Error('Payment confirmed');
}
