import type { Pool } from 'pg';

export async function openServiceSession(pool: Pool, ticketId: string, ownerId: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)) throw new Error('Invalid ticket identifier');
	const client = await pool.connect();
	try {
	await client.query('BEGIN');
	await client.query('SELECT id FROM queue_tickets WHERE id = $1 FOR UPDATE', [ticketId]);
	const result = await client.query(
		`INSERT INTO service_sessions (ticket_id, owner_id)
		 SELECT id, $2 FROM queue_tickets
		 WHERE id = $1 AND status = 'called' AND (
			(called_by = $2 AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date)
			OR EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2)
		 )
		 ON CONFLICT (ticket_id) DO UPDATE SET owner_id = service_sessions.owner_id
		 WHERE service_sessions.owner_id = $2
		 RETURNING ticket_id, started_at::text AS started_at`, [ticketId, ownerId]
	);
	if (!result.rows.length) throw new Error('Service session unavailable');
	await client.query('COMMIT');
	return result.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function listServiceSessions(pool: Pool, ownerId: string, after: string | null) {
	if (after && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(after)) throw new Error('Invalid cursor');
	const result = await pool.query(
		`SELECT s.ticket_id, s.started_at::text AS started_at, t.lane, t.number, t.service_date::text AS service_date
		 FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id
		 WHERE s.owner_id = $1 AND ($2::uuid IS NULL OR (s.started_at, s.ticket_id) < (
			SELECT started_at, ticket_id FROM service_sessions WHERE ticket_id = $2 AND owner_id = $1
		 )) ORDER BY s.started_at DESC, s.ticket_id DESC LIMIT 21`, [ownerId, after]
	);
	const sessions = result.rows.slice(0, 20);
	return { sessions, nextCursor: result.rows.length > 20 ? sessions[sessions.length - 1].ticket_id : null };
}

export async function findServiceSession(pool: Pool, ownerId: string, date: string, lane: string, number: number) {
	if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') || !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date || !['lm', 'perhiasan'].includes(lane) || !Number.isInteger(number) || number < 1 || number > 2147483647) throw new Error('Invalid session search');
	const result = await pool.query(`SELECT s.ticket_id, s.started_at::text AS started_at, t.lane, t.number, t.service_date::text AS service_date
		FROM queue_tickets t JOIN service_sessions s ON s.ticket_id = t.id
		WHERE s.owner_id = $1 AND t.service_date = $2::date AND t.lane = $3 AND t.number = $4`, [ownerId, date, lane, number]);
	return result.rows[0] ?? null;
}

export async function getServiceIntake(pool: Pool, ticketId: string, ownerId: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT s.ticket_id, t.lane, t.number, t.service_date::text AS service_date,
		 s.discovery_source, s.gold_ownership, s.item_count, s.intake_version, s.transaction_intent
		 FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id
		 WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, ownerId]
	);
	return result.rows[0] ?? null;
}

export async function saveTransactionIntent(pool: Pool, ticketId: string, ownerId: string, intent: string | null, version: number) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId) || (intent !== null && !['customer_buys', 'customer_sells'].includes(intent)) || !Number.isInteger(version) || version < 0) throw new Error('Invalid transaction intent');
	const result = await pool.query(
		`UPDATE service_sessions SET transaction_intent = $3, intake_version = intake_version + 1
		 WHERE ticket_id = $1 AND owner_id = $2 AND intake_version = $4
		 RETURNING transaction_intent, intake_version`, [ticketId, ownerId, intent, version]
	);
	if (!result.rows.length) throw new Error('Session unavailable or changed');
	return result.rows[0];
}

export async function saveServiceIntake(pool: Pool, ticketId: string, ownerId: string, input: { discovery_source: string | null; gold_ownership: string | null; item_count: number | null; intake_version: number }) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)) throw new Error('Invalid ticket identifier');
	const { discovery_source, gold_ownership, item_count, intake_version } = input;
	if ([discovery_source, gold_ownership].some((value) => value !== null && (typeof value !== 'string' || value.length > 200)) ||
		(item_count !== null && (!Number.isInteger(item_count) || item_count < 0 || item_count > 10000)) ||
		!Number.isInteger(intake_version) || intake_version < 0) throw new Error('Invalid intake');
	const result = await pool.query(
		`UPDATE service_sessions SET discovery_source = $3, gold_ownership = $4, item_count = $5, intake_version = intake_version + 1
		 WHERE ticket_id = $1 AND owner_id = $2 AND intake_version = $6
		 RETURNING ticket_id, discovery_source, gold_ownership, item_count, intake_version`,
		[ticketId, ownerId, discovery_source, gold_ownership, item_count, intake_version]
	);
	if (!result.rows.length) throw new Error('Session unavailable or changed');
	return result.rows[0];
}
