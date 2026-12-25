import type { Pool } from 'pg';
import { isSessionPaid, refuseWhenPaid } from './payment-lock';
import { advanceStage } from './service-stage';
import { readyAfterService } from './queue-availability';
import { deductSoldStock, StockShortError } from './sold-stock';
import { goldOrigins, goldOwnerships, storedDiscoverySources, validChoice } from '../intake-options';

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
		`SELECT s.ticket_id, s.started_at::text AS started_at, t.lane, t.number, t.service_date::text AS service_date, s.cancelled_at IS NOT NULL AS cancelled, s.completed_at IS NOT NULL AS completed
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
	const result = await pool.query(`SELECT s.ticket_id, s.started_at::text AS started_at, t.lane, t.number, t.service_date::text AS service_date, s.cancelled_at IS NOT NULL AS cancelled, s.completed_at IS NOT NULL AS completed
		FROM queue_tickets t JOIN service_sessions s ON s.ticket_id = t.id
		WHERE s.owner_id = $1 AND t.service_date = $2::date AND t.lane = $3 AND t.number = $4`, [ownerId, date, lane, number]);
	return result.rows[0] ?? null;
}

export async function getServiceIntake(pool: Pool, ticketId: string, ownerId: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT s.ticket_id, t.lane, t.number, t.service_date::text AS service_date, t.call_name,
		 s.discovery_source, s.gold_ownership, s.gold_origin, s.purchase_place, s.purchase_year, s.item_count, s.intake_version, s.transaction_intent,
		 s.cancelled_at::text AS cancelled_at, s.cancel_reason, s.completed_at::text AS completed_at
		 FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id
		 WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, ownerId]
	);
	return result.rows[0] ?? null;
}

export async function saveTransactionIntent(pool: Pool, ticketId: string, ownerId: string, intent: string | null, version: number) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId) || (intent !== null && !['customer_buys', 'customer_sells'].includes(intent)) || !Number.isInteger(version) || version < 0) throw new Error('Invalid transaction intent');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await refuseWhenPaid(client, ticketId);
		// Buying takes items from stock and selling records the customer's items, and items are never removed: once an
		// item is recorded, the intent cannot move into or out of buying.
		const current = await client.query(`SELECT transaction_intent AS intent, EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL) AS has_item
			FROM service_sessions s WHERE ticket_id = $1 AND owner_id = $2 FOR NO KEY UPDATE`, [ticketId, ownerId]);
		if (current.rows[0]?.has_item && (current.rows[0].intent === 'customer_buys') !== (intent === 'customer_buys')) throw new Error('Items recorded');
		const result = await client.query(
			`UPDATE service_sessions SET transaction_intent = $3, intake_version = intake_version + 1
			 WHERE ticket_id = $1 AND owner_id = $2 AND intake_version = $4 AND cancelled_at IS NULL AND completed_at IS NULL
			 RETURNING transaction_intent, intake_version`, [ticketId, ownerId, intent, version]
		);
		if (!result.rows.length) throw new Error('Session unavailable or changed');
		// The intent decides when Tinjau informasi is ready.
		await advanceStage(client, ticketId, ownerId, null);
		await client.query('COMMIT');
		return result.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// gold_origin, purchase_place and purchase_year (P9) are optional: left out, they are cleared like the other answers.
export async function saveServiceIntake(pool: Pool, ticketId: string, ownerId: string, input: { discovery_source: string | null; gold_ownership: string | null; item_count: number | null; intake_version: number;
	gold_origin?: string | null; purchase_place?: string | null; purchase_year?: number | null }) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)) throw new Error('Invalid ticket identifier');
	const { discovery_source, gold_ownership, item_count, intake_version } = input;
	const gold_origin = input.gold_origin ?? null, purchase_year = input.purchase_year ?? null;
	const purchase_place = typeof input.purchase_place === 'string' ? input.purchase_place.trim() || null : input.purchase_place ?? null;
	if ([discovery_source, gold_ownership, gold_origin].some((value) => value !== null && (typeof value !== 'string' || value.length > 200)) ||
		!validChoice(discovery_source, storedDiscoverySources) || !validChoice(gold_ownership, goldOwnerships) || !validChoice(gold_origin, goldOrigins) ||
		(purchase_place !== null && (typeof purchase_place !== 'string' || purchase_place.length > 100)) ||
		(purchase_year !== null && (!Number.isInteger(purchase_year) || purchase_year < 1900 || purchase_year > new Date().getFullYear())) ||
		(item_count !== null && (!Number.isInteger(item_count) || item_count < 0 || item_count > 10000)) ||
		!Number.isInteger(intake_version) || intake_version < 0) throw new Error('Invalid intake');
	// The declared item count decides whether the review is ready: the intake and the stage it moves commit together.
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const result = await client.query(
			`UPDATE service_sessions SET discovery_source = $3, gold_ownership = $4, item_count = $5, gold_origin = $7, purchase_place = $8, purchase_year = $9, intake_version = intake_version + 1
			 WHERE ticket_id = $1 AND owner_id = $2 AND intake_version = $6 AND cancelled_at IS NULL AND completed_at IS NULL
			 RETURNING ticket_id, discovery_source, gold_ownership, gold_origin, purchase_place, purchase_year, item_count, intake_version`,
			[ticketId, ownerId, discovery_source, gold_ownership, item_count, intake_version, gold_origin, purchase_place, purchase_year]
		);
		if (!result.rows.length) throw new Error('Session unavailable or changed');
		await advanceStage(client, ticketId, ownerId, null);
		await client.query('COMMIT');
		return result.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Closes a session the customer will not continue. The session stays readable but accepts no new service data;
// its desk is released in the same transaction, which also ends the customer tablet's access.
export async function cancelServiceSession(pool: Pool, ticketId: string, ownerId: string, reason: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId) || typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 200) throw new Error('Invalid session cancellation');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 FOR NO KEY UPDATE', [ticketId, ownerId]);
		// A paid transaction cannot be cancelled here; Finance first cancels its confirmation.
		if (await isSessionPaid(client, ticketId)) throw new Error('Payment confirmed');
		if ((await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 AND completed_at IS NOT NULL', [ticketId])).rowCount) throw new Error('Service completed');
		const result = await client.query(
			`UPDATE service_sessions SET cancelled_at = COALESCE(cancelled_at, now()), cancelled_by = COALESCE(cancelled_by, $2), cancel_reason = COALESCE(cancel_reason, $3)
			 WHERE ticket_id = $1 AND owner_id = $2
			 RETURNING cancelled_at::text AS cancelled_at, cancel_reason`, [ticketId, ownerId, reason.trim()]
		);
		if (!result.rows.length) throw new Error('Session unavailable');
		await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1 AND released_at IS NULL', [ticketId]);
		await readyAfterService(client, ownerId);
		await client.query('COMMIT');
		return result.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// The session's CS completes a service once Finance has confirmed its payment. The session becomes read-only like a
// cancelled one, its desk is released (ending the customer tablet's access) and the confirmation can no longer be
// cancelled. Repeating the request after it succeeded returns the same result. When the customer bought from stock,
// the sold quantities leave the stock in the same transaction; a shortage stops the completion ("stock_short").
export async function completeServiceSession(pool: Pool, ticketId: string, ownerId: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)) throw new Error('Invalid ticket identifier');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query('SELECT cancelled_at, completed_at::text AS completed_at FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 FOR NO KEY UPDATE', [ticketId, ownerId]);
		if (!session.rows.length || session.rows[0].cancelled_at) throw new Error('Session unavailable');
		if (session.rows[0].completed_at) { await client.query('COMMIT'); return { status: 'completed', completed_at: session.rows[0].completed_at }; }
		if (!(await isSessionPaid(client, ticketId))) { await client.query('COMMIT'); return { status: 'not_paid', completed_at: null }; }
		try { await deductSoldStock(client, ticketId, ownerId); }
		catch (error) {
			if (!(error instanceof StockShortError)) throw error;
			await client.query('ROLLBACK');
			return { status: 'stock_short', completed_at: null, short_items: error.items };
		}
		const result = await client.query('UPDATE service_sessions SET completed_at = now(), completed_by = $2 WHERE ticket_id = $1 RETURNING completed_at::text AS completed_at', [ticketId, ownerId]);
		await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1 AND released_at IS NULL', [ticketId]);
		await readyAfterService(client, ownerId);
		await client.query('COMMIT');
		return { status: 'completed', completed_at: result.rows[0].completed_at };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
