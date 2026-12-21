import type { Pool } from 'pg';
import { historyKinds, movementKindSql } from './manual-stock';
import { present, requestSql, type PaymentViewer } from './payments';

// The Riwayat pages: read-only lists across a date range, newest first, 50 rows a page.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pageSize = 50;
const day = 24 * 60 * 60 * 1000;
const realDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000') && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const jakartaToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

export type HistoryRange = { from?: string | null; to?: string | null };
// A range of service dates: the last 30 days by default, at most 366 days, "to" not before "from".
export function historyRange(range: HistoryRange) {
	const to = range.to || jakartaToday();
	const from = range.from || new Date(Date.parse(`${to}T00:00:00Z`) - 29 * day).toISOString().slice(0, 10);
	if (!realDate(from) || !realDate(to) || from > to || Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 365 * day) throw new Error('Invalid range');
	return { from, to };
}
function cursor(after: string | null | undefined) {
	if (after && !uuid.test(after)) throw new Error('Invalid cursor');
	return after || null;
}
function paged<T extends { id?: unknown }>(rows: T[], key: (row: T) => unknown) {
	const entries = rows.slice(0, pageSize);
	return { entries, nextCursor: rows.length > pageSize ? (key(entries[entries.length - 1]) as string) : null };
}

// A queue number's outcome: served to the end, cancelled during service, still open, or never served.
const serviceStatusSql = `CASE WHEN s.completed_at IS NOT NULL THEN 'completed' WHEN s.cancelled_at IS NOT NULL THEN 'cancelled'
	WHEN s.ticket_id IS NOT NULL THEN 'open' WHEN t.status = 'absent' THEN 'absent' WHEN t.status = 'cancelled' THEN 'ticket_cancelled'
	WHEN t.status = 'called' THEN 'called' ELSE 'waiting' END`;
const serviceStatuses = ['completed', 'cancelled', 'open', 'absent', 'ticket_cancelled', 'called', 'waiting'];

export type ServiceHistoryFilter = HistoryRange & { status?: string | null; lane?: string | null; owner?: string | null; after?: string | null };
export type HistoryViewer = { id: string; role: 'admin' | 'cs' };

