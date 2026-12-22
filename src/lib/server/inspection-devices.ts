import { settleDeviceQueues } from './device-queue';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { cameraAddress } from '../camera-pilot';
import { placedToday } from './desk-day';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The devices in use (P13): the water scale also gives the weight, so a separate digital scale ('weight') is no longer
// reserved, queued or added; an existing one is kept as history and can only be turned off.
export const deviceKinds = ['water', 'xrf'] as const;
const retiredDeviceKind = 'weight';
export const noCameraReasons = ['camera_down', 'network', 'other'] as const;

// A reservation is in force while it is open, its CS sent a sign of life in the last two minutes and its session is
// still open and owned by that CS. Lapsed reservations stop counting at once and are closed when the device is next read
// or claimed, so ending, cancelling or transferring a session needs no extra step.
export const inForceSql = (r: string) => `(${r}.released_at IS NULL AND ${r}.heartbeat_at > now() - interval '2 minutes'
	AND EXISTS (SELECT 1 FROM service_sessions rs WHERE rs.ticket_id = ${r}.ticket_id AND rs.owner_id = ${r}.cs_id AND rs.cancelled_at IS NULL AND rs.completed_at IS NULL))`;

export async function closeLapsed(db: Pool | PoolClient, deviceId: string | null, csId: string | null) {
	await db.query(
		`UPDATE device_reservations r SET released_at = now(), release_reason = CASE WHEN EXISTS (SELECT 1 FROM service_sessions rs WHERE rs.ticket_id = r.ticket_id
		   AND rs.owner_id = r.cs_id AND rs.cancelled_at IS NULL AND rs.completed_at IS NULL) THEN 'expired' ELSE 'session_ended' END
		 WHERE r.released_at IS NULL AND (($1::uuid IS NULL AND $2::text IS NULL) OR r.device_id = $1::uuid OR r.cs_id = $2) AND NOT ${inForceSql('r')}`, [deviceId, csId]
	);
}

// Camera token for one reservation: the reservation id and an HMAC over it, so the camera server can ask this server
// whether the reservation is still in force. Nothing is stored; a released reservation makes its token useless.
function secret() {
	const value = process.env.BETTER_AUTH_SECRET;
	if (!value) throw new Error('Camera secret unavailable');
	return value;
}
const mac = (id: string) => createHmac('sha256', secret()).update(`safar-camera:${id.toLowerCase()}`).digest('base64url');
export const cameraToken = (reservationId: string) => `${reservationId.toLowerCase()}.${mac(reservationId)}`;

function tokenReservation(token: string) {
	const match = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(token);
	if (!match || !uuid.test(match[1])) return null;
	const expected = Buffer.from(mac(match[1])), given = Buffer.from(match[2]);
	return expected.length === given.length && timingSafeEqual(expected, given) ? match[1] : null;
}

// Answers the camera server (Caddy forward_auth): the token must belong to a reservation in force whose camera is
// being checked or ready, and the requested stream must be that device's stream.
export async function cameraAllowed(pool: Pool, token: string, stream: string) {
	const id = tokenReservation(token);
	if (!id || !/^[A-Za-z0-9_-]{1,40}$/.test(stream)) return false;
	const result = await pool.query(
		`SELECT 1 FROM device_reservations r JOIN inspection_devices d ON d.id = r.device_id
		 WHERE r.id = $1 AND r.camera IN ('checking', 'ready') AND d.active AND d.camera_stream = $2 AND ${inForceSql('r')}`, [id, stream]
	);
	return Boolean(result.rowCount);
}

const reservationColumns = `r.id, r.device_id, r.ticket_id, r.item_id, r.phase, r.desk_label, r.camera, r.no_camera_reason,
	r.started_at::text AS started_at, u.name AS cs_name, r.cs_id,
	CASE t.lane WHEN 'lm' THEN 'LM-' ELSE 'P-' END || lpad(t.number::text, greatest(3, length(t.number::text)), '0') AS ticket_label`;

type Reservation = { id: string; cs_id: string; camera: string; [key: string]: unknown };
type Device = { id: string; camera_url: string | null; camera_stream: string | null; reservation: Reservation | null; [key: string]: unknown };

