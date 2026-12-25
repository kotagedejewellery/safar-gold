import type { Pool, PoolClient } from 'pg';
import { placedToday } from './desk-day';
import { closeLapsed, deviceKinds, inForceSql, reservationState } from './inspection-devices';

// Waiting for a kind of shared device (specs/modul-cs-pelanggan.md, bagian 5). A CS asks for a kind, not a unit: a free
// unit is reserved at once when nobody waits for that kind; otherwise the CS joins the line. A unit that comes free is
// offered to the first in line for offerSeconds; an offer not taken passes to the next. The line is settled whenever
// devices are read or asked for, so releasing a device needs no extra step.

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const offerSeconds = 60;
type Db = Pool | PoolClient;

// An entry counts while it is open, its CS's screen sent a sign of life in the last two minutes and its session is still
// open and owned by that CS (as for reservations).
const entryInForceSql = (q: string) => `(${q}.ended_at IS NULL AND ${q}.heartbeat_at > now() - interval '2 minutes'
	AND EXISTS (SELECT 1 FROM service_sessions qs WHERE qs.ticket_id = ${q}.ticket_id AND qs.owner_id = ${q}.cs_id AND qs.cancelled_at IS NULL AND qs.completed_at IS NULL))`;
const offerLiveSql = (q: string) => `(${q}.offered_at > now() - interval '${offerSeconds} seconds')`;

// A unit with a camera goes first: it fixes the evidence photo by itself, the manual photo is the fallback (owner, UAT 2026-12-25).
const cameraFirstSql = (d: string) => `(${d}.camera_stream IS NULL), lower(${d}.label), ${d}.id`;

/** Settles one kind's line inside the caller's transaction: ends lapsed entries and missed offers, then offers each free unit to the next in line. */
async function settle(client: PoolClient, kind: string) {
	await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`safar-device-queue:${kind}`]);
	await closeLapsed(client, null, null);
	await client.query(`UPDATE device_queue_entries q SET ended_at = now(), end_reason = CASE WHEN EXISTS (SELECT 1 FROM service_sessions qs WHERE qs.ticket_id = q.ticket_id
		AND qs.owner_id = q.cs_id AND qs.cancelled_at IS NULL AND qs.completed_at IS NULL) THEN 'expired' ELSE 'session_ended' END
		WHERE q.kind = $1 AND q.ended_at IS NULL AND NOT ${entryInForceSql('q')}`, [kind]);
	await client.query(`UPDATE device_queue_entries q SET ended_at = now(), end_reason = 'missed' WHERE q.kind = $1 AND q.ended_at IS NULL AND q.offered_at IS NOT NULL AND NOT ${offerLiveSql('q')}`, [kind]);
	await client.query(`WITH free AS (
			SELECT d.id, row_number() OVER (ORDER BY ${cameraFirstSql('d')}) AS n FROM inspection_devices d
			WHERE d.kind = $1 AND d.active AND NOT EXISTS (SELECT 1 FROM device_reservations r WHERE r.device_id = d.id AND r.released_at IS NULL)
			AND NOT EXISTS (SELECT 1 FROM device_queue_entries o WHERE o.offered_device_id = d.id AND o.ended_at IS NULL)
		), waiting AS (
			SELECT q.id, row_number() OVER (ORDER BY q.created_at, q.id) AS n FROM device_queue_entries q WHERE q.kind = $1 AND q.ended_at IS NULL AND q.offered_device_id IS NULL
		)
		UPDATE device_queue_entries q SET offered_device_id = free.id, offered_at = now() FROM waiting JOIN free ON free.n = waiting.n WHERE q.id = waiting.id`, [kind]);
}

async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>) {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const result = await work(client);
		await client.query('COMMIT');
		return result;
	} catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error; }
	finally { client.release(); }
}

/** Settles every kind's line (when the device list is read). */
export async function settleDeviceQueues(pool: Pool) {
	for (const kind of deviceKinds) await inTransaction(pool, (client) => settle(client, kind));
}

/**
 * The lines as a CS sees them: per kind how many wait and who holds the units, and the CS's own place: the position,
 * or the unit offered with the seconds left to take it.
 */
