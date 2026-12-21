import type { Pool, PoolClient } from 'pg';

// SQL: whether a session (its ticket id) is paid, a request of it confirmed by Finance (its latest event a confirmation).
export const paidSql = (ticket: string) => `EXISTS (SELECT 1 FROM payment_requests pr WHERE pr.ticket_id = ${ticket}
	AND (SELECT pe.action FROM payment_events pe WHERE pe.request_id = pr.id ORDER BY pe.sequence DESC LIMIT 1) = 'confirmed')`;

// True while the session's latest payment request is confirmed by Finance (its latest event is a confirmation).
export async function isSessionPaid(client: Pool | PoolClient, ticketId: string) {
	return (await client.query(`SELECT ${paidSql('$1::uuid')} AS paid`, [ticketId])).rows[0].paid as boolean;
}

// Changes that alter what Finance confirmed (items, intent, checks, payout account) wait for the session row, then
// refuse while it is paid. The check is its own statement, so it sees a confirmation committed while waiting.
export async function refuseWhenPaid(client: PoolClient, ticketId: string) {
	await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 FOR NO KEY UPDATE', [ticketId]);
	if (await isSessionPaid(client, ticketId)) throw new Error('Payment confirmed');
}
