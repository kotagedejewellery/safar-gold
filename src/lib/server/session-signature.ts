import type { PoolClient } from 'pg';

// One signature per session (owner, 2026-12-24): the customer signs on the desk tablet at the first document that
// needs it (usually the cut consent, otherwise the agreement); a later document may be agreed with that signature.
// The signature reused is the newest one the customer drew in this session on this same tablet, never one from another
// session or device. Each decision still keeps its own copy, so every document stands on its own.

/** The session's newest drawn signature from this tablet (strokes as text), or null. */
export const sessionSignatureSql = (ticket: string, device: string) => `(SELECT x.signature::text FROM (
	SELECT dec.signature, dec.created_at FROM inspection_consent_decisions dec JOIN inspection_consent_requests r ON r.id = dec.request_id
	WHERE r.ticket_id = ${ticket} AND r.device_hash = ${device} AND dec.decision = 'agree' AND dec.signature IS NOT NULL
	UNION ALL
	SELECT dec.signature, dec.created_at FROM sale_agreement_decisions dec JOIN sale_agreement_requests r ON r.id = dec.request_id
	WHERE r.ticket_id = ${ticket} AND r.device_hash = ${device} AND dec.decision = 'agree' AND dec.signature IS NOT NULL
) x ORDER BY x.created_at DESC LIMIT 1)`;

/** What the tablet sends to agree with the session's signature instead of drawing again. */
export const reuseSignature = 'session';

/** The session's signature from this tablet, inside the caller's transaction; the decision refuses without one. */
export async function sessionSignature(client: PoolClient, ticketId: string, deviceHash: string) {
	const value = (await client.query(`SELECT ${sessionSignatureSql('$1::uuid', '$2')} AS signature`, [ticketId, deviceHash])).rows[0].signature as string | null;
	if (!value) throw new Error('Signature required');
	return value;
}
