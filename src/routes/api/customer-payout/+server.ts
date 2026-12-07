import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import type { RequestHandler } from './$types';

// The customer's bank account for payouts when the customer sells. Only the CS who owns the session can read
// or change it, like the customer identity; Finance access comes with the payment confirmation module.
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
	const result = await authPool.query(`SELECT payout_bank AS bank, payout_account_number AS account_number, payout_account_name AS account_name, payout_version AS version FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2`, [ticket, owner]);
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
	const { bank, account_number: rawNumber, account_name: name, version } = input as Record<string, unknown>;
	if (typeof bank !== 'string' || typeof rawNumber !== 'string' || typeof name !== 'string' || !Number.isInteger(version) || (version as number) < 0 || (version as number) >= 2147483647) error(400, 'Data tidak valid.');
	// Spaces and dashes are common when reading an account number aloud; only the digits are stored.
	const number = rawNumber.replace(/[\s-]/g, '');
	const empty = !bank.trim() && !number && !name.trim();
	if (!empty && (bank.trim().length < 2 || bank.trim().length > 100 || !/^[0-9]{5,30}$/.test(number) || !name.trim() || name.trim().length > 200)) error(400, 'Isi nama bank, nomor rekening (5–30 angka) dan nama pemilik rekening, atau kosongkan ketiganya.');
	const result = await authPool.query(
		`UPDATE service_sessions SET payout_bank = $3, payout_account_number = $4, payout_account_name = $5, payout_version = payout_version + 1
		 WHERE ticket_id = $1 AND owner_id = $2 AND payout_version = $6 AND cancelled_at IS NULL RETURNING payout_version AS version`,
		[ticket, owner, empty ? null : bank.trim(), empty ? null : number, empty ? null : name.trim(), version]
	);
	if (!result.rowCount) error(409, 'Sesi tidak tersedia, sudah dibatalkan, atau data telah berubah. Muat ulang dan periksa kembali.');
	return json(result.rows[0], { headers });
};
