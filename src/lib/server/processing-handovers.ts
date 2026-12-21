import type { Pool, PoolClient } from 'pg';
import { buybackCategories, ensureCatalogItems, pureKey } from './stock-catalog';
import { estimateGrams, readDecimal, sumDecimals } from '../processing';
import { inspectionBasis } from './inspection-basis';

// Barang masuk and Serah terima pengolahan (admin only).
//
// Barang masuk: every item of the paid version of a completed "customer sells" session (LM and perhiasan) enters the
// store with that version's description and amount and its recorded weight and XRF purity; an admin may complete or
// correct the weight and purity with a reason (the latest fix applies). An item is "in the store" until it is part of
// a handover that was not cancelled.
//
// Serah terima: a numbered handover of items in the store for processing, with a fixed copy of each item's data.
// Its result is recorded once (optionally into a stock item); before that it may be cancelled with a reason, which
// returns its items to the store. One lock serialises handovers, fixes, results and cancellations, so an item cannot
// be handed over twice or changed while it is being handed over.

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lockKey = 'processing-handovers';
const ticketLabel = (lane: string, number: number) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
const shortDate = (value: string) => new Date(`${value}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const text = (value: unknown, max: number, min = 1) => typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
const optional = (value: unknown, max: number) => value == null || value === '' || text(value, max);
const clean = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

export type IntakeItem = {
	item_id: string; source_label: string; lane: 'lm' | 'perhiasan'; ticket_id: string; completed_at: string; cs_name: string;
	description: string; amount_rupiah: string; weight_grams: string | null; purity_percent: string | null; estimate_grams: string | null;
	recorded_weight: string | null; recorded_purity: string | null; fix: { reason: string; actor_name: string; created_at: string } | null;
	buyback_key: string | null; buyback_label: string | null;
};

// The items of the paid version of each completed session where Safar paid the customer, with their latest fix.
// A session has at most one confirmed request; DISTINCT keeps one row per item regardless.
const paidItemsSql = `SELECT DISTINCT ON (vi.item_id) vi.item_id, vi.description, vi.inspections, vi.amount_rupiah::text AS amount_rupiah,
	vi.weight_grams::text AS basis_weight, vi.purity_percent::text AS basis_purity,
	t.id AS ticket_id, t.lane, t.number, t.service_date::text AS service_date, s.completed_at::text AS completed_at, u.name AS cs_name,
	f.weight_grams::text AS fix_weight, f.purity_percent::text AS fix_purity, f.reason AS fix_reason, f.created_at::text AS fix_at, fa.name AS fix_actor,
	COALESCE(fc.buyback_key, si.buyback_key) AS buyback_key, CASE WHEN fc.buyback_key IS NOT NULL THEN fc.buyback_label ELSE si.buyback_label END AS buyback_label
	FROM payment_requests r
	JOIN service_sessions s ON s.ticket_id = r.ticket_id AND s.completed_at IS NOT NULL
	JOIN queue_tickets t ON t.id = r.ticket_id JOIN "user" u ON u.id = s.owner_id
	JOIN transaction_version_items vi ON vi.version_id = r.version_id JOIN service_items si ON si.id = vi.item_id
	LEFT JOIN LATERAL (SELECT x.* FROM stock_intake_fixes x WHERE x.item_id = vi.item_id ORDER BY x.created_at DESC, x.id DESC LIMIT 1) f ON true
	LEFT JOIN "user" fa ON fa.id = f.actor_id
	-- The buyback row: the latest fix that set one, otherwise the CS's choice.
	LEFT JOIN LATERAL (SELECT x.buyback_key, x.buyback_label FROM stock_intake_fixes x WHERE x.item_id = vi.item_id AND x.buyback_key IS NOT NULL ORDER BY x.created_at DESC, x.id DESC LIMIT 1) fc ON true
	WHERE r.direction = 'pay' AND (SELECT e.action FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) = 'confirmed'`;
// An item belongs to a handover that was not cancelled.
const handedOverSql = (item: string) => `EXISTS (SELECT 1 FROM processing_handover_items hi WHERE hi.item_id = ${item}
	AND NOT EXISTS (SELECT 1 FROM processing_handover_cancellations c WHERE c.handover_id = hi.handover_id))`;

type PaidRow = { item_id: string; description: string; basis_weight: string | null; basis_purity: string | null; inspections: { phase: string; kind: string; status: string; weight_grams: string | null; purity_percent: string | null }[]; amount_rupiah: string; ticket_id: string; lane: 'lm' | 'perhiasan'; number: number; service_date: string; completed_at: string; cs_name: string; fix_weight: string | null; fix_purity: string | null; fix_reason: string | null; fix_at: string | null; fix_actor: string | null; buyback_key: string | null; buyback_label: string | null };
function intakeItem(row: PaidRow): IntakeItem {
	const recorded = inspectionBasis(row.inspections ?? [], { weight: row.basis_weight, purity: row.basis_purity });
	const weight = row.fix_weight ?? recorded.weight, purity = row.fix_purity ?? recorded.purity;
	return {
		item_id: row.item_id, source_label: `${ticketLabel(row.lane, row.number)}, ${shortDate(row.service_date)}`, lane: row.lane, ticket_id: row.ticket_id,
		completed_at: row.completed_at, cs_name: row.cs_name, description: row.description, amount_rupiah: row.amount_rupiah,
		weight_grams: weight, purity_percent: purity, estimate_grams: weight && purity ? estimateGrams(weight, purity) : null,
		recorded_weight: recorded.weight, recorded_purity: recorded.purity,
		fix: row.fix_reason ? { reason: row.fix_reason, actor_name: row.fix_actor ?? '', created_at: row.fix_at ?? '' } : null,
		buyback_key: row.buyback_key, buyback_label: row.buyback_label
	};
}
async function inStore(client: Pool | PoolClient, itemIds: string[] | null) {
	const rows = (await client.query(`SELECT * FROM (${paidItemsSql} ORDER BY vi.item_id) paid
		WHERE NOT ${handedOverSql('paid.item_id')} AND ($1::uuid[] IS NULL OR paid.item_id = ANY($1::uuid[]))
		ORDER BY paid.completed_at, paid.item_id LIMIT 2001`, [itemIds])).rows as PaidRow[];
	return rows.map(intakeItem);
}

/** Barang masuk: the items in the store, oldest first (at most 2000; `truncated` says there are more). */
export async function stockIntake(pool: Pool) {
	const items = await inStore(pool, null);
	return { items: items.slice(0, 2000), truncated: items.length > 2000 };
}

/** The figures beside the Stok tabs: items in the store (Barang masuk) and handovers still at processing (Serah terima). */
export async function stockTabCounts(pool: Pool) {
	const intake = (await pool.query(`SELECT count(*)::int AS n FROM (${paidItemsSql} ORDER BY vi.item_id) paid WHERE NOT ${handedOverSql('paid.item_id')}`)).rows[0].n as number;
	const processing = (await pool.query(`SELECT count(*)::int AS n FROM processing_handovers h
		WHERE NOT EXISTS (SELECT 1 FROM processing_handover_results r WHERE r.handover_id = h.id)
		AND NOT EXISTS (SELECT 1 FROM processing_handover_cancellations c WHERE c.handover_id = h.id)`)).rows[0].n as number;
	return { intake, processing };
}

async function locked<T>(pool: Pool, work: (client: PoolClient) => Promise<T>) {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [lockKey]);
		const result = await work(client);
		await client.query('COMMIT');
		return result;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

/** An admin completes or corrects an item's weight and purity while it is in the store. A replay returns the same fix. */
export async function fixStockIntake(pool: Pool, actor: string, input: { id: string; itemId: string; weight: string; purity: string; reason: string; buybackKey?: string | null }) {
	const weight = typeof input?.weight === 'string' ? readDecimal(input.weight, 4) : null, purity = typeof input?.purity === 'string' ? readDecimal(input.purity, 3) : null;
	const buybackKey = input?.buybackKey ?? null;
	if (!uuid.test(input?.id ?? '') || !uuid.test(input?.itemId ?? '') || !weight || !purity || Number(weight) <= 0 || Number(weight) >= 100000 || Number(purity) <= 0 || Number(purity) > 100 || !text(input.reason, 500, 3)
		|| (buybackKey !== null && (typeof buybackKey !== 'string' || !/^[a-z0-9-]{1,30}$/.test(buybackKey)))) throw new Error('Invalid fix');
	return locked(pool, async (client) => {
		const saved = (await client.query('SELECT item_id, actor_id, weight_grams = $2::numeric AND purity_percent = $3::numeric AND reason = $4 AND buyback_key IS NOT DISTINCT FROM $5 AS same FROM stock_intake_fixes WHERE id = $1', [input.id, weight, purity, input.reason.trim(), buybackKey])).rows[0];
		if (saved) {
			if (saved.item_id !== input.itemId.toLowerCase() || saved.actor_id !== actor || !saved.same) throw new Error('Fix unavailable');
		} else {
			const [item] = await inStore(client, [input.itemId]);
			if (!item) throw new Error('Item unavailable');
			// The buyback row (logam mulia only) must be one of Harga acuan's; its label is kept as it reads now.
			const label = buybackKey === null ? null : (await buybackCategories(client as unknown as Pool)).find((row) => row.key === buybackKey)?.label ?? null;
			if (buybackKey !== null && (item.lane !== 'lm' || !label)) throw new Error('Invalid fix');
			await client.query('INSERT INTO stock_intake_fixes (id, item_id, weight_grams, purity_percent, reason, actor_id, buyback_key, buyback_label) VALUES ($1, $2, $3::numeric, $4::numeric, $5, $6, $7, $8)', [input.id, input.itemId, weight, purity, input.reason.trim(), actor, buybackKey, label]);
		}
		return (await inStore(client, [input.itemId]))[0] ?? null;
	});
}

export type HandoverInput = { id: string; purpose: string; giverName: string; receiverName: string; sealNumber?: string | null; packageCount?: number | null; note?: string | null; itemIds: string[] };

/**
 * Publishes a handover of items in the store: numbered ST-YYYY-0001 per Jakarta year, items ordered by purity, each
 * with a fixed copy of its data. Every item must be in the store with a weight and purity. A replay of the same
 * request returns the same handover.
 */
export async function createProcessingHandover(pool: Pool, actor: string, input: HandoverInput) {
	const ids = Array.isArray(input?.itemIds) ? input.itemIds : [];
	if (!uuid.test(input?.id ?? '') || !text(input.purpose, 100) || !text(input.giverName, 120) || !text(input.receiverName, 120) || !optional(input.sealNumber, 100) || !optional(input.note, 500)
		|| (input.packageCount != null && (!Number.isInteger(input.packageCount) || input.packageCount < 1 || input.packageCount > 999))
		|| !ids.length || ids.length > 500 || !ids.every((id) => typeof id === 'string' && uuid.test(id)) || new Set(ids.map((id) => id.toLowerCase())).size !== ids.length) throw new Error('Invalid handover');
	return locked(pool, async (client) => {
		const saved = (await client.query(`SELECT h.id, h.number, h.created_by, array_agg(i.item_id::text ORDER BY i.item_id) AS items FROM processing_handovers h
			JOIN processing_handover_items i ON i.handover_id = h.id WHERE h.id = $1 GROUP BY h.id`, [input.id])).rows[0];
		if (saved) {
			if (saved.created_by !== actor || saved.items.join() !== ids.map((id) => id.toLowerCase()).sort().join()) throw new Error('Handover unavailable');
			return { id: saved.id as string, number: saved.number as string };
		}
		const items = await inStore(client, ids);
		if (items.length !== ids.length) throw new Error('Items unavailable');
		if (items.some((item) => !item.weight_grams || !item.purity_percent)) throw new Error('Items incomplete');
		items.sort((a, b) => Number(a.purity_percent) - Number(b.purity_percent) || a.completed_at.localeCompare(b.completed_at) || a.item_id.localeCompare(b.item_id));
		const year = Number((await client.query(`SELECT extract(year FROM now() AT TIME ZONE 'Asia/Jakarta')::int AS year`)).rows[0].year);
		const counter = (await client.query(`INSERT INTO processing_handover_counters (year, last_number) VALUES ($1, 1)
			ON CONFLICT (year) DO UPDATE SET last_number = processing_handover_counters.last_number + 1 RETURNING last_number`, [year])).rows[0].last_number as number;
		const number = `ST-${year}-${String(counter).padStart(4, '0')}`;
		await client.query(`INSERT INTO processing_handovers (id, number, purpose, giver_name, receiver_name, seal_number, package_count, note, created_by)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [input.id, number, input.purpose.trim(), input.giverName.trim(), input.receiverName.trim(), clean(input.sealNumber), input.packageCount ?? null, clean(input.note), actor]);
		await client.query(`INSERT INTO processing_handover_items (handover_id, position, item_id, source_label, description, weight_grams, purity_percent, amount_rupiah, estimate_grams)
			SELECT $1, t.position, t.item_id, t.source_label, t.description, t.weight, t.purity, t.amount, t.estimate
			FROM unnest($2::int[], $3::uuid[], $4::text[], $5::text[], $6::numeric[], $7::numeric[], $8::bigint[], $9::numeric[]) AS t(position, item_id, source_label, description, weight, purity, amount, estimate)`,
			[input.id, items.map((_, index) => index + 1), items.map((item) => item.item_id), items.map((item) => item.source_label), items.map((item) => item.description),
				items.map((item) => item.weight_grams), items.map((item) => item.purity_percent), items.map((item) => item.amount_rupiah), items.map((item) => item.estimate_grams)]);
		return { id: input.id, number };
	});
}

