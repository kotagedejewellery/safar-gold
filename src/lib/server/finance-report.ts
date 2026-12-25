import type { Pool } from 'pg';
import { itemGramsSql } from './daily-summary';
import { historyRange, type HistoryRange } from './history';
import { requestSql, type PaymentViewer } from './payments';

// Finance's read-only reports over a range of Jakarta dates (at most a year). No GP or margin in either: those stay
// with admins. A paid transaction counts on the date Finance confirmed it, as in Tutup kas, so the figures agree.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jakartaDay = (column: string) => `(${column} AT TIME ZONE 'Asia/Jakarta')::date`;

type Money = { count: number; total: bigint; cash: bigint; transfer: bigint };
const none = (): Money => ({ count: 0, total: 0n, cash: 0n, transfer: 0n });
type Weights = { items: number; items_without_weight: number; grams: string; per_gram: string | null };
export type ReportSide = { count: number; total: string; cash: string; transfer: string; discount: string } & Weights;
type Direction = 'receive' | 'pay';

/** Laporan keuangan: sales and buybacks by payment method, lane, day and CS. */
export async function financeReport(pool: Pool, range: HistoryRange) {
	const { from, to } = historyRange(range);
	const paid = `SELECT p.*, ${jakartaDay('p.last_event_at')} AS paid_on FROM (${requestSql}) p WHERE p.status = 'paid' AND ${jakartaDay('p.last_event_at')} BETWEEN $1::date AND $2::date`;
	const [money, weights] = await Promise.all([
		pool.query(`WITH paid AS (${paid}) SELECT paid.direction, paid.lane, paid.method, paid.paid_on::text AS day, r.submitted_by AS cs_id, paid.submitter_name AS cs_name,
				count(*)::int AS count, sum(paid.total_rupiah::bigint)::text AS total, sum(paid.discount_rupiah::bigint)::text AS discount
			FROM paid JOIN payment_requests r ON r.id = paid.id GROUP BY 1, 2, 3, 4, 5, 6`, [from, to]),
		pool.query(`WITH paid AS (${paid}),
			items AS (SELECT paid.direction, paid.lane, t.amount_rupiah, ${itemGramsSql('t.inspections')} AS grams FROM paid JOIN transaction_version_items t ON t.version_id = paid.version_id
				LEFT JOIN service_items si ON si.id = t.item_id LEFT JOIN stock_items st ON st.id = si.stock_item_id)
			SELECT direction, lane, count(*)::int AS items, count(*) FILTER (WHERE grams IS NULL)::int AS items_without_weight,
				trim_scale(COALESCE(sum(grams), 0))::text AS grams, round(sum(amount_rupiah) FILTER (WHERE grams IS NOT NULL) / NULLIF(sum(grams), 0))::bigint::text AS per_gram
			FROM items GROUP BY GROUPING SETS ((direction), (direction, lane))`, [from, to])
	]);
	type Row = { direction: Direction; lane: string; method: 'cash' | 'transfer'; day: string; cs_id: string; cs_name: string; count: number; total: string; discount: string };
	const rows = money.rows as Row[];
	const sum = (match: (row: Row) => boolean) => rows.filter(match).reduce((into, row) => {
		into.count += row.count; into.total += BigInt(row.total); into[row.method] += BigInt(row.total);
		return into;
	}, none());
	const text = ({ count, total, cash, transfer }: Money) => ({ count, total: total.toString(), cash: cash.toString(), transfer: transfer.toString() });
	const discountOf = (match: (row: Row) => boolean) => rows.filter(match).reduce((total, row) => total + BigInt(row.discount), 0n).toString();
	const weightsOf = (direction: Direction, lane: string | null): Weights => {
		const row = weights.rows.find((entry) => entry.direction === direction && entry.lane === lane);
		return { items: row?.items ?? 0, items_without_weight: row?.items_without_weight ?? 0, grams: row?.grams ?? '0', per_gram: row?.per_gram ?? null };
	};
	const side = (direction: Direction, lane: string | null): ReportSide => {
		const match = (row: Row) => row.direction === direction && (lane === null || row.lane === lane);
		return { ...text(sum(match)), discount: discountOf(match), ...weightsOf(direction, lane) };
	};
	// A row per day or CS with both directions and what they leave: received minus paid out, in cash and by transfer.
	const both = (match: (row: Row) => boolean) => {
		const sales = sum((row) => match(row) && row.direction === 'receive'), buyback = sum((row) => match(row) && row.direction === 'pay');
		return { sales: text(sales), buyback: text(buyback), discount: discountOf(match),
			net: (sales.total - buyback.total).toString(), net_cash: (sales.cash - buyback.cash).toString(), net_transfer: (sales.transfer - buyback.transfer).toString() };
	};
	const people = [...new Map(rows.map((row) => [row.cs_id, row.cs_name])).entries()];
	return {
		from, to,
		sales: side('receive', null), buyback: side('pay', null),
		lanes: (['lm', 'perhiasan'] as const).map((lane) => ({ lane, sales: side('receive', lane), buyback: side('pay', lane) })),
		total: both(() => true),
		days: [...new Set(rows.map((row) => row.day))].sort().reverse().map((day) => ({ day, ...both((row) => row.day === day) })),
		by_cs: people.map(([id, name]) => ({ id, name, ...both((row) => row.cs_id === id) }))
			.sort((a, b) => (BigInt(b.sales.total) > BigInt(a.sales.total) ? 1 : BigInt(b.sales.total) < BigInt(a.sales.total) ? -1 : a.name.localeCompare(b.name)))
	};
}
export type FinanceReport = Awaited<ReturnType<typeof financeReport>>;

