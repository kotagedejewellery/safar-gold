import type { Pool } from 'pg';

type Entry = { name: string; unit: string; amount: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function publishReferencePrices(pool: Pool, actorId: string, id: string, expectedId: string | null, entries: Entry[]) {
	if (!uuid.test(id) || (expectedId !== null && !uuid.test(expectedId)) || !Array.isArray(entries) || entries.length < 1 || entries.length > 20) throw new Error('Invalid price list');
	const clean = entries.map((entry) => {
		if (!entry || typeof entry.name !== 'string' || typeof entry.unit !== 'string' || typeof entry.amount !== 'string') throw new Error('Invalid price');
		const name = entry.name.trim(), unit = entry.unit.trim(), amount = entry.amount.trim();
		if (!name || name.length > 100 || !unit || unit.length > 40 || amount.length > 30 || !/^\d+(?:[.,]\d+)?$/.test(amount) || !/[1-9]/.test(amount)) throw new Error('Invalid price');
		return { name, unit, amount: amount.replace(',', '.') };
	});
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-reference-price-publication', 0))");
		const existing = await client.query('SELECT id, published_at::text AS published_at, entries FROM reference_price_publications WHERE id = $1 AND published_by = $2 AND entries = $3::jsonb', [id, actorId, JSON.stringify(clean)]);
		if (existing.rows.length) { await client.query('COMMIT'); return { status: 'published', publication: existing.rows[0] }; }
		const latest = await client.query('SELECT id FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1');
		if ((latest.rows[0]?.id ?? null) !== expectedId) { await client.query('COMMIT'); return { status: 'conflict', publication: null }; }
		const result = await client.query('INSERT INTO reference_price_publications (id, published_by, entries) VALUES ($1, $2, $3::jsonb) RETURNING id, published_at::text AS published_at, entries', [id, actorId, JSON.stringify(clean)]);
		await client.query('COMMIT');
		return { status: 'published', publication: result.rows[0] };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function currentReferencePrices(pool: Pool) {
	const result = await pool.query(`SELECT id, published_at::text AS published_at, entries FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1`);
	return result.rows[0] ?? null;
}

export async function referencePriceHistory(pool: Pool, after: string | null) {
	if (after !== null && !uuid.test(after)) throw new Error('Invalid history cursor');
	const result = await pool.query(`
		SELECT p.id, p.published_at::text AS published_at, p.entries, u.name AS publisher_name
		FROM reference_price_publications p JOIN "user" u ON u.id = p.published_by
		WHERE $1::uuid IS NULL OR (p.published_at, p.id) < (SELECT published_at, id FROM reference_price_publications WHERE id = $1::uuid)
		ORDER BY p.published_at DESC, p.id DESC LIMIT 21`, [after]);
	const publications = result.rows.slice(0, 20);
	return { publications, nextCursor: result.rows.length > 20 ? publications[publications.length - 1].id : null };
}
