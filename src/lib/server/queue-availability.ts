import type { Pool, PoolClient } from 'pg';
import { placedToday } from './desk-day';

const today = "(now() AT TIME ZONE 'Asia/Jakarta')::date";

/** Right after a service ends the CS gets this long before the next number is called. */
export const READY_DELAY_SECONDS = 30;
/** A CS whose dashboard has not been open for this long gets no number. */
export const SEEN_SECONDS = 45;

// A number this CS called today whose session has not started: the customer is on the way.
export const awaitingSql = (user: string) => `EXISTS (SELECT 1 FROM queue_tickets w WHERE w.called_by = ${user} AND w.status = 'called'
	AND w.service_date = ${today} AND NOT EXISTS (SELECT 1 FROM service_sessions s WHERE s.ticket_id = w.id))`;
// An open session at a desk today, or one started today by a CS with a desk that never reached that desk. "Selesai di meja"
// frees the CS while the session itself stays open.
export const servingSql = (user: string) => `EXISTS (SELECT 1 FROM service_sessions s
	WHERE s.owner_id = ${user} AND s.cancelled_at IS NULL AND s.completed_at IS NULL AND (
	 EXISTS (SELECT 1 FROM service_desk_assignments d WHERE d.ticket_id = s.ticket_id AND ${placedToday('d')})
	 OR (NOT EXISTS (SELECT 1 FROM service_desk_assignments d WHERE d.ticket_id = s.ticket_id)
	  AND EXISTS (SELECT 1 FROM queue_tickets o WHERE o.id = s.ticket_id AND o.service_date = ${today})
	  AND EXISTS (SELECT 1 FROM cs_desk_selections m WHERE m.user_id = ${user}))))`;

// a: the CS's cs_queue_availability row (may be missing). A finished or cancelled service moves ready_at ahead.
const stateSql = (user: string, a: string) => `CASE
	WHEN ${awaitingSql(user)} THEN 'awaiting' WHEN ${servingSql(user)} THEN 'serving'
	WHEN ${a}.accepting IS NOT TRUE OR (${a}.ready_at AT TIME ZONE 'Asia/Jakarta')::date < ${today}
	 OR ${a}.seen_at <= now() - interval '${SEEN_SECONDS} seconds' THEN 'paused'
	WHEN ${a}.ready_at > now() THEN 'soon' ELSE 'ready' END`;

export type QueueState = 'no_desk' | 'paused' | 'soon' | 'ready' | 'awaiting' | 'serving';

export async function myAvailability(pool: Pool, actorId: string): Promise<{ state: QueueState; accepting: boolean; ready_in: number | null }> {
	const { rows } = await pool.query(
		`SELECT EXISTS (SELECT 1 FROM cs_desk_selections m WHERE m.user_id = u.id) AS has_desk, ${stateSql('u.id', 'a')} AS state,
		 COALESCE(a.accepting AND (a.ready_at AT TIME ZONE 'Asia/Jakarta')::date >= ${today}, false) AS accepting,
		 greatest(0, ceil(extract(epoch FROM a.ready_at - now())))::int AS ready_in
		 FROM (SELECT $1::text AS id) u LEFT JOIN cs_queue_availability a ON a.user_id = u.id`, [actorId]);
	const { has_desk, state, accepting, ready_in } = rows[0];
	return { state: !has_desk && !['awaiting', 'serving'].includes(state) ? 'no_desk' : state, accepting, ready_in: state === 'soon' ? ready_in : null };
}

/** The CS takes numbers from now on, or pauses. Taking numbers needs a desk, since the TV sends the customer there. */
export async function setAvailability(pool: Pool, actorId: string, accepting: boolean) {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		// The same lock as a call, so a number is never assigned after the pause was confirmed.
		await lockCaller(client, actorId);
		if (accepting && !(await client.query('SELECT 1 FROM cs_desk_selections WHERE user_id = $1', [actorId])).rowCount) throw new Error('No desk selected');
		await client.query(
			`INSERT INTO cs_queue_availability (user_id, accepting) VALUES ($1, $2)
			 ON CONFLICT (user_id) DO UPDATE SET accepting = $2, ready_at = now(), seen_at = now()`, [actorId, accepting]);
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

/** The CS dashboard is open. */
export async function seenAtDashboard(pool: Pool, actorId: string) {
	await pool.query('UPDATE cs_queue_availability SET seen_at = now() WHERE user_id = $1', [actorId]);
}

/** The CS's customer left (finished, cancelled, absent, desk freed, session handed over): a short break before the next. */
export async function readyAfterService(client: Pool | PoolClient, userId: string) {
	await client.query(`UPDATE cs_queue_availability SET ready_at = now() + interval '${READY_DELAY_SECONDS} seconds'
		WHERE user_id = $1 AND accepting AND (ready_at AT TIME ZONE 'Asia/Jakarta')::date = ${today}`, [userId]);
}

export async function lockCaller(client: PoolClient, actorId: string) {
	await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-queue-call:' || $1, 0))", [actorId]);
}

/** CS who can take a number now, the longest free first. */
export async function readyCs(client: Pool | PoolClient, only: string | null = null): Promise<string[]> {
	const { rows } = await client.query(
		`SELECT a.user_id FROM cs_queue_availability a JOIN "user" u ON u.id = a.user_id JOIN cs_desk_selections m ON m.user_id = a.user_id
		 WHERE u.role = 'cs' AND u.banned IS NOT TRUE AND ($1::text IS NULL OR a.user_id = $1) AND ${stateSql('a.user_id', 'a')} = 'ready'
		 ORDER BY a.ready_at, a.user_id`, [only]);
	return rows.map((row) => row.user_id);
}

// Administrator: every registered desk with the CS working there and what that CS is doing. No customer data.
export async function deskStatuses(pool: Pool) {
	const { rows } = await pool.query(
		`SELECT k.id, k.label, u.name AS cs_name,
		 EXISTS (SELECT 1 FROM customer_tablets t JOIN "user" x ON x.id = t.user_id WHERE t.desk_id = k.id AND x.banned IS NOT TRUE) AS has_tablet,
		 CASE WHEN m.user_id IS NULL THEN 'empty' ELSE ${stateSql('m.user_id', 'a')} END AS state,
		 n.lane, n.number
		 FROM service_desks k LEFT JOIN cs_desk_selections m ON m.desk_id = k.id LEFT JOIN "user" u ON u.id = m.user_id
		 LEFT JOIN cs_queue_availability a ON a.user_id = m.user_id
		 LEFT JOIN LATERAL (SELECT t.lane, t.number FROM queue_tickets t LEFT JOIN service_sessions s ON s.ticket_id = t.id
		  LEFT JOIN service_desk_assignments d ON d.ticket_id = t.id AND ${placedToday('d')}
		  WHERE (s.ticket_id IS NULL AND t.called_by = m.user_id AND t.status = 'called' AND t.service_date = ${today})
		  OR (s.owner_id = m.user_id AND s.cancelled_at IS NULL AND s.completed_at IS NULL AND (d.ticket_id IS NOT NULL
		   OR (t.service_date = ${today} AND NOT EXISTS (SELECT 1 FROM service_desk_assignments h WHERE h.ticket_id = t.id))))
		  ORDER BY s.ticket_id IS NOT NULL, d.ticket_id IS NULL LIMIT 1) n ON true
		 ORDER BY lower(btrim(k.label)), k.id`);
	return rows;
}
