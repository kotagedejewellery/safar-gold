import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../../lib/server/auth';
import { listCustomers, validSearch } from '../../../../lib/server/customer-profile';
import type { RequestHandler } from './$types';

const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };

// Customers of the signed-in CS only, grouped from the CS's own sessions.
export const POST: RequestHandler = async ({ request, url }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs' || request.headers.get('origin') !== url.origin) error(403, 'Akses tidak tersedia.');
	let input: unknown;
	try { input = await request.json(); } catch { error(400, 'Pencarian tidak valid.'); }
	const search = validSearch(input);
	if (search === undefined) error(400, 'Periksa nama, nomor HP, atau NIK.');
	return json(await listCustomers(authPool, session.user.id, search), { headers });
};
