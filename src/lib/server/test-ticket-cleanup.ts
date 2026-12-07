import type { Pool } from 'pg';

// Tests that issue numbers into today's real queue cancel the ones they left waiting, so
// leftover test numbers never push real numbers out of the TV's "Nomor berikutnya".
// Only the given IDs are touched; called, absent and started tickets are left as they are.
export async function cancelWaitingTestTickets(pool: Pool, ids: Iterable<string>) {
	const list = [...ids];
	if (!list.length) return 0;
	const result = await pool.query(`UPDATE queue_tickets SET status = 'cancelled' WHERE id = ANY($1::uuid[]) AND status = 'waiting'`, [list]);
	return result.rowCount ?? 0;
}
