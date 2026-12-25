import { checkAllowed, checkOrder, deviceKindOf, pmvMatch, pmvMismatch } from '../customer-inspection';
import type { Pool } from 'pg';
import { advanceStage } from './service-stage';
import { validPurity } from '../purity';
import { refuseWhenPaid } from './payment-lock';
import { releaseOnRecord } from './inspection-devices';
import { fixSessionPublication } from './item-pricing';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type InspectionInput = { id: string; itemId: string; phase: string; kind: string; status: string; note: string; weight_grams?: string | null; customer_result?: string | null; purity_percent?: string | null };

export async function pendingInspectionSummary(pool: Pool) {
	const result = await pool.query(`WITH latest AS (
		SELECT DISTINCT ON (n.item_id, n.phase, n.kind) n.status, i.ticket_id, t.lane
		FROM inspection_notes n JOIN service_items i ON i.id = n.item_id
		JOIN service_sessions s ON s.ticket_id = i.ticket_id JOIN queue_tickets t ON t.id = s.ticket_id
		WHERE s.cancelled_at IS NULL AND s.completed_at IS NULL AND i.removed_at IS NULL
		ORDER BY n.item_id, n.phase, n.kind, n.created_at DESC, n.id DESC
	), counts AS (
		SELECT lane, count(*)::int AS pending_notes, count(DISTINCT ticket_id)::int AS affected_sessions
		FROM latest WHERE status = 'pending' GROUP BY lane
	)
	SELECT lanes.lane, COALESCE(counts.pending_notes, 0)::int AS pending_notes,
		COALESCE(counts.affected_sessions, 0)::int AS affected_sessions, now()::text AS captured_at
	FROM (VALUES ('lm', 1), ('perhiasan', 2)) AS lanes(lane, position)
	LEFT JOIN counts ON counts.lane = lanes.lane ORDER BY lanes.position`);
	return { captured_at: result.rows[0].captured_at, lanes: result.rows.map(({ captured_at: _capturedAt, ...lane }) => lane) };
}

export async function listPendingInspections(pool: Pool, actorId: string, after: string | null) {
	if (after !== null && !uuid.test(after)) throw new Error('Invalid inspection cursor');
	const result = await pool.query(`
		WITH latest AS (
			SELECT DISTINCT ON (n.item_id, n.phase, n.kind) n.id, n.phase, n.kind, n.status, n.created_at,
				i.description, t.id AS ticket_id, t.lane, t.number, t.service_date::text AS service_date
			FROM inspection_notes n JOIN service_items i ON i.id = n.item_id
			JOIN service_sessions s ON s.ticket_id = i.ticket_id JOIN queue_tickets t ON t.id = s.ticket_id
			WHERE s.owner_id = $1 AND s.cancelled_at IS NULL AND s.completed_at IS NULL AND i.removed_at IS NULL ORDER BY n.item_id, n.phase, n.kind, n.created_at DESC, n.id DESC
		)
		SELECT id, ticket_id, lane, number, service_date, description, phase, kind, created_at::text AS created_at
		FROM latest WHERE status = 'pending' AND ($2::uuid IS NULL OR (created_at, id) < (
			SELECT n.created_at, n.id FROM inspection_notes n JOIN service_items i ON i.id = n.item_id
			JOIN service_sessions s ON s.ticket_id = i.ticket_id WHERE n.id = $2::uuid AND s.owner_id = $1
		)) ORDER BY created_at DESC, id DESC LIMIT 21`, [actorId, after]);
	const inspections = result.rows.slice(0, 20);
	return { inspections, nextCursor: result.rows.length > 20 ? inspections[inspections.length - 1].id : null };
}

