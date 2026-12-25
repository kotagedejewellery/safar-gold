import type { Pool } from 'pg';
import { cashDay, requestSql } from './payments';
import { cancelReasons, other } from '../intake-options';

const date = /^\d{4}-\d{2}-\d{2}$/;
const jakartaDate = `(now() AT TIME ZONE 'Asia/Jakarta')::date`;

// The requests counted on a Jakarta date: paid now, by their confirmation time. These are the cash closing's lines,
// so the day's figures always agree with Tutup kas.
const paidOnSql = (day: string) => `SELECT p.* FROM (${requestSql}) p WHERE p.status = 'paid' AND (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date = ${day}`;

// An item's weight as its documents state it: the validated weight, otherwise the first check's. An item sold from the
// stock catalog without a weighing takes its weight from the catalog: logam mulia "lm:W" weighs W gram a keping, and
// Emas murni is counted in gram.
export const itemGramsSql = (inspections: string) => `COALESCE((SELECT (e->>'weight_grams')::numeric FROM jsonb_array_elements(${inspections}) e
	WHERE e->>'kind' = 'weight' AND e->>'status' = 'recorded' AND e->>'weight_grams' IS NOT NULL ORDER BY e->>'phase' = 'validation' DESC LIMIT 1),
	CASE WHEN st.catalog_key LIKE 'lm:%' THEN substr(st.catalog_key, 4)::numeric * si.quantity WHEN st.catalog_key = 'pure' THEN si.quantity END)`;

type Transaction = { id: string; invoice_number: string; direction: 'receive' | 'pay'; total: string; method: 'cash' | 'transfer'; lane: 'lm' | 'perhiasan'; number: number;
	confirmed_at: string; cs_name: string; gp: string | null; gp_sequence: number; gp_history: { gp: string; note: string | null; actor_name: string; created_at: string }[] };

// The day's GP from the transactions whose GP is filled. The sales margin compares GP on sales with the turnover of
// those same sales, so transactions still without GP do not lower it.
function gpTotals(transactions: Transaction[]) {
	const filled = transactions.filter((t) => t.gp !== null);
	const sum = (list: Transaction[]) => list.reduce((total, t) => total + BigInt(t.gp!), 0n);
	const filledSales = filled.filter((t) => t.direction === 'receive');
	const salesTurnover = filledSales.reduce((total, t) => total + BigInt(t.total), 0n);
	return {
		total: sum(filled).toString(), sales: sum(filledSales).toString(), buyback: sum(filled.filter((t) => t.direction === 'pay')).toString(),
		filled: filled.length, count: transactions.length,
		sales_margin: salesTurnover > 0n ? (Number(sum(filledSales)) / Number(salesTurnover) * 100).toFixed(1) : null
	};
}

type Side ={ count: number; total: string; cash: string; transfer: string; items: number; items_without_weight: number; grams: string; per_gram: string | null };

