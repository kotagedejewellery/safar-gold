import type { Pool } from 'pg';
import { advanceStage } from './service-stage';
import { refuseWhenPaid } from './payment-lock';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listServiceItems(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT i.id, i.description FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id
		 WHERE i.ticket_id = $1 AND s.owner_id = $2 ORDER BY i.created_at, i.id`, [ticketId, ownerId]
	);
	return result.rows;
}

export async function addServiceItem(pool: Pool, ticketId: string, ownerId: string, id: string, description: string) {
	if (!uuid.test(ticketId) || !uuid.test(id) || typeof description !== 'string' || !description.trim() || description.length > 200) throw new Error('Invalid item');
	// The item and the stage it starts commit together; a replayed request (same id) leaves the stage alone.
	const client = await pool.connect();
	try {
	await client.query('BEGIN');
	await refuseWhenPaid(client, ticketId);
	const result = await client.query(
		`WITH owned AS MATERIALIZED (SELECT ticket_id FROM service_sessions WHERE ticket_id = $2 AND owner_id = $4 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE)
		 INSERT INTO service_items (id, ticket_id, description)
		 SELECT $1, ticket_id, $3 FROM owned
		 ON CONFLICT (id) DO UPDATE SET id = service_items.id
		 WHERE service_items.ticket_id = $2 AND service_items.description = $3
		 RETURNING id, description, (xmax = 0) AS created`, [id, ticketId, description, ownerId]
	);
	if (!result.rows.length) throw new Error('Item unavailable');
	const { created, ...item } = result.rows[0];
	if (created) await advanceStage(client, ticketId, ownerId, 'inspection');
	await client.query('COMMIT');
	return item;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
