import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { placedToday } from './desk-day';
import { maskNik } from '../customer-format';
import { whatsappConsentWording } from '../whatsapp-consent';
import { advanceStage } from './service-stage';

// The CS asks the customer, on the desk tablet showing the session, to check the identity recorded for
// this visit and to answer the WhatsApp question themselves. A request is tied to the identity version
// it shows: any later change to the identity, a transfer, or the tablet leaving the desk makes it stale.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export type ConfirmationState = 'pending' | 'confirmed' | 'needs_fix' | 'stale' | 'changed';
export type ConfirmationStatus = { state: ConfirmationState; whatsapp_consent: boolean | null; answered_at: string | null; requested_at: string; fix_fields: string[] | null } | null;
export const fixFields = ['name', 'phone', 'nik', 'account'] as const;

// True while the customer has confirmed, on the tablet, the identity saved now (the 'confirmed' state below): the CS
// owner's newest request was answered "correct" and the identity has not changed since. A signed agreement needs it.
export const identityConfirmedSql = (s: string) => `EXISTS (SELECT 1 FROM (SELECT q.id FROM customer_confirmation_requests q WHERE q.ticket_id = ${s}.ticket_id AND q.created_by = ${s}.owner_id ORDER BY q.sequence DESC LIMIT 1) cr
	JOIN customer_confirmation_answers ca ON ca.request_id = cr.id WHERE ca.identity_correct AND ca.confirmed_identity_version = ${s}.identity_version)`;

export async function requestCustomerConfirmation(pool: Pool, actor: string, input: { id: string; ticketId: string; version: number }) {
	const { id, ticketId, version } = input;
	if (!uuid.test(id) || !uuid.test(ticketId) || !Number.isInteger(version) || version < 0) throw new Error('Invalid request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT owner_id, identity_version, customer_name, customer_phone FROM service_sessions
			WHERE ticket_id = $1 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE`, [ticketId]);
		if (!session.rowCount || session.rows[0].owner_id !== actor) throw new Error('Session unavailable');
		const saved = await client.query('SELECT ticket_id, identity_version, created_by FROM customer_confirmation_requests WHERE id = $1', [id]);
		if (saved.rowCount) {
			const row = saved.rows[0];
			if (row.ticket_id !== ticketId || row.identity_version !== version || row.created_by !== actor) throw new Error('Request unavailable');
			await client.query('COMMIT'); return { id };
		}
		if (session.rows[0].identity_version !== version) throw new Error('Identity changed');
		if (!session.rows[0].customer_name || !session.rows[0].customer_phone) throw new Error('Identity incomplete');
		const device = await client.query(`SELECT d.id, p.device_hash FROM service_desk_assignments d JOIN customer_pairings p ON p.desk_assignment_id = d.id
			WHERE d.ticket_id = $1 AND ${placedToday('d')} AND p.device_hash IS NOT NULL AND p.device_expires_at > now() FOR SHARE OF d, p`, [ticketId]);
		if (!device.rowCount) throw new Error('Device unavailable');
		await client.query(`INSERT INTO customer_confirmation_requests (id, ticket_id, identity_version, wording_version, assignment_id, device_hash, created_by)
			VALUES ($1, $2, $3, $4, $5, $6, $7)`, [id, ticketId, version, whatsappConsentWording.version, device.rows[0].id, device.rows[0].device_hash, actor]);
		await advanceStage(client, ticketId, actor, 'welcome');
		await client.query('COMMIT'); return { id };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// The latest request of the current owner and how it stands against the identity saved now.
export async function customerConfirmationStatus(pool: Pool, actor: string, ticketId: string): Promise<{ version: number; confirmation: ConfirmationStatus } | null> {
	if (!uuid.test(ticketId)) return null;
	const result = await pool.query(`SELECT s.identity_version AS version, r.identity_version AS requested_version, r.wording_version,
		to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS requested_at,
		a.identity_correct, a.whatsapp_consent, a.confirmed_identity_version, a.fix_fields,
		to_char(a.answered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS answered_at,
		EXISTS (SELECT 1 FROM service_desk_assignments d JOIN customer_pairings p ON p.desk_assignment_id = d.id
		  WHERE d.id = r.assignment_id AND ${placedToday('d')} AND p.device_hash = r.device_hash AND p.device_expires_at > now()) AS shown
		FROM service_sessions s
		LEFT JOIN LATERAL (SELECT * FROM customer_confirmation_requests q WHERE q.ticket_id = s.ticket_id AND q.created_by = s.owner_id ORDER BY q.sequence DESC LIMIT 1) r ON true
		LEFT JOIN customer_confirmation_answers a ON a.request_id = r.id
		WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, actor]);
	if (!result.rowCount) return null;
	const row = result.rows[0];
	if (!row.requested_at) return { version: row.version, confirmation: null };
	const state: ConfirmationState = row.identity_correct === true ? (row.confirmed_identity_version === row.version ? 'confirmed' : 'changed')
		: row.identity_correct === false ? 'needs_fix'
		: row.requested_version === row.version && row.wording_version === whatsappConsentWording.version && row.shown ? 'pending' : 'stale';
	return { version: row.version, confirmation: { state, whatsapp_consent: row.whatsapp_consent ?? null, answered_at: row.answered_at ?? null, requested_at: row.requested_at, fix_fields: row.fix_fields ?? null } };
}