// Admins see every queue number with its CS but no customer identity; a CS sees only the sessions they hold, with the call name.
export async function serviceHistory(pool: Pool, viewer: HistoryViewer, filter: ServiceHistoryFilter) {
	const { from, to } = historyRange(filter);
	const status = filter.status || null, lane = filter.lane || null, after = cursor(filter.after);
	if ((status && !serviceStatuses.includes(status)) || (lane && lane !== 'lm' && lane !== 'perhiasan') || (filter.owner && (typeof filter.owner !== 'string' || filter.owner.length > 100))) throw new Error('Invalid filter');
	const cs = viewer.role === 'cs';
	const owner = cs ? viewer.id : filter.owner || null;
	const sessions = 'FROM queue_tickets t LEFT JOIN service_sessions s ON s.ticket_id = t.id';
	const where = `WHERE t.service_date BETWEEN $1::date AND $2::date AND ($3::text IS NULL OR s.owner_id = $3) AND ($4::text IS NULL OR t.lane = $4)`;
	const rows = (await pool.query(`SELECT * FROM (SELECT t.id AS ticket_id, t.service_date, t.created_at, t.service_date::text AS service_date_text, t.lane, t.number,
			${serviceStatusSql} AS status, s.started_at::text AS started_at, s.completed_at::text AS completed_at, s.cancelled_at::text AS cancelled_at, s.cancel_reason,
			s.transaction_intent AS intent, u.name AS owner_name, CASE WHEN $5 THEN t.call_name END AS call_name,
			p.id AS payment_id, p.invoice_number, p.total_rupiah::text AS total_rupiah, p.direction, COALESCE(p.paid, false) AS paid
		${sessions} LEFT JOIN "user" u ON u.id = s.owner_id
			LEFT JOIN LATERAL (SELECT r.id, r.invoice_number, r.total_rupiah, r.direction,
				(SELECT e.action = 'confirmed' FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) AS paid
				FROM payment_requests r WHERE r.ticket_id = t.id ORDER BY r.submitted_at DESC, r.id DESC LIMIT 1) p ON true
		${where}) h
		WHERE ($6::text IS NULL OR h.status = $6)
		AND ($7::uuid IS NULL OR (h.service_date, h.created_at, h.ticket_id) < (SELECT service_date, created_at, id FROM queue_tickets WHERE id = $7))
		ORDER BY h.service_date DESC, h.created_at DESC, h.ticket_id DESC LIMIT ${pageSize + 1}`, [from, to, owner, lane, cs, status, after])).rows;
	const summary = (await pool.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE s.completed_at IS NOT NULL)::int AS completed,
		count(*) FILTER (WHERE s.cancelled_at IS NOT NULL)::int AS cancelled, count(*) FILTER (WHERE s.ticket_id IS NOT NULL AND s.completed_at IS NULL AND s.cancelled_at IS NULL)::int AS open,
		count(*) FILTER (WHERE s.ticket_id IS NULL)::int AS not_served ${sessions} ${where}`, [from, to, owner, lane])).rows[0];
	const owners = cs ? [] : (await pool.query(`SELECT DISTINCT u.id, u.name FROM service_sessions s JOIN "user" u ON u.id = s.owner_id ORDER BY u.name, u.id`)).rows;
	const { entries, nextCursor } = paged(rows, (row) => row.ticket_id);
	return {
		entries: entries.map(({ service_date: _date, created_at: _created, service_date_text, ...row }) => ({ ...row, service_date: service_date_text })),
		nextCursor, summary, owners, from, to
	};
}

export type PaymentHistoryFilter = HistoryRange & { status?: string | null; direction?: string | null; method?: string | null; after?: string | null };
const paymentStatuses = ['pending', 'paid', 'replaced', 'service_cancelled', 'outdated', 'payout_changed'];

// Payment requests by the date they were submitted, in every status; Finance sees the customer name, admins do not.
export async function paymentHistory(pool: Pool, viewer: PaymentViewer, filter: PaymentHistoryFilter) {
	const { from, to } = historyRange(filter);
	const status = filter.status || null, direction = filter.direction || null, method = filter.method || null, after = cursor(filter.after);
	if ((status && !paymentStatuses.includes(status)) || (direction && direction !== 'receive' && direction !== 'pay') || (method && method !== 'cash' && method !== 'transfer')) throw new Error('Invalid filter');
	const where = `(p.submitted_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date AND ($3::text IS NULL OR p.status = $3)
		AND ($4::text IS NULL OR p.direction = $4) AND ($5::text IS NULL OR (p.status = 'paid' AND p.method = $5))`;
	const rows = (await pool.query(`SELECT * FROM (${requestSql}) p WHERE ${where}
		AND ($6::uuid IS NULL OR (p.submitted_at, p.id) < (SELECT submitted_at, id FROM payment_requests WHERE id = $6))
		ORDER BY p.submitted_at DESC, p.id DESC LIMIT ${pageSize + 1}`, [from, to, status, direction, method, after])).rows;
	const summary = (await pool.query(`SELECT count(*)::int AS count, count(*) FILTER (WHERE p.status = 'paid')::int AS paid,
		COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.status = 'paid' AND p.direction = 'receive'), 0)::text AS receive_rupiah,
		COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.status = 'paid' AND p.direction = 'pay'), 0)::text AS pay_rupiah
		FROM (${requestSql}) p WHERE ${where}`, [from, to, status, direction, method])).rows[0];
	const { entries, nextCursor } = paged(rows, (row) => row.id);
	return { requests: entries.map((row) => present(row, viewer)), nextCursor, summary, from, to };
}

export type StockHistoryFilter = HistoryRange & { kind?: string | null; q?: string | null; after?: string | null };

// Every stock movement of every item, by the day it was recorded; filtered by kind or by item name.
export async function stockMovementHistory(pool: Pool, filter: StockHistoryFilter) {
	const { from, to } = historyRange(filter);
	const kind = filter.kind || null, after = cursor(filter.after);
	const q = typeof filter.q === 'string' ? filter.q.trim() : '';
	if ((kind && !historyKinds[kind]) || q.length > 80) throw new Error('Invalid filter');
	const rows = (await pool.query(`SELECT * FROM (SELECT m.id, m.created_at, m.created_at::text AS created_at_text, m.direction, trim_scale(m.quantity)::text AS quantity,
			trim_scale(m.resulting_balance)::text AS balance, m.reason, ${movementKindSql} AS kind, i.id AS item_id, i.name AS item_name, i.unit, u.name AS actor_name,
			t.lane, t.number, t.service_date::text AS service_date
		FROM stock_movements m JOIN stock_items i ON i.id = m.item_id JOIN "user" u ON u.id = m.actor_id LEFT JOIN queue_tickets t ON t.id = m.ticket_id
		WHERE (m.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date AND ($3 = '' OR i.name ILIKE '%' || $3 || '%')) h
		WHERE ($4::text[] IS NULL OR h.kind = ANY($4::text[]))
		AND ($5::uuid IS NULL OR (h.created_at, h.id) < (SELECT created_at, id FROM stock_movements WHERE id = $5))
		ORDER BY h.created_at DESC, h.id DESC LIMIT ${pageSize + 1}`, [from, to, q.replace(/[%_\\]/g, '\\$&'), kind ? historyKinds[kind] : null, after])).rows;
	const { entries, nextCursor } = paged(rows, (row) => row.id);
	return { movements: entries.map(({ created_at: _created, created_at_text, ...row }) => ({ ...row, created_at: created_at_text })), nextCursor, from, to };
}

// Every session handed from one CS to another, by the day it happened.
export async function transferHistoryLog(pool: Pool, filter: HistoryRange & { after?: string | null }) {
	const { from, to } = historyRange(filter);
	const after = cursor(filter.after);
	const rows = (await pool.query(`SELECT e.id, e.created_at::text AS created_at, a.name AS actor_name, p.name AS previous_owner_name, n.name AS new_owner_name,
			t.service_date::text AS service_date, t.lane, t.number
		FROM session_transfer_events e JOIN "user" a ON a.id = e.actor_id JOIN "user" p ON p.id = e.previous_owner_id JOIN "user" n ON n.id = e.new_owner_id
		JOIN queue_tickets t ON t.id = e.ticket_id
		WHERE (e.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date
		AND ($3::uuid IS NULL OR (e.created_at, e.id) < (SELECT created_at, id FROM session_transfer_events WHERE id = $3))
		ORDER BY e.created_at DESC, e.id DESC LIMIT ${pageSize + 1}`, [from, to, after])).rows;
	const { entries, nextCursor } = paged(rows, (row) => row.id);
	return { events: entries, nextCursor, from, to };
}
