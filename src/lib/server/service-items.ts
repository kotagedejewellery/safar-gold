import type { Pool } from 'pg';
import { advanceStage } from './service-stage';
import { paidSql, refuseWhenPaid } from './payment-lock';
import { buybackCategories, sellPrices } from './stock-catalog';
import { fixSessionPublication, sessionPublication } from './item-pricing';
import type { PoolClient } from 'pg';
import { plainQuantity } from '../stock-quantity';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const quantityPattern = /^\d{1,7}(?:[.,]\d{1,6})?$/;

/**
 * What open sessions hold of a stock item (SQL, `k` the stock item): the items of the session named by `ticket`, and the
 * items of every other session not yet completed or cancelled that is of today (WIB) or already paid, so two customers
 * cannot be promised the same keping. An unpaid session left open from an earlier day holds nothing; a paid one holds
 * its items until the CS completes it. `except` leaves one item out (a replayed request).
 */
export const heldStockSql = (ticket: string, except: string | null = null) => `COALESCE((SELECT sum(i.quantity) FROM service_items i
	JOIN service_sessions s ON s.ticket_id = i.ticket_id JOIN queue_tickets t ON t.id = i.ticket_id
	WHERE i.stock_item_id = k.id AND i.removed_at IS NULL${except ? ` AND i.id <> ${except}` : ''}
	AND (i.ticket_id = ${ticket} OR (s.completed_at IS NULL AND s.cancelled_at IS NULL AND (t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date OR ${paidSql('i.ticket_id')})))), 0)`;

