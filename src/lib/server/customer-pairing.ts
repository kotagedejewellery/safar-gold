import { tabletPurchase } from './purchase';
import { priceItems } from './item-pricing';
import { pmvMismatchReason } from '../intake-options';
import { belowK6, type ItemPrice } from '../item-price';
import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { placedToday } from './desk-day';
import { confirmationViewSql, tabletConfirmation } from './customer-confirmations';
import { agreedSql, filledAkad, saleAgreementViewSql } from './sale-agreements';
import { parseSignature } from '../signature';
import { reuseSignature, sessionSignature, sessionSignatureSql } from './session-signature';
import { tabletDevice } from './inspection-devices';
import { tabletQueue } from './device-queue';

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
		 -- The name the customer gave at the kiosk (for the greeting) and the intake answers the CS recorded, which the tablet shows.
		 t.call_name, s.discovery_source, s.gold_ownership, s.gold_origin, s.purchase_place, s.purchase_year,
		 -- The CS responsible for the service, named as on the review screen and the signed documents.
		 (SELECT u.name FROM "user" u WHERE u.id = s.owner_id) AS cs_name,
		 (SELECT jsonb_build_object('id', r.id, 'item_description', r.item_description, 'action_description', r.action_description, 'body', pub.body, 'decision', decision.decision)
		  FROM (SELECT * FROM inspection_consent_requests WHERE ticket_id = d.ticket_id ORDER BY sequence DESC LIMIT 1) r
		  JOIN inspection_consent_publications pub ON pub.id = r.publication_id
		  LEFT JOIN inspection_consent_decisions decision ON decision.request_id = r.id
		  WHERE r.assignment_id = d.id AND r.device_hash = p.device_hash AND r.created_by = s.owner_id) AS inspection_consent_request,
		 ${confirmationViewSql('d', 'p', 's')} AS customer_confirmation,
		 ${saleAgreementViewSql('d', 'p', 's')} AS sale_agreement,
		 -- The signature the customer already drew in this session on this tablet, offered for the next document.
		 ${sessionSignatureSql('d.ticket_id', 'p.device_hash')} AS session_signature,
		 -- Where the money stands for the customer: the newest request to Finance and whether it was confirmed.
		 (SELECT jsonb_build_object('direction', q.direction, 'total_rupiah', q.total_rupiah::text,
		   'paid', COALESCE((SELECT e.action FROM payment_events e WHERE e.request_id = q.id ORDER BY e.sequence DESC LIMIT 1) = 'confirmed', false))
		  FROM payment_requests q WHERE q.ticket_id = d.ticket_id ORDER BY q.submitted_at DESC, q.id DESC LIMIT 1) AS payment,
		 CASE WHEN EXISTS (SELECT 1 FROM order_drafts o WHERE o.ticket_id = d.ticket_id)
		 THEN jsonb_build_object('intent', s.transaction_intent) ELSE NULL END AS draft_order,
		 COALESCE((SELECT jsonb_agg(jsonb_build_object('description', i.description, 'category', i.buyback_label,
		   -- A logam mulia size from stock: its weight and keping, so the tablet draws the bars (null for anything else).
		   'lm_weight', (SELECT substr(k.catalog_key, 4) FROM stock_items k WHERE k.id = i.stock_item_id AND k.catalog_key LIKE 'lm:%'), 'quantity', trim_scale(i.quantity)::text,
		   -- The latest moment the CS worked on the item (added, checked or photographed): the tablet shows that item.
		   'active_at', extract(epoch FROM GREATEST(i.created_at, (SELECT max(n.created_at) FROM inspection_notes n WHERE n.item_id = i.id),
		     (SELECT max(ph.created_at) FROM item_photos ph WHERE ph.item_id = i.id)))::float8,
		   'photos', COALESCE((SELECT jsonb_agg(ph.id ORDER BY ph.created_at, ph.id) FROM item_photos ph WHERE ph.item_id = i.id AND ph.note_id IS NULL), '[]'::jsonb),
		   'inspections',
		   COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', n.phase, 'kind', n.kind,
		     'status', n.status, 'weight_grams', n.weight_grams::text, 'customer_result', n.customer_result, 'purity_percent', n.purity_percent::text,
		     -- Waiting with a reason (the CS's internal note, never sent): the check is put off, not under way.
		     'deferred', n.status = 'pending' AND btrim(n.note) <> '',
		     'photo_id', (SELECT ph.id FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1),
		     'photo_source', (SELECT ph.source FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1),
		     'photo_area', (SELECT to_jsonb(ph.screen_area) FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1)) ORDER BY n.phase, n.kind)
		     FROM (SELECT DISTINCT ON (phase, kind) id, phase, kind, status, note, weight_grams, customer_result, purity_percent
		       FROM inspection_notes WHERE item_id = i.id ORDER BY phase, kind, created_at DESC, id DESC) n), '[]'::jsonb))
		   ORDER BY i.created_at, i.id) FROM service_items i WHERE i.ticket_id = d.ticket_id AND i.removed_at IS NULL), '[]'::jsonb) AS items,
		 -- Items the customer sells that were taken out (Bukan emas, …) with the results shown to the customer; a wrong entry
		 -- (Salah catat) was never the customer's item and stays off the tablet.
		 CASE WHEN s.transaction_intent = 'customer_sells' THEN COALESCE((SELECT jsonb_agg(jsonb_build_object('description', i.description, 'reason', i.removal_reason,
		   'results', COALESCE((SELECT jsonb_agg(CASE WHEN n.kind = 'pmv' THEN 'PMV: ' || n.customer_result ELSE n.customer_result END ORDER BY n.created_at) FROM (SELECT DISTINCT ON (phase, kind) kind, customer_result, created_at
		     FROM inspection_notes WHERE item_id = i.id ORDER BY phase, kind, created_at DESC, id DESC) n WHERE n.customer_result IS NOT NULL), '[]'::jsonb))
		   ORDER BY i.removed_at, i.id) FROM service_items i WHERE i.ticket_id = d.ticket_id AND i.removed_at IS NOT NULL
		   AND i.removal_reason IS DISTINCT FROM 'Salah catat'), '[]'::jsonb) ELSE '[]'::jsonb END AS removed
		 FROM customer_pairings p JOIN service_desk_assignments d ON d.id = p.desk_assignment_id
		 JOIN queue_tickets t ON t.id = d.ticket_id
		 JOIN service_sessions s ON s.ticket_id = d.ticket_id
		 WHERE p.device_hash = $1 AND p.device_expires_at > now() AND ${placedToday('d')}`, [digest(token)]
	);
	if (!result.rows[0]) return null;
	const { ticket_id: ticketId, ...row } = result.rows[0];
	// Identity leaves the server only as the tablet may show it (masked NIK, and only while the request is open).
	// The shared device in use for this session, with its live camera only while the camera is ready.
	// The akad as read aloud: the admin's text filled from the version sent (parts mark the filled values).
	if (row.sale_agreement?.akad) { const akad = filledAkad(row.sale_agreement.akad, row.sale_agreement); row.sale_agreement = { ...row.sale_agreement, akad: akad.text, akad_parts: akad.parts }; }
	// The CS's own wording (Lainnya: …) stays internal; the tablet names only why the item left the sale.
	row.removed = (row.removed as { description: string; reason: string | null; results: string[] }[]).map((item) => ({ ...item,
		reason: item.reason === 'Bukan emas' || item.reason === pmvMismatchReason ? item.reason : item.reason === 'Pelanggan batal menjual barang ini' ? 'Tidak jadi dijual' : 'Dikeluarkan dari transaksi' }));
	return { ...row, customer_confirmation: tabletConfirmation(row.customer_confirmation), device: await tabletDevice(pool, ticketId), device_queue: await tabletQueue(pool, ticketId), estimates: await tabletEstimates(pool, ticketId, row.transaction_intent), purchase: await tabletPurchase(pool, ticketId, row.transaction_intent) };
}

// When the customer sells: per item, in the order of items, the purity the CS set for each phase with its karat and
// the price Harga acuan gives (the preview before cutting, the final price after validation). Null otherwise.
async function tabletEstimates(pool: Pool, ticketId: string, intent: string | null) {
	if (intent !== 'customer_sells') return null;
	const { items } = await priceItems(pool, ticketId);
	// A Kadar final picked as a karat sends no percent (its price reads the range's lower bound, which nobody measured).
	// The picked karat shows even while Harga acuan has no price for it. rejected: below K6, or logam mulia
	// PMV finds not matching: not bought (Rp 0).
	const phase = (entry: { purity: string | null; karat: string | null; price: ItemPrice }) => ({ purity: entry.karat ? null : entry.purity,
		karat: entry.karat && entry.karat !== 'below' ? (entry.karat === 'pure' ? 24 : Number(entry.karat.slice(1))) : entry.price.ok ? entry.price.karat : null,
		pure: entry.karat === 'pure', amount: entry.price.ok ? entry.price.amount : null, rejected: belowK6(entry.price) });
	return items.map((item) => ({ initial: item.rejected ? { ...phase(item.initial), amount: null, rejected: true } : phase(item.initial), validation: phase(item.validation) }));
}

// A photo of an item of the service placed at this tablet's desk today: the item's own photos and the evidence of
// its checks. Nothing from other sessions, and nothing once the desk is released.
export async function tabletPhoto(pool: Pool, token: string, photoId: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(photoId)) return null;
	const result = await pool.query(`SELECT ph.content_type, ph.content FROM item_photos ph JOIN service_items i ON i.id = ph.item_id
		JOIN service_desk_assignments d ON d.ticket_id = i.ticket_id JOIN customer_pairings p ON p.desk_assignment_id = d.id
		WHERE ph.id = $1 AND i.removed_at IS NULL AND p.device_hash = $2 AND p.device_expires_at > now() AND ${placedToday('d')}`, [photoId, digest(token)]);
	return result.rows[0] ?? null;
}

// Agreeing to an inspection action needs the customer's drawn signature, or the one already drawn in this session on
// this tablet (reuseSignature); declining does not.
export async function decideInspectionConsent(pool: Pool, token: string, requestId: string, decision: string, signatureInput?: unknown) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(requestId) || !['agree', 'decline'].includes(decision)) throw new Error('Request unavailable');
	const reuse = decision === 'agree' && signatureInput === reuseSignature;
	let signature: unknown = decision === 'agree' && !reuse ? parseSignature(signatureInput) : null;
	if (decision === 'agree' && !reuse && !signature) throw new Error('Signature required');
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
		if (reuse) signature = JSON.parse(await sessionSignature(client, session.rows[0].ticket_id, digest(token)));
		const result = await client.query(`INSERT INTO inspection_consent_decisions (request_id, decision, signature) VALUES ($1, $2, $3)
			ON CONFLICT (request_id) DO UPDATE SET decision = inspection_consent_decisions.decision
			WHERE inspection_consent_decisions.decision = EXCLUDED.decision RETURNING decision`, [requestId, decision, signature && JSON.stringify(signature)]);
		if (!result.rowCount) throw new Error('Already decided');
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
