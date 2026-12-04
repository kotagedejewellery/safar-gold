import { json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, url }) => {
	if (request.headers.get('origin') !== url.origin) return json({ error: 'Origin tidak sesuai' }, { status: 403 });
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (session?.user.role !== 'kiosk') return json({ error: 'Sesi kios tidak aktif' }, { status: 401 });
	let body: { id?: unknown };
	try { body = await request.json(); } catch { return json({ error: 'Permintaan tidak valid' }, { status: 400 }); }
	if (typeof body?.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)) return json({ error: 'Permintaan tidak valid' }, { status: 400 });
	const client = await authPool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('kiosk:' || $1, 0))", [session.user.id]);
		const active = await client.query('SELECT 1 FROM "session" WHERE id = $1 AND "userId" = $2 AND "expiresAt" > now()', [session.session.id, session.user.id]);
		if (!active.rowCount) { await client.query('ROLLBACK'); return json({ error: 'Sesi kios tidak aktif' }, { status: 401 }); }
		const pending = await client.query('SELECT ticket_id FROM kiosk_pending_tickets WHERE user_id = $1', [session.user.id]);
		if (pending.rowCount && pending.rows[0].ticket_id !== body.id.toLowerCase()) { await client.query('ROLLBACK'); return json({ error: 'Permintaan tidak sesuai' }, { status: 409 }); }
		if (pending.rowCount) await client.query('INSERT INTO kiosk_completed_tickets (user_id, ticket_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [session.user.id, body.id]);
		await client.query('DELETE FROM kiosk_pending_tickets WHERE user_id = $1 AND ticket_id = $2', [session.user.id, body.id]);
		await client.query('COMMIT');
		return json({ success: true }, { headers: { 'cache-control': 'private, no-store' } });
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
};