// Audit penjualan: every request to Finance with its trail, and what in it deserves a look.
export const auditChecks = ['cancelled_confirmation', 'not_valid', 'unfinished', 'stock', 'unclosed', 'closing_differs', 'discount', 'price'] as const;
export type AuditCheck = typeof auditChecks[number];
export type AuditFilter = HistoryRange & { check?: string | null; direction?: string | null; q?: string | null; after?: string | null };
const pageSize = 50;

// The requests of the range: a paid one on its confirmation date, any other on the date it was submitted.
// - stock: a completed sale whose items sold from stock did not all leave the stock in the quantity sold;
// - closing_differs: the day is closed, but its record lacks this confirmation or holds another amount or method;
// - price: an item's amount is not the one the formula gave (the CS wrote a reason).
// Each step is materialized: merged into one query, the status expression is copied into every check and planning alone
// takes seconds. A request is paid exactly while its last event is a confirmation, which dates it without its status.
const auditSql = `WITH base AS (SELECT p.*, CASE WHEN p.last_action = 'confirmed' THEN p.last_event_at ELSE p.submitted_at END AS at FROM (${requestSql}) p),
	ranged AS MATERIALIZED (SELECT base.*, ${jakartaDay('base.at')} AS on_day FROM base WHERE ${jakartaDay('base.at')} BETWEEN $1::date AND $2::date),
	traced AS MATERIALIZED (SELECT b.*, c.id IS NOT NULL AS closed, c.closed_at::text AS closed_at,
			(SELECT max(d.created_at)::text FROM sale_agreement_requests a JOIN sale_agreement_decisions d ON d.request_id = a.id AND d.decision = 'agree' WHERE a.version_id = b.version_id) AS agreed_at,
			(SELECT count(*)::int FROM payment_events e WHERE e.request_id = b.id AND e.action = 'cancelled') AS cancellations,
			COALESCE(s.sold, 0) AS stock_sold, COALESCE(s.short, 0) AS stock_short,
			c.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c.lines) l WHERE l->>'invoice_number' = b.invoice_number
				AND l->>'total_rupiah' = b.total_rupiah AND l->>'method' = b.method AND l->>'direction' = b.direction) AS closing_differs,
			EXISTS (SELECT 1 FROM transaction_version_items i WHERE i.version_id = b.version_id AND i.formula_rupiah IS NOT NULL AND i.formula_rupiah <> i.amount_rupiah) AS price_changed
		FROM ranged b LEFT JOIN cash_closings c ON b.status = 'paid' AND c.closing_date = b.on_day
		LEFT JOIN LATERAL (SELECT count(*)::int AS sold, count(*) FILTER (WHERE m.quantity IS DISTINCT FROM i.quantity)::int AS short
			FROM (SELECT stock_item_id, sum(quantity) AS quantity FROM service_items WHERE ticket_id = b.ticket_id AND stock_item_id IS NOT NULL AND removed_at IS NULL GROUP BY stock_item_id) i
			LEFT JOIN stock_movements m ON m.ticket_id = b.ticket_id AND m.item_id = i.stock_item_id AND m.direction = 'out') s ON b.direction = 'receive'),
	audited AS MATERIALIZED (SELECT t.*, array_remove(ARRAY[
			CASE WHEN t.cancellations > 0 THEN 'cancelled_confirmation' END,
			CASE WHEN t.status NOT IN ('paid', 'pending') THEN 'not_valid' END,
			CASE WHEN t.status = 'paid' AND t.completed_at IS NULL THEN 'unfinished' END,
			CASE WHEN t.status = 'paid' AND t.completed_at IS NOT NULL AND t.stock_short > 0 THEN 'stock' END,
			CASE WHEN t.status = 'paid' AND NOT t.closed AND t.on_day < ${jakartaDay('now()')} THEN 'unclosed' END,
			CASE WHEN t.closing_differs THEN 'closing_differs' END,
			CASE WHEN t.discount_rupiah::bigint > 0 THEN 'discount' END,
			CASE WHEN t.price_changed THEN 'price' END], NULL) AS checks FROM traced t)`;

