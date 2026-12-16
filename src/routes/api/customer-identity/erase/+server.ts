import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../../lib/server/auth';
import { eraseCustomerIdentity, SessionRunningError } from '../../../../lib/server/customer-profile';
import type { RequestHandler } from './$types';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };

// Erase a customer's identity on the customer's request; only the CS who owns the sessions may do it.
export const POST: RequestHandler = async ({ request, url }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs' || request.headers.get('origin') !== url.origin) error(403, 'Akses tidak tersedia.');
	let input: unknown;
	try { input = await request.json(); } catch { error(400, 'Permintaan tidak valid.'); }
	const { ticketId, reason } = (input ?? {}) as Record<string, unknown>;
	if (typeof ticketId !== 'string' || !uuid.test(ticketId) || typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 200) error(400, 'Isi alasan penghapusan (3–200 karakter).');
	let erased: number;
	try { erased = await eraseCustomerIdentity(authPool, session.user.id, ticketId, reason.trim()); }
	catch (cause) {
		if (cause instanceof SessionRunningError) error(409, 'Selesaikan atau batalkan sesi yang masih berjalan terlebih dahulu.');
		throw cause;
	}
	if (!erased) error(404, 'Pelanggan tidak ditemukan di sesi Anda.');
	return json({ erased }, { headers });
};
