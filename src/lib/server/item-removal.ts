import type { Pool } from 'pg';
import { advanceStage } from './service-stage';
import { isSessionPaid } from './payment-lock';
import { agreedSql } from './sale-agreements';
import { other, removalReasons, validChoice } from '../intake-options';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The session's CS takes an item out of the session before the customer agrees to the transaction. The item is only
 * marked as removed (by whom, when): its checks, photos and consents stay as evidence, while the session's lists,
 * readiness, versions, prices and stock stop counting it, so a version saved with it is no longer current.
 * removed: done (also on a replay); agreed: the customer already agreed to the current version; paid: Finance holds a
 * payment; busy: a device is reserved or queued for the item, or its cut consent waits for the customer;
 * reason_required: the customer sells and no reason was given (one of removalReasons or "Lainnya: …"; optional when
 * the customer buys).
 */
export async function removeServiceItem(pool: Pool, ticketId: string, ownerId: string, itemId: string, reason: string | null = null) {
	if (!uuid.test(ticketId) || !uuid.test(itemId)) throw new Error('Invalid item');
	reason = typeof reason === 'string' && reason.trim() ? reason.trim() : null;
	if (!validChoice(reason, removalReasons) || reason === other) throw new Error('Invalid item');
	ticketId = ticketId.toLowerCase(); itemId = itemId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT ${agreedSql('s')} AS agreed, s.transaction_intent AS intent FROM service_sessions s
			WHERE s.ticket_id = $1 AND s.owner_id = $2 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR NO KEY UPDATE OF s`, [ticketId, ownerId]);
		if (!session.rowCount) throw new Error('Item unavailable');
		const item = await client.query('SELECT removed_at IS NOT NULL AS removed FROM service_items WHERE id = $1 AND ticket_id = $2 FOR UPDATE', [itemId, ticketId]);
		if (!item.rowCount) throw new Error('Item unavailable');
		const done = async (status: string) => { await client.query('COMMIT'); return { status }; };
		if (item.rows[0].removed) return done('removed');
		if (await isSessionPaid(client, ticketId)) return done('paid');
		if (session.rows[0].agreed) return done('agreed');
		if (!reason && session.rows[0].intent !== 'customer_buys') return done('reason_required');
		const busy = await client.query(`SELECT EXISTS (SELECT 1 FROM device_reservations WHERE item_id = $1 AND released_at IS NULL)
			OR EXISTS (SELECT 1 FROM device_queue_entries WHERE item_id = $1 AND ended_at IS NULL)
			OR EXISTS (SELECT 1 FROM (SELECT r.id, r.item_id FROM inspection_consent_requests r WHERE r.ticket_id = $2 ORDER BY r.sequence DESC LIMIT 1) latest
				WHERE latest.item_id = $1 AND NOT EXISTS (SELECT 1 FROM inspection_consent_decisions d WHERE d.request_id = latest.id)) AS busy`, [itemId, ticketId]);
		if (busy.rows[0].busy) return done('busy');
		await client.query('UPDATE service_items SET removed_at = now(), removed_by = $2, removal_reason = $3 WHERE id = $1', [itemId, ownerId, reason]);
		// The stage follows the remaining items: back from an automatic Tinjau informasi, or on to it once ready.
		await advanceStage(client, ticketId, ownerId, null);
		return done('removed');
	} catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
	finally { client.release(); }
}

/** The items taken out of the session, oldest first, for its CS: what, why, by whom and when (kept as evidence). */
export async function listRemovedItems(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT i.id, i.description, i.removal_reason, to_char(i.removed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS removed_at, u.name AS removed_by_name
		FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id JOIN "user" u ON u.id = i.removed_by
		WHERE i.ticket_id = $1 AND s.owner_id = $2 AND i.removed_at IS NOT NULL ORDER BY i.removed_at, i.id`, [ticketId, ownerId]);
	return result.rows as { id: string; description: string; removal_reason: string | null; removed_at: string; removed_by_name: string }[];
}