// The admin's day: sales (turnover: customers buying) and buybacks (customers selling) that Finance confirmed on
// the date, with their weights. Average price per gram counts only weighed items.
export async function dailySummary(pool: Pool, day?: string | null) {
	// A real calendar date only (2026-02-30 is refused, not left to the database).
	const parsed = day ? Date.parse(`${day}T00:00:00Z`) : 0;
	if (day && (!date.test(day) || Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== day)) throw new Error('Invalid date');
	const target = (await pool.query(`SELECT COALESCE($1::date, ${jakartaDate})::text AS day`, [day || null])).rows[0].day as string;
	const sides = await pool.query(`WITH paid AS (${paidOnSql('$1::date')}),
		items AS (SELECT paid.direction, t.amount_rupiah, ${itemGramsSql('t.inspections')} AS grams FROM paid JOIN transaction_version_items t ON t.version_id = paid.version_id
			LEFT JOIN service_items si ON si.id = t.item_id LEFT JOIN stock_items st ON st.id = si.stock_item_id)
		SELECT d.direction,
			(SELECT count(*)::int FROM paid WHERE direction = d.direction) AS count,
			(SELECT COALESCE(sum(total_rupiah::bigint), 0)::text FROM paid WHERE direction = d.direction) AS total,
			(SELECT COALESCE(sum(total_rupiah::bigint), 0)::text FROM paid WHERE direction = d.direction AND method = 'cash') AS cash,
			(SELECT COALESCE(sum(total_rupiah::bigint), 0)::text FROM paid WHERE direction = d.direction AND method = 'transfer') AS transfer,
			(SELECT count(*)::int FROM items WHERE direction = d.direction) AS items,
			(SELECT count(*)::int FROM items WHERE direction = d.direction AND grams IS NULL) AS items_without_weight,
			(SELECT COALESCE(sum(grams), 0)::text FROM items WHERE direction = d.direction) AS grams,
			(SELECT round(sum(amount_rupiah) / NULLIF(sum(grams), 0))::bigint::text FROM items WHERE direction = d.direction AND grams IS NOT NULL) AS per_gram
		FROM (VALUES ('receive'), ('pay')) d(direction)`, [target]);
	const side = (direction: string) => { const { direction: _, ...rest } = sides.rows.find((row) => row.direction === direction); return rest as Side; };
	const sales = side('receive'), buyback = side('pay');
	// Each CS who submitted a transaction paid that day, highest turnover first.
	const byCs = await pool.query(`WITH paid AS (${paidOnSql('$1::date')})
		SELECT u.id, u.name,
			count(*) FILTER (WHERE p.direction = 'receive')::int AS sales_count, COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'receive'), 0)::text AS sales_total,
			count(*) FILTER (WHERE p.direction = 'pay')::int AS buyback_count, COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'pay'), 0)::text AS buyback_total
		FROM paid p JOIN payment_requests r ON r.id = p.id JOIN "user" u ON u.id = r.submitted_by
		GROUP BY u.id, u.name ORDER BY COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'receive'), 0) DESC, u.name`, [target]);
	// The 30 days ending on the date, a day without confirmations counting zero.
	const trend = await pool.query(`SELECT d::date::text AS date,
			count(p.id) FILTER (WHERE p.direction = 'receive')::int AS sales_count,
			COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'receive'), 0)::text AS sales_total,
			COALESCE(sum(p.total_rupiah::bigint) FILTER (WHERE p.direction = 'pay'), 0)::text AS buyback_total
		FROM generate_series($1::date - 29, $1::date, interval '1 day') d
		LEFT JOIN (SELECT p.id, p.direction, p.total_rupiah, (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date AS paid_on FROM (${requestSql}) p
			WHERE p.status = 'paid' AND (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date - 29 AND $1::date) p ON p.paid_on = d::date
		GROUP BY d ORDER BY d`, [target]);
	const services = await pool.query(`SELECT
			count(*) FILTER (WHERE (completed_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date)::int AS completed,
			count(*) FILTER (WHERE (cancelled_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date)::int AS cancelled
		FROM service_sessions WHERE (completed_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date OR (cancelled_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date`, [target]);
	// Why the day's services were cancelled (specs/modul-cs-pelanggan.md, bagian 7, P10): each listed reason, "Lainnya"
	// with or without its detail, and the free text of cancellations from before the list (counted as one group).
	const reasonCounts = (await pool.query(`SELECT CASE WHEN cancel_reason = ANY($2::text[]) THEN cancel_reason
			WHEN cancel_reason = $3 OR cancel_reason LIKE $3 || ': %' THEN $3 ELSE 'free' END AS reason, count(*)::int AS count
		FROM service_sessions WHERE (cancelled_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date GROUP BY 1`, [target, cancelReasons, other])).rows as { reason: string; count: number }[];
	const cancelOrder = [...cancelReasons, other, 'free'];
	const cancel_reasons = reasonCounts.sort((a, b) => cancelOrder.indexOf(a.reason) - cancelOrder.indexOf(b.reason))
		.map((row) => ({ reason: row.reason === 'free' ? 'Alasan tertulis bebas' : row.reason, count: row.count }));
	// The cash closing's state, and the payments waiting for Finance now (whatever their date), as Tutup kas shows them.
	const cash = await cashDay(pool, target);
	// The day's paid transactions with the GP an admin recorded (newest entry) and its history; no customer data.
	const transactions = (await pool.query(`WITH paid AS (${paidOnSql('$1::date')})
		SELECT p.id, p.invoice_number, p.direction, p.total_rupiah AS total, p.method, p.lane, p.number, p.last_event_at_text AS confirmed_at, p.submitter_name AS cs_name,
			g.gp, COALESCE(g.sequence, 0) AS gp_sequence,
			COALESCE((SELECT jsonb_agg(jsonb_build_object('gp', e.gp_rupiah::text, 'note', e.note, 'actor_name', u.name, 'created_at', e.created_at::text) ORDER BY e.sequence DESC)
				FROM payment_gp_entries e JOIN "user" u ON u.id = e.actor_id WHERE e.request_id = p.id), '[]'::jsonb) AS gp_history
		FROM paid p LEFT JOIN LATERAL (SELECT gp_rupiah::text AS gp, sequence FROM payment_gp_entries WHERE request_id = p.id ORDER BY sequence DESC LIMIT 1) g ON true
		ORDER BY p.last_event_at, p.invoice_number`, [target])).rows as Transaction[];
	return {
		date: target, sales, buyback, net_cash: (BigInt(sales.cash) - BigInt(buyback.cash)).toString(), by_cs: byCs.rows, trend: trend.rows,
		transactions, gp: gpTotals(transactions),
		services: { ...(services.rows[0] as { completed: number; cancelled: number }), cancel_reasons },
		closing: { closed: cash.closed, closed_at: cash.closed_at as string | null, closed_by_name: cash.closed_by_name as string | null },
		pending_payments: cash.pending_count as number
	};
}
