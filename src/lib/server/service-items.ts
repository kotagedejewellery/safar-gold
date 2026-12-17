import type { Pool } from 'pg';
import { advanceStage } from './service-stage';
import { refuseWhenPaid } from './payment-lock';
import { buybackCategories, sellPrices } from './stock-catalog';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const quantityPattern = /^\d{1,7}(?:[.,]\d{1,6})?$/;

export async function listServiceItems(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid ticket identifier');
	const result = await pool.query(
		`SELECT i.id, i.description, i.stock_item_id, i.quantity::text AS quantity, k.unit, i.buyback_key, i.buyback_label FROM service_items i JOIN service_sessions s ON s.ticket_id = i.ticket_id
		 LEFT JOIN stock_items k ON k.id = i.stock_item_id
		 WHERE i.ticket_id = $1 AND s.owner_id = $2 ORDER BY i.created_at, i.id`, [ticketId, ownerId]
	);
	return result.rows;
}

// What the CS can sell when the customer buys: stock items with a balance. Logam mulia sizes of Harga acuan come
// first, smallest first, with the latest sell price per keping (shown only; the CS still sets the amount), then the
// other items by name.
export async function saleStockItems(pool: Pool) {
	const result = await pool.query(`SELECT id, name, unit, balance::text AS balance, catalog_key FROM stock_items WHERE balance > 0
		ORDER BY catalog_key IS NULL OR catalog_key NOT LIKE 'lm:%', CASE WHEN catalog_key LIKE 'lm:%' THEN substring(catalog_key FROM 4)::numeric END, lower(name), id LIMIT 500`);
	const prices = await sellPrices(pool);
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
		quantity = stock.quantity.replace(',', '.'); stockId = stock.itemId.toLowerCase();
		const replay = await client.query('SELECT 1 FROM service_items WHERE id = $1', [id]);
		// Locks the stock row so two items added at once cannot both take the last unit.
		const found = await client.query(`SELECT k.name, k.unit, trim_scale($2::numeric)::text AS quantity,
			k.balance - COALESCE((SELECT sum(i.quantity) FROM service_items i WHERE i.ticket_id = $3 AND i.stock_item_id = k.id AND i.id <> $4), 0) >= $2::numeric AS enough
			FROM stock_items k WHERE k.id = $1 FOR SHARE`, [stockId, quantity, ticketId, id]);
		if (!found.rows.length || (!replay.rowCount && !found.rows[0].enough)) throw new Error('Stock insufficient');
		text = `${found.rows[0].name}, ${found.rows[0].quantity} ${found.rows[0].unit}`.slice(0, 200);
	} else if (stock || !text) throw new Error('Invalid item');
	// A logam mulia item the customer sells may carry the Harga acuan buyback row it is bought under (RM 3-5 gr, Retro,
	// …); the row's label is kept as it reads now.
	let buybackLabel: string | null = null;
	if (buybackKey !== null) {
		const lane = (await client.query('SELECT lane FROM queue_tickets WHERE id = $1', [ticketId])).rows[0]?.lane;
		buybackLabel = (await buybackCategories(pool)).find((row) => row.key === buybackKey)?.label ?? null;
		if (buys || lane !== 'lm' || !buybackLabel) throw new Error('Invalid item');
	}
	const result = await client.query(
		`INSERT INTO service_items (id, ticket_id, description, stock_item_id, quantity, buyback_key, buyback_label)
		 VALUES ($1, $2, $3, $4::uuid, $5::numeric, $6, $7)
		 ON CONFLICT (id) DO UPDATE SET id = service_items.id
		 WHERE service_items.ticket_id = $2 AND service_items.description = $3
		   AND service_items.stock_item_id IS NOT DISTINCT FROM $4::uuid AND service_items.quantity IS NOT DISTINCT FROM $5::numeric
		   AND service_items.buyback_key IS NOT DISTINCT FROM $6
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
