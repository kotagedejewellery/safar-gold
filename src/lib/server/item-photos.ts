import type { Pool } from 'pg';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const photoLimit = 1048576;

export async function listItemPhotos(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid ticket');
	const result = await pool.query(`SELECT p.id, p.item_id, p.note_id, p.source, p.created_at::text AS created_at FROM item_photos p
		JOIN service_items i ON i.id = p.item_id JOIN service_sessions s ON s.ticket_id = i.ticket_id
		WHERE s.ticket_id = $1 AND s.owner_id = $2 ORDER BY p.created_at, p.id`, [ticketId, actorId]);
	return result.rows;
}

// noteId: the photo is the evidence of that recorded weight, water-scale, XRF or PMV note of the same item.
// source 'camera' marks an evidence photo the CS screen took from the device camera; it is only accepted for a note.
export async function saveItemPhoto(pool: Pool, ticketId: string, actorId: string, itemId: string, id: string, type: string, content: Buffer, noteId: string | null = null, source = 'upload') {
	if (![ticketId, itemId, id].every((value) => uuid.test(value)) || (noteId !== null && !uuid.test(noteId)) || !['upload', 'camera'].includes(source) || (source === 'camera' && noteId === null) || !content.length || content.length > photoLimit) throw new Error('Invalid photo');
	const jpeg = type === 'image/jpeg' && content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
	const png = type === 'image/png' && content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	if (!jpeg && !png) throw new Error('Invalid photo');
	const client = await pool.connect();
	try {
	await client.query('BEGIN');
	await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [id.toLowerCase()]);
	const owner = await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL AND completed_at IS NULL FOR SHARE', [ticketId, actorId]);
	if (!owner.rowCount) throw new Error('Photo unavailable');
	const cancelled = await client.query('SELECT 1 FROM photo_request_cancellations WHERE id = $1', [id]);
	if (cancelled.rowCount) throw new Error('Photo request cancelled');
	if (noteId !== null) {
		const note = await client.query(`SELECT 1 FROM inspection_notes WHERE id = $1 AND item_id = $2 AND status = 'recorded' AND kind IN ('weight', 'water', 'xrf', 'pmv')`, [noteId, itemId]);
		if (!note.rowCount) throw new Error('Photo unavailable');
	}
	// A device camera's photo keeps the device's display area: the device whose reservation this CS released by
	// recording that note.
	const area = source === 'camera' ? (await client.query(`SELECT d.screen_area FROM inspection_notes n
		JOIN device_reservations r ON r.ticket_id = $2 AND r.item_id = n.item_id AND r.phase = n.phase AND r.cs_id = $3 AND r.release_reason = 'recorded'
		JOIN inspection_devices d ON d.id = r.device_id AND d.kind = CASE WHEN n.kind = 'weight' THEN 'water' ELSE n.kind END AND d.camera_stream IS NOT NULL
		WHERE n.id = $1 ORDER BY r.released_at DESC LIMIT 1`, [noteId, ticketId, actorId])).rows[0]?.screen_area ?? null : null;
	const result = await client.query(`INSERT INTO item_photos (id, item_id, actor_id, content_type, content, note_id, source, screen_area)
		SELECT $1, i.id, $4, $5, $6, $7::uuid, $8, $9::smallint[] FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id
		WHERE i.id = $2 AND i.removed_at IS NULL AND s.ticket_id = $3 AND s.owner_id = $4
		ON CONFLICT (id) DO UPDATE SET id = item_photos.id
		WHERE item_photos.item_id = $2 AND item_photos.actor_id = $4 AND item_photos.content_type = $5 AND item_photos.content = $6 AND item_photos.note_id IS NOT DISTINCT FROM $7::uuid AND item_photos.source = $8
		RETURNING id`, [id, itemId, ticketId, actorId, type, content, noteId, source, area]);
	if (!result.rows.length) throw new Error('Photo unavailable');
	await client.query('COMMIT');
	return result.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function resolvePhotoRequest(pool: Pool, ticketId: string, actorId: string, itemId: string, id: string) {
	if (![ticketId, itemId, id].every((value) => uuid.test(value))) throw new Error('Invalid request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [id.toLowerCase()]);
		const owner = await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 FOR SHARE', [ticketId, actorId]);
		if (!owner.rowCount) throw new Error('Item unavailable');
		const item = await client.query('SELECT 1 FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id WHERE i.id = $1 AND s.ticket_id = $2 AND s.owner_id = $3', [itemId, ticketId, actorId]);
		if (!item.rowCount) throw new Error('Item unavailable');
		const saved = await client.query('SELECT item_id, actor_id FROM item_photos WHERE id = $1', [id]);
		if (saved.rowCount) {
			if (saved.rows[0].item_id !== itemId || saved.rows[0].actor_id !== actorId) throw new Error('Request unavailable');
			await client.query('COMMIT');
			return 'saved';
		}
		const cancelled = await client.query(`INSERT INTO photo_request_cancellations (id, item_id, actor_id) VALUES ($1, $2, $3)
			ON CONFLICT (id) DO UPDATE SET id = photo_request_cancellations.id
			WHERE photo_request_cancellations.item_id = $2 AND photo_request_cancellations.actor_id = $3 RETURNING id`, [id, itemId, actorId]);
		if (!cancelled.rowCount) throw new Error('Request unavailable');
		await client.query('COMMIT');
		return 'cancelled';
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function getItemPhoto(pool: Pool, ticketId: string, actorId: string, id: string) {
	if (!uuid.test(ticketId) || !uuid.test(id)) return null;
	const result = await pool.query(`SELECT p.content_type, p.content FROM item_photos p
		JOIN service_items i ON i.id = p.item_id JOIN service_sessions s ON s.ticket_id = i.ticket_id
		WHERE p.id = $1 AND s.ticket_id = $2 AND s.owner_id = $3`, [id, ticketId, actorId]);
	return result.rows[0] ?? null;
}
