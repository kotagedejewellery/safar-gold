import type { Pool } from 'pg';
import { serviceStages } from '../service-stage';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getServiceStage(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query('SELECT service_stage AS stage, stage_version AS version FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2', [ticketId, actorId]);
	return result.rows[0] ?? null;
}

export async function saveServiceStage(pool: Pool, ticketId: string, actorId: string, id: string, stage: string, version: number) {
	if (!uuid.test(ticketId) || !uuid.test(id) || !Object.hasOwn(serviceStages, stage) || !Number.isInteger(version) || version < 0 || version >= 2147483647) throw new Error('Invalid stage request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query('SELECT service_stage, stage_version FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL FOR UPDATE', [ticketId, actorId]);
		if (!session.rows.length) throw new Error('Session unavailable');
		const existing = await client.query('SELECT ticket_id, actor_id, stage, expected_version, result_version FROM service_stage_events WHERE id = $1', [id]);
		if (existing.rows.length) {
			const event = existing.rows[0];
			if (event.ticket_id !== ticketId || event.actor_id !== actorId || event.stage !== stage || event.expected_version !== version) throw new Error('Request identifier already used');
			await client.query('COMMIT');
			return { status: 'saved', stage: event.stage, version: event.result_version };
		}
		if (session.rows[0].stage_version !== version) {
			await client.query('COMMIT');
			return { status: 'conflict', stage: session.rows[0].service_stage, version: session.rows[0].stage_version };
		}
		await client.query('UPDATE service_sessions SET service_stage = $3, stage_version = stage_version + 1 WHERE ticket_id = $1 AND owner_id = $2', [ticketId, actorId, stage]);
		await client.query('INSERT INTO service_stage_events (id, ticket_id, actor_id, stage, expected_version, result_version) VALUES ($1, $2, $3, $4, $5, $5 + 1)', [id, ticketId, actorId, stage, version]);
		await client.query('COMMIT');
		return { status: 'saved', stage, version: version + 1 };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
