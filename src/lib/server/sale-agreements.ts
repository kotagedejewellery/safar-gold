import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { placedToday } from './desk-day';
import { isSessionPaid } from './payment-lock';
import { lockPublications } from './inspection-consent-drafts';
import { versionCurrentSql } from './transaction-versions';
import { parseSignature } from '../signature';
import { identityConfirmedSql } from './customer-confirmations';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const latestText = (kind: 'akad' | 'declaration') => `(SELECT jsonb_build_object('id', p.id, 'body', p.body) FROM inspection_consent_publications p WHERE p.kind = '${kind}' ORDER BY p.sequence DESC LIMIT 1)`;

// A request to sell by transfer carries the payout account the customer saw; it counts only while the session's account is
// still that one (a changed account must be sent and signed again). Buying and cash payouts have no account.
export const payoutMatchSql = (r: string, s: string, v: string) => `(${v}.intent <> 'customer_sells' OR ${r}.payment_method = 'cash' OR (${r}.payout_bank IS NOT DISTINCT FROM ${s}.payout_bank
	AND ${r}.payout_account_number IS NOT DISTINCT FROM ${s}.payout_account_number AND ${r}.payout_account_name IS NOT DISTINCT FROM ${s}.payout_account_name))`;

// The customer's agreement for the session's CS: the texts in force now and the newest request with its answer.
export async function saleAgreementState(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT ${latestText('akad')} AS akad, ${latestText('declaration')} AS declaration,
		${identityConfirmedSql('s')} AS identity_confirmed, s.payout_account_number IS NOT NULL AS has_payout_account,
		(SELECT jsonb_build_object('id', r.id, 'version_id', r.version_id, 'version', v.version, 'created_at', r.created_at, 'with_declaration', r.declaration_publication_id IS NOT NULL, 'payment_method', r.payment_method,
		  'decision', dec.decision, 'declared', dec.declared, 'decided_at', dec.created_at, 'signature', dec.signature,
		  'payout_bank', r.payout_bank, 'payout_account_number', r.payout_account_number, 'payout_account_name', r.payout_account_name, 'payout_current', ${payoutMatchSql('r', 's', 'v')},
		  'connected', (${placedToday('d')} AND cp.device_hash = r.device_hash AND cp.device_expires_at > now() AND s.owner_id = r.created_by))
		 FROM sale_agreement_requests r JOIN transaction_versions v ON v.id = r.version_id JOIN service_desk_assignments d ON d.id = r.assignment_id
		 LEFT JOIN sale_agreement_decisions dec ON dec.request_id = r.id LEFT JOIN customer_pairings cp ON cp.desk_assignment_id = d.id
		 WHERE r.ticket_id = s.ticket_id ORDER BY r.sequence DESC LIMIT 1) AS request
		FROM service_sessions s WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, ownerId]);
	const row = result.rows[0];
	if (!row) return null;
	return { akad: row.akad, declaration: row.declaration, identity_confirmed: row.identity_confirmed, has_payout_account: row.has_payout_account, request: row.request && { ...row.request, signature: row.request.signature ? JSON.stringify(row.request.signature) : null } };
}

export type SaleAgreementInput = { id: string; ticketId: string; versionId: string; akadPublicationId: string; declarationPublicationId?: string | null; paymentMethod: string };

