import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../../lib/server/auth';
import { phoneKey, sqlPhoneKey } from '../../../../lib/server/customer-profile';
import type { RequestHandler } from './$types';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };

export const POST: RequestHandler = async ({ request, url }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs' || request.headers.get('origin') !== url.origin) error(403, 'Akses tidak tersedia.');
	let input: unknown;
	try { input = await request.json(); } catch { error(400, 'Pencarian tidak valid.'); }
	if (!input || typeof input !== 'object') error(400, 'Pencarian tidak valid.');
	const { kind, value, after } = input as Record<string, unknown>;
	if ((kind !== 'nik' && kind !== 'phone' && kind !== 'name') || typeof value !== 'string' || !value.trim() || value.length > (kind === 'name' ? 200 : 32) || (kind === 'name' && value.trim().length < 3) || (kind === 'nik' && !/^[0-9]{16}$/.test(value)) || (after != null && (typeof after !== 'string' || !uuid.test(after)))) error(400, 'Periksa nama, nomor HP, atau NIK.');
	const result = await authPool.query(`SELECT s.ticket_id, s.customer_name AS name, t.lane, t.number, t.service_date::text AS service_date, s.cancelled_at IS NOT NULL AS cancelled
		FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id
		WHERE s.owner_id = $1 AND (CASE WHEN $2 = 'name' THEN position(lower($3) IN lower(s.customer_name)) > 0 WHEN $2 = 'nik' THEN s.customer_nik = $3 ELSE ${sqlPhoneKey('s.customer_phone')} = $5 END)
		AND ($4::uuid IS NULL OR (s.started_at, s.ticket_id) < (SELECT c.started_at, c.ticket_id FROM service_sessions c
			WHERE c.ticket_id = $4 AND c.owner_id = $1 AND (CASE WHEN $2 = 'name' THEN position(lower($3) IN lower(c.customer_name)) > 0 WHEN $2 = 'nik' THEN c.customer_nik = $3 ELSE ${sqlPhoneKey('c.customer_phone')} = $5 END)))
		ORDER BY s.started_at DESC, s.ticket_id DESC LIMIT 21`, [session.user.id, kind, value.trim(), after ?? null, kind === 'phone' ? phoneKey(value) : null]);
	const sessions = result.rows.slice(0, 20);
	return json({ sessions, nextCursor: result.rows.length > 20 ? sessions[19].ticket_id : null }, { headers });
};