// Devices with their reservation in force. Staff see who holds a device; only the holder gets the camera token, and an
// administrator also sees inactive devices.
export async function listInspectionDevices(pool: Pool, actorId: string, admin = false) {
	await closeLapsed(pool, null, null).catch(() => undefined);
	// Reading the devices also moves the lines on: a unit that came free is offered to the next CS waiting for it.
	await settleDeviceQueues(pool).catch(() => undefined);
	const result = await pool.query(
		`SELECT d.id, d.label, d.kind, d.camera_url, d.camera_stream, d.active,
		 (SELECT to_jsonb(x) FROM (SELECT ${reservationColumns} FROM device_reservations r JOIN "user" u ON u.id = r.cs_id
		   JOIN queue_tickets t ON t.id = r.ticket_id WHERE r.device_id = d.id AND ${inForceSql('r')}) x) AS reservation
		 FROM inspection_devices d WHERE (d.active AND d.kind <> 'weight') OR $1 ORDER BY CASE d.kind WHEN 'weight' THEN 1 WHEN 'water' THEN 2 ELSE 3 END, lower(d.label), d.id`, [admin]
	);
	return (result.rows as Device[]).map((device) => {
		const held = device.reservation;
		const mine = held?.cs_id === actorId;
		const { cs_id: _cs, ...reservation } = held ?? ({} as Reservation);
		return { ...device, camera: Boolean(device.camera_stream), camera_url: mine || admin ? device.camera_url : null, camera_stream: mine || admin ? device.camera_stream : null,
			reservation: held ? { ...reservation, mine, token: mine && device.camera_stream && ['checking', 'ready'].includes(held.camera) ? cameraToken(held.id) : null } : null };
	});
}