// The session's CS sends the current transaction version to the desk tablet with the akad they read aloud and, when
// the customer sells, the declaration. The texts must still be the ones in force, so the customer signs what the CS read.
// It also names how the money moves (cash or transfer); a payout by transfer needs the customer's account. The customer
// must have confirmed the identity saved now on the tablet first, because the signed agreement carries that identity.
export async function createSaleAgreementRequest(pool: Pool, actor: string, input: SaleAgreementInput) {
	const declarationInput = input.declarationPublicationId ?? null;
	if (![input.id, input.ticketId, input.versionId, input.akadPublicationId].every((v) => typeof v === 'string' && uuid.test(v)) || (declarationInput !== null && !uuid.test(declarationInput))
		|| !['cash', 'transfer'].includes(input.paymentMethod)) throw new Error('Invalid request');
	const method = input.paymentMethod;
	const id = input.id.toLowerCase(), ticketId = input.ticketId.toLowerCase(), versionId = input.versionId.toLowerCase(), akadId = input.akadPublicationId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`sale-agreement-request:${id}`]);
		const session = await client.query(`SELECT owner_id, payout_account_number IS NOT NULL AS has_account, ${identityConfirmedSql('s')} AS identity_confirmed
			FROM service_sessions s WHERE ticket_id = $1 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE`, [ticketId]);
		if (!session.rowCount || session.rows[0].owner_id !== actor) throw new Error('Session unavailable');
		const version = await client.query(`SELECT v.intent, ${versionCurrentSql('v', 's')} AS current FROM transaction_versions v JOIN service_sessions s ON s.ticket_id = v.ticket_id
			WHERE v.id = $1 AND v.ticket_id = $2`, [versionId, ticketId]);
		const sells = version.rows[0]?.intent === 'customer_sells';
		const declarationId = sells ? declarationInput?.toLowerCase() ?? null : null;
		const saved = await client.query('SELECT ticket_id, version_id, akad_publication_id, declaration_publication_id, created_by, payment_method FROM sale_agreement_requests WHERE id = $1', [id]);
		if (saved.rowCount) {
			const row = saved.rows[0];
			if (row.ticket_id !== ticketId || row.version_id !== versionId || row.akad_publication_id !== akadId || row.declaration_publication_id !== declarationId || row.created_by !== actor || row.payment_method !== method) throw new Error('Request unavailable');
			await client.query('COMMIT'); return { status: 'sent' };
		}
		const done = async (status: string) => { await client.query('COMMIT'); return { status }; };
		if (await isSessionPaid(client, ticketId)) return done('paid');
		if (!version.rows[0]?.current) return done('outdated');
		await lockPublications(client, 'akad');
		if (sells) await lockPublications(client, 'declaration');
		const texts = await client.query(`SELECT (SELECT id FROM inspection_consent_publications WHERE kind = 'akad' ORDER BY sequence DESC LIMIT 1) AS akad,
			(SELECT id FROM inspection_consent_publications WHERE kind = 'declaration' ORDER BY sequence DESC LIMIT 1) AS declaration`);
		const { akad, declaration } = texts.rows[0];
		if (!akad || (sells && !declaration)) return done('no_text');
		if (akad !== akadId || (sells && declaration !== declarationId)) return done('text_changed');
		const device = await client.query(`SELECT d.id, p.device_hash FROM service_desk_assignments d JOIN customer_pairings p ON p.desk_assignment_id = d.id
			WHERE d.ticket_id = $1 AND ${placedToday('d')} AND p.device_hash IS NOT NULL AND p.device_expires_at > now() FOR SHARE OF d, p`, [ticketId]);
		if (!device.rowCount) return done('no_device');
		if (!session.rows[0].identity_confirmed) return done('identity_unconfirmed');
		if (sells && method === 'transfer' && !session.rows[0].has_account) return done('account_missing');
		await client.query(`INSERT INTO sale_agreement_requests (id, ticket_id, version_id, akad_publication_id, declaration_publication_id, assignment_id, device_hash, created_by,
			payout_bank, payout_account_number, payout_account_name, payment_method)
			SELECT $1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $9 THEN payout_bank END, CASE WHEN $9 THEN payout_account_number END, CASE WHEN $9 THEN payout_account_name END, $10
			FROM service_sessions WHERE ticket_id = $2`, [id, ticketId, versionId, akadId, declarationId, device.rows[0].id, device.rows[0].device_hash, actor, sells && method === 'transfer', method]);
		return done('sent');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// What the desk tablet shows: the newest request from the session's CS to this tablet, while its version is still
// current or once it has been answered.
export const saleAgreementViewSql = (d: string, p: string, s: string) => `(SELECT jsonb_build_object('id', r.id, 'intent', v.intent, 'version', v.version, 'total_rupiah', v.total_rupiah::text, 'payment_method', r.payment_method,
	'items', (SELECT jsonb_agg(jsonb_build_object('description', t.description, 'amount_rupiah', t.amount_rupiah::text, 'inspections', t.inspections) ORDER BY t.position) FROM transaction_version_items t WHERE t.version_id = v.id),
	'akad', akad.body, 'declaration', decl.body, 'decision', dec.decision,
	'payout', CASE WHEN r.payout_account_number IS NOT NULL THEN jsonb_build_object('bank', r.payout_bank, 'account', '•••• ' || right(r.payout_account_number, 4), 'name', r.payout_account_name) END)
	FROM (SELECT * FROM sale_agreement_requests WHERE ticket_id = ${d}.ticket_id ORDER BY sequence DESC LIMIT 1) r
	JOIN transaction_versions v ON v.id = r.version_id
	JOIN inspection_consent_publications akad ON akad.id = r.akad_publication_id
	LEFT JOIN inspection_consent_publications decl ON decl.id = r.declaration_publication_id
	LEFT JOIN sale_agreement_decisions dec ON dec.request_id = r.id
	WHERE r.assignment_id = ${d}.id AND r.device_hash = ${p}.device_hash AND r.created_by = ${s}.owner_id
	AND (dec.decision IS NOT NULL OR (${versionCurrentSql('v', s)} AND ${payoutMatchSql('r', s, 'v')})))`;

