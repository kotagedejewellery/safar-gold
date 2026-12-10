import type { Pool } from 'pg';
import { reviewReadySql } from './service-stage';
import { isSessionPaid } from './payment-lock';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rupiah = /^[1-9]\d{0,11}$/;

// Items and inspection notes are only ever added, so the ids of both describe the recorded data completely.
export const basisSql = (ticket: string) => `md5(COALESCE((SELECT string_agg(i.id::text || ':' || COALESCE((SELECT string_agg(n.id::text, ',' ORDER BY n.id)
	FROM inspection_notes n WHERE n.item_id = i.id), ''), ';' ORDER BY i.id) FROM service_items i WHERE i.ticket_id = ${ticket}), ''))`;
const latestInspectionsSql = (item: string) => `COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', n.phase, 'kind', n.kind, 'status', n.status,
	'weight_grams', n.weight_grams::text, 'purity_percent', n.purity_percent::text, 'customer_result', n.customer_result) ORDER BY n.phase, n.kind)
	FROM (SELECT DISTINCT ON (phase, kind) phase, kind, status, weight_grams, purity_percent, customer_result
		FROM inspection_notes WHERE item_id = ${item} ORDER BY phase, kind, created_at DESC, id DESC) n), '[]'::jsonb)`;

// A new version may be saved (and a saved one stays current) only while the session is ready: when the customer buys,
// once an item is recorded; when the customer sells, with the same readiness as Tinjau informasi.
export const transactionReadySql = (s: string) => `((${s}.transaction_intent = 'customer_buys' AND EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = ${s}.ticket_id))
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
	const result = await pool.query(`SELECT v.id, v.version, v.intent, v.amount_source, v.total_rupiah::text AS total_rupiah, v.created_at::text AS created_at,
		u.name AS author, v.basis,
		(SELECT jsonb_agg(jsonb_build_object('item_id', t.item_id, 'description', t.description, 'inspections', t.inspections, 'amount_rupiah', t.amount_rupiah::text) ORDER BY t.position)
			FROM transaction_version_items t WHERE t.version_id = v.id) AS items
		FROM transaction_versions v JOIN "user" u ON u.id = v.created_by WHERE v.ticket_id = $1 ORDER BY v.version DESC`, [ticketId]);
	const versions = result.rows.map(({ basis: saved, ...row }, index) => ({
		...row,
		// The session must also still be ready: a higher "Barang dibawa" means items are missing from this version.
		status: index > 0 ? 'superseded' : saved === basis && row.intent === intent && ready ? 'current' : 'stale'
	}));
	return { ready: Boolean(ready) && !cancelled, latest_version: versions[0]?.version ?? 0, versions };
}

export type TransactionAmount = { itemId: string; amount: string };

// Saves the CS's amounts as the next version. expectedVersion is the newest version the CS saw (0 before the first),
// so two tabs cannot both save "version 2". A replayed request (same id and content) returns the saved version.
export async function saveTransactionVersion(pool: Pool, ticketId: string, ownerId: string, id: string, expectedVersion: number, amounts: TransactionAmount[]) {
	if (!uuid.test(ticketId) || !uuid.test(id) || !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647 ||
		!Array.isArray(amounts) || amounts.length < 1 || amounts.length > 10000 ||
		amounts.some((entry) => !entry || !uuid.test(entry.itemId) || typeof entry.amount !== 'string' || !rupiah.test(entry.amount)) ||
		new Set(amounts.map((entry) => entry.itemId.toLowerCase())).size !== amounts.length) throw new Error('Invalid transaction detail');
	const byItem = new Map(amounts.map((entry) => [entry.itemId.toLowerCase(), entry.amount]));
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT s.transaction_intent AS intent, o.id AS draft_id,
			(s.transaction_intent = 'customer_buys') OR ${reviewReadySql('s')} AS ready
			FROM service_sessions s LEFT JOIN order_drafts o ON o.ticket_id = s.ticket_id
			WHERE s.ticket_id = $1 AND s.owner_id = $2 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR NO KEY UPDATE OF s`, [ticketId, ownerId]);
		if (!session.rows.length) throw new Error('Session unavailable');
		const existing = await client.query(`SELECT v.ticket_id, v.created_by, v.version,
			(SELECT jsonb_object_agg(t.item_id::text, t.amount_rupiah::text) FROM transaction_version_items t WHERE t.version_id = v.id) AS amounts
			FROM transaction_versions v WHERE v.id = $1`, [id]);
		if (existing.rows.length) {
			const saved = existing.rows[0];
			const same = saved.ticket_id === ticketId && saved.created_by === ownerId && saved.version === expectedVersion + 1 &&
				Object.keys(saved.amounts).length === byItem.size && Object.entries(saved.amounts).every(([item, amount]) => byItem.get(item) === amount);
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
			FROM service_items i WHERE i.ticket_id = $1 ORDER BY i.created_at, i.id`, [ticketId]);
		// The amounts must cover exactly the recorded items: an item added in another tab needs an amount first.
		if (items.rows.length !== byItem.size || items.rows.some((item) => !byItem.has(item.id))) { await client.query('COMMIT'); return { status: 'items_changed', version: latest }; }
		if (!ready) { await client.query('COMMIT'); return { status: 'not_ready', version: latest }; }
		const total = items.rows.reduce((sum, item) => sum + BigInt(byItem.get(item.id)!), 0n);
		await client.query(`INSERT INTO transaction_versions (id, ticket_id, draft_id, version, intent, amount_source, total_rupiah, basis, created_by)
			SELECT $1, $2, $3, $4, $5, 'manual', $6, ${basisSql('$2::uuid')}, $7`, [id, ticketId, draftId, latest + 1, intent, total.toString(), ownerId]);
		await client.query(`INSERT INTO transaction_version_items (version_id, position, item_id, description, inspections, amount_rupiah)
			SELECT $1, t.position, t.item_id, t.description, t.inspections, t.amount FROM unnest($2::int[], $3::uuid[], $4::text[], $5::jsonb[], $6::bigint[])
			AS t(position, item_id, description, inspections, amount)`,
			[id, items.rows.map((_, index) => index + 1), items.rows.map((item) => item.id), items.rows.map((item) => item.description),
				items.rows.map((item) => JSON.stringify(item.inspections)), items.rows.map((item) => byItem.get(item.id))]);
		await client.query('COMMIT');
		return { status: 'saved', version: latest + 1 };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