// SQL for the tablet view: the latest request at this desk and tablet, with the identity to check while
// it is open and current. Only the CS owner's own requests count.
export const confirmationViewSql = (deskAlias: string, pairingAlias: string, sessionAlias: string) => `(SELECT jsonb_build_object('id', r.id,
	'answered', a.request_id IS NOT NULL, 'identity_correct', a.identity_correct, 'whatsapp_consent', a.whatsapp_consent, 'fix_fields', a.fix_fields, 'wording_version', r.wording_version,
	'current', r.identity_version = ${sessionAlias}.identity_version,
	'answer_current', COALESCE(a.confirmed_identity_version, r.identity_version) = ${sessionAlias}.identity_version,
	'name', ${sessionAlias}.customer_name, 'phone', ${sessionAlias}.customer_phone, 'nik', ${sessionAlias}.customer_nik,
	-- The account Safar pays a selling customer to (owner, 2026-12-25), checked by the customer with the identity.
	'payout', CASE WHEN ${sessionAlias}.transaction_intent = 'customer_sells' AND ${sessionAlias}.payout_account_number IS NOT NULL THEN jsonb_build_object('bank', ${sessionAlias}.payout_bank, 'account', ${sessionAlias}.payout_account_number, 'name', ${sessionAlias}.payout_account_name) END)
	FROM (SELECT * FROM customer_confirmation_requests WHERE ticket_id = ${deskAlias}.ticket_id ORDER BY sequence DESC LIMIT 1) r
	LEFT JOIN customer_confirmation_answers a ON a.request_id = r.id
	WHERE r.assignment_id = ${deskAlias}.id AND r.device_hash = ${pairingAlias}.device_hash AND r.created_by = ${sessionAlias}.owner_id)`;

type Payout = { bank: string; account: string; name: string } | null;
type RawConfirmation = { id: string; answered: boolean; identity_correct: boolean | null; whatsapp_consent: boolean | null; fix_fields?: string[] | null; wording_version: string; current: boolean; answer_current: boolean; name: string | null; phone: string | null; nik: string | null; payout?: Payout } | null;
export type TabletConfirmation = { id: string; status: 'open'; name: string; phone: string; nik_masked: string | null; payout: Payout; wording: string }
	| { id: string; status: 'answered'; identity_correct: boolean; whatsapp_consent: boolean | null; fix_fields: string[] | null } | null;

// What the tablet may show: identity only while the request is open and current (NIK masked, the
// account in full because the customer must be able to check it), and
// afterwards just the answer, so personal data does not stay on the desk screen. The answer goes as soon as the CS
// saves a different identity or WhatsApp answer, so the tablet never claims a confirmation the data no longer has.
export function tabletConfirmation(raw: RawConfirmation): TabletConfirmation {
	if (!raw) return null;
	if (raw.answered) return !raw.answer_current ? null : { id: raw.id, status: 'answered', identity_correct: raw.identity_correct === true, whatsapp_consent: raw.whatsapp_consent, fix_fields: raw.fix_fields ?? null };
	if (!raw.current || raw.wording_version !== whatsappConsentWording.version || !raw.name || !raw.phone) return null;
	return { id: raw.id, status: 'open', name: raw.name, phone: raw.phone, nik_masked: raw.nik ? maskNik(raw.nik) : null, payout: raw.payout ?? null, wording: whatsappConsentWording.text };
}

