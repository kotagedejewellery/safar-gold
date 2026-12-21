import type { Pool, PoolClient } from 'pg';
import { currentReferenceFormula } from './reference-prices';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const catalogKey = /^(lm:[0-9]{1,5}(\.[0-9])?|pure)$/;
/** Logam mulia is counted in whole keping; fine gold in gram, up to 4 decimals. */
const wholeCount = /^\d{1,6}$/, gramCount = /^\d{1,6}(?:[.,]\d{1,4})?$/;

export const pureKey = 'pure';
export const lmKey = (weight: string) => `lm:${weight}`;
const keyWeight = (key: string) => key.slice(3);
/** The stock item a catalog key stands for: "Logam mulia 0,5 gram" in keping, or "Emas murni" in gram. */
export const catalogItem = (key: string) => (key === pureKey ? { name: 'Emas murni', unit: 'gram' } : { name: `Logam mulia ${keyWeight(key).replace('.', ',')} gram`, unit: 'keping' });

export type CatalogRow = { key: string; kind: 'lm' | 'pure'; weight: string | null; name: string; unit: string; item_id: string | null; balance: string; version: string; price: string | null; in_price_list: boolean };

/**
 * Prices of the latest publication: logam mulia sell per keping by weight, logam mulia buyback per gram by row id, and
 * the fine-gold (K24 99,99%) buyback per gram. Empty before the first daily-sheet publication.
 */
export async function sellPrices(pool: Pool | PoolClient) {
	const row = (await pool.query('SELECT published_at::text AS published_at, price_table FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1')).rows[0];
	const list = <T>(value: unknown): T[] => (Array.isArray(value) ? value : []);
	const sell = list<{ weight: string; amount: string }>(row?.price_table?.sell);
	const buyback = list<{ id: string; perGram: string }>(row?.price_table?.buyback);
	const pure = list<{ key: string; amount: string }>(row?.price_table?.jewelry).find((entry) => entry.key === 'jewelry:pure');
	return { published_at: (row?.published_at ?? null) as string | null, byWeight: new Map(sell.map((entry) => [entry.weight, entry.amount])),
		buybackById: new Map(buyback.map((entry) => [entry.id, entry.perGram])), purePerGram: (pure?.amount ?? null) as string | null };
}

/**
 * Stock as Harga acuan lists it: one row per logam mulia size of the formula in force (smallest first) with its
 * balance in keping and the latest sell price, then sizes no longer in the list that still have an item, then fine
 * gold. A size without a stock item yet shows balance 0 and version 0; its item is made when stock is first saved.
 */
export async function stockCatalog(pool: Pool) {
	const weights = (await currentReferenceFormula(pool)).parameters.weights;
	const prices = await sellPrices(pool);
	const items = (await pool.query(`SELECT id, catalog_key, name, unit, trim_scale(balance)::text AS balance, version::text AS version FROM stock_items WHERE catalog_key IS NOT NULL`)).rows as { id: string; catalog_key: string; name: string; unit: string; balance: string; version: string }[];
	const byKey = new Map(items.map((item) => [item.catalog_key, item]));
	const sizes = [...new Set([...weights, ...items.filter((item) => item.catalog_key.startsWith('lm:')).map((item) => keyWeight(item.catalog_key))])].sort((a, b) => Number(a) - Number(b));
	const row = (key: string, weight: string | null): CatalogRow => {
		const item = byKey.get(key), fallback = catalogItem(key);
		return { key, kind: weight === null ? 'pure' : 'lm', weight, name: item?.name ?? fallback.name, unit: item?.unit ?? fallback.unit, item_id: item?.id ?? null, balance: item?.balance ?? '0', version: item?.version ?? '0',
			price: weight === null ? null : prices.byWeight.get(weight) ?? null, in_price_list: weight === null || weights.includes(weight) };
	};
	return { rows: [...sizes.map((weight) => row(lmKey(weight), weight)), row(pureKey, null)], published_at: prices.published_at, pure_price: prices.purePerGram };
}