const summarySql = `SELECT h.id, h.number, h.purpose, h.giver_name, h.receiver_name, h.seal_number, h.package_count, h.note, h.created_at::text AS created_at, cu.name AS created_by_name,
	(SELECT count(*)::int FROM processing_handover_items i WHERE i.handover_id = h.id) AS item_count,
	(SELECT sum(i.weight_grams)::text FROM processing_handover_items i WHERE i.handover_id = h.id) AS total_weight,
	(SELECT sum(i.estimate_grams)::text FROM processing_handover_items i WHERE i.handover_id = h.id) AS total_estimate,
	(SELECT sum(i.amount_rupiah)::text FROM processing_handover_items i WHERE i.handover_id = h.id) AS total_amount,
	CASE WHEN r.handover_id IS NOT NULL THEN 'done' WHEN c.handover_id IS NOT NULL THEN 'cancelled' ELSE 'open' END AS status,
	r.finished_on::text AS finished_on, r.fine_weight_grams::text AS fine_weight, r.note AS result_note, r.created_at::text AS result_at, ru.name AS result_by_name,
	k.name AS result_stock_name, k.unit AS result_stock_unit,
	c.reason AS cancel_reason, c.created_at::text AS cancelled_at, xu.name AS cancelled_by_name
	FROM processing_handovers h JOIN "user" cu ON cu.id = h.created_by
	LEFT JOIN processing_handover_results r ON r.handover_id = h.id LEFT JOIN "user" ru ON ru.id = r.actor_id
	LEFT JOIN stock_movements m ON m.id = r.stock_movement_id LEFT JOIN stock_items k ON k.id = m.item_id
	LEFT JOIN processing_handover_cancellations c ON c.handover_id = h.id LEFT JOIN "user" xu ON xu.id = c.actor_id`;