function auditFilter(filter: AuditFilter) {
	const { from, to } = historyRange(filter);
	const check = filter.check || null, direction = filter.direction || null, after = filter.after || null;
	const q = typeof filter.q === 'string' ? filter.q.trim().toUpperCase() : '';
	if ((check && check !== 'any' && !(auditChecks as readonly string[]).includes(check)) || (direction && direction !== 'receive' && direction !== 'pay')
		|| (after && !uuid.test(after)) || q.length > 40 || /[^A-Z0-9-]/.test(q)) throw new Error('Invalid filter');
	return { from, to, check, direction, after, q };
}
// $3 a check ('any' for at least one), $4 the direction, $5 part of an invoice number.
const auditWhere = `($3::text IS NULL OR ($3 = 'any' AND cardinality(checks) > 0) OR $3 = ANY(checks)) AND ($4::text IS NULL OR direction = $4) AND ($5 = '' OR invoice_number LIKE '%' || $5 || '%')`;
const auditColumns = `id, ticket_id, invoice_number, direction, status, total_rupiah, discount_rupiah, discount_reason, lane, number, service_date, version, version_id, submitter_name AS cs_name, customer_name,
	at::text AS at, on_day::text AS day, submitted_at_text AS submitted_at, agreed_at, method, reference, note, last_action, actor_name, last_event_at_text AS last_event_at,
	completed_at, cancel_reason, closed, closed_at, cancellations, stock_sold, stock_short, checks`;

export type AuditItem = { description: string; amount: string; formula: string | null; note: string | null };
export type AuditEvent = { action: 'confirmed' | 'cancelled'; method: string | null; reference: string | null; note: string | null; reason: string | null; actor_name: string; created_at: string };
export type AuditRow = { id: string; ticket_id: string; invoice_number: string; direction: Direction; status: string; total_rupiah: string; discount_rupiah: string; discount_reason: string | null; lane: string; number: number;
	service_date: string; version: number; cs_name: string; customer_name: string | null; at: string; day: string; submitted_at: string; agreed_at: string | null; method: string | null; reference: string | null; note: string | null;
	actor_name: string | null; last_event_at: string | null; completed_at: string | null; cancel_reason: string | null; closed: boolean; closed_at: string | null; cancellations: number; stock_sold: number; stock_short: number; checks: AuditCheck[] };

const auditRow = (row: Record<string, unknown>, viewer: PaymentViewer) => {
	const { version_id: _version, last_action, ...rest } = row;
	// The confirmation shown is one that still stands; a cancelled one is in the events.
	const confirmed = last_action === 'confirmed';
	return { ...rest, customer_name: viewer === 'finance' ? row.customer_name : null, method: confirmed ? row.method : null, reference: confirmed ? row.reference : null, note: confirmed ? row.note : null,
		actor_name: confirmed ? row.actor_name : null, last_event_at: confirmed ? row.last_event_at : null, cancel_reason: row.status === 'service_cancelled' ? row.cancel_reason : null } as AuditRow;
};

export type AuditDay = { day: string; state: 'closed' | 'differs' | 'unclosed' | 'today'; count: number; net_cash: string; net_transfer: string; closed_net_cash: string | null; closed_net_transfer: string | null };

