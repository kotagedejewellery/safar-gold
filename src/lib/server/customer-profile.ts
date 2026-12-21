import type { Pool } from 'pg';
import { maskNik } from '../customer-format';

// Customer identity lives on each service session and is readable only by the owning CS.
// These helpers group an owner's sessions into customers without any shared customer table.

/** Canonical phone key: digits only, Indonesian local forms (08…, 8…, +62…) all become 62…. */
export function phoneKey(raw: string | null | undefined) {
	const digits = (raw ?? '').replace(/\D/g, '');
	if (!digits) return null;
	if (digits.startsWith('0')) return `62${digits.slice(1)}`;
	if (digits.startsWith('8')) return `62${digits}`;
	return digits;
}

// Same rule as phoneKey, in SQL, applied to a column or parameter.
export const sqlPhoneKey = (value: string) => `(CASE WHEN regexp_replace(${value}, '\\D', '', 'g') = '' THEN NULL
	WHEN regexp_replace(${value}, '\\D', '', 'g') LIKE '0%' THEN '62' || substr(regexp_replace(${value}, '\\D', '', 'g'), 2)
	WHEN regexp_replace(${value}, '\\D', '', 'g') LIKE '8%' THEN '62' || regexp_replace(${value}, '\\D', '', 'g')
	ELSE regexp_replace(${value}, '\\D', '', 'g') END)`;

export type CustomerSearch = { kind: 'name' | 'phone' | 'nik'; value: string } | null;
export type Visit = { ticket_id: string; lane: 'lm' | 'perhiasan'; number: number; service_date: string; name: string | null; phone: string | null; nik: string | null; transaction_intent: string | null; whatsapp_consent?: boolean | null; whatsapp_consent_at?: string | null; cancelled?: boolean };
export type Customer = { name: string | null; phone: string | null; nik: string | null; visits: Visit[] };

const sessionLimit = 200;

export function validSearch(input: unknown): CustomerSearch | undefined {
	if (input == null) return null;
	if (typeof input !== 'object') return undefined;
	const { kind, value } = input as Record<string, unknown>;
	if (kind == null && value == null) return null;
	if ((kind !== 'nik' && kind !== 'phone' && kind !== 'name') || typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	if (kind === 'name' && (trimmed.length < 3 || trimmed.length > 200)) return undefined;
	if (kind === 'nik' && !/^[0-9]{16}$/.test(trimmed)) return undefined;
	if (kind === 'phone' && (trimmed.length > 32 || (phoneKey(trimmed)?.length ?? 0) < 6)) return undefined;
	return { kind, value: trimmed };
}

/**
 * Groups visits into customers, newest first. A NIK identifies one person: visits with the same NIK
 * always join, and a shared phone only joins visits whose NIKs do not conflict (families often share
 * one number). A customer therefore never carries two different NIKs.
 */
export function groupVisits(visits: Visit[]): Customer[] {
	const parent = visits.map((_, index) => index);
	const nikOf = visits.map((visit) => visit.nik);
	const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index])));
	const union = (a: number, b: number) => {
		const ra = find(a), rb = find(b);
		if (ra === rb) return true;
		if (nikOf[ra] && nikOf[rb] && nikOf[ra] !== nikOf[rb]) return false;
		const [keep, drop] = ra < rb ? [ra, rb] : [rb, ra];
		parent[drop] = keep; nikOf[keep] = nikOf[keep] ?? nikOf[drop];
		return true;
	};
	const byNik = new Map<string, number>();
	visits.forEach((visit, index) => {
		if (!visit.nik) return;
		const other = byNik.get(visit.nik);
		if (other === undefined) byNik.set(visit.nik, index); else union(index, other);
	});
	const byPhone = new Map<string, number[]>();
	visits.forEach((visit, index) => {
		const key = phoneKey(visit.phone);
		if (!key) return;
		const earlier = byPhone.get(key) ?? [];
		// Join the newest earlier visit with this number whose NIK is compatible.
		earlier.some((other) => union(index, other));
		byPhone.set(key, [...earlier, index]);
	});
	const groups = new Map<number, Visit[]>();
	visits.forEach((visit, index) => {
		const root = find(index);
		groups.set(root, [...(groups.get(root) ?? []), visit]);
	});
	// visits arrive newest first, so the first non-empty value is the latest one recorded.
	return [...groups.values()].map((group) => ({
		name: group.find((visit) => visit.name)?.name ?? null,
		phone: group.find((visit) => visit.phone)?.phone ?? null,
		nik: group.find((visit) => visit.nik)?.nik ?? null,
		visits: group
	}));
}

