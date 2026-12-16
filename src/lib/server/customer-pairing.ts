import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { placedToday } from './desk-day';
import { confirmationViewSql, tabletConfirmation } from './customer-confirmations';
import { agreedSql, saleAgreementViewSql } from './sale-agreements';
import { parseSignature } from '../signature';
import { tabletDevice } from './inspection-devices';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

// A desk tablet signs in with its own account; its device token is derived on the server from that
// account, so the tablet never handles a code or token. The token keeps the existing hashed device model.
export const tabletToken = (userId: string) => createHash('sha256').update(`safar-customer-tablet:${userId}`).digest('base64url');

// Connects a device token to a desk assignment, moving it away from any earlier assignment.
export async function connectTablet(db: Pool | PoolClient, assignmentId: string, token: string, actorId: string) {
	const hash = digest(token);
	await db.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1 AND desk_assignment_id <> $2', [hash, assignmentId]);
	await db.query(
		`INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)
		 ON CONFLICT (desk_assignment_id) DO UPDATE SET code_hash = NULL, code_expires_at = NULL, device_hash = EXCLUDED.device_hash,
		 device_expires_at = EXCLUDED.device_expires_at, created_by = EXCLUDED.created_by, created_at = now()`, [assignmentId, hash, actorId]
	);
}

// Stops a tablet account from showing any service, e.g. when it is taken off its desk.
export async function disconnectTablet(db: Pool | PoolClient, userId: string) {
	await db.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [digest(tabletToken(userId))]);
}

// Connects the active tablet installed at the desk with this label, if there is one.
export async function connectDeskTablet(client: PoolClient, assignmentId: string, label: string, actorId: string) {
	const tablet = await client.query(
		`SELECT t.user_id FROM service_desks k JOIN customer_tablets t ON t.desk_id = k.id JOIN "user" u ON u.id = t.user_id
		 WHERE lower(btrim(k.label)) = lower(btrim($1)) AND u.banned IS NOT TRUE`, [label]
	);
	if (!tablet.rowCount) return false;
	await connectTablet(client, assignmentId, tabletToken(tablet.rows[0].user_id), actorId);
	return true;
}

export async function customerView(pool: Pool, token: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const result = await pool.query(
		`SELECT d.ticket_id, d.desk_label, t.lane, t.number, t.service_date::text AS service_date, s.service_stage, ${agreedSql('s')} AS agreed, s.transaction_intent, s.item_count,
		 -- The CS responsible for the service, named as on the review screen and the signed documents.
		 (SELECT u.name FROM "user" u WHERE u.id = s.owner_id) AS cs_name,
		 (SELECT jsonb_build_object('id', r.id, 'item_description', r.item_description, 'action_description', r.action_description, 'body', pub.body, 'decision', decision.decision)
		  FROM (SELECT * FROM inspection_consent_requests WHERE ticket_id = d.ticket_id ORDER BY sequence DESC LIMIT 1) r
		  JOIN inspection_consent_publications pub ON pub.id = r.publication_id
		  LEFT JOIN inspection_consent_decisions decision ON decision.request_id = r.id
		  WHERE r.assignment_id = d.id AND r.device_hash = p.device_hash AND r.created_by = s.owner_id) AS inspection_consent_request,
		 ${confirmationViewSql('d', 'p', 's')} AS customer_confirmation,
		 ${saleAgreementViewSql('d', 'p', 's')} AS sale_agreement,
		 -- Where the money stands for the customer: the newest request to Finance and whether it was confirmed.
		 (SELECT jsonb_build_object('direction', q.direction, 'total_rupiah', q.total_rupiah::text,
		   'paid', COALESCE((SELECT e.action FROM payment_events e WHERE e.request_id = q.id ORDER BY e.sequence DESC LIMIT 1) = 'confirmed', false))
		  FROM payment_requests q WHERE q.ticket_id = d.ticket_id ORDER BY q.submitted_at DESC, q.id DESC LIMIT 1) AS payment,
		 CASE WHEN EXISTS (SELECT 1 FROM order_drafts o WHERE o.ticket_id = d.ticket_id)
		 THEN jsonb_build_object('intent', s.transaction_intent) ELSE NULL END AS draft_order,
		 COALESCE((SELECT jsonb_agg(jsonb_build_object('description', i.description,
		   'photos', COALESCE((SELECT jsonb_agg(ph.id ORDER BY ph.created_at, ph.id) FROM item_photos ph WHERE ph.item_id = i.id AND ph.note_id IS NULL), '[]'::jsonb),
		   'inspections',
		   COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', n.phase, 'kind', n.kind,
		     'status', n.status, 'weight_grams', n.weight_grams::text, 'customer_result', n.customer_result, 'purity_percent', n.purity_percent::text,
		     'photo_id', (SELECT ph.id FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1),
		     'photo_source', (SELECT ph.source FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1)) ORDER BY n.phase, n.kind)
		     FROM (SELECT DISTINCT ON (phase, kind) id, phase, kind, status, weight_grams, customer_result, purity_percent
		       FROM inspection_notes WHERE item_id = i.id ORDER BY phase, kind, created_at DESC, id DESC) n), '[]'::jsonb))
		   ORDER BY i.created_at, i.id) FROM service_items i WHERE i.ticket_id = d.ticket_id), '[]'::jsonb) AS items
		 FROM customer_pairings p JOIN service_desk_assignments d ON d.id = p.desk_assignment_id
		 JOIN queue_tickets t ON t.id = d.ticket_id
		 JOIN service_sessions s ON s.ticket_id = d.ticket_id
		 WHERE p.device_hash = $1 AND p.device_expires_at > now() AND ${placedToday('d')}`, [digest(token)]
	);
	if (!result.rows[0]) return null;
	const { ticket_id: ticketId, ...row } = result.rows[0];
	// Identity leaves the server only as the tablet may show it (masked NIK, and only while the request is open).
	// The shared device in use for this session, with its live camera only while the camera is ready.
	return { ...row, customer_confirmation: tabletConfirmation(row.customer_confirmation), device: await tabletDevice(pool, ticketId) };
}