/** Handovers, newest first, 20 a page. */
export async function listProcessingHandovers(pool: Pool, after: string | null) {
	if (after !== null && !uuid.test(after)) throw new Error('Invalid cursor');
	const rows = (await pool.query(`${summarySql} WHERE $1::uuid IS NULL OR (h.created_at, h.id) < (SELECT created_at, id FROM processing_handovers WHERE id = $1)
		ORDER BY h.created_at DESC, h.id DESC LIMIT 21`, [after])).rows;
	const handovers = rows.slice(0, 20);
	return { handovers, nextCursor: rows.length > 20 ? handovers[19].id : null };
}

/** One handover with its items in their published order, or null. */
export async function getProcessingHandover(pool: Pool | PoolClient, id: string) {
	if (!uuid.test(id)) return null;
	const handover = (await pool.query(`${summarySql} WHERE h.id = $1`, [id])).rows[0];
	if (!handover) return null;
	const items = (await pool.query(`SELECT position, item_id, source_label, description, weight_grams::text AS weight_grams, purity_percent::text AS purity_percent,
		amount_rupiah::text AS amount_rupiah, estimate_grams::text AS estimate_grams FROM processing_handover_items WHERE handover_id = $1 ORDER BY position`, [id])).rows;
	return { ...handover, items };
}

