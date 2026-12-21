import type { Pool } from 'pg';
import { otherQuantity, plainQuantity, quantityPatternFor } from '../stock-quantity';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createStockItem(pool: Pool, actor: string, id: string, name: string, unit: string) {
	if (!uuid.test(id) || typeof name !== 'string' || typeof unit !== 'string' || !name.trim() || name.trim().length > 200 || !unit.trim() || unit.trim().length > 40) throw new Error('Invalid item');
	// Two items may not share a name (case and outer spaces ignored); a replay of the same request returns the item.
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('stock-item-names', 0))");
		if ((await client.query('SELECT 1 FROM stock_items WHERE lower(btrim(name)) = lower($1) AND id <> $2', [name.trim(), id])).rowCount) throw new Error('Item name exists');
		const result = await client.query(`INSERT INTO stock_items (id, name, unit, created_by) VALUES ($1, $2, $3, $4)
			ON CONFLICT (id) DO UPDATE SET id = stock_items.id
			WHERE stock_items.name = $2 AND stock_items.unit = $3 AND stock_items.created_by = $4
			RETURNING id, name, unit, trim_scale(balance)::text AS balance`, [id, name.trim(), unit.trim(), actor]);
		if (!result.rowCount) throw new Error('Item request unavailable');
		await client.query('COMMIT');
		return result.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Barang lain: the items outside the Harga acuan catalog (logam mulia sizes and fine gold are listed by stockCatalog).
export async function listStockItems(pool: Pool, after: string | null) {
	if (after !== null && !uuid.test(after)) throw new Error('Invalid cursor');
	const result = await pool.query(`SELECT id, name, unit, trim_scale(balance)::text AS balance FROM stock_items
		WHERE catalog_key IS NULL AND ($1::uuid IS NULL OR (created_at, id) < (SELECT created_at, id FROM stock_items WHERE id = $1))
		ORDER BY created_at DESC, id DESC LIMIT 21`, [after]);
	const items = result.rows.slice(0, 20);
	return { items, nextCursor: result.rows.length > 20 ? items[19].id : null };
}

export async function getStockItem(pool: Pool, id: string) {
	if (!uuid.test(id)) throw new Error('Invalid item');
	return (await pool.query('SELECT id, name, unit, trim_scale(balance)::text AS balance, catalog_key FROM stock_items WHERE id = $1', [id])).rows[0] ?? null;
}

export async function previewStockAdjustment(pool: Pool, itemId: string, direction: string, quantity: string) {
	if (!uuid.test(itemId) || !['in', 'out'].includes(direction) || typeof quantity !== 'string' || !otherQuantity.test(quantity) || !/[1-9]/.test(quantity)) throw new Error('Invalid movement');
	const result = await pool.query(`SELECT trim_scale(balance)::text AS current_balance, version::text AS version,
		trim_scale(balance + CASE WHEN $2 = 'in' THEN $3::numeric ELSE -$3::numeric END)::text AS resulting_balance,
		balance + CASE WHEN $2 = 'in' THEN $3::numeric ELSE -$3::numeric END >= 0 AS allowed FROM stock_items WHERE id = $1 AND catalog_key IS NULL`, [itemId, direction, plainQuantity(quantity)]);
	return result.rows[0] ?? null;
}

