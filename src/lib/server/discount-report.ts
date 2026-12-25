import type { Pool } from 'pg';
import { historyRange, type HistoryRange } from './history';
import { requestSql } from './payments';

// The admin Diskon page: discounts CS gave on LM purchases. A purchase counts once Finance confirmed it, on the
// Jakarta date of that confirmation; purchases still waiting for Finance (submitted in the range) are shown apart;
// cancelled, replaced and outdated requests are left out. The CS is the one who saved the priced version.
const detailLimit = 200;

export type DiscountFilter = HistoryRange & { cs?: string | null };
export type DiscountPerson = { id: string; name: string; sales: number; gross: string; discounted: number; discount: string; discounted_gross: string; pending: number; pending_discount: string };
export type DiscountEntry = { id: string; status: 'paid' | 'pending'; at: string; invoice_number: string; lane: string; number: number; cs_id: string; cs_name: string;
	subtotal: string; discount: string; reason: string };

export async function discountReport(pool: Pool, filter: DiscountFilter) {
	const { from, to } = historyRange(filter);
	const cs = filter.cs || null;
	if (cs !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(cs)) throw new Error('Invalid CS');
	const base = `WITH base AS (SELECT p.id, p.status, p.invoice_number, p.lane, p.number, p.total_rupiah::bigint AS total, p.discount_rupiah::bigint AS discount, p.discount_reason,
			CASE WHEN p.status = 'paid' THEN p.last_event_at ELSE p.submitted_at END AS at, v.created_by AS cs_id, cu.name AS cs_name
		FROM (${requestSql}) p JOIN transaction_versions v ON v.id = p.version_id JOIN "user" cu ON cu.id = v.created_by
		WHERE p.direction = 'receive' AND p.status IN ('paid', 'pending')
		AND ((CASE WHEN p.status = 'paid' THEN p.last_event_at ELSE p.submitted_at END) AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date)`;
	const [people, entries, csList] = await Promise.all([
		pool.query(`${base} SELECT cs_id AS id, min(cs_name) AS name,
			count(*) FILTER (WHERE status = 'paid')::int AS sales,
			COALESCE(sum(total + discount) FILTER (WHERE status = 'paid'), 0)::text AS gross,
			count(*) FILTER (WHERE status = 'paid' AND discount > 0)::int AS discounted,
			COALESCE(sum(discount) FILTER (WHERE status = 'paid'), 0)::text AS discount,
			COALESCE(sum(total + discount) FILTER (WHERE status = 'paid' AND discount > 0), 0)::text AS discounted_gross,
			count(*) FILTER (WHERE status = 'pending' AND discount > 0)::int AS pending,
			COALESCE(sum(discount) FILTER (WHERE status = 'pending'), 0)::text AS pending_discount
			FROM base GROUP BY cs_id ORDER BY sum(discount) FILTER (WHERE status = 'paid') DESC NULLS LAST, min(cs_name)`, [from, to]),
		pool.query(`${base} SELECT id, status, at::text AS at, invoice_number, lane, number, cs_id, cs_name, (total + discount)::text AS subtotal, discount::text AS discount, discount_reason AS reason
			FROM base WHERE discount > 0 AND ($3::text IS NULL OR cs_id = $3) ORDER BY at DESC, id DESC LIMIT ${detailLimit + 1}`, [from, to, cs]),
		pool.query(`SELECT id, name FROM "user" WHERE role = 'cs' ORDER BY name`)
	]);
	const rows = entries.rows as DiscountEntry[];
	return { from, to, cs, people: people.rows as DiscountPerson[], entries: rows.slice(0, detailLimit), more: rows.length > detailLimit,
		csOptions: csList.rows as { id: string; name: string }[] };
}