export async function listServiceItems(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT i.id, i.description, i.stock_item_id, i.quantity::text AS quantity, k.unit, i.buyback_key, i.buyback_label,
		 CASE WHEN k.catalog_key LIKE 'lm:%' THEN substr(k.catalog_key, 4) END AS lm_weight FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id
		 LEFT JOIN stock_items k ON k.id = i.stock_item_id
		 WHERE i.ticket_id = $1 AND s.owner_id = $2 AND i.removed_at IS NULL ORDER BY i.created_at, i.id`, [ticketId, ownerId]
	);
	return result.rows;
}

// What the CS can sell when the customer buys: stock items with a balance. Logam mulia sizes of Harga acuan come
// first, smallest first, with the sell price per keping (of the session's publication when a session is named,
// otherwise the latest), then the other items by name. The amount of a logam mulia item follows that price. The
// balance shown is what other open sessions of today do not hold (heldStockSql); the page takes off its own items.
export async function saleStockItems(pool: Pool, ticketId: string | null = null) {
	const session = ticketId && uuid.test(ticketId) ? ticketId : null;
	const result = await pool.query(`SELECT k.id, k.name, k.unit, k.catalog_key,
		trim_scale(GREATEST(0, k.balance - (${heldStockSql('$1::uuid')} - COALESCE((SELECT sum(i.quantity) FROM service_items i WHERE i.ticket_id = $1::uuid AND i.stock_item_id = k.id AND i.removed_at IS NULL), 0))))::text AS balance
		FROM stock_items k WHERE k.balance > 0
		ORDER BY k.catalog_key IS NULL OR k.catalog_key NOT LIKE 'lm:%', CASE WHEN k.catalog_key LIKE 'lm:%' THEN substring(k.catalog_key FROM 4)::numeric END, lower(k.name), k.id LIMIT 500`, [session]);
	const prices = await sellPrices(pool);
	if (session) {
		const sell = (await sessionPublication(pool, session))?.price_table?.sell;
		if (Array.isArray(sell)) prices.byWeight = new Map(sell.map((entry) => [entry.weight, entry.amount]));
	}
	return (result.rows as { id: string; name: string; unit: string; balance: string; catalog_key: string | null }[])
		.map((row) => ({ ...row, price: row.catalog_key?.startsWith('lm:') ? prices.byWeight.get(row.catalog_key.slice(3)) ?? null : null }));
}

// When the customer buys, an item is a stock item and a quantity (its description is the stock name with the
// quantity, kept with the transaction versions and documents). The quantities chosen in the session may not exceed
// the balance; the stock itself leaves only when the paid service is completed (see deductSoldStock). Otherwise the
// CS types the item as before, and stock is refused.
export async function addServiceItem(pool: Pool, ticketId: string, ownerId: string, id: string, description: string, stock: { itemId: string; quantity: string } | null = null, buybackKey: string | null = null) {
	if (!uuid.test(ticketId) || !uuid.test(id) || typeof description !== 'string' || description.length > 200) throw new Error('Invalid item');
	if (buybackKey !== null && (typeof buybackKey !== 'string' || !/^[a-z0-9-]{1,30}$/.test(buybackKey))) throw new Error('Invalid item');
	if (stock !== null && (!stock || typeof stock.itemId !== 'string' || !uuid.test(stock.itemId) || typeof stock.quantity !== 'string' || !quantityPattern.test(stock.quantity) || !/[1-9]/.test(stock.quantity))) throw new Error('Invalid item');
	// The item and the stage it starts commit together; a replayed request (same id) leaves the stage alone.
	const client = await pool.connect();
	try {
	await client.query('BEGIN');
	await refuseWhenPaid(client, ticketId);
	const session = await client.query('SELECT transaction_intent FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE', [ticketId, ownerId]);
	if (!session.rows.length) throw new Error('Item unavailable');
	const buys = session.rows[0].transaction_intent === 'customer_buys';
	let text = description.trim(), stockId: string | null = null, quantity: string | null = null;
	if (buys) {
		if (!stock) throw new Error('Stock item required');
		quantity = plainQuantity(stock.quantity); stockId = stock.itemId.toLowerCase();
		text = await stockLineText(client, ticketId, id, stockId, quantity);
		// The session's prices are fixed with its first item, so the amounts follow one Harga acuan publication.
		await fixSessionPublication(client, ticketId);
	} else if (stock || !text) throw new Error('Invalid item');
	// A logam mulia item the customer sells carries the Harga acuan buyback row it is bought under (RM 3-5 gr, Retro,
	// …), which gives its price; the row's label is kept as it reads now.
	let buybackLabel: string | null = null;
	const lane = (await client.query('SELECT lane FROM queue_tickets WHERE id = $1', [ticketId])).rows[0]?.lane;
	if (!buys && lane === 'lm' && buybackKey === null) throw new Error('Buyback category required');
	if (buybackKey !== null) {
		buybackLabel = (await buybackCategories(pool)).find((row) => row.key === buybackKey)?.label ?? null;
		if (buys || lane !== 'lm' || !buybackLabel) throw new Error('Invalid item');
	}
	const result = await client.query(
		`INSERT INTO service_items (id, ticket_id, description, stock_item_id, quantity, buyback_key, buyback_label)
		 VALUES ($1, $2, $3, $4::uuid, $5::numeric, $6, $7)
		 ON CONFLICT (id) DO UPDATE SET id = service_items.id
		 WHERE service_items.ticket_id = $2 AND service_items.description = $3
		   AND service_items.stock_item_id IS NOT DISTINCT FROM $4::uuid AND service_items.quantity IS NOT DISTINCT FROM $5::numeric
		   AND service_items.buyback_key IS NOT DISTINCT FROM $6 AND service_items.removed_at IS NULL
		 RETURNING id, description, (xmax = 0) AS created`, [id, ticketId, text, stockId, quantity, buybackKey, buybackLabel]
	);
	if (!result.rows.length) throw new Error('Item unavailable');
	const { created, ...item } = result.rows[0];
	if (created) await advanceStage(client, ticketId, ownerId, 'inspection');
	await client.query('COMMIT');
	return item;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

/**
 * The description of a stock item sold in a session ("Logam mulia 5 gram, 2 keping"), once the quantities held by open
 * sessions (heldStockSql), this one included, fit the balance; a replayed item (same id) is not counted again. Logam
 * mulia is sold in whole keping. The stock row is locked before counting, so two items added at once, in one session or
 * two, cannot both take the last unit.
 */
export async function stockLineText(client: PoolClient, ticketId: string, id: string, stockId: string, quantity: string) {
	const replay = await client.query('SELECT 1 FROM service_items WHERE id = $1', [id]);
	// Locked in its own statement, so the count below sees the items of a session that committed while this waited.
	await client.query('SELECT 1 FROM stock_items WHERE id = $1 FOR NO KEY UPDATE', [stockId]);
	const found = await client.query(`SELECT k.name, k.unit, k.catalog_key, trim_scale($2::numeric)::text AS quantity,
		k.balance - ${heldStockSql('$3', '$4')} >= $2::numeric AS enough
		FROM stock_items k WHERE k.id = $1`, [stockId, quantity, ticketId, id]);
	if (found.rows[0]?.catalog_key?.startsWith('lm:') && !/^\d+$/.test(found.rows[0].quantity)) throw new Error('Invalid item');
	if (!found.rows.length || (!replay.rowCount && !found.rows[0].enough)) throw new Error('Stock insufficient');
	return `${found.rows[0].name}, ${found.rows[0].quantity} ${found.rows[0].unit}`.slice(0, 200);
}