// "Perlu diperbaiki" names at least one wrong field (name, phone, NIK, account), so the CS knows what to correct.
export async function answerCustomerConfirmation(pool: Pool, token: string, tabletUserId: string, requestId: string, identity: string, whatsapp: string, fieldsInput: string[] = []) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(requestId) || !['correct', 'fix'].includes(identity) || (identity === 'correct' ? !['yes', 'no'].includes(whatsapp) : whatsapp !== '')) throw new Error('Request unavailable');
	const correct = identity === 'correct', consent = correct ? whatsapp === 'yes' : null;
	const fields = fixFields.filter((field) => fieldsInput.includes(field));
	if (correct ? fieldsInput.length > 0 : fields.length === 0 || fields.length !== fieldsInput.length) throw new Error('Fields required');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT s.ticket_id, s.identity_version FROM service_sessions s JOIN customer_confirmation_requests r ON r.ticket_id = s.ticket_id
			WHERE r.id = $1 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR UPDATE OF s`, [requestId]);
		if (!session.rowCount) throw new Error('Request unavailable');
		const { ticket_id: ticketId, identity_version: version } = session.rows[0];
		const answered = await client.query('SELECT identity_correct, whatsapp_consent, fix_fields FROM customer_confirmation_answers WHERE request_id = $1', [requestId]);
		if (answered.rowCount) {
			// A repeated submission of the same answer is accepted once more; a different one is refused.
			if (answered.rows[0].identity_correct !== correct || answered.rows[0].whatsapp_consent !== consent || (answered.rows[0].fix_fields ?? []).join() !== fields.join()) throw new Error('Already answered');
			await client.query('COMMIT'); return;
		}
		const current = await client.query(`SELECT r.id FROM customer_confirmation_requests r
			JOIN service_sessions s ON s.ticket_id = r.ticket_id
			JOIN service_desk_assignments d ON d.id = r.assignment_id
			JOIN customer_pairings p ON p.desk_assignment_id = d.id
			WHERE r.id = $1 AND r.ticket_id = $2 AND r.created_by = s.owner_id AND r.identity_version = $3 AND r.wording_version = $5
			AND ${placedToday('d')} AND p.device_hash = $4 AND r.device_hash = $4 AND p.device_expires_at > now()
			AND r.id = (SELECT latest.id FROM customer_confirmation_requests latest WHERE latest.ticket_id = r.ticket_id ORDER BY latest.sequence DESC LIMIT 1)
			FOR SHARE OF d, p`, [requestId, ticketId, version, digest(token), whatsappConsentWording.version]);
		if (!current.rowCount) throw new Error('Request unavailable');
		let confirmedVersion: number | null = null;
		if (correct) {
			// The tablet answer is fresh evidence: it becomes the session's answer and is appended to the history,
			// and the identity version moves on so an open CS form reloads before saving over it.
			const updated = await client.query(`UPDATE service_sessions SET whatsapp_consent = $2, whatsapp_consent_at = now(), whatsapp_consent_by = $3,
				identity_version = identity_version + 1 WHERE ticket_id = $1 RETURNING identity_version`, [ticketId, consent, tabletUserId]);
			confirmedVersion = updated.rows[0].identity_version;
			await client.query(`INSERT INTO whatsapp_consent_events (ticket_id, consent, recorded_by, wording_version, request_id) VALUES ($1, $2, $3, $4, $5)`,
				[ticketId, consent, tabletUserId, whatsappConsentWording.version, requestId]);
		}
		await client.query(`INSERT INTO customer_confirmation_answers (request_id, identity_correct, whatsapp_consent, confirmed_identity_version, answered_by, fix_fields)
			VALUES ($1, $2, $3, $4, $5, $6)`, [requestId, correct, consent, confirmedVersion, tabletUserId, correct ? null : fields]);
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
