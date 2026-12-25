import type { Pool } from 'pg';
import { placedToday } from './desk-day';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function inspectionConsentHistory(pool: Pool, ticketId: string, actor: string, after: string | null) {
	if (!uuid.test(ticketId) || (after !== null && !uuid.test(after))) throw new Error('Invalid session or cursor');
	const result = await pool.query(`SELECT r.id, r.item_description, r.action_description, r.created_at::text,
		p.body, u.name AS actor_name, decision.decision, decision.created_at::text AS decided_at, decision.signature::text AS signature
		FROM inspection_consent_requests r JOIN service_sessions s ON s.ticket_id = r.ticket_id AND s.owner_id = $2
		JOIN inspection_consent_publications p ON p.id = r.publication_id JOIN "user" u ON u.id = r.created_by
		LEFT JOIN inspection_consent_decisions decision ON decision.request_id = r.id
		WHERE r.ticket_id = $1 AND ($3::uuid IS NULL OR r.sequence < (SELECT sequence FROM inspection_consent_requests WHERE id = $3 AND ticket_id = $1))
		ORDER BY r.sequence DESC LIMIT 11`, [ticketId, actor, after]);
	const entries = result.rows.slice(0, 10);
	return { entries, nextCursor: result.rows.length > 10 ? entries[entries.length - 1].id : null };
}

export async function inspectionConsentContext(pool: Pool, ticketId: string, actor: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT t.lane,
		(SELECT jsonb_build_object('id', p.id, 'body', p.body) FROM inspection_consent_publications p WHERE p.kind = 'inspection' ORDER BY p.sequence DESC LIMIT 1) AS publication,
		(SELECT jsonb_build_object('id', r.id, 'item_description', r.item_description, 'action_description', r.action_description,
		  'created_at', r.created_at, 'decision', decision.decision, 'decided_at', decision.created_at, 'signature', decision.signature::text, 'connected', (${placedToday('d')} AND cp.device_hash = r.device_hash AND cp.device_expires_at > now() AND s.owner_id = r.created_by))
		 FROM inspection_consent_requests r JOIN service_desk_assignments d ON d.id = r.assignment_id
		 LEFT JOIN inspection_consent_decisions decision ON decision.request_id = r.id
		 LEFT JOIN customer_pairings cp ON cp.desk_assignment_id = d.id WHERE r.ticket_id = s.ticket_id ORDER BY r.sequence DESC LIMIT 1) AS request,
		-- The newest answer per item, so the desk sees before cutting which items the customer agreed to (UAT 2026-12-25, T2).
		COALESCE((SELECT jsonb_agg(jsonb_build_object('item_id', i.id, 'status', CASE WHEN r.id IS NULL THEN 'none' ELSE COALESCE(dec.decision, 'waiting') END) ORDER BY i.created_at, i.id)
		 FROM service_items i LEFT JOIN LATERAL (SELECT q.id FROM inspection_consent_requests q WHERE q.item_id = i.id ORDER BY q.sequence DESC LIMIT 1) r ON true
		 LEFT JOIN inspection_consent_decisions dec ON dec.request_id = r.id WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL), '[]'::jsonb) AS items
		FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, actor]);
	return result.rows[0] ?? null;
}

export async function createInspectionConsentRequest(pool: Pool, actor: string, input: { id: string; ticketId: string; itemId: string; publicationId: string; action: string }) {
	const { action } = input;
	if (![input.id, input.ticketId, input.itemId, input.publicationId].every((v) => typeof v === 'string' && uuid.test(v)) || typeof action !== 'string' || !action.trim() || action.length > 500) throw new Error('Invalid request');
	const id = input.id.toLowerCase(), ticketId = input.ticketId.toLowerCase(), itemId = input.itemId.toLowerCase(), publicationId = input.publicationId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`inspection-consent-request:${id}`]);
		const session = await client.query(`SELECT s.owner_id, t.lane FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id WHERE s.ticket_id = $1 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR SHARE OF s`, [ticketId]);
		if (!session.rowCount || session.rows[0].owner_id !== actor || session.rows[0].lane !== 'perhiasan') throw new Error('Session unavailable');
		if ((await client.query('SELECT 1 FROM inspection_consent_request_cancellations WHERE id = $1', [id])).rowCount) throw new Error('Request cancelled');
		const saved = await client.query('SELECT ticket_id, item_id, publication_id, action_description, created_by FROM inspection_consent_requests WHERE id = $1', [id]);
		if (saved.rowCount) {
			const row = saved.rows[0];
			if (row.ticket_id !== ticketId || row.item_id !== itemId || row.publication_id !== publicationId || row.action_description !== action.trim() || row.created_by !== actor) throw new Error('Request unavailable');
			await client.query('COMMIT'); return { id };
		}
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-inspection-consent-publication', 0))");
		const current = await client.query("SELECT id FROM inspection_consent_publications WHERE kind = 'inspection' ORDER BY sequence DESC LIMIT 1");
		if (current.rows[0]?.id !== publicationId) throw new Error('Publication changed');
		const item = await client.query('SELECT description FROM service_items WHERE id = $1 AND ticket_id = $2 AND removed_at IS NULL', [itemId, ticketId]);
		if (!item.rowCount) throw new Error('Item unavailable');
		const device = await client.query(`SELECT d.id, p.device_hash FROM service_desk_assignments d JOIN customer_pairings p ON p.desk_assignment_id = d.id
			WHERE d.ticket_id = $1 AND ${placedToday('d')} AND p.device_hash IS NOT NULL AND p.device_expires_at > now() FOR SHARE OF d, p`, [ticketId]);
		if (!device.rowCount) throw new Error('Device unavailable');
		await client.query(`INSERT INTO inspection_consent_requests (id, ticket_id, item_id, item_description, action_description, publication_id, assignment_id, device_hash, created_by)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, ticketId, itemId, item.rows[0].description, action.trim(), publicationId, device.rows[0].id, device.rows[0].device_hash, actor]);
		await client.query('COMMIT'); return { id };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function resolveInspectionConsentRequest(pool: Pool, actor: string, id: string, ticketId: string) {
	if (!uuid.test(id) || !uuid.test(ticketId)) throw new Error('Invalid request');
	id = id.toLowerCase(); ticketId = ticketId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`inspection-consent-request:${id}`]);
		const session = await client.query('SELECT owner_id FROM service_sessions WHERE ticket_id = $1 FOR SHARE', [ticketId]);
		if (!session.rowCount || session.rows[0].owner_id !== actor) throw new Error('Session unavailable');
		const saved = await client.query('SELECT ticket_id, created_by FROM inspection_consent_requests WHERE id = $1', [id]);
		if (saved.rowCount) {
			if (saved.rows[0].ticket_id !== ticketId || saved.rows[0].created_by !== actor) throw new Error('Request unavailable');
			await client.query('COMMIT'); return 'saved';
		}
		const cancelled = await client.query(`INSERT INTO inspection_consent_request_cancellations (id, ticket_id, actor_id) VALUES ($1, $2, $3)
			ON CONFLICT (id) DO UPDATE SET id = inspection_consent_request_cancellations.id
			WHERE inspection_consent_request_cancellations.ticket_id = $2 AND inspection_consent_request_cancellations.actor_id = $3 RETURNING id`, [id, ticketId, actor]);
		if (!cancelled.rowCount) throw new Error('Request unavailable');
		await client.query('COMMIT'); return 'cancelled';
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
