import type { Pool, PoolClient } from 'pg';
import { cleanDisplay, displayFromFormula, displayProblem, readDisplay, type PriceDisplay } from '../price-display';
import { defaultParameters, upgradeParameters, type FormulaParameters } from '../reference-price-formula';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The same lock as formula saves and publications: a choice is checked against the formula in force while no one can
// change it.
const lock = "SELECT pg_advisory_xact_lock(hashtextextended('safar-reference-price-publication', 0))";
const latestDisplay = 'SELECT d.id, d.saved_at::text AS saved_at, d.settings, u.name AS saved_by_name FROM price_display_settings d JOIN "user" u ON u.id = d.saved_by ORDER BY d.saved_at DESC, d.id DESC LIMIT 1';

async function formulaIn(db: Pool | PoolClient): Promise<FormulaParameters> {
	const row = (await db.query('SELECT parameters FROM reference_price_formulas ORDER BY saved_at DESC, id DESC LIMIT 1')).rows[0];
	return row ? upgradeParameters(row.parameters) : defaultParameters;
}

/**
 * The choice in force: the latest saved one, or (id null) the formula's own lists before the first save. The formula
 * may be passed when the caller already has it.
 */
export async function currentPriceDisplay(db: Pool | PoolClient, formula?: FormulaParameters) {
	const [row, parameters] = await Promise.all([db.query(latestDisplay).then((result) => result.rows[0]), formula ?? formulaIn(db)]);
	return row
		? { id: row.id as string, saved_at: row.saved_at as string, saved_by_name: row.saved_by_name as string, settings: readDisplay(row.settings, parameters) }
		: { id: null, saved_at: null, saved_by_name: null, settings: displayFromFormula(parameters) };
}

/**
 * Stores a new choice. expectedId is the choice the admin started from (null for none saved); a different one in force
 * answers conflict with the current choice. A retry with the same id and choice is a no-op.
 */
export async function savePriceDisplay(pool: Pool, actorId: string, id: string, expectedId: string | null, settings: PriceDisplay) {
	if (!uuid.test(id) || (expectedId !== null && !uuid.test(expectedId))) throw new Error('Invalid display settings');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query(lock);
		const parameters = await formulaIn(client);
		const problem = displayProblem(settings, parameters);
		if (problem) throw new Error(problem);
		const clean = cleanDisplay(settings, parameters);
		const existing = await client.query('SELECT id FROM price_display_settings WHERE id = $1 AND saved_by = $2 AND settings = $3::jsonb', [id, actorId, JSON.stringify(clean)]);
		if (!existing.rows.length) {
			const latest = await client.query('SELECT id FROM price_display_settings ORDER BY saved_at DESC, id DESC LIMIT 1');
			if ((latest.rows[0]?.id ?? null) !== expectedId) { await client.query('COMMIT'); return { status: 'conflict', display: await currentPriceDisplay(pool) }; }
			await client.query('INSERT INTO price_display_settings (id, saved_by, settings) VALUES ($1, $2, $3::jsonb)', [id, actorId, JSON.stringify(clean)]);
		}
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
	return { status: 'saved', display: await currentPriceDisplay(pool) };
}
