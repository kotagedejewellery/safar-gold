import type { Pool } from 'pg';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const noteLimit = 1048576;

export async function listNotes(pool: Pool, ticketId: string, actor: string, after: string | null) {
	if (!uuid.test(ticketId) || (after !== null && !uuid.test(after))) throw new Error('Invalid session or cursor');
	const result = await pool.query(`SELECT n.id, n.created_at::text FROM temporary_signed_notes n JOIN service_sessions s ON s.ticket_id=n.ticket_id
		WHERE n.ticket_id=$1 AND s.owner_id=$2 AND ($3::uuid IS NULL OR (n.created_at,n.id) <
			(SELECT c.created_at,c.id FROM temporary_signed_notes c WHERE c.ticket_id=$1 AND c.id=$3))
		ORDER BY n.created_at DESC, n.id DESC LIMIT 21`, [ticketId, actor, after]);
	const notes = result.rows.slice(0,20);
	return { notes, nextCursor: result.rows.length > 20 ? notes[notes.length-1].id : null };
}
export async function getNote(pool: Pool, ticketId: string, actor: string, id: string) {
	if (!uuid.test(ticketId) || !uuid.test(id)) return null;
	return (await pool.query(`SELECT n.content_type, n.content FROM temporary_signed_notes n JOIN service_sessions s ON s.ticket_id=n.ticket_id
		WHERE n.id=$1 AND n.ticket_id=$2 AND s.owner_id=$3`, [id, ticketId, actor])).rows[0] ?? null;
}
export async function saveNote(pool: Pool, ticketId: string, actor: string, id: string, type: string, content: Buffer) {
	if (![ticketId,id].every(v => uuid.test(v)) || !content.length || content.length > noteLimit) throw new Error('Invalid note');
	const jpeg = type === 'image/jpeg' && content.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]));
	const png = type === 'image/png' && content.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
	const pdf = type === 'application/pdf' && content.subarray(0,5).equals(Buffer.from('%PDF-'));
	if (!jpeg && !png && !pdf) throw new Error('Invalid note');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`temporary-signed-note:${id.toLowerCase()}`]);
		if (!(await client.query('SELECT 1 FROM service_sessions WHERE ticket_id=$1 AND owner_id=$2 AND cancelled_at IS NULL AND completed_at IS NULL FOR SHARE', [ticketId, actor])).rowCount) throw new Error('Unavailable');
		if ((await client.query('SELECT 1 FROM temporary_signed_note_cancellations WHERE id=$1', [id])).rowCount) throw new Error('Cancelled');
		const saved = await client.query(`INSERT INTO temporary_signed_notes (id,ticket_id,actor_id,content_type,content) VALUES ($1,$2,$3,$4,$5)
			ON CONFLICT (id) DO UPDATE SET id=temporary_signed_notes.id WHERE temporary_signed_notes.ticket_id=$2 AND temporary_signed_notes.actor_id=$3
			AND temporary_signed_notes.content_type=$4 AND temporary_signed_notes.content=$5 RETURNING id`, [id,ticketId,actor,type,content]);
		if (!saved.rowCount) throw new Error('Unavailable');
		await client.query('COMMIT'); return saved.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
export async function resolveNote(pool: Pool, ticketId: string, actor: string, id: string) {
	if (![ticketId,id].every(v => uuid.test(v))) throw new Error('Invalid request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`temporary-signed-note:${id.toLowerCase()}`]);
		if (!(await client.query('SELECT 1 FROM service_sessions WHERE ticket_id=$1 AND owner_id=$2 FOR SHARE', [ticketId,actor])).rowCount) throw new Error('Unavailable');
		const saved = await client.query('SELECT ticket_id, actor_id FROM temporary_signed_notes WHERE id=$1', [id]);
		if (saved.rowCount) { if (saved.rows[0].ticket_id !== ticketId.toLowerCase() || saved.rows[0].actor_id !== actor) throw new Error('Unavailable'); await client.query('COMMIT'); return 'saved'; }
		const cancelled = await client.query(`INSERT INTO temporary_signed_note_cancellations (id,ticket_id,actor_id) VALUES ($1,$2,$3)
			ON CONFLICT (id) DO UPDATE SET id=temporary_signed_note_cancellations.id WHERE temporary_signed_note_cancellations.ticket_id=$2 AND temporary_signed_note_cancellations.actor_id=$3 RETURNING id`, [id,ticketId,actor]);
		if (!cancelled.rowCount) throw new Error('Unavailable');
		await client.query('COMMIT'); return 'cancelled';
	} catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