export async function deviceQueueState(db: Db, actorId: string) {
	const kinds = (await db.query(`SELECT k.kind,
		(SELECT count(*)::int FROM device_queue_entries q WHERE q.kind = k.kind AND q.ended_at IS NULL) AS waiting,
		(SELECT count(*)::int FROM inspection_devices d WHERE d.kind = k.kind AND d.active) AS units,
		COALESCE((SELECT jsonb_agg(COALESCE(r.desk_label, 'Meja lain') ORDER BY r.started_at) FROM device_reservations r JOIN inspection_devices d ON d.id = r.device_id
			WHERE d.kind = k.kind AND d.active AND ${inForceSql('r')}), '[]'::jsonb) AS held_by
		FROM unnest($1::text[]) AS k(kind)`, [deviceKinds])).rows;
	const mine = (await db.query(`SELECT q.id, q.kind, q.ticket_id, q.item_id, q.phase, q.offered_device_id, d.label AS offered_label,
		CASE WHEN q.offered_at IS NOT NULL THEN greatest(0, ${offerSeconds} - floor(extract(epoch FROM now() - q.offered_at)))::int END AS offer_seconds,
		(SELECT count(*)::int FROM device_queue_entries o WHERE o.kind = q.kind AND o.ended_at IS NULL AND (o.created_at, o.id) < (q.created_at, q.id)) + 1 AS position
		FROM device_queue_entries q LEFT JOIN inspection_devices d ON d.id = q.offered_device_id WHERE q.cs_id = $1 AND q.ended_at IS NULL`, [actorId])).rows[0] ?? null;
	return { kinds, mine };
}

export type DeviceRequest = { id: string; kind: string; ticketId: string; itemId: string; phase: string };

/**
 * Asks for a unit of a kind for one item and phase of the CS's open session. reserved: a unit was free and nobody was
 * waiting (the reservation has the request's id); queued: the CS is in line (the entry has the request's id); holding:
 * the CS still holds a unit. Asking again with the same id answers the same way; a CS already in line for something else
 * leaves that place.
 */