// The customer answers on the desk tablet. Agreeing needs a drawn signature and, for a sale to Safar, the
// declaration ticked. Only the session's newest request, sent to this tablet, for a version still current.
export async function decideSaleAgreement(pool: Pool, token: string, requestId: string, decision: string, declared: boolean, signatureInput: unknown) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(requestId) || !['agree', 'decline'].includes(decision)) throw new Error('Request unavailable');
	const signature = decision === 'agree' ? parseSignature(signatureInput) : null;
	if (decision === 'agree' && !signature) throw new Error('Signature required');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query('SELECT s.ticket_id FROM service_sessions s JOIN sale_agreement_requests r ON r.ticket_id = s.ticket_id WHERE r.id = $1 FOR NO KEY UPDATE OF s', [requestId]);
		if (!session.rowCount) throw new Error('Request unavailable');
		const current = await client.query(`SELECT r.declaration_publication_id IS NOT NULL AS with_declaration, ${versionCurrentSql('v', 's')} AND ${payoutMatchSql('r', 's', 'v')} AS current,
			${identityConfirmedSql('s')} AS identity_confirmed, r.payment_method
			FROM sale_agreement_requests r JOIN service_sessions s ON s.ticket_id = r.ticket_id JOIN transaction_versions v ON v.id = r.version_id
			JOIN service_desk_assignments d ON d.id = r.assignment_id JOIN customer_pairings p ON p.desk_assignment_id = d.id
			WHERE r.id = $1 AND r.ticket_id = $2 AND r.created_by = s.owner_id AND s.cancelled_at IS NULL AND s.completed_at IS NULL
			AND ${placedToday('d')} AND p.device_hash = $3 AND r.device_hash = $3 AND p.device_expires_at > now()
			AND r.id = (SELECT latest.id FROM sale_agreement_requests latest WHERE latest.ticket_id = r.ticket_id ORDER BY latest.sequence DESC LIMIT 1)
			FOR SHARE OF d, p`, [requestId, session.rows[0].ticket_id, digest(token)]);
		if (!current.rowCount) throw new Error('Request unavailable');
		const answered = await client.query('SELECT decision FROM sale_agreement_decisions WHERE request_id = $1', [requestId]);
		if (answered.rowCount) {
			if (answered.rows[0].decision !== decision) throw new Error('Already decided');
			await client.query('COMMIT'); return;
		}
		if (!current.rows[0].current) throw new Error('Version changed');
		if (decision === 'agree' && current.rows[0].with_declaration && declared !== true) throw new Error('Declaration required');
		// The identity changed after the request was sent (requests from before this rule have no method and are spared).
		if (decision === 'agree' && !current.rows[0].identity_confirmed && current.rows[0].payment_method) throw new Error('Identity changed');
		await client.query('INSERT INTO sale_agreement_decisions (request_id, decision, declared, signature) VALUES ($1, $2, $3, $4)',
			[requestId, decision, decision === 'agree' && current.rows[0].with_declaration, signature && JSON.stringify(signature)]);
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Persetujuan in the stepper: the session's newest request was agreed and signed, and its version and payout account
// are still current.
export const agreedSql = (s: string) => `COALESCE((SELECT dec.decision = 'agree' AND ${versionCurrentSql('v', s)} AND ${payoutMatchSql('r', s, 'v')}
	FROM sale_agreement_requests r JOIN transaction_versions v ON v.id = r.version_id LEFT JOIN sale_agreement_decisions dec ON dec.request_id = r.id
	WHERE r.ticket_id = ${s}.ticket_id ORDER BY r.sequence DESC LIMIT 1), false)`;

// Finance receives only a version the customer agreed to and signed on the tablet (the session's newest request),
// with the payout account they saw.
export async function versionAgreed(client: Pool | PoolClient, ticketId: string, versionId: string) {
	const result = await client.query(`SELECT 1 FROM (SELECT * FROM sale_agreement_requests WHERE ticket_id = $1 ORDER BY sequence DESC LIMIT 1) r
		JOIN sale_agreement_decisions d ON d.request_id = r.id JOIN transaction_versions v ON v.id = r.version_id JOIN service_sessions s ON s.ticket_id = r.ticket_id
		WHERE r.version_id = $2 AND d.decision = 'agree' AND ${payoutMatchSql('r', 's', 'v')}`, [ticketId, versionId]);
	return Boolean(result.rowCount);
}
