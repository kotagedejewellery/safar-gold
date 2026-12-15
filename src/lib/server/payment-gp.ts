import type { Pool } from 'pg';
import { requestSql } from './payments';
import { parseGp } from '../gp-input';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// An admin records the GP of a paid transaction. Entries are only added: the newest is the GP and the rest its
// history. expectedSequence is the entry the admin saw (0 for none), so a change made meanwhile by another admin is
// reported instead of overwritten; a replay of the same request id returns the saved entry.
export async function saveGp(pool: Pool, requestId: string, actorId: string, id: string, input: { gp: string; note: string | null; expectedSequence: number }) {
	if (!uuid.test(requestId) || !uuid.test(id) || !Number.isInteger(input.expectedSequence) || input.expectedSequence < 0) throw new Error('Invalid GP');
	const gp = parseGp(input.gp), note = input.note?.trim() || null;
	if (gp === null || (note !== null && note.length > 300)) return { status: 'invalid' as const };
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		// The same row lock as a confirmation or its cancellation, so GP is never recorded while payment status changes.
		if (!(await client.query('SELECT id FROM payment_requests WHERE id = $1 FOR UPDATE', [requestId])).rows.length) throw new Error('Payment unavailable');
		const existing = await client.query('SELECT request_id, gp_rupiah::text AS gp, note, sequence FROM payment_gp_entries WHERE id = $1', [id]);
		if (existing.rows.length) {
			const saved = existing.rows[0];
			if (saved.request_id !== requestId || saved.gp !== gp.toString() || saved.note !== note) throw new Error('Request identifier already used');
			await client.query('COMMIT');
			return { status: 'saved' as const, sequence: saved.sequence as number };
		}
		const { status } = (await client.query(`SELECT p.status FROM (${requestSql}) p WHERE p.id = $1`, [requestId])).rows[0];
		if (status !== 'paid') { await client.query('COMMIT'); return { status: 'not_paid' as const }; }
		const current = (await client.query('SELECT COALESCE(max(sequence), 0)::int AS n FROM payment_gp_entries WHERE request_id = $1', [requestId])).rows[0].n as number;
		if (current !== input.expectedSequence) { await client.query('COMMIT'); return { status: 'conflict' as const, sequence: current }; }
		await client.query('INSERT INTO payment_gp_entries (id, request_id, sequence, gp_rupiah, note, actor_id) VALUES ($1, $2, $3, $4, $5, $6)', [id, requestId, current + 1, gp.toString(), note, actorId]);
		await client.query('COMMIT');
		return { status: 'saved' as const, sequence: current + 1 };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