// A photo of an item of the service placed at this tablet's desk today: the item's own photos and the evidence of
// its checks. Nothing from other sessions, and nothing once the desk is released.
export async function tabletPhoto(pool: Pool, token: string, photoId: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(photoId)) return null;
	const result = await pool.query(`SELECT ph.content_type, ph.content FROM item_photos ph JOIN service_items i ON i.id = ph.item_id
		JOIN service_desk_assignments d ON d.ticket_id = i.ticket_id JOIN customer_pairings p ON p.desk_assignment_id = d.id
		WHERE ph.id = $1 AND p.device_hash = $2 AND p.device_expires_at > now() AND ${placedToday('d')}`, [photoId, digest(token)]);
	return result.rows[0] ?? null;
}

// Agreeing to an inspection action needs the customer's drawn signature; declining does not.
export async function decideInspectionConsent(pool: Pool, token: string, requestId: string, decision: string, signatureInput?: unknown) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(requestId) || !['agree', 'decline'].includes(decision)) throw new Error('Request unavailable');
	const signature = decision === 'agree' ? parseSignature(signatureInput) : null;
	if (decision === 'agree' && !signature) throw new Error('Signature required');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT s.ticket_id FROM service_sessions s JOIN inspection_consent_requests r ON r.ticket_id = s.ticket_id WHERE r.id = $1 FOR UPDATE OF s`, [requestId]);
		if (!session.rowCount) throw new Error('Request unavailable');
		const current = await client.query(`SELECT r.id FROM inspection_consent_requests r
			JOIN service_sessions s ON s.ticket_id = r.ticket_id
			JOIN service_desk_assignments d ON d.id = r.assignment_id
			JOIN customer_pairings p ON p.desk_assignment_id = d.id
			WHERE r.id = $1 AND r.ticket_id = $2 AND r.created_by = s.owner_id
			AND ${placedToday('d')} AND p.device_hash = $3 AND r.device_hash = $3 AND p.device_expires_at > now()
			AND r.id = (SELECT latest.id FROM inspection_consent_requests latest WHERE latest.ticket_id = r.ticket_id ORDER BY latest.sequence DESC LIMIT 1)
			FOR SHARE OF d, p`, [requestId, session.rows[0].ticket_id, digest(token)]);
		if (!current.rowCount) throw new Error('Request unavailable');
		const result = await client.query(`INSERT INTO inspection_consent_decisions (request_id, decision, signature) VALUES ($1, $2, $3)
			ON CONFLICT (request_id) DO UPDATE SET decision = inspection_consent_decisions.decision
			WHERE inspection_consent_decisions.decision = EXCLUDED.decision RETURNING decision`, [requestId, decision, signature && JSON.stringify(signature)]);
		if (!result.rowCount) throw new Error('Already decided');
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
