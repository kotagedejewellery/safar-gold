import type { PoolClient } from 'pg';

export class StockShortError extends Error {
	constructor(readonly items: string[]) { super(`Stock short: ${items.join(', ')}`); }
}

// Inside the completion transaction: the stock items sold in a session leave the stock as one "out" movement per
// stock item, linked to the session (a sale movement, corrected only through the session, never in the Stock menu).
// Running it again changes nothing. When a balance no longer covers the quantity, nothing is taken and the error names
// the items ("Stock short: …").
export async function deductSoldStock(client: PoolClient, ticketId: string, actorId: string) {
	const sold = await client.query(`SELECT i.stock_item_id AS item_id, trim_scale(sum(i.quantity))::text AS quantity, t.lane, t.number
		FROM service_items i JOIN queue_tickets t ON t.id = i.ticket_id
		WHERE i.ticket_id = $1 AND i.stock_item_id IS NOT NULL AND i.removed_at IS NULL
		AND NOT EXISTS (SELECT 1 FROM stock_movements m WHERE m.ticket_id = i.ticket_id AND m.item_id = i.stock_item_id)
		GROUP BY i.stock_item_id, t.lane, t.number ORDER BY i.stock_item_id`, [ticketId]);
	if (!sold.rows.length) return;
	const label = `${sold.rows[0].lane === 'lm' ? 'LM' : 'P'}-${String(sold.rows[0].number).padStart(3, '0')}`;
	// Stock rows are locked in id order, so two completions selling the same items cannot deadlock.
	const stock = await client.query(`SELECT id, name, balance >= ($2::numeric[])[array_position($1::uuid[], id)] AS enough FROM stock_items
		WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`, [sold.rows.map((row) => row.item_id), sold.rows.map((row) => row.quantity)]);
	const short = stock.rows.filter((row) => !row.enough).map((row) => row.name);
	if (short.length) throw new StockShortError(short);
	for (const row of sold.rows) {
		await client.query(`WITH updated AS (UPDATE stock_items SET balance = trim_scale(balance - $2::numeric), version = version + 1 WHERE id = $1 RETURNING balance, version)
			INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence, ticket_id)
			SELECT gen_random_uuid(), $1, $3, 'out', $2::numeric, $4, balance, version, $5 FROM updated`, [row.item_id, row.quantity, actorId, `Penjualan ${label}`, ticketId]);
	}
}
