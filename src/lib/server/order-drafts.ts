import { checkOrderSql } from '../customer-inspection';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { advanceStageNow } from './service-stage';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getDraftOrder(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT o.id, o.ticket_id, o.created_at::text AS created_at
		FROM order_drafts o JOIN service_sessions s ON s.ticket_id = o.ticket_id
		WHERE o.ticket_id = $1 AND s.owner_id = $2`, [ticketId, ownerId]);
	return result.rows[0] ?? null;
}

export async function reviewDraftOrder(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT o.id, s.transaction_intent AS intent,
		COALESCE((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'description', i.description, 'inspections',
			COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', n.phase, 'kind', n.kind, 'status', n.status,
				'weight_grams', n.weight_grams::text, 'purity_percent', n.purity_percent::text, 'customer_result', n.customer_result) ORDER BY n.phase, ${checkOrderSql('n.kind')})
				FROM (SELECT DISTINCT ON (phase, kind) phase, kind, status, weight_grams, purity_percent, customer_result
					FROM inspection_notes WHERE item_id = i.id ORDER BY phase, kind, created_at DESC, id DESC) n), '[]'::jsonb)) ORDER BY i.created_at, i.id)
			FROM service_items i WHERE i.ticket_id = o.ticket_id AND i.removed_at IS NULL), '[]'::jsonb) AS items
		FROM order_drafts o JOIN service_sessions s ON s.ticket_id = o.ticket_id
		WHERE o.ticket_id = $1 AND s.owner_id = $2`, [ticketId, ownerId]);
	return result.rows[0] ?? null;
}

export async function listDraftItems(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT i.id, i.description FROM order_drafts o
		JOIN service_sessions s ON s.ticket_id = o.ticket_id
		JOIN service_items i ON i.ticket_id = o.ticket_id AND i.removed_at IS NULL
		WHERE o.ticket_id = $1 AND s.owner_id = $2 ORDER BY i.created_at, i.id`, [ticketId, ownerId]);
	return result.rows;
}

export async function openDraftOrder(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`WITH owned AS MATERIALIZED (SELECT ticket_id, transaction_intent FROM service_sessions WHERE ticket_id = $2 AND owner_id = $3 AND cancelled_at IS NULL AND completed_at IS NULL FOR SHARE)
		INSERT INTO order_drafts (id, ticket_id, created_by)
		SELECT $1, s.ticket_id, $3 FROM owned s
		WHERE s.transaction_intent IS NOT NULL OR EXISTS (SELECT 1 FROM order_drafts WHERE ticket_id = s.ticket_id)
		ON CONFLICT (ticket_id) DO UPDATE SET ticket_id = order_drafts.ticket_id
		RETURNING id, ticket_id, created_at::text AS created_at`, [randomUUID(), ticketId, ownerId]);
	if (!result.rows.length) throw new Error('Draft unavailable');
	// When the customer buys, a prepared draft with a chosen item is Tinjau informasi.
	await advanceStageNow(pool, ticketId, ownerId, null);
	return result.rows[0];
}