/**
 * The logam mulia buyback rows of the formula in force (RM 1-2 gr, …, Retro, Lainnya), in its order, with the latest
 * published price per gram (null when the latest publication has no price for the row). The CS picks one for an item
 * a customer sells in the logam mulia lane; Barang masuk groups by them.
 */
export async function buybackCategories(pool: Pool) {
	const rows: { id: string; label: string }[] = (await currentReferenceFormula(pool)).parameters.buybackRows;
	const prices = await sellPrices(pool);
	return rows.map((row) => ({ key: row.id, label: row.label.trim(), per_gram: prices.buybackById.get(row.id) ?? null }));
}

/** The latest stock-ins, counts and fine-gold removals, newest first: what was saved, by whom, and how many rows moved. */
export async function recentStockBatches(pool: Pool, limit = 5) {
	return (await pool.query(`SELECT b.id, b.mode, b.reason, b.created_at::text AS created_at, u.name AS actor_name, jsonb_array_length(b.lines) AS line_count,
		(SELECT count(*)::int FROM stock_movements m WHERE m.batch_id = b.id) AS changed,
		(SELECT bool_and(l->>'key' = 'pure') FROM jsonb_array_elements(b.lines) l) AS pure_only
		FROM stock_batches b JOIN "user" u ON u.id = b.actor_id ORDER BY b.created_at DESC, b.id DESC LIMIT $1`, [limit])).rows;
}

/** Makes the stock items of these catalog keys when they do not exist yet (by the given admin), inside the caller's transaction. */
export async function ensureCatalogItems(client: PoolClient, actor: string, keys: string[]) {
	if (!keys.length) return;
	const made = keys.map(catalogItem);
	await client.query(`INSERT INTO stock_items (id, name, unit, created_by, catalog_key)
		SELECT gen_random_uuid(), t.name, t.unit, $4, t.key FROM unnest($1::text[], $2::text[], $3::text[]) AS t(key, name, unit)
		ON CONFLICT (catalog_key) WHERE catalog_key IS NOT NULL DO NOTHING`, [keys, made.map((item) => item.name), made.map((item) => item.unit), actor]);
}

export type BatchLine = { key: string; quantity: string; expectedVersion: string };
export type BatchInput = { id: string; mode: string; reason: string; lines: BatchLine[] };

/**
 * Saves a stock-in ("in": each quantity is added), a physical count ("count": each quantity is what is on hand, and
 * the difference is moved) or a fine-gold removal ("out": fine gold only, never more than is held) over catalog rows, as one batch with one movement per changed row. Each
 * row must still be at the version the admin reviewed, else nothing is saved ("Stock changed"). A retry of the same
 * batch returns it; a different batch under the same id is refused.
 */