// A result is fine gold in gram: it goes only into fine gold or another item counted in gram (unit g, gr or gram).
const gramItem = `lower(btrim(unit)) IN ('g', 'gr', 'gram')`;

/**
 * Stock items a result may go into (any balance): fine gold first, then the other items in gram by name. Logam mulia
 * sizes, counted in keping, and items in other units are not offered. Before fine gold has an item, the page offers it by its key ("pure").
 */
export async function resultStockItems(pool: Pool) {
	return (await pool.query(`SELECT id, name, unit, trim_scale(balance)::text AS balance, catalog_key FROM stock_items WHERE catalog_key = 'pure' OR (catalog_key IS NULL AND ${gramItem})
		ORDER BY catalog_key IS NULL, lower(name), id LIMIT 500`)).rows;
}

const jakartaToday = (client: PoolClient) => client.query(`SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date::text AS today`).then((result) => result.rows[0].today as string);

export type ResultInput = { handoverId: string; finishedOn: string; fineWeight: string; note?: string | null; stockItemId?: string | null; stockKey?: string | null; movementId?: string | null };

/**
 * Records a handover's result once: the finish date (from the handover's day to today, Jakarta), the fine weight and a
 * note; with a stock item, the fine weight enters it as one "in" movement linked to the handover ("Hasil pengolahan
 * ST-…"). A replay of the same result returns it; a different one is refused.
 */