export async function requestInspectionDevice(pool: Pool, actorId: string, input: DeviceRequest) {
	const { id, kind, ticketId, itemId, phase } = input;
	if (![id, ticketId, itemId].every((value) => typeof value === 'string' && uuid.test(value)) || !(deviceKinds as readonly string[]).includes(kind) || !['initial', 'validation'].includes(phase)) throw new Error('Invalid reservation');
	const outcome = await inTransaction(pool, async (client) => {
		await settle(client, kind);
		const reserved = await client.query('SELECT cs_id FROM device_reservations WHERE id = $1', [id]);
		if (reserved.rowCount) { if (reserved.rows[0].cs_id !== actorId) throw new Error('Reservation unavailable'); return 'reserved'; }
		const entry = await client.query('SELECT cs_id, kind, item_id, phase, ended_at FROM device_queue_entries WHERE id = $1', [id]);
		if (entry.rowCount) {
			const row = entry.rows[0];
			if (row.cs_id !== actorId || row.kind !== kind || row.item_id !== itemId.toLowerCase() || row.phase !== phase) throw new Error('Reservation unavailable');
			return row.ended_at ? 'ended' : 'queued';
		}
		const item = await client.query(`SELECT 1 FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id
			WHERE i.id = $1 AND i.removed_at IS NULL AND s.ticket_id = $2 AND s.owner_id = $3 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR SHARE OF s`, [itemId, ticketId, actorId]);
		if (!item.rowCount) throw new Error('Item unavailable');
		if ((await client.query('SELECT 1 FROM device_reservations WHERE cs_id = $1 AND released_at IS NULL', [actorId])).rowCount) return 'holding';
		// A new request replaces the CS's place in line for anything else.
		await client.query("UPDATE device_queue_entries SET ended_at = now(), end_reason = 'left' WHERE cs_id = $1 AND ended_at IS NULL", [actorId]);
		const desk = (await client.query(`SELECT d.desk_label FROM service_desk_assignments d WHERE d.ticket_id = $1 AND ${placedToday('d')} LIMIT 1`, [ticketId])).rows[0]?.desk_label ?? null;
		const waiting = (await client.query('SELECT 1 FROM device_queue_entries WHERE kind = $1 AND ended_at IS NULL LIMIT 1', [kind])).rowCount;
		const free = waiting ? null : (await client.query(`SELECT d.id, d.camera_stream FROM inspection_devices d WHERE d.kind = $1 AND d.active
			AND NOT EXISTS (SELECT 1 FROM device_reservations r WHERE r.device_id = d.id AND r.released_at IS NULL) ORDER BY ${cameraFirstSql('d')} LIMIT 1 FOR UPDATE OF d`, [kind])).rows[0];
		if (free) {
			await client.query(`INSERT INTO device_reservations (id, device_id, ticket_id, item_id, phase, cs_id, desk_label, camera) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
				[id, free.id, ticketId, itemId, phase, actorId, desk, free.camera_stream ? 'checking' : 'off']);
			return 'reserved';
		}
		await client.query('INSERT INTO device_queue_entries (id, kind, ticket_id, item_id, phase, cs_id, desk_label) VALUES ($1, $2, $3, $4, $5, $6, $7)', [id, kind, ticketId, itemId, phase, actorId, desk]);
		await settle(client, kind);
		return 'queued';
	});
	if (outcome === 'reserved') return { status: 'reserved', reservation: (await reservationState(pool, actorId, id)).reservation, queue: null };
	return { status: outcome, reservation: null, queue: outcome === 'queued' ? (await deviceQueueState(pool, actorId)).mine : null };
}

/**
 * Takes the unit offered to the CS's place in line: the reservation (with reservationId) is made for the entry's item
 * and phase and the place ends as served. missed: the offer ran out (the place is gone). A retried take answers the same.
 */
export async function claimDeviceOffer(pool: Pool, actorId: string, entryId: string, reservationId: string) {
	if (!uuid.test(entryId) || !uuid.test(reservationId)) throw new Error('Invalid reservation');
	const kind = (await pool.query('SELECT kind FROM device_queue_entries WHERE id = $1 AND cs_id = $2', [entryId, actorId])).rows[0]?.kind;
	if (!kind) throw new Error('Reservation unavailable');
	const outcome = await inTransaction(pool, async (client) => {
		await settle(client, kind);
		if ((await client.query('SELECT 1 FROM device_reservations WHERE cs_id = $1 AND released_at IS NULL AND id <> $2', [actorId, reservationId])).rowCount) return 'holding';
		const saved = await client.query('SELECT cs_id FROM device_reservations WHERE id = $1', [reservationId]);
		if (saved.rowCount) { if (saved.rows[0].cs_id !== actorId) throw new Error('Reservation unavailable'); return 'reserved'; }
		const entry = (await client.query(`SELECT q.*, d.camera_stream FROM device_queue_entries q LEFT JOIN inspection_devices d ON d.id = q.offered_device_id
			WHERE q.id = $1 AND q.cs_id = $2 FOR UPDATE OF q`, [entryId, actorId])).rows[0];
		if (!entry || entry.ended_at) return 'missed';
		if (!entry.offered_device_id) return 'queued';
		await client.query(`INSERT INTO device_reservations (id, device_id, ticket_id, item_id, phase, cs_id, desk_label, camera) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
			[reservationId, entry.offered_device_id, entry.ticket_id, entry.item_id, entry.phase, actorId, entry.desk_label, entry.camera_stream ? 'checking' : 'off']);
		await client.query("UPDATE device_queue_entries SET ended_at = now(), end_reason = 'served' WHERE id = $1", [entryId]);
		return 'reserved';
	});
	if (outcome === 'reserved') return { status: 'reserved', reservation: (await reservationState(pool, actorId, reservationId)).reservation, queue: null };
	return { status: outcome, reservation: null, queue: outcome === 'queued' ? (await deviceQueueState(pool, actorId)).mine : null };
}

/** Sign of life from the waiting CS's screen; false once the place is gone. */
export async function touchDeviceQueue(pool: Pool, actorId: string, entryId: string) {
	if (!uuid.test(entryId)) throw new Error('Invalid reservation');
	return Boolean((await pool.query(`UPDATE device_queue_entries q SET heartbeat_at = now() WHERE q.id = $1 AND q.cs_id = $2 AND ${entryInForceSql('q')} RETURNING 1`, [entryId, actorId])).rowCount);
}

/** Leaves the line (an offer made to this place passes on at the next settle). */
export async function leaveDeviceQueue(pool: Pool, actorId: string, entryId: string) {
	if (!uuid.test(entryId)) throw new Error('Invalid reservation');
	await pool.query("UPDATE device_queue_entries SET ended_at = now(), end_reason = 'left' WHERE id = $1 AND cs_id = $2 AND ended_at IS NULL", [entryId, actorId]);
	return true;
}

/** The session's place in line, for the desk tablet ("Menunggu alat XRF"). */
export async function tabletQueue(db: Db, ticketId: string) {
	const row = (await db.query(`SELECT q.kind, q.offered_device_id IS NOT NULL AS offered,
		(SELECT count(*)::int FROM device_queue_entries o WHERE o.kind = q.kind AND o.ended_at IS NULL AND (o.created_at, o.id) < (q.created_at, q.id)) + 1 AS position,
		(SELECT count(*)::int FROM service_items o JOIN service_items i ON i.id = q.item_id WHERE o.ticket_id = i.ticket_id AND o.removed_at IS NULL AND (o.created_at, o.id) < (i.created_at, i.id)) AS item_index
		FROM device_queue_entries q WHERE q.ticket_id = $1 AND ${entryInForceSql('q')} LIMIT 1`, [ticketId])).rows[0];
	return row ?? null;
}
