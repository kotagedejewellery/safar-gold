import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../../lib/server/auth';
import { customerConfirmationStatus, requestCustomerConfirmation } from '../../../../lib/server/customer-confirmations';
import type { RequestHandler } from './$types';

// The owning CS asks the customer to confirm the saved identity and answer the WhatsApp question on the
// desk tablet, and follows the answer. Same access as the identity itself: the session owner only.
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
	const status = await customerConfirmationStatus(authPool, owner, ticket);
	if (!status) error(404, 'Sesi tidak tersedia.');
	return json(status, { headers });
};

const reasons: Record<string, [number, string]> = {
	'Identity changed': [409, 'Data pelanggan berubah. Muat ulang dan simpan data terbaru sebelum meminta konfirmasi.'],
	'Identity incomplete': [409, 'Simpan nama dan nomor HP terlebih dahulu.'],
	'Device unavailable': [409, 'Tablet pelanggan belum menampilkan sesi ini. Tampilkan sesi di tablet meja Anda terlebih dahulu.'],
	'Session unavailable': [404, 'Sesi tidak tersedia atau sudah dibatalkan.']
};

export const POST: RequestHandler = async ({ request, url }) => {
	const owner = await actor(request), ticket = url.searchParams.get('ticketId') ?? '';
	if (request.headers.get('origin') !== url.origin) error(403, 'Asal permintaan tidak valid.');
	if (!uuid.test(ticket)) error(400, 'Sesi tidak tersedia.');
	let input: unknown;
	try { input = await request.json(); } catch { error(400, 'Data tidak valid.'); }
	const { id, version } = (input ?? {}) as Record<string, unknown>;
	if (typeof id !== 'string' || typeof version !== 'number') error(400, 'Data tidak valid.');
	try { await requestCustomerConfirmation(authPool, owner, { id, ticketId: ticket, version }); }
	catch (cause) {
		const [status, message] = reasons[cause instanceof Error ? cause.message : ''] ?? [400, 'Permintaan belum dapat dibuat. Muat ulang dan coba lagi.'];
		error(status, message);
	}
	return json(await customerConfirmationStatus(authPool, owner, ticket), { headers });
};