// Response shape: the full NIK never leaves the server in lists. The CS can reveal it through
// the owner-only identity endpoint using nik_ticket_id.
export function publicCustomer(customer: Customer) {
	const withNik = customer.visits.find((visit) => visit.nik);
	return {
		name: customer.name, phone: customer.phone,
		nik_masked: customer.nik ? maskNik(customer.nik) : null, nik_ticket_id: withNik?.ticket_id ?? null,
		// Latest recorded WhatsApp answer across this customer's visits; null when never asked.
		whatsapp_consent: customer.visits.find((visit) => visit.whatsapp_consent != null)?.whatsapp_consent ?? null,
		visits: customer.visits.map(publicVisit)
	};
}
export const publicVisit = ({ ticket_id, lane, number, service_date, transaction_intent, cancelled }: Visit) => ({ ticket_id, lane, number, service_date, transaction_intent, cancelled: cancelled ?? false });

const visitColumns = `s.ticket_id, t.lane, t.number, t.service_date::text AS service_date, s.customer_name AS name,
	s.customer_phone AS phone, s.customer_nik AS nik, s.transaction_intent, s.whatsapp_consent, s.cancelled_at IS NOT NULL AS cancelled,
	to_char(s.whatsapp_consent_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS whatsapp_consent_at`;

/** The owner's sessions sharing a NIK or phone key with the seed visits (one hop), newest first. */
async function relatedVisits(pool: Pool, ownerId: string, seeds: Visit[]) {
	const niks = [...new Set(seeds.map((visit) => visit.nik).filter(Boolean))];
	const phones = [...new Set(seeds.map((visit) => phoneKey(visit.phone)).filter(Boolean))];
	if (!niks.length && !phones.length) return seeds;
	const related = await pool.query(
		`SELECT ${visitColumns} FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id
		 WHERE s.owner_id = $1 AND (s.customer_nik = ANY($2::text[]) OR ${sqlPhoneKey('s.customer_phone')} = ANY($3::text[]))
		 ORDER BY s.started_at DESC, s.ticket_id DESC LIMIT ${sessionLimit}`, [ownerId, niks, phones]
	);
	return related.rows as Visit[];
}

/** The owner's customers, optionally filtered; based on the newest matching sessions. */
export async function listCustomers(pool: Pool, ownerId: string, search: CustomerSearch) {
	const result = await pool.query(
		`SELECT ${visitColumns} FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id
		 WHERE s.owner_id = $1 AND (s.customer_name IS NOT NULL OR s.customer_phone IS NOT NULL OR s.customer_nik IS NOT NULL)
		 AND (CASE WHEN $2::text IS NULL THEN true
		   WHEN $2 = 'name' THEN position(lower($3) IN lower(s.customer_name)) > 0
		   WHEN $2 = 'nik' THEN s.customer_nik = $3
		   ELSE ${sqlPhoneKey('s.customer_phone')} = $4 END)
		 ORDER BY s.started_at DESC, s.ticket_id DESC LIMIT ${sessionLimit + 1}`,
		[ownerId, search?.kind ?? null, search?.value ?? null, search?.kind === 'phone' ? phoneKey(search.value) : null]
	);
	const matched = result.rows.slice(0, sessionLimit) as Visit[];
	let customers = groupVisits(matched);
	if (search) {
		// Bring in each matched customer's other visits, but only return customers that contain a match:
		// a shared phone must not pull another person into the results.
		const ids = new Set(matched.map((visit) => visit.ticket_id));
		customers = groupVisits(await relatedVisits(pool, ownerId, matched)).filter((customer) => customer.visits.some((visit) => ids.has(visit.ticket_id)));
	}
	return { customers: customers.map(publicCustomer), truncated: result.rows.length > sessionLimit };
}

/**
 * Other sessions of the same customer owned by the same CS, using the same grouping as the customer
 * list, plus the latest WhatsApp answer recorded in one of those visits.
 */
export async function previousVisits(pool: Pool, ownerId: string, ticketId: string) {
	const current = await pool.query(
		`SELECT ${visitColumns} FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id WHERE s.ticket_id = $2 AND s.owner_id = $1`, [ownerId, ticketId]
	);
	if (!current.rows.length) return { visits: [], more: false, previous_whatsapp: null };
	const group = groupVisits(await relatedVisits(pool, ownerId, current.rows as Visit[])).find((customer) => customer.visits.some((visit) => visit.ticket_id === ticketId));
	const others = (group?.visits ?? []).filter((visit) => visit.ticket_id !== ticketId);
	const answered = others.find((visit) => visit.whatsapp_consent != null);
	return {
		visits: others.slice(0, 20).map(publicVisit), more: others.length > 20,
		previous_whatsapp: answered ? { consent: answered.whatsapp_consent, recorded_at: answered.whatsapp_consent_at, service_date: answered.service_date } : null
	};
}

