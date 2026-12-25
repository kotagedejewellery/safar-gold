import type { Pool } from 'pg';
import { advanceStageNow } from './service-stage';
import { connectDeskTablet, disconnectTablet } from './customer-pairing';
import { placedToday } from './desk-day';
import { readyAfterService } from './queue-availability';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function activeDesk(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT d.id, d.desk_label, d.assigned_at::text AS assigned_at, d.released_at::text AS released_at,
		 EXISTS (SELECT 1 FROM customer_pairings p WHERE p.desk_assignment_id = d.id AND p.device_hash IS NOT NULL AND p.device_expires_at > now()) AS tablet_connected
		 FROM service_desk_assignments d JOIN service_sessions s ON s.ticket_id = d.ticket_id
		 WHERE d.ticket_id = $1 AND s.owner_id = $2 AND ${placedToday('d')}`, [ticketId, actorId]
	);
	return result.rows[0] ?? null;
}

export async function assignDesk(pool: Pool, ticketId: string, actorId: string, id: string, label: string) {
	if (!uuid.test(ticketId) || !uuid.test(id) || typeof label !== 'string' || !label.trim() || label.trim().length > 40) throw new Error('Invalid desk assignment');
	const desk = label.trim();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		// A registered desk (one that has a customer tablet) may only be used by the CS who selected it today.
		const foreign = await client.query(
			`SELECT 1 FROM service_desks k WHERE lower(btrim(k.label)) = lower($1)
			 AND NOT EXISTS (SELECT 1 FROM cs_desk_selections c WHERE c.desk_id = k.id AND c.user_id = $2)`, [desk, actorId]
		);
		if (foreign.rowCount) throw new Error('Desk not selected');
		const result = await client.query(
			`WITH owned AS MATERIALIZED (SELECT ticket_id FROM service_sessions WHERE ticket_id = $2 AND owner_id = $4 AND cancelled_at IS NULL AND completed_at IS NULL FOR SHARE)
			 INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by)
			 SELECT $1, ticket_id, $3, $4 FROM owned
			 ON CONFLICT (id) DO UPDATE SET id = service_desk_assignments.id
			 WHERE service_desk_assignments.ticket_id = $2 AND service_desk_assignments.desk_label = $3 AND service_desk_assignments.assigned_by = $4
			 RETURNING id, desk_label, assigned_at::text AS assigned_at, released_at::text AS released_at, (xmax = 0) AS inserted`, [id, ticketId, desk, actorId]
		);
		if (!result.rows.length) throw new Error('Desk unavailable');
		const { inserted, ...assignment } = result.rows[0];
		// A new assignment of a ticket still on call today is announced on the TV only when it sends the customer to a
		// desk not yet announced for this number (the call already named the CS's desk); a retry is not announced twice.
		if (inserted) {
			// The tablet installed at this desk shows the session without a pairing code.
			await connectDeskTablet(client, assignment.id, desk, actorId);
			await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-queue-audio', 0))");
			await client.query(
				`INSERT INTO queue_audio_events (ticket_id, service_date, lane, number, desk_label)
				 SELECT id, service_date, lane, number, $2 FROM queue_tickets
				 WHERE id = $1 AND status = 'called' AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
				 AND lower(btrim($2)) IS DISTINCT FROM (SELECT lower(btrim(a.desk_label)) FROM queue_audio_events a WHERE a.ticket_id = $1 ORDER BY a.id DESC LIMIT 1)`, [ticketId, desk]
			);
		}
		await client.query('COMMIT');
		return assignment;
	} catch (error) {
		await client.query('ROLLBACK');
		if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return null;
		throw error;
	} finally { client.release(); }
}

export async function releaseDesk(pool: Pool, ticketId: string, actorId: string, id: string) {
	if (!uuid.test(ticketId) || !uuid.test(id)) throw new Error('Invalid desk assignment');
	const result = await pool.query(
		`WITH owned AS MATERIALIZED (SELECT ticket_id FROM service_sessions WHERE ticket_id = $2 AND owner_id = $3 FOR SHARE)
		 UPDATE service_desk_assignments d SET released_at = COALESCE(d.released_at, now())
		 FROM owned s WHERE d.id = $1 AND d.ticket_id = $2 AND s.ticket_id = d.ticket_id
		 RETURNING d.id, d.desk_label, d.assigned_at::text AS assigned_at, d.released_at::text AS released_at`, [id, ticketId, actorId]
	);
	if (!result.rows.length) throw new Error('Desk unavailable');
	await readyAfterService(pool, actorId);
	return result.rows[0];
}

// Administrator: renames a desk. Refused while a service is shown at it today; placements left from
// earlier days at the old name are released so they cannot hold the new name.
export async function renameDesk(pool: Pool, deskId: string, label: string) {
	if (!uuid.test(deskId) || typeof label !== 'string' || !label.trim() || label.trim().length > 40) throw new Error('Invalid desk');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const desk = await client.query('SELECT label FROM service_desks WHERE id = $1 FOR UPDATE', [deskId]);
		if (!desk.rowCount) throw new Error('Desk unavailable');
		const busy = await client.query(`SELECT 1 FROM service_desk_assignments d WHERE lower(btrim(d.desk_label)) = lower(btrim($1)) AND ${placedToday('d')}`, [desk.rows[0].label]);
		if (busy.rowCount) throw new Error('Desk in use');
		await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE released_at IS NULL AND lower(btrim(desk_label)) = lower(btrim($1))', [desk.rows[0].label]);
		await client.query('UPDATE service_desks SET label = $2 WHERE id = $1', [deskId, label.trim()]);
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Administrator: takes the tablet account off its desk (the account stays) or installs a tablet account
// that has no desk on a desk that has no tablet.
export async function setDeskTablet(pool: Pool, deskId: string, userId: string | null) {
	if (!uuid.test(deskId) || (userId !== null && (typeof userId !== 'string' || !userId || userId.length > 128))) throw new Error('Invalid desk');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		if (!(await client.query('SELECT 1 FROM service_desks WHERE id = $1 FOR UPDATE', [deskId])).rowCount) throw new Error('Desk unavailable');
		if (userId === null) {
			const removed = await client.query('DELETE FROM customer_tablets WHERE desk_id = $1 RETURNING user_id', [deskId]);
			if (!removed.rowCount) throw new Error('No tablet');
			await disconnectTablet(client, removed.rows[0].user_id);
		} else {
			const tablet = await client.query(`SELECT 1 FROM "user" u WHERE u.id = $1 AND u.role = 'customer_tablet' AND NOT EXISTS (SELECT 1 FROM customer_tablets t WHERE t.user_id = u.id) FOR UPDATE`, [userId]);
			if (!tablet.rowCount) throw new Error('Tablet unavailable');
			await client.query('INSERT INTO customer_tablets (user_id, desk_id) VALUES ($1, $2)', [userId, deskId]);
		}
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Desks registered by the administrator, with the CS currently working at each one.
export async function myDesk(pool: Pool, actorId: string) {
	const result = await pool.query(
		`SELECT k.id, k.label,
		 EXISTS (SELECT 1 FROM customer_tablets t JOIN "user" u ON u.id = t.user_id WHERE t.desk_id = k.id AND u.banned IS NOT TRUE) AS has_tablet,
		 COALESCE(c.user_id = $1, false) AS mine, CASE WHEN c.user_id <> $1 THEN h.name END AS held_by,
		 CASE WHEN c.user_id = $1 THEN (SELECT CASE t.lane WHEN 'lm' THEN 'LM-' ELSE 'P-' END || lpad(t.number::text, greatest(3, length(t.number::text)), '0')
		   FROM service_desk_assignments d JOIN queue_tickets t ON t.id = d.ticket_id
		   WHERE lower(btrim(d.desk_label)) = lower(btrim(k.label)) AND ${placedToday('d')} LIMIT 1) END AS showing
		 FROM service_desks k LEFT JOIN cs_desk_selections c ON c.desk_id = k.id LEFT JOIN "user" h ON h.id = c.user_id
		 ORDER BY lower(btrim(k.label)), k.id`, [actorId]
	);
	const desks = result.rows.map(({ mine, ...desk }) => desk);
	const index = result.rows.findIndex((row) => row.mine);
	return { desk: index >= 0 ? desks[index] : null, desks };
}

// Selects the desk this CS works at. Another CS's desk can be taken over only while none of
// that CS's services is placed at it and no number that CS called today is still waiting to start; the previous selection of this CS is replaced, and a service
// still shown at the desk this CS leaves is released so its tablet returns to the welcome screen.
export async function selectMyDesk(pool: Pool, actorId: string, deskId: string | null) {
	if (deskId !== null && !uuid.test(deskId)) throw new Error('Invalid desk');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const previous = await client.query('SELECT k.id, k.label FROM cs_desk_selections c JOIN service_desks k ON k.id = c.desk_id WHERE c.user_id = $1 FOR UPDATE OF c', [actorId]);
		if (previous.rowCount && previous.rows[0].id !== deskId) {
			await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE released_at IS NULL AND lower(btrim(desk_label)) = lower(btrim($1))', [previous.rows[0].label]);
			// Time to show a running service at the new desk before the next number is called there.
			await readyAfterService(client, actorId);
		}
		if (deskId === null) await client.query('DELETE FROM cs_desk_selections WHERE user_id = $1', [actorId]);
		else {
			const desk = await client.query('SELECT label FROM service_desks WHERE id = $1 FOR UPDATE', [deskId]);
			if (!desk.rowCount) throw new Error('Desk unavailable');
			const busy = await client.query(
				`SELECT 1 FROM cs_desk_selections c JOIN service_desk_assignments d ON lower(btrim(d.desk_label)) = lower(btrim($2)) AND ${placedToday('d')}
				 JOIN service_sessions s ON s.ticket_id = d.ticket_id AND s.owner_id = c.user_id
				 WHERE c.desk_id = $1 AND c.user_id <> $3`, [deskId, desk.rows[0].label, actorId]
			);
			if (busy.rowCount) throw new Error('Desk in use');
			// The holder's numbers called today and not yet started are announced at this desk; the customer is on the way.
			const awaiting = await client.query(
				`SELECT 1 FROM cs_desk_selections c JOIN queue_tickets t ON t.called_by = c.user_id AND t.status = 'called'
				 AND t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
				 WHERE c.desk_id = $1 AND c.user_id <> $2 AND NOT EXISTS (SELECT 1 FROM service_sessions s WHERE s.ticket_id = t.id)`, [deskId, actorId]
			);
			if (awaiting.rowCount) throw new Error('Desk awaiting customer');
			await client.query('DELETE FROM cs_desk_selections WHERE desk_id = $1 OR user_id = $2', [deskId, actorId]);
			await client.query('INSERT INTO cs_desk_selections (user_id, desk_id) VALUES ($1, $2)', [actorId, deskId]);
		}
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
	return myDesk(pool, actorId);
}

// Places the CS's session at the desk the CS selected. The session that was at that desk and any
// other desk of this session are released first; their data stays as it is.
export async function placeSessionAtMyDesk(pool: Pool, ticketId: string, actorId: string, id: string) {
	if (!uuid.test(ticketId) || !uuid.test(id)) throw new Error('Invalid desk assignment');
	const selected = await pool.query('SELECT k.label FROM cs_desk_selections c JOIN service_desks k ON k.id = c.desk_id WHERE c.user_id = $1', [actorId]);
	if (!selected.rowCount) throw new Error('No desk selected');
	const label: string = selected.rows[0].label;
	const current = await activeDesk(pool, ticketId, actorId);
	if (current && current.desk_label.trim().toLowerCase() === label.trim().toLowerCase()) {
		// Already at this desk: (re)connect the desk's tablet, e.g. after the administrator installed a new one.
		if (current.tablet_connected) return current;
		const client = await pool.connect();
		try { await connectDeskTablet(client, current.id, label, actorId); } finally { client.release(); }
		const placed = await activeDesk(pool, ticketId, actorId);
		if (placed?.tablet_connected) await advanceStageNow(pool, ticketId, actorId, 'welcome');
		return placed;
	}
	await pool.query(
		`UPDATE service_desk_assignments SET released_at = now()
		 WHERE released_at IS NULL AND (lower(btrim(desk_label)) = lower(btrim($1)) OR ticket_id = $2)
		 AND EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = $2 AND owner_id = $3 AND cancelled_at IS NULL AND completed_at IS NULL)`, [label, ticketId, actorId]
	);
	const assignment = await assignDesk(pool, ticketId, actorId, id, label);
	if (!assignment) return null;
	const placed = await activeDesk(pool, ticketId, actorId);
	if (placed?.tablet_connected) await advanceStageNow(pool, ticketId, actorId, 'welcome');
	return placed;
}