// Claims a device for one item and phase of the CS's open session. Lapsed reservations of the device or of this CS are
// closed first; a device held by someone else, or a second device for this CS, is refused. A retried claim (same id)
// returns the same reservation.
export async function reserveInspectionDevice(pool: Pool, actorId: string, input: { id: string; deviceId: string; ticketId: string; itemId: string; phase: string }) {
	const { id, deviceId, ticketId, itemId, phase } = input;
	if (![id, deviceId, ticketId, itemId].every((value) => typeof value === 'string' && uuid.test(value)) || !['initial', 'validation'].includes(phase)) throw new Error('Invalid reservation');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const device = await client.query("SELECT camera_stream, kind FROM inspection_devices WHERE id = $1 AND active AND kind <> 'weight' FOR UPDATE", [deviceId]);
		if (!device.rowCount) throw new Error('Device unavailable');
		// The same lock as the line for this kind (device-queue.ts), so a unit is never offered and claimed at once.
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`safar-device-queue:${device.rows[0].kind}`]);
		const existing = await client.query('SELECT device_id, ticket_id, item_id, phase, cs_id FROM device_reservations WHERE id = $1', [id]);
		if (existing.rowCount) {
			const row = existing.rows[0];
			if (row.device_id !== deviceId || row.ticket_id !== ticketId || row.item_id !== itemId || row.phase !== phase || row.cs_id !== actorId) throw new Error('Reservation unavailable');
			await client.query('COMMIT');
			return reservationState(pool, actorId, id);
		}
		await closeLapsed(client, deviceId, actorId);
		const item = await client.query(
			`SELECT 1 FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id
			 WHERE i.id = $1 AND i.removed_at IS NULL AND s.ticket_id = $2 AND s.owner_id = $3 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR SHARE OF s`, [itemId, ticketId, actorId]
		);
		if (!item.rowCount) throw new Error('Item unavailable');
		const desk = await client.query(`SELECT d.desk_label FROM service_desk_assignments d WHERE d.ticket_id = $1 AND ${placedToday('d')} LIMIT 1`, [ticketId]);
		// A unit offered to the first in line waits for that CS (device-queue.ts) until the offer is taken or runs out.
		const offered = await client.query(`SELECT q.desk_label, u.name AS cs_name FROM device_queue_entries q JOIN "user" u ON u.id = q.cs_id
			WHERE q.offered_device_id = $1 AND q.ended_at IS NULL AND q.cs_id <> $2 AND q.offered_at > now() - interval '60 seconds'`, [deviceId, actorId]);
		if (offered.rowCount) { await client.query('ROLLBACK'); return { status: 'busy', holder: { desk_label: offered.rows[0].desk_label, cs_name: offered.rows[0].cs_name }, reservation: null }; }
		const held = await client.query(
			`SELECT r.device_id = $1 AS same_device, r.desk_label, u.name AS cs_name FROM device_reservations r JOIN "user" u ON u.id = r.cs_id
			 WHERE r.released_at IS NULL AND (r.device_id = $1 OR r.cs_id = $2) ORDER BY (r.device_id = $1) DESC LIMIT 1`, [deviceId, actorId]
		);
		if (held.rowCount) {
			await client.query('ROLLBACK');
			const row = held.rows[0];
			return { status: row.same_device ? 'busy' : 'holding', holder: row.same_device ? { desk_label: row.desk_label, cs_name: row.cs_name } : null, reservation: null };
		}
		await client.query(
			`INSERT INTO device_reservations (id, device_id, ticket_id, item_id, phase, cs_id, desk_label, camera)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [id, deviceId, ticketId, itemId, phase, actorId, desk.rows[0]?.desk_label ?? null, device.rows[0].camera_stream ? 'checking' : 'off']
		);
		// Choosing a unit directly ends the CS's place in line.
		await client.query("UPDATE device_queue_entries SET ended_at = now(), end_reason = 'served' WHERE cs_id = $1 AND ended_at IS NULL", [actorId]);
		await client.query('COMMIT');
	} catch (error) {
		await client.query('ROLLBACK').catch(() => undefined);
		// Another CS claimed the device (or this CS another device) at the same moment.
		if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return { status: 'busy', holder: null, reservation: null };
		throw error;
	} finally { client.release(); }
	return reservationState(pool, actorId, id);
}

export async function reservationState(pool: Pool, actorId: string, id: string) {
	const device = (await listInspectionDevices(pool, actorId)).find((entry) => entry.reservation?.id === id && entry.reservation.mine);
	return device ? { status: 'reserved', holder: null, reservation: device.reservation } : { status: 'ended', holder: null, reservation: null };
}

// Sign of life from the holder's screen; false once the reservation is no longer in force.
export async function touchInspectionDevice(pool: Pool, actorId: string, id: string) {
	if (!uuid.test(id)) throw new Error('Invalid reservation');
	const result = await pool.query(`UPDATE device_reservations r SET heartbeat_at = now() WHERE r.id = $1 AND r.cs_id = $2 AND ${inForceSql('r')} RETURNING 1`, [id, actorId]);
	return Boolean(result.rowCount);
}

// Why the holder's own reservation ended, so the CS screen can say so when the device leaves it without the CS's
// action (an administrator released it, it lapsed, or the session ended). Null while it is still in force, and for a
// reservation of another CS. A lapsed reservation not yet closed counts as expired.
export async function inspectionDeviceRelease(pool: Pool, actorId: string, id: string) {
	if (!uuid.test(id)) throw new Error('Invalid reservation');
	const result = await pool.query(
		`SELECT COALESCE(r.release_reason, 'expired') AS reason, r.release_note AS note FROM device_reservations r
		 WHERE r.id = $1 AND r.cs_id = $2 AND NOT ${inForceSql('r')}`, [id, actorId]
	);
	return (result.rows[0] as { reason: string; note: string | null } | undefined) ?? null;
}

// The holder's device reports whether it reached the camera; without a camera a reason is required.
export async function setInspectionDeviceCamera(pool: Pool, actorId: string, id: string, ready: boolean, reason: string | null, note: string | null) {
	if (!uuid.test(id) || (!ready && !noCameraReasons.includes(reason as (typeof noCameraReasons)[number])) || (note !== null && (typeof note !== 'string' || note.length > 200))) throw new Error('Invalid camera state');
	const result = await pool.query(
		`UPDATE device_reservations r SET camera = $3, no_camera_reason = $4, no_camera_note = $5, heartbeat_at = now()
		 WHERE r.id = $1 AND r.cs_id = $2 AND r.camera IN ('checking', 'ready', 'none') AND ${inForceSql('r')} RETURNING 1`,
		[id, actorId, ready ? 'ready' : 'none', ready ? null : reason, ready ? null : note?.trim() || null]
	);
	return Boolean(result.rowCount);
}

export async function releaseInspectionDevice(pool: Pool, actorId: string, id: string) {
	if (!uuid.test(id)) throw new Error('Invalid reservation');
	await pool.query(`UPDATE device_reservations SET released_at = now(), release_reason = 'released' WHERE id = $1 AND cs_id = $2 AND released_at IS NULL`, [id, actorId]);
	return true;
}

// Administrator: frees a device held by someone, with a reason kept on the reservation.
export async function adminReleaseInspectionDevice(pool: Pool, actorId: string, id: string, note: string) {
	if (!uuid.test(id) || typeof note !== 'string' || !note.trim() || note.trim().length > 200) throw new Error('Invalid release');
	const result = await pool.query(
		`UPDATE device_reservations SET released_at = now(), release_reason = 'admin', released_by = $2, release_note = $3 WHERE id = $1 AND released_at IS NULL RETURNING 1`, [id, actorId, note.trim()]
	);
	return Boolean(result.rowCount);
}

// Recording a result releases the holder's reservation for that item, phase and kind in the same transaction.
export async function releaseOnRecord(client: PoolClient, actorId: string, ticketId: string, itemId: string, phase: string, kind: string) {
	await client.query(
		`UPDATE device_reservations r SET released_at = now(), release_reason = 'recorded' FROM inspection_devices d
		 WHERE d.id = r.device_id AND d.kind = $5 AND r.cs_id = $1 AND r.ticket_id = $2 AND r.item_id = $3 AND r.phase = $4 AND r.released_at IS NULL`,
		[actorId, ticketId, itemId, phase, kind]
	);
}

// Administrator: registers or edits a device. The camera address must be HTTPS (plain HTTP only on localhost for development).
/** The display area typed by the administrator ("x, y, lebar, tinggi" in percent of the picture); null when left empty. */
export function screenAreaOf(text: string | null | undefined) {
	const value = text?.trim() ?? '';
	if (!value) return null;
	const match = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/.exec(value);
	const area = match?.slice(1).map(Number);
	if (!area || area[2] < 5 || area[3] < 5 || area[0] + area[2] > 100 || area[1] + area[3] > 100) throw new Error('Invalid area');
	return area;
}

export async function saveInspectionDevice(pool: Pool, actorId: string, input: { id: string; label: string; kind: string; cameraUrl?: string | null; cameraStream?: string | null; screenArea?: string | null; active: boolean }) {
	const label = typeof input.label === 'string' ? input.label.trim() : '';
	const url = input.cameraUrl?.trim() || null, stream = input.cameraStream?.trim() || null;
	if (!uuid.test(input.id) || !label || label.length > 60 || !(deviceKinds.includes(input.kind as (typeof deviceKinds)[number]) || input.kind === retiredDeviceKind) || typeof input.active !== 'boolean') throw new Error('Invalid device');
	// A digital scale is only kept, turned off, under the kind it already had.
	if (input.kind === retiredDeviceKind && (input.active || (await pool.query('SELECT 1 FROM inspection_devices WHERE id = $1 AND kind = $2', [input.id, retiredDeviceKind])).rowCount === 0)) throw new Error('Retired kind');
	if ((url === null) !== (stream === null)) throw new Error('Invalid camera');
	const camera = url && stream ? cameraAddress(url, stream) : null;
	if (url && (!camera || url.length > 200)) throw new Error('Invalid camera');
	const area = screenAreaOf(input.screenArea);
	if (area && !camera) throw new Error('Invalid area');
	try {
		await pool.query(
			`INSERT INTO inspection_devices (id, label, kind, camera_url, camera_stream, active, created_by, screen_area) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
			 ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label, kind = EXCLUDED.kind, camera_url = EXCLUDED.camera_url, camera_stream = EXCLUDED.camera_stream, active = EXCLUDED.active, screen_area = EXCLUDED.screen_area`,
			[input.id, label, input.kind, camera?.base ?? null, camera?.name ?? null, input.active, actorId, area]
		);
	} catch (error) {
		if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') throw new Error('Device label taken');
		throw error;
	}
}

// The reservation in force for a session, as the desk tablet may see it: device and item, and the camera address and
// token only while the camera is ready.
export async function tabletDevice(pool: Pool, ticketId: string) {
	const result = await pool.query(
		`SELECT r.id, r.phase, r.camera, d.kind, d.label, d.camera_url, d.camera_stream, d.screen_area,
		 (SELECT count(*)::int FROM service_items o WHERE o.ticket_id = i.ticket_id AND o.removed_at IS NULL AND (o.created_at, o.id) < (i.created_at, i.id)) AS item_index
		 FROM device_reservations r JOIN inspection_devices d ON d.id = r.device_id JOIN service_items i ON i.id = r.item_id
		 WHERE r.ticket_id = $1 AND ${inForceSql('r')} LIMIT 1`, [ticketId]
	);
	const row = result.rows[0];
	if (!row) return null;
	const live = row.camera === 'ready' && row.camera_stream;
	// item_index is the item's position in the tablet's item list (ordered by creation).
	return { item_index: row.item_index, phase: row.phase, kind: row.kind, label: row.label, camera: row.camera,
		stream: live ? { url: row.camera_url, name: row.camera_stream, token: cameraToken(row.id), area: row.screen_area ?? null } : null };
}