export async function listInspectionNotes(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT n.id, n.item_id, n.phase, n.kind, n.status, n.note, n.customer_result, n.weight_grams::text AS weight_grams, n.purity_percent::text AS purity_percent, n.created_at::text AS created_at, i.description AS item_description
		 FROM inspection_notes n JOIN service_items i ON i.id = n.item_id
		 JOIN service_sessions s ON s.ticket_id = i.ticket_id
		 WHERE s.ticket_id = $1 AND s.owner_id = $2 ORDER BY n.created_at DESC, n.id DESC`, [ticketId, actorId]
	);
	return result.rows;
}

export async function addInspectionNote(pool: Pool, ticketId: string, actorId: string, input: InspectionInput) {
	const { id, itemId, phase, kind, status, note } = input;
	const weight = input.weight_grams ?? null;
	const customerResult = input.customer_result ?? null;
	const purity = input.purity_percent ?? null;
	if (!uuid.test(ticketId) || !uuid.test(id) || !uuid.test(itemId) || !['initial', 'validation'].includes(phase) || !(checkOrder as readonly string[]).includes(kind) || !['pending', 'recorded'].includes(status) || typeof note !== 'string' || note.length > 1000) throw new Error('Invalid inspection note');
	// A new weight is typed from the scale with exactly two decimals (3,55); older notes keep what they hold. The water
	// scale also gives the weight (P13): a water-scale result may carry it, and it is kept as the item's weight check.
	if (weight !== null && (typeof weight !== 'string' || weight.length > 100 || !/^\d+[.,]\d{2}$/.test(weight) || !/[1-9]/.test(weight) || !['weight', 'water'].includes(kind) || status !== 'recorded')) throw new Error('Invalid weight');
	if (customerResult !== null && (typeof customerResult !== 'string' || !customerResult.trim() || customerResult.length > 1000 || status !== 'recorded')) throw new Error('Invalid customer result');
	if (purity !== null && (typeof purity !== 'string' || !validPurity(purity) || kind !== 'xrf' || status !== 'recorded')) throw new Error('Invalid purity');
	// PMV gives a verdict, not a number: a recorded one says whether the item matches.
	if (kind === 'pmv' && status === 'recorded' && customerResult !== pmvMatch && customerResult !== pmvMismatch) throw new Error('Invalid PMV result');
	// A ticked check is a result of its own (checklist), so the internal note is optional.
	const grams = weight?.replace(',', '.') ?? null;
	const ownGrams = kind === 'weight' ? grams : null;
	const percentage = purity?.replace(',', '.') ?? null;
	// The note and the stage it starts commit together; a replayed request (same id) leaves the stage alone.
	const client = await pool.connect();
	try {
	await client.query('BEGIN');
	await refuseWhenPaid(client, ticketId);
	// Nothing is checked when the customer buys from stock.
	const session = (await client.query('SELECT s.transaction_intent AS intent, t.lane FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id WHERE s.ticket_id = $1', [ticketId])).rows[0];
	if (session?.intent === 'customer_buys') throw new Error('Inspection unavailable');
	// Logam mulia is checked once by XRF and PMV, its weight read from the packaging; jewellery keeps its four checks.
	const lm = session?.lane === 'lm';
	if (session && !checkAllowed(session.lane, phase, kind)) throw new Error('Invalid inspection note');
	// No separate purity is typed for logam mulia, so its XRF result carries the percent.
	if (lm && kind === 'xrf' && status === 'recorded' && percentage === null) throw new Error('Invalid purity');
	const result = await client.query(
		`WITH owned AS MATERIALIZED (SELECT ticket_id FROM service_sessions WHERE ticket_id = $3 AND owner_id = $4 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE)
		 INSERT INTO inspection_notes (id, item_id, actor_id, phase, kind, status, note, weight_grams, customer_result, purity_percent)
		 SELECT $1, i.id, $4, $5, $6, $7, $8, $9::numeric, $10, $11::numeric FROM service_items i
		 JOIN owned s ON s.ticket_id = i.ticket_id
		 WHERE i.id = $2 AND i.removed_at IS NULL
		 ON CONFLICT (id) DO UPDATE SET id = inspection_notes.id
		 WHERE inspection_notes.item_id = $2 AND inspection_notes.actor_id = $4
		 AND inspection_notes.phase = $5 AND inspection_notes.kind = $6 AND inspection_notes.status = $7 AND inspection_notes.note = $8
		 AND inspection_notes.weight_grams IS NOT DISTINCT FROM $9::numeric
		 AND inspection_notes.customer_result IS NOT DISTINCT FROM $10
		 AND inspection_notes.purity_percent IS NOT DISTINCT FROM $11::numeric
		 RETURNING id, item_id, phase, kind, status, note, customer_result, weight_grams::text AS weight_grams, purity_percent::text AS purity_percent, created_at::text AS created_at, (xmax = 0) AS created`,
		[id, itemId, ticketId, actorId, phase, kind, status, note, ownGrams, customerResult, percentage]
	);
	if (!result.rows.length) throw new Error('Inspection unavailable');
	// The weight read from the water scale: a weight note of the same item and phase, its id derived from the water
	// note's, so a replay finds it again (and a different weight under the same id is refused).
	if (kind === 'water' && grams !== null) {
		const weighed = await client.query(`INSERT INTO inspection_notes (id, item_id, actor_id, phase, kind, status, note, weight_grams)
			VALUES (md5($1 || ':weight')::uuid, $2, $3, $4, 'weight', 'recorded', 'Dari timbangan air', $5::numeric)
			ON CONFLICT (id) DO UPDATE SET id = inspection_notes.id
			WHERE inspection_notes.item_id = $2 AND inspection_notes.actor_id = $3 AND inspection_notes.phase = $4 AND inspection_notes.kind = 'weight' AND inspection_notes.weight_grams = $5::numeric
			RETURNING id`, [id.toLowerCase(), itemId, actorId, phase, grams]);
		if (!weighed.rowCount) throw new Error('Inspection unavailable');
	}
	const { created, ...saved } = result.rows[0];
	// The first XRF result of logam mulia fixes the session's Harga acuan, as the first purity does for jewellery.
	if (created && lm && kind === 'xrf' && status === 'recorded') await fixSessionPublication(client, ticketId);
	if (created) await advanceStage(client, ticketId, actorId, phase === 'validation' ? 'validation' : 'inspection');
	// A recorded result frees the shared device this CS reserved for the same item, phase and kind (the weight's device is the water scale).
	if (status === 'recorded') await releaseOnRecord(client, actorId, ticketId, itemId, phase, deviceKindOf(kind));
	await client.query('COMMIT');
	return saved;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