export async function adjustStock(pool: Pool, actor: string, id: string, itemId: string, direction: string, quantity: string, reason: string, expectedVersion: string | null = null) {
	if (!uuid.test(id) || !uuid.test(itemId) || !['in', 'out'].includes(direction) || typeof quantity !== 'string' || !otherQuantity.test(quantity) || !/[1-9]/.test(quantity) || typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500 || (expectedVersion !== null && (typeof expectedVersion !== 'string' || !/^\d{1,18}$/.test(expectedVersion)))) throw new Error('Invalid movement');
	const amount = plainQuantity(quantity), note = reason.trim();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`stock-movement:${id.toLowerCase()}`]);
		if ((await client.query('SELECT 1 FROM stock_movement_cancellations WHERE id = $1', [id])).rowCount) throw new Error('Movement cancelled');
		const existing = await client.query(`SELECT item_id, actor_id, direction, quantity = $2::numeric AS same_quantity, reason, resulting_balance::text AS balance FROM stock_movements WHERE id = $1`, [id, amount]);
		if (existing.rowCount) {
			const saved = existing.rows[0];
			if (saved.item_id !== itemId.toLowerCase() || saved.actor_id !== actor || saved.direction !== direction || !saved.same_quantity || saved.reason !== note) throw new Error('Movement request unavailable');
			await client.query('COMMIT'); return { id, balance: saved.balance };
		}
		const updated = await client.query(`UPDATE stock_items SET balance = trim_scale(balance + CASE WHEN $2 = 'in' THEN $3::numeric ELSE -$3::numeric END), version = version + 1
			WHERE id = $1 AND catalog_key IS NULL AND ($4::bigint IS NULL OR version = $4::bigint) AND balance + CASE WHEN $2 = 'in' THEN $3::numeric ELSE -$3::numeric END >= 0 RETURNING balance::text AS balance, version::text AS version`, [itemId, direction, amount, expectedVersion]);
		if (!updated.rowCount) throw new Error('Stock unavailable or insufficient');
		await client.query('INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence) VALUES ($1, $2, $3, $4, $5::numeric, $6, $7::numeric, $8::bigint)', [id, itemId, actor, direction, amount, note, updated.rows[0].balance, updated.rows[0].version]);
		await client.query('COMMIT'); return { id, balance: updated.rows[0].balance };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function resolveStockMovement(pool: Pool, actor: string, id: string, itemId: string) {
	if (!uuid.test(id) || !uuid.test(itemId)) throw new Error('Invalid movement');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`stock-movement:${id.toLowerCase()}`]);
		const saved = await client.query('SELECT item_id, actor_id FROM stock_movements WHERE id = $1', [id]);
		if (saved.rowCount) {
			if (saved.rows[0].item_id !== itemId.toLowerCase() || saved.rows[0].actor_id !== actor) throw new Error('Movement unavailable');
			await client.query('COMMIT'); return 'saved';
		}
		const cancelled = await client.query(`INSERT INTO stock_movement_cancellations (id, item_id, actor_id) VALUES ($1, $2, $3)
			ON CONFLICT (id) DO UPDATE SET id = stock_movement_cancellations.id
			WHERE stock_movement_cancellations.item_id = $2 AND stock_movement_cancellations.actor_id = $3 RETURNING id`, [id, itemId, actor]);
		if (!cancelled.rowCount) throw new Error('Movement unavailable');
		await client.query('COMMIT'); return 'cancelled';
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function previewStockCorrection(pool: Pool, itemId: string, originalId: string, quantity: string) {
	if (!uuid.test(itemId) || !uuid.test(originalId) || typeof quantity !== 'string' || !otherQuantity.test(quantity) || !/[1-9]/.test(quantity)) throw new Error('Invalid correction');
	const result = await pool.query(`SELECT trim_scale(s.balance)::text AS current_balance, s.version::text AS version, trim_scale(m.quantity)::text AS original_quantity, m.direction, s.catalog_key,
		trim_scale(s.balance + CASE WHEN m.direction = 'in' THEN $3::numeric - m.quantity ELSE m.quantity - $3::numeric END)::text AS resulting_balance,
		(s.balance + CASE WHEN m.direction = 'in' THEN $3::numeric - m.quantity ELSE m.quantity - $3::numeric END >= 0 AND m.quantity <> $3::numeric) AS allowed
		FROM stock_items s JOIN stock_movements m ON m.item_id = s.id WHERE s.id = $1 AND m.id = $2 AND m.ticket_id IS NULL AND m.handover_id IS NULL
		AND NOT EXISTS (SELECT 1 FROM stock_corrections c WHERE c.original_id = m.id OR c.reversal_id = m.id)`, [itemId, originalId, plainQuantity(quantity)]);
	const row = result.rows[0];
	// Logam mulia is corrected in whole keping, fine gold in gram up to 4 decimals.
	if (row && !quantityPatternFor(row.catalog_key).test(quantity)) throw new Error('Invalid correction');
	if (row) delete row.catalog_key;
	return row ?? null;
}

