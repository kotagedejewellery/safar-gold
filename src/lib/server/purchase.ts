import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { placedToday } from './desk-day';
import { isSessionPaid, refuseWhenPaid } from './payment-lock';
import { fixSessionPublication, sessionPublication } from './item-pricing';
import { advanceStage } from './service-stage';
import { heldStockSql, stockLineText } from './service-items';
import { sellKey, type PriceTable } from '../reference-price-formula';

// When the customer buys logam mulia from Safar, the price follows Harga acuan: the sell price per keping of the
// session's publication × the number of keping (specs/modul-cs-pelanggan.md, bagian 9a). The customer can pick sizes
// and quantities on the desk tablet; the CS turns the newest pick into the session's items.

type Queryable = Pool | PoolClient;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const decimal = /^\d{1,12}(\.\d{1,3})?$/;
const thousandths = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole) * 1000n + BigInt((fraction + '000').slice(0, 3)); };
/** price × quantity in whole rupiah, half up (both may carry up to three decimals). */
export const lineRupiah = (price: string, quantity: string) => ((thousandths(price) * thousandths(quantity) + 500_000n) / 1_000_000n).toString();
const weightName = (weight: string) => `${weight.replace('.', ',')} gr`;

export type LmPrice = { key: string; label: string; per_unit: string; per_gram: string };
/** The sell price of a logam mulia size in a Harga acuan table, per keping and per gram (whole rupiah); null without one. */
export function lmSellPrice(table: PriceTable | null | undefined, weight: string): LmPrice | null {
	const row = Array.isArray(table?.sell) ? table.sell.find((entry) => entry.weight === weight) : undefined;
	if (!row || !decimal.test(String(row.amount)) || thousandths(String(row.amount)) <= 0n) return null;
	const perUnit = lineRupiah(String(row.amount), '1');
	const perGram = decimal.test(String(row.perGram)) && thousandths(String(row.perGram)) > 0n ? lineRupiah(String(row.perGram), '1')
		: ((BigInt(perUnit) * 1000n + thousandths(weight) / 2n) / thousandths(weight)).toString();
	return { key: sellKey(weight), label: `Jual LM ${weightName(weight)}`, per_unit: perUnit, per_gram: perGram === '0' ? '1' : perGram };
}

export type PurchaseLine = { item_id: string; locked: boolean; quantity: string | null; price: LmPrice | null; amount: string | null; lm_weight?: string | null };
/**
 * Each item of a buying session with the amount Harga acuan sets for it: a logam mulia size from stock is locked to
 * its sell price × quantity (amount null while the publication has no price for that size); any other stock item
 * keeps the amount the CS types.
 */
export async function purchaseLines(client: Queryable, ticketId: string) {
	const publication = await sessionPublication(client, ticketId);
	const items = (await client.query(`SELECT i.id, trim_scale(i.quantity)::text AS quantity, k.catalog_key FROM service_items i
		LEFT JOIN stock_items k ON k.id = i.stock_item_id WHERE i.ticket_id = $1 AND i.removed_at IS NULL ORDER BY i.created_at, i.id`, [ticketId])).rows as { id: string; quantity: string | null; catalog_key: string | null }[];
	return {
		publication,
		items: items.map((item): PurchaseLine => {
			const weight = item.catalog_key?.startsWith('lm:') ? item.catalog_key.slice(3) : null;
			if (!weight || !item.quantity) return { item_id: item.id, locked: false, quantity: item.quantity, price: null, amount: null, lm_weight: weight };
			const price = lmSellPrice(publication?.price_table, weight);
			return { item_id: item.id, locked: true, quantity: item.quantity, price, amount: price ? lineRupiah(price.per_unit, item.quantity) : null, lm_weight: weight };
		})
	};
}

/** What the CS sees under Tinjau when the customer buys: the session's publication and each item's locked amount. */
export async function purchasePricing(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const owned = await pool.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2', [ticketId, ownerId]);
	if (!owned.rowCount) return null;
	const { publication, items } = await purchaseLines(pool, ticketId);
	return { publication: publication && { id: publication.id, published_at: publication.published_at }, items };
}

export type PurchaseOption = { key: string; weight: string; label: string; per_unit: string; available: number };
/**
 * The logam mulia the customer can pick on the tablet: every size Harga acuan sells (session's publication), smallest
 * first, with its price per keping and the whole keping in stock not yet held by this session or another open session of
 * today (heldStockSql).
 */