export async function recordProcessingResult(pool: Pool, actor: string, input: ResultInput) {
	const weight = typeof input?.fineWeight === 'string' ? readDecimal(input.fineWeight, 4) : null;
	let stock = input?.stockItemId ?? null;
	const key = input?.stockKey ?? null, movement = input?.movementId ?? null;
	if (!uuid.test(input?.handoverId ?? '') || typeof input.finishedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.finishedOn) || Number.isNaN(Date.parse(`${input.finishedOn}T00:00:00Z`))
		|| !weight || Number(weight) <= 0 || Number(weight) >= 100000 || !optional(input.note, 500)
		|| (key !== null && (key !== pureKey || stock !== null)) || ((stock ?? key) === null) !== (movement === null) || (stock !== null && !uuid.test(stock)) || (movement !== null && !uuid.test(movement))) throw new Error('Invalid result');
	return locked(pool, async (client) => {
		// Fine gold chosen by its key: its stock item is made when it does not exist yet.
		if (key) { await ensureCatalogItems(client, actor, [key]); stock = (await client.query('SELECT id FROM stock_items WHERE catalog_key = $1', [key])).rows[0].id as string; }
		const handover = (await client.query(`SELECT h.number, (h.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS created_on,
			EXISTS (SELECT 1 FROM processing_handover_cancellations c WHERE c.handover_id = h.id) AS cancelled FROM processing_handovers h WHERE h.id = $1`, [input.handoverId])).rows[0];
		if (!handover) throw new Error('Handover unavailable');
		const saved = (await client.query(`SELECT r.finished_on::text AS finished_on, r.fine_weight_grams = $2::numeric AS same_weight, r.note, m.item_id
			FROM processing_handover_results r LEFT JOIN stock_movements m ON m.id = r.stock_movement_id WHERE r.handover_id = $1`, [input.handoverId, weight])).rows[0];
		if (saved) {
			if (saved.finished_on !== input.finishedOn || !saved.same_weight || saved.note !== clean(input.note) || (saved.item_id ?? null) !== (stock?.toLowerCase() ?? null)) throw new Error('Result recorded');
			return getProcessingHandover(client, input.handoverId);
		}
		if (handover.cancelled) throw new Error('Handover cancelled');
		if (input.finishedOn < handover.created_on || input.finishedOn > await jakartaToday(client)) throw new Error('Invalid finish date');
		if (stock) {
			const updated = (await client.query(`UPDATE stock_items SET balance = trim_scale(balance + $2::numeric), version = version + 1
				WHERE id = $1 AND (catalog_key = 'pure' OR (catalog_key IS NULL AND ${gramItem})) RETURNING balance::text AS balance, version::text AS version`, [stock, weight])).rows[0];
			if (!updated) throw new Error('Stock unavailable');
			await client.query(`INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence, handover_id)
				VALUES ($1, $2, $3, 'in', $4::numeric, $5, $6::numeric, $7::bigint, $8)`, [movement, stock, actor, weight, `Hasil pengolahan ${handover.number}`, updated.balance, updated.version, input.handoverId]);
		}
		await client.query(`INSERT INTO processing_handover_results (handover_id, finished_on, fine_weight_grams, note, stock_movement_id, actor_id) VALUES ($1, $2::date, $3::numeric, $4, $5, $6)`,
			[input.handoverId, input.finishedOn, weight, clean(input.note), movement, actor]);
		return getProcessingHandover(client, input.handoverId);
	});
}

