import { json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	const active = session?.user.role === 'kiosk';
	const pending = active ? (await authPool.query(`SELECT p.ticket_id::text AS id, p.lane,
		t.number, t.service_date::text AS service_date,
		(t.service_date < (now() AT TIME ZONE 'Asia/Jakarta')::date) AS previous_day
		FROM kiosk_pending_tickets p JOIN queue_tickets t ON t.id = p.ticket_id WHERE p.user_id = $1`, [session.user.id])).rows[0] ?? null : null;
	return json(pending ? { active, pending } : { active }, { headers: { 'cache-control': 'private, no-store' } });
};