export async function purchaseOptions(client: Queryable, ticketId: string) {
	const publication = await sessionPublication(client, ticketId);
	const sell = Array.isArray(publication?.price_table?.sell) ? publication!.price_table!.sell : [];
	const stock = new Map((await client.query(`SELECT k.catalog_key, floor(k.balance - ${heldStockSql('$1')})::int AS free
		FROM stock_items k WHERE k.catalog_key LIKE 'lm:%'`, [ticketId])).rows.map((row) => [row.catalog_key as string, Math.max(0, row.free as number)]));
	const options = sell.flatMap((row): PurchaseOption[] => {
		const price = lmSellPrice(publication?.price_table, row.weight);
		return price ? [{ key: `lm:${row.weight}`, weight: row.weight, label: weightName(row.weight), per_unit: price.per_unit, available: stock.get(`lm:${row.weight}`) ?? 0 }] : [];
	}).sort((a, b) => Number(a.weight) - Number(b.weight));
	return { publication: publication && { id: publication.id, published_at: publication.published_at }, options };
}

type PickLine = { key: string; quantity: number };
type StoredPick = { id: string; lines: PickLine[]; created_at: string; applied: boolean; price_publication_id: string };
async function latestPick(client: Queryable, ticketId: string): Promise<StoredPick | null> {
	return (await client.query(`SELECT id, lines, created_at::text AS created_at, applied_at IS NOT NULL AS applied, price_publication_id FROM purchase_picks
		WHERE ticket_id = $1 ORDER BY sequence DESC LIMIT 1`, [ticketId])).rows[0] ?? null;
}
/** A pick with each line's label, price and amount from the pick's publication, and its total. */
async function pricedPick(client: Queryable, pick: StoredPick) {
	const table = (await client.query('SELECT price_table FROM reference_price_publications WHERE id = $1', [pick.price_publication_id])).rows[0]?.price_table as PriceTable | undefined;
	const lines = pick.lines.map((line) => {
		const weight = line.key.slice(3), price = lmSellPrice(table, weight);
		return { key: line.key, label: weightName(weight), quantity: line.quantity, per_unit: price?.per_unit ?? null, amount: price ? lineRupiah(price.per_unit, String(line.quantity)) : null };
	});
	return { id: pick.id, created_at: pick.created_at, applied: pick.applied, lines, total: lines.reduce((sum, line) => sum + BigInt(line.amount ?? '0'), 0n).toString() };
}

/** What the tablet shows when the customer buys: the sizes to pick from and the newest pick. Null otherwise. */
export async function tabletPurchase(pool: Pool, ticketId: string, intent: string | null) {
	if (intent !== 'customer_buys') return null;
	const [{ publication, options }, pick, lines] = await Promise.all([purchaseOptions(pool, ticketId), latestPick(pool, ticketId), purchaseLines(pool, ticketId)]);
	// The Harga acuan amount of each recorded item, in the order of the items (null where the CS sets the amount), so the
	// customer keeps seeing prices after the CS takes the pick in.
	return { publication, options, pick: pick && await pricedPick(pool, pick), amounts: lines.items.map((line) => line.amount) };
}

/** The newest pick of the session's customer, for its CS. */
export async function sessionPurchasePick(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const owned = await pool.query("SELECT 1 FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND transaction_intent = 'customer_buys'", [ticketId, ownerId]);
	if (!owned.rowCount) return null;
	const pick = await latestPick(pool, ticketId);
	return pick && pricedPick(pool, pick);
}

function parseLines(value: unknown): PickLine[] | null {
	let lines: unknown = value;
	if (typeof value === 'string') { try { lines = JSON.parse(value); } catch { return null; } }
	if (!Array.isArray(lines) || lines.length < 1 || lines.length > 20) return null;
	const parsed = lines.map((line) => line && typeof line.key === 'string' && /^lm:[0-9]{1,5}(\.[0-9])?$/.test(line.key) && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 999
		? { key: line.key as string, quantity: line.quantity as number } : null);
	if (parsed.some((line) => !line) || new Set(parsed.map((line) => line!.key)).size !== parsed.length) return null;
	return parsed as PickLine[];
}
const sameLines = (a: PickLine[], b: PickLine[]) => a.length === b.length && a.every((line, index) => line.key === b[index].key && line.quantity === b[index].quantity);

/**
 * The customer sends their pick from the desk tablet. It counts only for the service placed at that desk, when the
 * customer buys and nothing is paid yet; the prices the customer saw must still be the session's (sending fixes the
 * session's publication), and each quantity must fit the stock. A replay (same id and lines) is accepted once more.
 */