/** Cancels a handover without a result; its items return to the store. Cancelling again returns it. */
export async function cancelProcessingHandover(pool: Pool, actor: string, id: string, reason: string) {
	if (!uuid.test(id) || !text(reason, 500, 3)) throw new Error('Invalid cancellation');
	return locked(pool, async (client) => {
		const handover = (await client.query(`SELECT EXISTS (SELECT 1 FROM processing_handover_results r WHERE r.handover_id = h.id) AS done,
			EXISTS (SELECT 1 FROM processing_handover_cancellations c WHERE c.handover_id = h.id) AS cancelled FROM processing_handovers h WHERE h.id = $1`, [id])).rows[0];
		if (!handover) throw new Error('Handover unavailable');
		if (handover.done) throw new Error('Result recorded');
		if (!handover.cancelled) await client.query('INSERT INTO processing_handover_cancellations (handover_id, reason, actor_id) VALUES ($1, $2, $3)', [id, reason.trim(), actor]);
		return getProcessingHandover(client, id);
	});
}

/** Totals of a list of items (weight, estimate, amount), exact. */
export function handoverTotals(items: { weight_grams: string; estimate_grams: string; amount_rupiah: string }[]) {
	return { weight: sumDecimals(items.map((item) => item.weight_grams)), estimate: sumDecimals(items.map((item) => item.estimate_grams)), amount: items.reduce((total, item) => total + BigInt(item.amount_rupiah), 0n).toString() };
}
