import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { agreementPdf, invoicePdf, reportPdf } from './documents';
import { phoneKey } from './customer-profile';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export const shareLinkHours = 24;
type Kind = 'agreement' | 'invoice' | 'report';
const pdf: Record<Kind, typeof agreementPdf> = { agreement: agreementPdf, invoice: invoicePdf, report: reportPdf };
const names: Record<Kind, string> = { agreement: 'persetujuan transaksi', invoice: 'invoice', report: 'laporan hasil uji' };
const wib = (value: Date | string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' })} WIB`;

// Whether the session's customer agreed to be contacted on WhatsApp and has a usable number.
async function whatsappTarget(pool: Pool, ticketId: string, ownerId: string) {
	const result = await pool.query(`SELECT s.customer_name, s.customer_phone, s.whatsapp_consent, s.cancelled_at IS NOT NULL AS cancelled, t.lane, t.number
		FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, ownerId]);
	const row = result.rows[0];
	if (!row) return null;
	const phone = phoneKey(row.customer_phone);
	return { ...row, phone: row.whatsapp_consent === true && phone && phone.length >= 9 ? phone : null };
}

// The session's links for the CS, newest first, and whether a new one may be sent on WhatsApp.
export async function documentSharing(pool: Pool, ticketId: string, ownerId: string) {
	const target = await whatsappTarget(pool, ticketId, ownerId);
	if (!target) return null;
	const links = await pool.query(`SELECT l.id, l.kind, l.document_id, l.created_at::text AS created_at, l.expires_at::text AS expires_at, l.expires_at <= now() AS expired,
		l.access_count, l.last_accessed_at::text AS last_accessed_at, u.name AS created_by_name
		FROM document_share_links l JOIN "user" u ON u.id = l.created_by WHERE l.ticket_id = $1 ORDER BY l.created_at DESC LIMIT 10`, [ticketId]);
	return { whatsapp_ready: Boolean(target.phone) && !target.cancelled, links: links.rows };
}

// The session's CS makes a private link to one of the session's PDFs and gets the wa.me address with the message.
// The token is returned only here; the database keeps its hash.
export async function createDocumentLink(pool: Pool, ownerId: string, ticketId: string, kind: string, documentId: string, origin: string) {
	if (!uuid.test(ticketId) || !uuid.test(documentId) || !Object.hasOwn(pdf, kind)) throw new Error('Invalid document');
	const target = await whatsappTarget(pool, ticketId, ownerId);
	if (!target || target.cancelled) throw new Error('Session unavailable');
	if (!target.phone) return { status: 'no_consent', whatsapp_url: null, expires_at: null };
	// The report belongs to the session itself (its document is the ticket); the others to a row of the session.
	const belongs = kind === 'report' ? documentId.toLowerCase() === ticketId.toLowerCase() : Boolean((await pool.query(kind === 'agreement' ? 'SELECT 1 FROM sale_agreement_requests WHERE id = $1 AND ticket_id = $2' : 'SELECT 1 FROM payment_requests WHERE id = $1 AND ticket_id = $2', [documentId, ticketId])).rowCount);
	const document = belongs ? await pdf[kind as Kind](pool, documentId, ownerId) : null;
	if (!document) return { status: 'unavailable', whatsapp_url: null, expires_at: null };
	const token = randomBytes(32).toString('base64url');
	const saved = await pool.query(`INSERT INTO document_share_links (id, token_hash, kind, document_id, ticket_id, created_by, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(hours => $7)) RETURNING expires_at`, [randomUUID(), digest(token), kind, documentId, ticketId, ownerId, shareLinkHours]);
	const ticket = `${target.lane === 'lm' ? 'LM' : 'P'}-${String(target.number).padStart(3, '0')}`;
	const message = `Halo ${target.customer_name || 'Bapak/Ibu'}, berikut ${names[kind as Kind]} Safar Gold untuk nomor antrean ${ticket}: ${new URL(`/dokumen/${token}`, origin).href}\nTautan berlaku sampai ${wib(saved.rows[0].expires_at)}.`;
	return { status: 'created', whatsapp_url: `https://wa.me/${target.phone}?text=${encodeURIComponent(message)}`, expires_at: saved.rows[0].expires_at.toISOString() };
}

// The customer opens the link: the PDF while the link is valid and the document still exists (an invoice whose
// confirmation Finance cancelled is no longer served). Each successful opening is counted.
export async function openSharedDocument(pool: Pool, token: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const link = await pool.query('SELECT id, kind, document_id FROM document_share_links WHERE token_hash = $1 AND expires_at > now()', [digest(token)]);
	const row = link.rows[0];
	if (!row) return null;
	const document = await pdf[row.kind as Kind](pool, row.document_id, null);
	if (!document) return null;
	await pool.query('UPDATE document_share_links SET access_count = access_count + 1, last_accessed_at = now() WHERE id = $1', [row.id]);
	return document;
}