export async function sendPurchasePick(pool: Pool, token: string, input: { id: unknown; publicationId: unknown; lines: unknown }) {
	const lines = parseLines(input.lines);
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || typeof input.id !== 'string' || !uuid.test(input.id) || typeof input.publicationId !== 'string' || !uuid.test(input.publicationId) || !lines) throw new Error('Invalid pick');
	const id = input.id.toLowerCase(), publicationId = input.publicationId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const placed = await client.query(`SELECT d.id AS assignment_id, d.ticket_id, s.transaction_intent FROM customer_pairings p
			JOIN service_desk_assignments d ON d.id = p.desk_assignment_id JOIN service_sessions s ON s.ticket_id = d.ticket_id
			WHERE p.device_hash = $1 AND p.device_expires_at > now() AND ${placedToday('d')} AND s.cancelled_at IS NULL AND s.completed_at IS NULL
			FOR NO KEY UPDATE OF s`, [digest(token)]);
		if (!placed.rowCount || placed.rows[0].transaction_intent !== 'customer_buys') throw new Error('Pick unavailable');
		const { ticket_id: ticketId, assignment_id: assignmentId } = placed.rows[0];
		const done = async (status: string) => { await client.query('COMMIT'); return { status }; };
		const saved = await client.query('SELECT ticket_id, lines FROM purchase_picks WHERE id = $1', [id]);
		if (saved.rowCount) {
			if (saved.rows[0].ticket_id !== ticketId || !sameLines(saved.rows[0].lines, lines)) throw new Error('Pick unavailable');
			return done('sent');
		}
		if (await isSessionPaid(client, ticketId)) return done('paid');
		await fixSessionPublication(client, ticketId);
		const { publication, options } = await purchaseOptions(client, ticketId);
		if (!publication || publication.id !== publicationId) return done('prices_changed');
		const byKey = new Map(options.map((option) => [option.key, option]));
		if (lines.some((line) => !byKey.has(line.key))) return done('prices_changed');
		if (lines.some((line) => byKey.get(line.key)!.available < line.quantity)) return done('stock_short');
		await client.query(`INSERT INTO purchase_picks (id, ticket_id, assignment_id, device_hash, price_publication_id, lines) VALUES ($1, $2, $3, $4, $5, $6)`,
			[id, ticketId, assignmentId, digest(token), publicationId, JSON.stringify(lines)]);
		return done('sent');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

/**
 * The session's CS turns the customer's newest pick into the session's items (one stock item and quantity per line),
 * all at once or none. A pick already used, or older than the newest, is not used again.
 */
export async function applyPurchasePick(pool: Pool, ticketId: string, ownerId: string, pickId: string) {
	if (!uuid.test(ticketId) || !uuid.test(pickId)) throw new Error('Invalid pick');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await refuseWhenPaid(client, ticketId);
		const session = await client.query(`SELECT transaction_intent FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE`, [ticketId, ownerId]);
		if (!session.rowCount || session.rows[0].transaction_intent !== 'customer_buys') throw new Error('Pick unavailable');
		const pick = await latestPick(client, ticketId);
		const done = async (status: string) => { await client.query('COMMIT'); return { status }; };
		if (!pick || pick.id !== pickId.toLowerCase()) return done('outdated');
		if (pick.applied) return done('applied');
		await fixSessionPublication(client, ticketId);
		for (const line of pick.lines) {
			const stock = (await client.query('SELECT id FROM stock_items WHERE catalog_key = $1', [line.key])).rows[0];
			if (!stock) { await client.query('ROLLBACK'); return { status: 'stock_short' }; }
			const id = randomUUID();
			let text: string;
			try { text = await stockLineText(client, ticketId, id, stock.id, String(line.quantity)); }
			catch (error) { if (error instanceof Error && error.message === 'Stock insufficient') { await client.query('ROLLBACK'); return { status: 'stock_short' }; } throw error; }
			await client.query('INSERT INTO service_items (id, ticket_id, description, stock_item_id, quantity) VALUES ($1, $2, $3, $4, $5::numeric)', [id, ticketId, text, stock.id, String(line.quantity)]);
		}
		await client.query('UPDATE purchase_picks SET applied_at = now(), applied_by = $2 WHERE id = $1', [pick.id, ownerId]);
		await advanceStage(client, ticketId, ownerId, 'inspection');
		return done('applied');
	} catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
	finally { client.release(); }
}