export async function correctStockMovement(pool: Pool, actor: string, input: { id: string; itemId: string; originalId: string; reversalId: string; replacementId: string; quantity: string; reason: string; expectedVersion: string }) {
	const { id, itemId, originalId, reversalId, replacementId, quantity, reason, expectedVersion } = input;
	if (![id, itemId, originalId, reversalId, replacementId].every(value => uuid.test(value)) || new Set([id, originalId, reversalId, replacementId].map(value => value.toLowerCase())).size !== 4 || typeof quantity !== 'string' || !otherQuantity.test(quantity) || !/[1-9]/.test(quantity) || typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500 || typeof expectedVersion !== 'string' || !/^\d{1,18}$/.test(expectedVersion)) throw new Error('Invalid correction');
	const amount = plainQuantity(quantity), note = reason.trim(), client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`stock-correction:${id.toLowerCase()}`]);
		if ((await client.query('SELECT 1 FROM stock_correction_cancellations WHERE id = $1', [id])).rowCount) throw new Error('Correction cancelled');
		const existing = await client.query('SELECT *, replacement_quantity = $2::numeric AS same_quantity FROM stock_corrections WHERE id = $1', [id, amount]);
		if (existing.rowCount) {
			const c = existing.rows[0];
			if (c.item_id !== itemId.toLowerCase() || c.original_id !== originalId.toLowerCase() || c.reversal_id !== reversalId.toLowerCase() || c.replacement_id !== replacementId.toLowerCase() || c.actor_id !== actor || !c.same_quantity || c.reason !== note || c.expected_version !== expectedVersion) throw new Error('Correction unavailable');
			await client.query('COMMIT'); return { id };
		}
		const item = await client.query('SELECT id, catalog_key, version::text AS version FROM stock_items WHERE id = $1 FOR UPDATE', [itemId]);
		if (!item.rowCount || item.rows[0].version !== expectedVersion) throw new Error('Stock unavailable or changed');
		if (!quantityPatternFor(item.rows[0].catalog_key).test(quantity)) throw new Error('Invalid correction');
		const original = await client.query(`SELECT m.direction, m.quantity::text AS quantity, m.quantity = $3::numeric AS unchanged FROM stock_movements m
			WHERE m.id = $1 AND m.item_id = $2 AND m.ticket_id IS NULL AND m.handover_id IS NULL AND NOT EXISTS (SELECT 1 FROM stock_corrections c WHERE c.original_id = m.id OR c.reversal_id = m.id)`, [originalId, itemId, amount]);
		if (!original.rowCount || original.rows[0].unchanged) throw new Error('Movement unavailable or unchanged');
		const previous = original.rows[0];
		const final = await client.query(`SELECT balance + CASE WHEN $2 = 'in' THEN $3::numeric - $4::numeric ELSE $4::numeric - $3::numeric END >= 0 AS allowed FROM stock_items WHERE id = $1`, [itemId, previous.direction, amount, previous.quantity]);
		if (!final.rows[0].allowed) throw new Error('Insufficient stock');
		const reversal = { id: reversalId, direction: previous.direction === 'in' ? 'out' : 'in', quantity: previous.quantity };
		const replacement = { id: replacementId, direction: previous.direction, quantity: amount };
		for (const movement of previous.direction === 'in' ? [replacement, reversal] : [reversal, replacement]) {
			const updated = await client.query(`UPDATE stock_items SET balance = trim_scale(balance + CASE WHEN $2 = 'in' THEN $3::numeric ELSE -$3::numeric END), version = version + 1
				WHERE id = $1 AND balance + CASE WHEN $2 = 'in' THEN $3::numeric ELSE -$3::numeric END >= 0 RETURNING balance::text, version::text`, [itemId, movement.direction, movement.quantity]);
			if (!updated.rowCount) throw new Error('Insufficient stock');
			await client.query('INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence) VALUES ($1, $2, $3, $4, $5::numeric, $6, $7::numeric, $8::bigint)', [movement.id, itemId, actor, movement.direction, movement.quantity, note, updated.rows[0].balance, updated.rows[0].version]);
		}
		await client.query('INSERT INTO stock_corrections (id, item_id, original_id, reversal_id, replacement_id, actor_id, replacement_quantity, reason, expected_version) VALUES ($1, $2, $3, $4, $5, $6, $7::numeric, $8, $9::bigint)', [id, itemId, originalId, reversalId, replacementId, actor, amount, note, expectedVersion]);
		await client.query('COMMIT'); return { id };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function resolveStockCorrection(pool: Pool, actor: string, id: string, itemId: string) {
	if (!uuid.test(id) || !uuid.test(itemId)) throw new Error('Invalid correction');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`stock-correction:${id.toLowerCase()}`]);
		const saved = await client.query('SELECT item_id, actor_id FROM stock_corrections WHERE id = $1', [id]);
		if (saved.rowCount) {
			if (saved.rows[0].item_id !== itemId.toLowerCase() || saved.rows[0].actor_id !== actor) throw new Error('Correction unavailable');
			await client.query('COMMIT'); return 'saved';
		}
		const cancelled = await client.query(`INSERT INTO stock_correction_cancellations (id, item_id, actor_id) VALUES ($1, $2, $3)
			ON CONFLICT (id) DO UPDATE SET id = stock_correction_cancellations.id
			WHERE stock_correction_cancellations.item_id = $2 AND stock_correction_cancellations.actor_id = $3 RETURNING id`, [id, itemId, actor]);
		if (!cancelled.rowCount) throw new Error('Correction unavailable');
		await client.query('COMMIT'); return 'cancelled';
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// History filters: one kind, or every correction (its reversal and its replacement) together.
export const historyKinds: Record<string, string[]> = { stock_in: ['stock_in'], count: ['count'], stock_out: ['stock_out'], sale: ['sale'], processing: ['processing'], correction: ['reversal', 'replacement'], manual: ['manual'] };

