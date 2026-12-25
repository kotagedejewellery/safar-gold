import { checkOrderSql } from '../customer-inspection';
import type { Pool } from 'pg';
import { reviewReadySql } from './service-stage';
import { isSessionPaid } from './payment-lock';
import { fixSessionPublication, priceItems } from './item-pricing';
import { purchaseLines } from './purchase';
import { belowK6, hundredthsOf } from '../item-price';

// A purity kept with two decimals, cut like the price reads it (an older XRF result may carry more).
const twoDecimals = (value: string | null) => { const h = value === null ? null : hundredthsOf(value); return h === null ? null : `${h / 100n}.${String(h % 100n).padStart(2, '0')}`; };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rupiah = /^[1-9]\d{0,11}$/;

// Items, inspection notes and item purities are only ever added, so their ids describe the recorded data completely.
// An item without a purity adds nothing, so versions saved before purities existed keep their fingerprint.
export const basisSql = (ticket: string) => `md5(COALESCE((SELECT string_agg(i.id::text || ':' || COALESCE((SELECT string_agg(n.id::text, ',' ORDER BY n.id)
	FROM inspection_notes n WHERE n.item_id = i.id), '') || COALESCE('/' || (SELECT string_agg(a.id::text, ',' ORDER BY a.id) FROM item_purity_assessments a WHERE a.item_id = i.id), ''),
	';' ORDER BY i.id) FROM service_items i WHERE i.ticket_id = ${ticket} AND i.removed_at IS NULL), ''))`;
const latestInspectionsSql = (item: string) => `COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', n.phase, 'kind', n.kind, 'status', n.status,
	'weight_grams', n.weight_grams::text, 'purity_percent', n.purity_percent::text, 'customer_result', n.customer_result) ORDER BY n.phase, ${checkOrderSql('n.kind')})
	FROM (SELECT DISTINCT ON (phase, kind) phase, kind, status, weight_grams, purity_percent, customer_result
		FROM inspection_notes WHERE item_id = ${item} ORDER BY phase, kind, created_at DESC, id DESC) n), '[]'::jsonb)`;

// A new version may be saved (and a saved one stays current) only while the session is ready: when the customer buys,
// once an item is recorded; when the customer sells, with the same readiness as Tinjau informasi.
export const transactionReadySql = (s: string) => `((${s}.transaction_intent = 'customer_buys' AND EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = ${s}.ticket_id AND i.removed_at IS NULL))
	OR (${s}.transaction_intent = 'customer_sells' AND ${reviewReadySql(s)}))`;

// A saved version is still the session's current one: the newest, saved from the session's present items, checks
// and intent, while the session is ready.
export const versionCurrentSql = (v: string, s: string) => `(${v}.version = (SELECT max(x.version) FROM transaction_versions x WHERE x.ticket_id = ${s}.ticket_id)
	AND ${v}.basis = ${basisSql(`${s}.ticket_id`)} AND ${v}.intent = ${s}.transaction_intent AND ${transactionReadySql(s)})`;

