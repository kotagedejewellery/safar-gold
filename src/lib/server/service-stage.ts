import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { serviceStages } from '../service-stage';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// auto: the latest change was made automatically. review_ready: every recorded item has a validation result and none of
// its latest results is pending, so the CS is offered "Tinjau informasi" (that step stays the CS's decision).
export async function getServiceStage(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT s.service_stage AS stage, s.stage_version AS version,
		COALESCE((SELECT e.source = 'auto' FROM service_stage_events e WHERE e.ticket_id = s.ticket_id ORDER BY e.result_version DESC, e.created_at DESC LIMIT 1), false) AS auto,
		(EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = s.ticket_id)
		 AND NOT EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = s.ticket_id AND NOT EXISTS (SELECT 1 FROM inspection_notes n WHERE n.item_id = i.id AND n.phase = 'validation'))
		 AND NOT EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (n.item_id, n.phase, n.kind) n.status FROM inspection_notes n JOIN service_items i ON i.id = n.item_id
		   WHERE i.ticket_id = s.ticket_id ORDER BY n.item_id, n.phase, n.kind, n.created_at DESC, n.id DESC) latest WHERE latest.status = 'pending')) AS review_ready
		FROM service_sessions s WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, actorId]);
	return result.rows[0] ?? null;
}

const stageOrder = Object.keys(serviceStages);
// Moves the stage forward to the step the CS's latest activity belongs to: never backwards, never past a step the
// CS chose further on, never on a cancelled session. The stage is a display marker, not proof of anything.
export async function advanceStage(db: Pool | PoolClient, ticketId: string, actorId: string, stage: 'welcome' | 'inspection' | 'validation') {
	await db.query(`WITH current AS (
			SELECT ticket_id, service_stage FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL FOR NO KEY UPDATE
		), updated AS (
			UPDATE service_sessions s SET service_stage = $3, stage_version = s.stage_version + 1 FROM current c
			WHERE s.ticket_id = c.ticket_id AND (c.service_stage IS NULL OR array_position($5::text[], c.service_stage) < array_position($5::text[], $3))
			RETURNING s.stage_version
		)
		INSERT INTO service_stage_events (id, ticket_id, actor_id, stage, expected_version, result_version, source)
		SELECT $4, $1, $2, $3, stage_version - 1, stage_version, 'auto' FROM updated`, [ticketId, actorId, stage, randomUUID(), stageOrder]);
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