// What a movement was, from what it points at: a sale, a processing handover, a stock batch, a correction, or a manual entry.
export const movementKindSql = `CASE WHEN m.ticket_id IS NOT NULL THEN 'sale' WHEN m.handover_id IS NOT NULL THEN 'processing' WHEN m.batch_id IS NOT NULL THEN (SELECT CASE b.mode WHEN 'in' THEN 'stock_in' WHEN 'out' THEN 'stock_out' ELSE 'count' END FROM stock_batches b WHERE b.id = m.batch_id) WHEN EXISTS (SELECT 1 FROM stock_corrections c WHERE c.reversal_id = m.id) THEN 'reversal' WHEN EXISTS (SELECT 1 FROM stock_corrections c WHERE c.replacement_id = m.id) THEN 'replacement' ELSE 'manual' END`;

export async function stockHistory(pool: Pool, itemId: string, after: string | null, kind: string | null = null) {
	if (!uuid.test(itemId) || (after !== null && !uuid.test(after)) || (kind !== null && !historyKinds[kind])) throw new Error('Invalid history');
	const result = await pool.query(`SELECT * FROM (SELECT m.id, m.sequence, m.direction, trim_scale(m.quantity)::text AS quantity, m.reason, trim_scale(m.resulting_balance)::text AS balance,
		${movementKindSql} AS kind,
		EXISTS (SELECT 1 FROM stock_corrections c WHERE c.original_id = m.id) AS corrected,
		(SELECT c.original_id FROM stock_corrections c WHERE c.reversal_id = m.id OR c.replacement_id = m.id LIMIT 1) AS correction_original_id,
		m.created_at::text AS created_at, u.name AS actor_name FROM stock_movements m JOIN "user" u ON u.id = m.actor_id
		WHERE m.item_id = $1 AND ($2::uuid IS NULL OR m.sequence < (SELECT sequence FROM stock_movements WHERE id = $2 AND item_id = $1))) h
		WHERE $3::text[] IS NULL OR h.kind = ANY($3::text[])
		ORDER BY h.sequence DESC LIMIT 21`, [itemId, after, kind ? historyKinds[kind] : null]);
	for (const row of result.rows) delete row.sequence;
	const movements = result.rows.slice(0, 20);
	return { movements, nextCursor: result.rows.length > 20 ? movements[19].id : null };
}