// The session's versions, newest first. A version is "current" only while it is the newest one, the session's
// items, inspection notes and intent are still those it was saved from and the session is still ready; otherwise
// "stale" (newest) or "superseded".
// ready: a new version may be saved now (customer selling: the same readiness as Tinjau informasi).
export async function listTransactionVersions(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const session = await pool.query(`SELECT s.transaction_intent AS intent, s.cancelled_at IS NOT NULL AS cancelled, ${basisSql('s.ticket_id')} AS basis,
		${transactionReadySql('s')} AS ready
		FROM service_sessions s WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, ownerId]);
	if (!session.rows.length) return null;
	const { intent, cancelled, basis, ready } = session.rows[0];
	const result = await pool.query(`SELECT v.id, v.version, v.intent, v.amount_source, v.total_rupiah::text AS total_rupiah,
		v.discount_rupiah::text AS discount_rupiah, v.discount_reason, v.created_at::text AS created_at,
		u.name AS author, v.basis, p.published_at::text AS price_published_at,
		(SELECT jsonb_agg(jsonb_build_object('item_id', t.item_id, 'description', t.description, 'inspections', t.inspections, 'amount_rupiah', t.amount_rupiah::text,
			'weight_grams', t.weight_grams::text, 'purity_percent', t.purity_percent::text, 'karat', t.karat, 'price_label', t.price_label, 'per_gram_rupiah', t.per_gram_rupiah::text,
			'formula_rupiah', t.formula_rupiah::text, 'price_note', t.price_note) ORDER BY t.position)
			FROM transaction_version_items t WHERE t.version_id = v.id) AS items
		FROM transaction_versions v JOIN "user" u ON u.id = v.created_by LEFT JOIN reference_price_publications p ON p.id = v.price_publication_id
		WHERE v.ticket_id = $1 ORDER BY v.version DESC`, [ticketId]);
	const versions = result.rows.map(({ basis: saved, ...row }, index) => ({
		...row,
		// The session must also still be ready: a higher "Barang dibawa" means items are missing from this version.
		status: index > 0 ? 'superseded' : saved === basis && row.intent === intent && ready ? 'current' : 'stale'
	}));
	return { ready: Boolean(ready) && !cancelled, latest_version: versions[0]?.version ?? 0, versions };
}

export type TransactionAmount = { itemId: string; amount: string; note?: string | null };
/** One discount on a purchase of logam mulia (owner, 2026-12-24): whole thousands of rupiah, with the CS's reason. */
export type TransactionDiscount = { amount: string; reason?: string | null };

// Saves the CS's amounts as the next version. expectedVersion is the newest version the CS saw (0 before the first),
// so two tabs cannot both save "version 2". A replayed request (same id and content) returns the saved version.
// When the customer sells, each item keeps the price Harga acuan gives for its weight and purity (from the
// session's publication); an amount other than that price needs the CS's reason (note), otherwise reason_required.
// When the customer buys, a logam mulia item must be the sell price per keping × its quantity, with no other amount
// (price_fixed), and cannot be saved while the publication has no price for its size (price_missing).
// When the customer buys, the CS may also give one discount on the whole transaction (whole thousands, with a reason,
// below the items' sum: discount_too_large); total_rupiah is then the amount after the discount. Selling has none.
export async function saveTransactionVersion(pool: Pool, ticketId: string, ownerId: string, id: string, expectedVersion: number, amounts: TransactionAmount[], discountInput?: TransactionDiscount | null) {
	const discount = discountInput?.amount ?? '0', discountReason = discountInput?.reason?.trim() || null;
	if (typeof discount !== 'string' || !/^(0|[1-9]\d{0,11})$/.test(discount) || BigInt(discount) % 1000n !== 0n ||
		(discount === '0' ? discountReason !== null : !discountReason || discountReason.length > 200)) throw new Error('Invalid transaction detail');
	if (!uuid.test(ticketId) || !uuid.test(id) || !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647 ||
		!Array.isArray(amounts) || amounts.length < 1 || amounts.length > 10000 ||
		amounts.some((entry) => !entry || !uuid.test(entry.itemId) || typeof entry.amount !== 'string' || !rupiah.test(entry.amount) ||
			(entry.note != null && (typeof entry.note !== 'string' || !entry.note.trim() || entry.note.trim().length > 200))) ||
		new Set(amounts.map((entry) => entry.itemId.toLowerCase())).size !== amounts.length) throw new Error('Invalid transaction detail');
	const byItem = new Map(amounts.map((entry) => [entry.itemId.toLowerCase(), entry.amount]));
	const notes = new Map(amounts.map((entry) => [entry.itemId.toLowerCase(), entry.note?.trim() || null]));
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT s.transaction_intent AS intent, o.id AS draft_id,
			(s.transaction_intent = 'customer_buys') OR ${reviewReadySql('s')} AS ready
			FROM service_sessions s LEFT JOIN order_drafts o ON o.ticket_id = s.ticket_id
			WHERE s.ticket_id = $1 AND s.owner_id = $2 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR NO KEY UPDATE OF s`, [ticketId, ownerId]);
		if (!session.rows.length) throw new Error('Session unavailable');
		const existing = await client.query(`SELECT v.ticket_id, v.created_by, v.version, v.discount_rupiah::text AS discount, v.discount_reason,
			(SELECT jsonb_object_agg(t.item_id::text, t.amount_rupiah::text) FROM transaction_version_items t WHERE t.version_id = v.id) AS amounts,
			(SELECT jsonb_object_agg(t.item_id::text, t.price_note) FROM transaction_version_items t WHERE t.version_id = v.id) AS notes
			FROM transaction_versions v WHERE v.id = $1`, [id]);
		if (existing.rows.length) {
			const saved = existing.rows[0];
			const same = saved.ticket_id === ticketId && saved.created_by === ownerId && saved.version === expectedVersion + 1 && saved.discount === discount && saved.discount_reason === discountReason &&
				Object.keys(saved.amounts).length === byItem.size && Object.entries(saved.amounts).every(([item, amount]) => byItem.get(item) === amount && (notes.get(item) ?? null) === (saved.notes[item] ?? null));
			if (!same) throw new Error('Request identifier already used');
			await client.query('COMMIT');
			return { status: 'saved', version: saved.version };
		}
		const { intent, draft_id: draftId, ready } = session.rows[0];
		if (!draftId || !intent) throw new Error('Draft unavailable');
		const latest = (await client.query('SELECT COALESCE(max(version), 0) AS version FROM transaction_versions WHERE ticket_id = $1', [ticketId])).rows[0].version;
		// Once Finance confirmed the payment, the amounts stay as paid until Finance cancels its confirmation.
		if (await isSessionPaid(client, ticketId)) { await client.query('COMMIT'); return { status: 'paid', version: latest }; }
		if (latest !== expectedVersion) { await client.query('COMMIT'); return { status: 'conflict', version: latest }; }
		const items = await client.query(`SELECT i.id, i.description, ${latestInspectionsSql('i.id')} AS inspections
			FROM service_items i WHERE i.ticket_id = $1 AND i.removed_at IS NULL ORDER BY i.created_at, i.id`, [ticketId]);
		// The amounts must cover exactly the recorded items: an item added in another tab needs an amount first.
		if (items.rows.length !== byItem.size || items.rows.some((item) => !byItem.has(item.id))) { await client.query('COMMIT'); return { status: 'items_changed', version: latest }; }
		if (!ready) { await client.query('COMMIT'); return { status: 'not_ready', version: latest }; }
		const sells = intent === 'customer_sells';
		if (sells && discount !== '0') throw new Error('Invalid transaction detail');
		await fixSessionPublication(client, ticketId);
		const priced = sells ? await priceItems(client, ticketId) : null;
		const prices = new Map(priced?.items.map((item) => [item.item_id, item.basis]) ?? []);
		// Safar does not buy an item below K6: it leaves the transaction before the details can be saved.
		if (priced?.items.some((item) => belowK6(item.basis.price))) { await client.query('COMMIT'); return { status: 'below_k6', version: latest }; }
		const bought = sells ? null : await purchaseLines(client, ticketId);
		const locked = new Map(bought?.items.filter((line) => line.locked).map((line) => [line.item_id, line]) ?? []);
		if ([...locked.values()].some((line) => !line.amount)) { await client.query('COMMIT'); return { status: 'price_missing', version: latest }; }
		if ([...locked.values()].some((line) => line.amount !== byItem.get(line.item_id) || notes.get(line.item_id))) { await client.query('COMMIT'); return { status: 'price_fixed', version: latest }; }
		const formula = (itemId: string) => {
			const line = locked.get(itemId);
			if (line) return { key: line.price!.key, label: line.price!.label, per_gram: line.price!.per_gram, amount: line.amount! };
			const price = prices.get(itemId)?.price; return price?.ok ? price : null;
		};
		if (items.rows.some((item) => { const price = formula(item.id); return price && price.amount !== byItem.get(item.id) && !notes.get(item.id); })) {
			await client.query('COMMIT'); return { status: 'reason_required', version: latest };
		}
		const fromFormula = items.rows.some((item) => formula(item.id));
		const subtotal = items.rows.reduce((sum, item) => sum + BigInt(byItem.get(item.id)!), 0n);
		// The discount must leave something to pay.
		if (BigInt(discount) >= subtotal) { await client.query('COMMIT'); return { status: 'discount_too_large', version: latest }; }
		const total = subtotal - BigInt(discount);
		await client.query(`INSERT INTO transaction_versions (id, ticket_id, draft_id, version, intent, amount_source, total_rupiah, basis, created_by, price_publication_id, discount_rupiah, discount_reason)
			SELECT $1, $2, $3, $4, $5, $8, $6, ${basisSql('$2::uuid')}, $7, $9, $10, $11`,
			[id, ticketId, draftId, latest + 1, intent, total.toString(), ownerId, fromFormula ? 'formula' : 'manual', fromFormula ? (priced ?? bought)!.publication!.id : null, discount, discountReason]);
		const column = <T>(pick: (item: { id: string }) => T) => items.rows.map(pick);
		await client.query(`INSERT INTO transaction_version_items (version_id, position, item_id, description, inspections, amount_rupiah,
			weight_grams, purity_percent, price_key, price_label, per_gram_rupiah, formula_rupiah, price_note, karat)
			SELECT $1, t.position, t.item_id, t.description, t.inspections, t.amount, t.weight, t.purity, t.price_key, t.price_label, t.per_gram, t.formula, t.note, t.karat
			FROM unnest($2::int[], $3::uuid[], $4::text[], $5::jsonb[], $6::bigint[], $7::numeric[], $8::numeric[], $9::text[], $10::text[], $11::bigint[], $12::bigint[], $13::text[], $14::text[])
			AS t(position, item_id, description, inspections, amount, weight, purity, price_key, price_label, per_gram, formula, note, karat)`,
			[id, items.rows.map((_, index) => index + 1), column((item) => item.id), items.rows.map((item) => item.description),
				items.rows.map((item) => JSON.stringify(item.inspections)), column((item) => byItem.get(item.id)),
				column((item) => prices.get(item.id)?.weight ?? null), column((item) => twoDecimals(prices.get(item.id)?.purity ?? null)),
				column((item) => formula(item.id)?.key ?? null), column((item) => formula(item.id)?.label ?? null), column((item) => formula(item.id)?.per_gram ?? null),
				column((item) => formula(item.id)?.amount ?? null), column((item) => notes.get(item.id) ?? null), column((item) => prices.get(item.id)?.karat ?? null)]);
		await client.query('COMMIT');
		return { status: 'saved', version: latest + 1 };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
