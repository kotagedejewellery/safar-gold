import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../../lib/server/auth';
import { previousVisits } from '../../../../lib/server/customer-profile';
import type { RequestHandler } from './$types';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };

// Earlier visits of the customer in this session, limited to sessions owned by the same CS.
export const GET: RequestHandler = async ({ request, url }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs') error(403, 'Akses tidak tersedia.');
	const ticket = url.searchParams.get('ticketId') ?? '';
	if (!uuid.test(ticket)) error(400, 'Sesi tidak tersedia.');
	return json(await previousVisits(authPool, session.user.id, ticket), { headers });
};
