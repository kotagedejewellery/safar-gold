import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../../../lib/server/auth';
import { customerDetail } from '../../../../../lib/server/customer-profile';
import { customerConfirmationStatus } from '../../../../../lib/server/customer-confirmations';
import type { RequestHandler } from './$types';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };

// Read-only detail of the customer of one of the signed-in CS's own sessions.
export const GET: RequestHandler = async ({ request, url }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs') error(403, 'Akses tidak tersedia.');
	const ticket = url.searchParams.get('ticketId') ?? '';
	if (!uuid.test(ticket)) error(400, 'Sesi tidak tersedia.');
	const detail = await customerDetail(authPool, session.user.id, ticket);
	if (!detail) error(404, 'Sesi tidak tersedia.');
	// The tablet confirmation of the latest visit, the identity the detail shows.
	const confirmation = (await customerConfirmationStatus(authPool, session.user.id, detail.visits[0].ticket_id))?.confirmation ?? null;
	return json({ ...detail, confirmation: confirmation ? { state: confirmation.state, answered_at: confirmation.answered_at } : null }, { headers });
};