/** One page of the audit, the number of requests per check over the whole range, and each cash day against its closing. */
export async function salesAudit(pool: Pool, viewer: PaymentViewer, filter: AuditFilter) {
	const { from, to, check, direction, after, q } = auditFilter(filter);
	const [list, counts, days] = await Promise.all([
		pool.query(`${auditSql} SELECT ${auditColumns} FROM audited WHERE ${auditWhere}
			AND ($6::uuid IS NULL OR (audited.at, audited.id) < (SELECT base.at, base.id FROM base WHERE base.id = $6))
			ORDER BY audited.at DESC, audited.id DESC LIMIT ${pageSize + 1}`, [from, to, check, direction, q, after]),
		pool.query(`${auditSql} SELECT count(*)::int AS total, count(*) FILTER (WHERE cardinality(checks) > 0)::int AS flagged,
			${auditChecks.map((key) => `count(*) FILTER (WHERE '${key}' = ANY(checks))::int AS ${key}`).join(', ')} FROM audited`, [from, to]),
		pool.query(`WITH live AS (SELECT ${jakartaDay('p.last_event_at')} AS day, count(*)::int AS count, count(*) FILTER (WHERE p.direction = 'receive')::int AS receive_count,
				COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'receive' AND p.method = 'cash'), 0)::bigint AS receive_cash,
				COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'receive' AND p.method = 'transfer'), 0)::bigint AS receive_transfer,
				COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'pay' AND p.method = 'cash'), 0)::bigint AS pay_cash,
				COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'pay' AND p.method = 'transfer'), 0)::bigint AS pay_transfer
				FROM (${requestSql}) p WHERE p.status = 'paid' AND ${jakartaDay('p.last_event_at')} BETWEEN $1::date AND $2::date GROUP BY 1),
			closing AS (SELECT * FROM cash_closings WHERE closing_date BETWEEN $1::date AND $2::date)
			SELECT COALESCE(l.day, c.closing_date)::text AS day, COALESCE(l.count, 0) AS count,
				(COALESCE(l.receive_cash, 0) - COALESCE(l.pay_cash, 0))::text AS net_cash, (COALESCE(l.receive_transfer, 0) - COALESCE(l.pay_transfer, 0))::text AS net_transfer,
				(c.receive_cash - c.pay_cash)::text AS closed_net_cash, (c.receive_transfer - c.pay_transfer)::text AS closed_net_transfer,
				CASE WHEN c.id IS NULL THEN CASE WHEN l.day >= ${jakartaDay('now()')} THEN 'today' ELSE 'unclosed' END
					WHEN (COALESCE(l.count, 0), COALESCE(l.receive_count, 0), COALESCE(l.receive_cash, 0), COALESCE(l.receive_transfer, 0), COALESCE(l.pay_cash, 0), COALESCE(l.pay_transfer, 0))
						IS DISTINCT FROM (c.receive_count + c.pay_count, c.receive_count, c.receive_cash, c.receive_transfer, c.pay_cash, c.pay_transfer) THEN 'differs' ELSE 'closed' END AS state
			FROM live l FULL JOIN closing c ON c.closing_date = l.day ORDER BY 1 DESC`, [from, to])
	]);
	const page = list.rows.slice(0, pageSize);
	const [items, events] = await Promise.all([
		pool.query(`SELECT version_id, description, amount_rupiah::text AS amount, formula_rupiah::text AS formula, price_note AS note FROM transaction_version_items
			WHERE version_id = ANY($1::uuid[]) ORDER BY version_id, position`, [page.map((row) => row.version_id)]),
		pool.query(`SELECT e.request_id, e.action, e.method, e.reference, e.note, e.reason, u.name AS actor_name, e.created_at::text AS created_at FROM payment_events e JOIN "user" u ON u.id = e.actor_id
			WHERE e.request_id = ANY($1::uuid[]) ORDER BY e.request_id, e.sequence`, [page.map((row) => row.id)])
	]);
	const { total, flagged, ...perCheck } = counts.rows[0];
	return {
		from, to, check, direction, q,
		entries: page.map((row) => ({ ...auditRow(row, viewer),
			items: items.rows.filter((item) => item.version_id === row.version_id).map(({ version_id: _id, ...item }) => item as AuditItem),
			events: events.rows.filter((event) => event.request_id === row.id).map(({ request_id: _id, ...event }) => event as AuditEvent) })),
		nextCursor: list.rows.length > pageSize ? page[page.length - 1].id as string : null,
		total: total as number, flagged: flagged as number, counts: perCheck as Record<AuditCheck, number>, days: days.rows as AuditDay[]
	};
}
export type SalesAudit = Awaited<ReturnType<typeof salesAudit>>;

/** Every request the filter matches, for the CSV: no paging, and never a customer name. */
export async function salesAuditRows(pool: Pool, filter: AuditFilter) {
	const { from, to, check, direction, q } = auditFilter(filter);
	const rows = (await pool.query(`${auditSql} SELECT ${auditColumns} FROM audited WHERE ${auditWhere} ORDER BY audited.at DESC, audited.id DESC`, [from, to, check, direction, q])).rows;
	return { from, to, rows: rows.map((row) => auditRow(row, 'admin')) };
}