/** Bank account shown to the CS in the customer detail: only the last four digits. */
export const maskAccount = (number: string) => `•••• ${number.slice(-4)}`;

/**
 * Read-only detail of the customer a session belongs to, for its owner: identity (NIK masked), a summary, the latest
 * intake answers and payout account (number masked), the WhatsApp history across visits and every visit with its
 * outcome. Totals count only payments Finance confirmed. Null when the session is not the owner's.
 */
export async function customerDetail(pool: Pool, ownerId: string, ticketId: string) {
	const current = await pool.query(
		`SELECT ${visitColumns} FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id WHERE s.ticket_id = $2 AND s.owner_id = $1`, [ownerId, ticketId]
	);
	if (!current.rows.length) return null;
	const group = groupVisits(await relatedVisits(pool, ownerId, current.rows as Visit[])).find((customer) => customer.visits.some((visit) => visit.ticket_id === ticketId))
		?? groupVisits(current.rows as Visit[])[0];
	const ids = group.visits.map((visit) => visit.ticket_id);
	// Per visit: intake, payout, recorded items, the newest transaction version and the newest payment request with
	// whether its latest event is a confirmation (the same rule as isSessionPaid for that request).
	const extra = await pool.query(
		`SELECT s.ticket_id, s.discovery_source, s.gold_ownership, s.payout_bank, s.payout_account_number, s.payout_account_name,
			s.completed_at IS NOT NULL AS completed, (SELECT count(*)::int FROM service_items i WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL) AS item_count,
			to_char(s.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS completed_at, cu.name AS completed_by,
			to_char(s.cancelled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cancelled_at, s.cancel_reason,
			(SELECT coalesce(jsonb_agg(i.description ORDER BY i.created_at, i.id), '[]'::jsonb) FROM (SELECT i.description, i.created_at, i.id FROM service_items i WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL ORDER BY i.created_at, i.id LIMIT 50) i) AS items,
			(SELECT a.id FROM sale_agreement_requests a JOIN sale_agreement_decisions d ON d.request_id = a.id AND d.decision = 'agree' WHERE a.ticket_id = s.ticket_id ORDER BY a.sequence DESC LIMIT 1) AS agreement_id, r.id AS request_id,
			v.version, v.total_rupiah::text AS version_total, r.invoice_number, r.direction, r.total_rupiah::text AS request_total,
			(SELECT e.action FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) = 'confirmed' AS paid
		 FROM service_sessions s
		 LEFT JOIN LATERAL (SELECT x.version, x.total_rupiah FROM transaction_versions x WHERE x.ticket_id = s.ticket_id ORDER BY x.version DESC LIMIT 1) v ON true
		 LEFT JOIN "user" cu ON cu.id = s.completed_by
		 LEFT JOIN LATERAL (SELECT q.id, q.invoice_number, q.direction, q.total_rupiah FROM payment_requests q WHERE q.ticket_id = s.ticket_id ORDER BY q.submitted_at DESC, q.id DESC LIMIT 1) r ON true
		 WHERE s.owner_id = $1 AND s.ticket_id = ANY($2::uuid[])`, [ownerId, ids]
	);
	const byTicket = new Map(extra.rows.map((row) => [row.ticket_id as string, row]));
	const history = await pool.query(
		`SELECT e.ticket_id, e.consent, to_char(e.recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS recorded_at,
			u.name AS recorded_by, e.wording_version, e.request_id IS NOT NULL AS on_tablet
		 FROM whatsapp_consent_events e JOIN "user" u ON u.id = e.recorded_by
		 WHERE e.ticket_id = ANY($1::uuid[]) ORDER BY e.recorded_at DESC, e.id DESC LIMIT 20`, [ids]
	);
	const latest = (pick: (row: Record<string, unknown>) => unknown, from = ids) => {
		for (const id of from) { const value = pick(byTicket.get(id) ?? {}); if (value != null) return value; }
		return null;
	};
	const visits = group.visits.map((visit) => {
		const row = byTicket.get(visit.ticket_id) ?? {};
		return {
			...publicVisit(visit),
			status: visit.cancelled ? 'cancelled' : row.completed ? 'completed' : 'open',
			item_count: row.item_count ?? 0,
			total_rupiah: (row.request_total ?? row.version_total ?? null) as string | null,
			version: row.version ?? null,
			payment: row.invoice_number ? { invoice_number: row.invoice_number, direction: row.direction, paid: row.paid === true } : null,
			// Shown when the CS reads a finished visit: what was recorded, who completed it or why it stopped, and its documents.
			items: (row.items ?? []) as string[],
			completed_at: (row.completed_at ?? null) as string | null, completed_by: (row.completed_by ?? null) as string | null,
			cancelled_at: (row.cancelled_at ?? null) as string | null, cancel_reason: (row.cancel_reason ?? null) as string | null,
			documents: { payment_id: row.paid === true ? row.request_id as string : null, agreement_id: (row.agreement_id ?? null) as string | null }
		};
	});
	const paidTotal = (direction: 'receive' | 'pay') => visits.reduce((sum, visit) => visit.payment?.paid && visit.payment.direction === direction ? sum + BigInt(visit.total_rupiah ?? 0) : sum, 0n).toString();
	const payout = ids.map((id) => byTicket.get(id)).find((row) => row?.payout_account_number);
	const label = new Map(group.visits.map((visit) => [visit.ticket_id, { lane: visit.lane, number: visit.number }]));
	return {
		...publicCustomer(group),
		summary: {
			visits: visits.length, first_date: visits[visits.length - 1].service_date, last_date: visits[0].service_date,
			completed: visits.filter((visit) => visit.status === 'completed').length, cancelled: visits.filter((visit) => visit.status === 'cancelled').length,
			paid_buys_rupiah: paidTotal('receive'), paid_sells_rupiah: paidTotal('pay')
		},
		// Gold ownership is asked only when the customer is not buying, so a buying visit's leftover answer is ignored.
		intake: { discovery_source: latest((row) => row.discovery_source), gold_ownership: latest((row) => row.gold_ownership, group.visits.filter((visit) => visit.transaction_intent !== 'customer_buys').map((visit) => visit.ticket_id)) },
		payout: payout ? { bank: payout.payout_bank, account_name: payout.payout_account_name, account_masked: maskAccount(payout.payout_account_number) } : null,
		whatsapp_history: history.rows.map(({ ticket_id, ...entry }) => ({ ...entry, ticket: label.get(ticket_id) ?? null })),
		visits
	};
}

