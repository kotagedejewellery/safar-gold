import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import { phoneKey } from '../../../lib/server/customer-profile';
import { whatsappConsentWording } from '../../../lib/whatsapp-consent';
import { nikProblem } from '../../../lib/nik';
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
	const result = await authPool.query(`SELECT customer_name AS name, customer_phone AS phone, customer_nik AS nik, customer_address AS address, whatsapp_consent, to_char(whatsapp_consent_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS whatsapp_consent_at, identity_version AS version FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2`, [ticket, owner]);
	if (!result.rowCount) error(404, 'Sesi tidak tersedia.');
	// The session's WhatsApp consent history, newest first: answer (null = back to "not asked"), when, who recorded
	// it, the wording read, and whether the customer answered on the desk tablet.
	const history = await authPool.query(`SELECT e.consent, to_char(e.recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS recorded_at,
		u.name AS recorded_by, e.wording_version, e.request_id IS NOT NULL AS on_tablet
		FROM whatsapp_consent_events e JOIN "user" u ON u.id = e.recorded_by WHERE e.ticket_id = $1 ORDER BY e.recorded_at DESC, e.id DESC LIMIT 20`, [ticket]);
	return json({ ...result.rows[0], whatsapp_history: history.rows }, { headers });
};

export const POST: RequestHandler = async ({ request, url }) => {
	const owner = await actor(request), ticket = url.searchParams.get('ticketId') ?? '';
	if (request.headers.get('origin') !== url.origin) error(403, 'Asal permintaan tidak valid.');
	if (!uuid.test(ticket)) error(400, 'Sesi tidak tersedia.');
	let input: unknown;
	try { input = await request.json(); } catch { error(400, 'Data tidak valid.'); }
	if (!input || typeof input !== 'object') error(400, 'Data tidak valid.');
	const { name, phone, nik, version, whatsapp_consent: consent, address } = input as Record<string, unknown>;
	// Name and phone are mandatory (Safar decision); the phone must be a plausible number once normalised.
	if (typeof name !== 'string' || !name.trim() || name.length > 200 || typeof phone !== 'string' || phone.length > 32 || !/^\d{9,15}$/.test(phoneKey(phone) ?? '') || (consent !== undefined && consent !== null && typeof consent !== 'boolean') || typeof nik !== 'string' || nikProblem(nik) !== null || !Number.isInteger(version) || (version as number) < 0 || (version as number) >= 2147483647) error(400, 'Nama dan nomor HP wajib diisi. Periksa nomor HP dan NIK 16 digit yang tidak diawali 0.');
	// The address is optional (for the invoice); omitted means unchanged, empty clears it.
	if (address !== undefined && address !== null && (typeof address !== 'string' || address.trim().length > 300)) error(400, 'Alamat paling banyak 300 karakter.');
	const addressValue = typeof address === 'string' ? address.trim() || null : null;
	// WhatsApp consent: keep its timestamp and recorder while the answer is unchanged; omitted means unchanged.
	// Every changed answer is also appended to whatsapp_consent_events in the same statement.
	const result = await authPool.query(`WITH previous AS (
			SELECT whatsapp_consent FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND identity_version = $6
		), updated AS (
			UPDATE service_sessions SET customer_name = $3, customer_phone = $4, customer_nik = $5,
			customer_address = CASE WHEN $10 THEN $11 ELSE customer_address END,
			-- The address is not part of what the customer confirms on the tablet, so a save that changes only the address
			-- keeps the identity version (and with it a confirmation already given).
			identity_version = identity_version + CASE WHEN $10 AND customer_address IS DISTINCT FROM $11 AND customer_name = $3 AND customer_phone = $4
				AND customer_nik IS NOT DISTINCT FROM $5 AND (NOT $7 OR whatsapp_consent IS NOT DISTINCT FROM $8::boolean) THEN 0 ELSE 1 END,
			whatsapp_consent = CASE WHEN $7 THEN $8::boolean ELSE whatsapp_consent END,
			whatsapp_consent_at = CASE WHEN NOT $7 THEN whatsapp_consent_at WHEN $8::boolean IS NULL THEN NULL WHEN whatsapp_consent IS NOT DISTINCT FROM $8::boolean THEN whatsapp_consent_at ELSE now() END,
			whatsapp_consent_by = CASE WHEN NOT $7 THEN whatsapp_consent_by WHEN $8::boolean IS NULL THEN NULL WHEN whatsapp_consent IS NOT DISTINCT FROM $8::boolean THEN whatsapp_consent_by ELSE $2 END
			WHERE ticket_id = $1 AND owner_id = $2 AND identity_version = $6 AND cancelled_at IS NULL AND completed_at IS NULL RETURNING ticket_id, identity_version
		), recorded AS (
			INSERT INTO whatsapp_consent_events (ticket_id, consent, recorded_by, wording_version)
			SELECT updated.ticket_id, $8::boolean, $2, CASE WHEN $8::boolean IS NULL THEN NULL ELSE $9 END FROM updated, previous WHERE $7 AND previous.whatsapp_consent IS DISTINCT FROM $8::boolean
		)
		SELECT identity_version AS version FROM updated`, [ticket, owner, name.trim(), phone.trim(), nik || null, version, consent !== undefined, consent ?? null, whatsappConsentWording.version, address !== undefined, addressValue]);
	if (!result.rowCount) error(409, 'Sesi tidak tersedia, sudah dibatalkan, atau data telah berubah. Muat ulang dan periksa kembali.');
	return json(result.rows[0], { headers });
};
