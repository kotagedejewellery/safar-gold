import type { Pool } from 'pg';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function activeDesk(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT d.id, d.desk_label, d.assigned_at::text AS assigned_at, d.released_at::text AS released_at
		 FROM service_desk_assignments d JOIN service_sessions s ON s.ticket_id = d.ticket_id
		 WHERE d.ticket_id = $1 AND s.owner_id = $2 AND d.released_at IS NULL`, [ticketId, actorId]
	);
	return result.rows[0] ?? null;
}

export async function assignDesk(pool: Pool, ticketId: string, actorId: string, id: string, label: string) {
	if (!uuid.test(ticketId) || !uuid.test(id) || typeof label !== 'string' || !label.trim() || label.trim().length > 40) throw new Error('Invalid desk assignment');
	const desk = label.trim();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const result = await client.query(
			`WITH owned AS MATERIALIZED (SELECT ticket_id FROM service_sessions WHERE ticket_id = $2 AND owner_id = $4 AND cancelled_at IS NULL FOR SHARE)
			 INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by)
			 SELECT $1, ticket_id, $3, $4 FROM owned
			 ON CONFLICT (id) DO UPDATE SET id = service_desk_assignments.id
			 WHERE service_desk_assignments.ticket_id = $2 AND service_desk_assignments.desk_label = $3 AND service_desk_assignments.assigned_by = $4
			 RETURNING id, desk_label, assigned_at::text AS assigned_at, released_at::text AS released_at, (xmax = 0) AS inserted`, [id, ticketId, desk, actorId]
		);
		if (!result.rows.length) throw new Error('Desk unavailable');
		const { inserted, ...assignment } = result.rows[0];
		// A new assignment of a ticket still on call today is announced on the TV; a retried request is not announced twice.
		if (inserted) {
			await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-queue-audio', 0))");
			await client.query(
				`INSERT INTO queue_audio_events (ticket_id, service_date, lane, number, desk_label)
				 SELECT id, service_date, lane, number, $2 FROM queue_tickets
				 WHERE id = $1 AND status = 'called' AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date`, [ticketId, desk]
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
	return result.rows[0];
}