export class SessionRunningError extends Error { constructor() { super('Session running'); } }

/**
 * Customer-requested erasure: clears name, phone, NIK, WhatsApp consent, payout bank account and the kiosk call name on every session of that
 * customer owned by the same CS (same grouping as the customer list), records a consent withdrawal for
 * sessions that had an answer, and logs the request without any personal data. Item data, photos and
 * documents are not touched. Returns the number of sessions cleared (0 when the ticket is not the owner's).
 */
export async function eraseCustomerIdentity(pool: Pool, ownerId: string, ticketId: string, reason: string) {
	const current = await pool.query(
		`SELECT ${visitColumns} FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id WHERE s.ticket_id = $2 AND s.owner_id = $1`, [ownerId, ticketId]
	);
	if (!current.rows.length) return 0;
	const group = groupVisits(await relatedVisits(pool, ownerId, current.rows as Visit[])).find((customer) => customer.visits.some((visit) => visit.ticket_id === ticketId));
	const ids = (group?.visits ?? current.rows).map((visit: Visit) => visit.ticket_id);
	const result = await pool.query(
		`WITH previous AS (
			SELECT ticket_id, whatsapp_consent, cancelled_at IS NULL AND completed_at IS NULL AS running FROM service_sessions WHERE ticket_id = ANY($2::uuid[]) AND owner_id = $1 FOR UPDATE
		), blocked AS (
			SELECT EXISTS (SELECT 1 FROM previous WHERE running) AS running
		), erased AS (
			UPDATE service_sessions s SET customer_name = NULL, customer_phone = NULL, customer_nik = NULL, customer_address = NULL,
			whatsapp_consent = NULL, whatsapp_consent_at = NULL, whatsapp_consent_by = NULL, identity_version = s.identity_version + 1,
			payout_bank = NULL, payout_account_number = NULL, payout_account_name = NULL, payout_version = s.payout_version + 1
			FROM previous WHERE s.ticket_id = previous.ticket_id AND NOT (SELECT running FROM blocked) RETURNING s.ticket_id
		), uncalled AS (
			UPDATE queue_tickets t SET call_name = NULL FROM erased WHERE t.id = erased.ticket_id AND t.call_name IS NOT NULL
		), withdrawn AS (
			INSERT INTO whatsapp_consent_events (ticket_id, consent, recorded_by) SELECT ticket_id, NULL, $1 FROM previous WHERE whatsapp_consent IS NOT NULL AND NOT (SELECT running FROM blocked)
		), logged AS (
			INSERT INTO identity_erasure_events (ticket_ids, reason, erased_by) SELECT array_agg(ticket_id), $3, $1 FROM erased HAVING count(*) > 0
		)
		SELECT (SELECT count(*)::int FROM erased) AS erased, (SELECT running FROM blocked) AS running`, [ownerId, ids, reason]
	);
	// A session still running needs the identity for its agreement and payment, so nothing is erased then.
	if (result.rows[0].running) throw new SessionRunningError();
	return result.rows[0].erased as number;
}
