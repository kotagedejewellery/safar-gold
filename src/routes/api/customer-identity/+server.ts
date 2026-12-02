import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import type { RequestHandler } from './$types';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };

async function actor(request: Request) {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs') error(403, 'Akses tidak tersedia.');
	return session.user.id;
}

export const GET: RequestHandler = async ({ request, url }) => {
	const owner = await actor(request), ticket = url.searchParams.get('ticketId') ?? '';
	if (!uuid.test(ticket)) error(400, 'Sesi tidak tersedia.');
	const result = await authPool.query('SELECT customer_name AS name, customer_phone AS phone, customer_nik AS nik, identity_version AS version FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2', [ticket, owner]);
	if (!result.rowCount) error(404, 'Sesi tidak tersedia.');
	return json(result.rows[0], { headers });
};

export const POST: RequestHandler = async ({ request, url }) => {
	const owner = await actor(request), ticket = url.searchParams.get('ticketId') ?? '';
	if (request.headers.get('origin') !== url.origin) error(403, 'Asal permintaan tidak valid.');
	if (!uuid.test(ticket)) error(400, 'Sesi tidak tersedia.');
	let input: unknown;
	try { input = await request.json(); } catch { error(400, 'Data tidak valid.'); }
	if (!input || typeof input !== 'object') error(400, 'Data tidak valid.');
	const { name, phone, nik, version } = input as Record<string, unknown>;
	if (typeof name !== 'string' || name.length > 200 || typeof phone !== 'string' || phone.length > 32 || typeof nik !== 'string' || (nik !== '' && !/^[0-9]{16}$/.test(nik)) || !Number.isInteger(version) || (version as number) < 0 || (version as number) >= 2147483647) error(400, 'Periksa nama, nomor HP, dan NIK 16 digit.');
	const result = await authPool.query(`UPDATE service_sessions SET customer_name = $3, customer_phone = $4, customer_nik = $5, identity_version = identity_version + 1
		WHERE ticket_id = $1 AND owner_id = $2 AND identity_version = $6 RETURNING identity_version AS version`, [ticket, owner, name.trim() || null, phone.trim() || null, nik || null, version]);
	if (!result.rowCount) error(409, 'Sesi tidak tersedia atau data telah berubah. Muat ulang dan periksa kembali.');
	return json(result.rows[0], { headers });
};