export async function saveStockBatch(pool: Pool, actor: string, input: BatchInput) {
	const mode = input?.mode, reason = typeof input?.reason === 'string' ? input.reason.trim() : '';
	if (!uuid.test(input?.id ?? '') || (mode !== 'in' && mode !== 'count' && mode !== 'out') || reason.length < 3 || reason.length > 500 || !Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 100) throw new Error('Invalid batch');
	const lines = input.lines.map((line) => {
		if (!line || typeof line.key !== 'string' || !catalogKey.test(line.key) || typeof line.quantity !== 'string' || typeof line.expectedVersion !== 'string' || !/^\d{1,18}$/.test(line.expectedVersion)) throw new Error('Invalid batch');
		const quantity = line.quantity.trim().replace(',', '.');
		// Only fine gold leaves through a batch; logam mulia leaves through sales.
		if (!(line.key === pureKey ? gramCount : wholeCount).test(quantity) || (mode !== 'count' && !/[1-9]/.test(quantity)) || (mode === 'out' && line.key !== pureKey)) throw new Error('Invalid batch');
		return { key: line.key, quantity, expectedVersion: line.expectedVersion };
	});
	if (new Set(lines.map((line) => line.key)).size !== lines.length) throw new Error('Invalid batch');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('stock-batches', 0))");
		const saved = (await client.query('SELECT mode, reason, lines, actor_id FROM stock_batches WHERE id = $1', [input.id])).rows[0];
		if (saved) {
			if (saved.mode !== mode || saved.reason !== reason || saved.actor_id !== actor || JSON.stringify(saved.lines.map((line: BatchLine) => ({ key: line.key, quantity: line.quantity, expectedVersion: line.expectedVersion }))) !== JSON.stringify(lines)) throw new Error('Batch unavailable');
			const changed = (await client.query('SELECT count(*)::int AS n FROM stock_movements WHERE batch_id = $1', [input.id])).rows[0].n as number;
			await client.query('COMMIT');
			return { id: input.id, changed };
		}
		// A size may be stocked when the price list has it, or when it already has an item (a size taken off the list).
		const weights = (await currentReferenceFormula(client as unknown as Pool)).parameters.weights;
		const known = new Set((await client.query('SELECT catalog_key FROM stock_items WHERE catalog_key = ANY($1::text[])', [lines.map((line) => line.key)])).rows.map((row) => row.catalog_key));
		if (lines.some((line) => line.key !== pureKey && !known.has(line.key) && !weights.includes(keyWeight(line.key)))) throw new Error('Invalid batch');
		await ensureCatalogItems(client, actor, lines.map((line) => line.key).filter((key) => !known.has(key)));
		// Rows are locked in id order, so two batches over the same sizes cannot deadlock.
		const items = (await client.query('SELECT id, catalog_key, version::text AS version FROM stock_items WHERE catalog_key = ANY($1::text[]) ORDER BY id FOR UPDATE', [lines.map((line) => line.key)])).rows as { id: string; catalog_key: string; version: string }[];
		const byKey = new Map(items.map((item) => [item.catalog_key, item]));
		if (lines.some((line) => byKey.get(line.key)?.version !== line.expectedVersion)) throw new Error('Stock changed');
		// What leaves cannot exceed what is held (the version check above means it is the balance the admin reviewed).
		if (mode === 'out' && (await client.query('SELECT bool_or(s.balance < t.q) AS short FROM stock_items s JOIN unnest($1::uuid[], $2::numeric[]) AS t(id, q) ON t.id = s.id',
			[lines.map((line) => byKey.get(line.key)!.id), lines.map((line) => line.quantity)])).rows[0].short) throw new Error('Stock insufficient');
		await client.query('INSERT INTO stock_batches (id, mode, reason, lines, actor_id) VALUES ($1, $2, $3, $4::jsonb, $5)', [input.id, mode, reason, JSON.stringify(lines), actor]);
		let changed = 0;
		for (const line of lines) {
			const target = mode === 'in' ? 'trim_scale(s.balance + $2::numeric)' : mode === 'out' ? 'trim_scale(s.balance - $2::numeric)' : 'trim_scale($2::numeric)';
			const updated = (await client.query(`WITH before AS (SELECT balance AS old FROM stock_items WHERE id = $1)
				UPDATE stock_items s SET balance = ${target}, version = s.version + 1 FROM before WHERE s.id = $1 AND ${target} <> before.old
				RETURNING s.balance::text AS balance, s.version::text AS version, (s.balance - before.old)::text AS change`, [byKey.get(line.key)!.id, line.quantity])).rows[0];
			if (!updated) continue;
			const out = updated.change.startsWith('-');
			await client.query(`INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence, batch_id)
				VALUES (gen_random_uuid(), $1, $2, $3, $4::numeric, $5, $6::numeric, $7::bigint, $8)`,
				[byKey.get(line.key)!.id, actor, out ? 'out' : 'in', out ? updated.change.slice(1) : updated.change, reason, updated.balance, updated.version, input.id]);
			changed += 1;
		}
		await client.query('COMMIT');
		return { id: input.id, changed };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
