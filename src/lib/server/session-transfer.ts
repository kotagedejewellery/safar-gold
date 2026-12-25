import type { Pool } from 'pg';
import { readyAfterService } from './queue-availability';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findTransferSession(pool: Pool, date: string, lane: string, number: number) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') || !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date || !['lm', 'perhiasan'].includes(lane) || !Number.isInteger(number) || number < 1 || number > 2147483647) throw new Error('Invalid session search');
	const result = await pool.query('SELECT s.ticket_id, s.owner_id, s.intake_version, s.cancelled_at::text AS cancelled_at, s.cancel_reason, s.completed_at::text AS completed_at, u.name AS owner_name, t.service_date::text AS service_date, t.lane, t.number FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id JOIN "user" u ON u.id = s.owner_id WHERE t.service_date = $1::date AND t.lane = $2 AND t.number = $3', [date, lane, number]);
	return result.rows[0] ?? null;
}

export async function findTransferRecipient(pool: Pool, email: string) {
	if (typeof email !== 'string' || !email.trim() || email.length > 254) throw new Error('Invalid email');
	const result = await pool.query('SELECT id, name, email FROM "user" WHERE email = $1 AND role = $2 AND COALESCE(banned, false) = false', [email.trim(), 'cs']);
	return result.rows[0] ?? null;
}

/** Active CS accounts an admin can hand a session to, by name. */
export async function listTransferRecipients(pool: Pool) {
	const result = await pool.query('SELECT id, name, email FROM "user" WHERE role = $1 AND COALESCE(banned, false) = false ORDER BY name, email LIMIT 200', ['cs']);
	return result.rows;
}

export async function transferHistory(pool: Pool, ticketId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query('SELECT e.id, e.created_at::text AS created_at, a.name AS actor_name, p.name AS previous_owner_name, n.name AS new_owner_name FROM session_transfer_events e JOIN "user" a ON a.id = e.actor_id JOIN "user" p ON p.id = e.previous_owner_id JOIN "user" n ON n.id = e.new_owner_id WHERE e.ticket_id = $1 ORDER BY e.created_at DESC, e.id DESC LIMIT 100', [ticketId]);
	return result.rows;
}

export async function resolveTransfer(pool: Pool, actorId: string, id: string, ticketId: string, previousOwnerId: string, newOwnerId: string, expectedVersion: number) {
	if (!uuid.test(id) || !uuid.test(ticketId) || !previousOwnerId || !newOwnerId || !Number.isInteger(expectedVersion) || expectedVersion < 0) throw new Error('Invalid transfer');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [id.toLowerCase()]);
		const event = await client.query('SELECT actor_id, ticket_id, previous_owner_id, new_owner_id, expected_version FROM session_transfer_events WHERE id = $1', [id]);
		if (event.rowCount) {
			const saved = event.rows[0];
			if (saved.actor_id !== actorId || saved.ticket_id !== ticketId.toLowerCase() || saved.previous_owner_id !== previousOwnerId || saved.new_owner_id !== newOwnerId || saved.expected_version !== expectedVersion) throw new Error('Transfer unavailable');
			await client.query('COMMIT');
			return 'saved';
		}
		const cancelled = await client.query('INSERT INTO session_transfer_cancellations (id, actor_id) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET id = session_transfer_cancellations.id WHERE session_transfer_cancellations.actor_id = $2 RETURNING id', [id, actorId]);
		if (!cancelled.rowCount) throw new Error('Transfer unavailable');
		await client.query('COMMIT');
		return 'cancelled';
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function transferSession(pool: Pool, actorId: string, id: string, ticketId: string, previousOwnerId: string, newOwnerId: string, expectedVersion: number) {
	if (!uuid.test(id) || !uuid.test(ticketId) || !previousOwnerId || !newOwnerId || previousOwnerId === newOwnerId || !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647) throw new Error('Invalid transfer');
	id = id.toLowerCase(); ticketId = ticketId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [id.toLowerCase()]);
		if ((await client.query('SELECT 1 FROM session_transfer_cancellations WHERE id = $1', [id])).rowCount) throw new Error('Transfer cancelled');
		const existing = await client.query('SELECT ticket_id, previous_owner_id, new_owner_id, actor_id, expected_version, created_at::text AS created_at FROM session_transfer_events WHERE id = $1', [id]);
		if (existing.rows.length) {
			const event = existing.rows[0];
			if (event.ticket_id !== ticketId || event.previous_owner_id !== previousOwnerId || event.new_owner_id !== newOwnerId || event.actor_id !== actorId || event.expected_version !== expectedVersion) throw new Error('Transfer identifier already used');
			await client.query('COMMIT');
			return { id, ...event };
		}
		const session = await client.query('SELECT owner_id, intake_version FROM service_sessions WHERE ticket_id = $1 AND cancelled_at IS NULL AND completed_at IS NULL FOR UPDATE', [ticketId]);
		if (!session.rows.length || session.rows[0].owner_id !== previousOwnerId || session.rows[0].intake_version !== expectedVersion) throw new Error('Session unavailable or changed');
		const recipient = await client.query('SELECT id FROM "user" WHERE id = $1 AND role = $2 AND COALESCE(banned, false) = false FOR SHARE', [newOwnerId, 'cs']);
		if (!recipient.rowCount) throw new Error('Recipient unavailable');
		await client.query('UPDATE customer_pairings p SET code_hash = NULL, code_expires_at = NULL, device_hash = NULL, device_expires_at = NULL FROM service_desk_assignments d WHERE p.desk_assignment_id = d.id AND d.ticket_id = $1 AND d.released_at IS NULL', [ticketId]);
		// The previous CS's desk is released, so neither its tablet nor the TV keep pointing at this session; the new CS shows it at their own desk.
		await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1 AND released_at IS NULL', [ticketId]);
		for (const user of [previousOwnerId, newOwnerId]) await readyAfterService(client, user);
		await client.query('UPDATE service_sessions SET owner_id = $2, intake_version = intake_version + 1, identity_version = identity_version + 1, payout_version = payout_version + 1 WHERE ticket_id = $1', [ticketId, newOwnerId]);
		const event = await client.query('INSERT INTO session_transfer_events (id, ticket_id, previous_owner_id, new_owner_id, actor_id, expected_version) VALUES ($1, $2, $3, $4, $5, $6) RETURNING created_at::text AS created_at', [id, ticketId, previousOwnerId, newOwnerId, actorId, expectedVersion]);
		await client.query('COMMIT');
		return { id, ticket_id: ticketId, previous_owner_id: previousOwnerId, new_owner_id: newOwnerId, actor_id: actorId, created_at: event.rows[0].created_at };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
