import type { Pool } from 'pg';
import type { PriceDisplay } from '../price-display';
import { chosenEntries, computePriceTable, defaultParameters, inputsProblem, parametersProblem, publicEntries, publicGroups, upgradeParameters, type FormulaInputs, type FormulaParameters, type PriceTable } from '../reference-price-formula';
import { currentPriceDisplay } from './price-display';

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
	const result = await pool.query(`SELECT id, published_at::text AS published_at, entries, inputs, price_table FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1`);
	return result.rows[0] ?? null;
}

/**
 * The live list for the website, TV and /api/reference-prices. A daily-sheet publication shows the prices chosen in
 * "Tampilan harga" (in force as soon as it is saved, without publishing again): `entries` and `groups` for the website
 * and the CS list, `tv_groups` for the TV. An older publication keeps its stored list (`groups` from its own choice
 * when it has a table, otherwise null) and `tv_groups` and `table` are null. The choice may be passed when the caller has it.
 */
export async function publicReferencePrices(pool: Pool, display?: PriceDisplay) {
	// The publication before the live one gives the website's and the TV's rows their change (naik/turun on the cards).
	const [row, before] = (await pool.query('SELECT published_at::text AS published_at, entries, parameters, price_table FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 2')).rows;
	if (!row) return null;
	if (Array.isArray(row.price_table?.sell)) {
		const chosen = display ?? (await currentPriceDisplay(pool)).settings;
		const table = row.price_table as PriceTable;
		// `table` is every price of the publication, for the landing page's calculator.
		return { published_at: row.published_at as string, entries: chosenEntries(table, chosen.website.prices), groups: publicGroups(table, chosen.website.prices, before?.price_table ?? null), tv_groups: publicGroups(table, chosen.tv.prices, before?.price_table ?? null), table: { sell: table.sell, buyback: table.buyback, jewelry: table.jewelry, other: table.other ?? [] } };
	}
	const chosen = Array.isArray(row.parameters?.public) ? (row.parameters.public as string[]) : null;
	return { published_at: row.published_at as string, entries: row.entries as Entry[], groups: row.price_table && chosen ? publicGroups(row.price_table, chosen) : null, tv_groups: null, table: null };
}

export async function referencePriceHistory(pool: Pool, after: string | null) {
	if (after !== null && !uuid.test(after)) throw new Error('Invalid history cursor');
	const result = await pool.query(`
		SELECT p.id, p.published_at::text AS published_at, p.entries, p.inputs, u.name AS publisher_name
		FROM reference_price_publications p JOIN "user" u ON u.id = p.published_by
		WHERE $1::uuid IS NULL OR (p.published_at, p.id) < (SELECT published_at, id FROM reference_price_publications WHERE id = $1::uuid)
		ORDER BY p.published_at DESC, p.id DESC LIMIT 21`, [after]);
	// Each publication carries the list of the one before it (the 21st row serves the last of the page), so the history
	// can show what changed; the oldest publication has none.
	const publications = result.rows.slice(0, 20).map((row, i) => ({ ...row, previous_entries: result.rows[i + 1]?.entries ?? null }));
	return { publications, nextCursor: result.rows.length > 20 ? publications[publications.length - 1].id : null };
}

const lock = "SELECT pg_advisory_xact_lock(hashtextextended('safar-reference-price-publication', 0))";
const latestFormula = 'SELECT f.id, f.saved_at::text AS saved_at, f.parameters, u.name AS saved_by_name FROM reference_price_formulas f JOIN "user" u ON u.id = f.saved_by ORDER BY f.saved_at DESC, f.id DESC LIMIT 1';
// Only the known fields, so stored parameters never carry anything the browser added.
function cleanParameters(p: FormulaParameters): FormulaParameters {
	return {
		version: 3, jewelryPercent: p.jewelryPercent.replace(',', '.'), jewelryRoundTo: p.jewelryRoundTo, pureLabel: p.pureLabel.trim(), weights: [...p.weights],
		buybackRows: p.buybackRows.map((row) => ({ id: row.id, label: row.label.trim() })),
		otherRows: p.otherRows.map((row) => ({ id: row.id, label: row.label.trim(), unit: row.unit.trim() })),
		public: [...p.public],
		tv: [...p.tv]
	};
}

/** The formula in force: the latest saved one, or the sheet's values (id null) before the first save. */
export async function currentReferenceFormula(pool: Pool) {
	const row = (await pool.query(latestFormula)).rows[0];
	// Formulas saved in an earlier layout keep their jewelry settings and take the daily sheet's logam mulia rows.
	return row ? { ...row, parameters: upgradeParameters(row.parameters) } : { id: null, saved_at: null, saved_by_name: null, parameters: defaultParameters };
}

export async function saveReferenceFormula(pool: Pool, actorId: string, id: string, expectedId: string | null, parameters: Omit<FormulaParameters, 'version'>) {
	if (!uuid.test(id) || (expectedId !== null && !uuid.test(expectedId))) throw new Error('Invalid formula');
	parameters = { ...parameters, version: 3 } as FormulaParameters;
	const problem = parametersProblem(parameters as FormulaParameters);
	if (problem) throw new Error(problem);
	const clean = cleanParameters(parameters as FormulaParameters);
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query(lock);
		const existing = await client.query('SELECT id FROM reference_price_formulas WHERE id = $1 AND saved_by = $2 AND parameters = $3::jsonb', [id, actorId, JSON.stringify(clean)]);
		if (!existing.rows.length) {
			const latest = await client.query('SELECT id FROM reference_price_formulas ORDER BY saved_at DESC, id DESC LIMIT 1');
			if ((latest.rows[0]?.id ?? null) !== expectedId) { await client.query('COMMIT'); return { status: 'conflict', formula: await currentReferenceFormula(pool) }; }
			await client.query('INSERT INTO reference_price_formulas (id, saved_by, parameters) VALUES ($1, $2, $3::jsonb)', [id, actorId, JSON.stringify(clean)]);
		}
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
	return { status: 'saved', formula: await currentReferenceFormula(pool) };
}

/**
 * Publishes prices computed here from today's inputs and the formula in force. formulaId is the formula the admin
 * previewed (null for the sheet's values); a different formula in force answers formula_changed, a newer publication
 * conflict. A retry with the same id and inputs returns the stored publication.
 */
export async function publishFormulaPrices(pool: Pool, actorId: string, id: string, expectedId: string | null, formulaId: string | null, inputs: FormulaInputs) {
	if (!uuid.test(id) || (expectedId !== null && !uuid.test(expectedId)) || (formulaId !== null && !uuid.test(formulaId))) throw new Error('Invalid price list');
	if (!inputs || !Array.isArray(inputs.sellPerGram) || !Array.isArray(inputs.buybackPerGram) || (inputs.otherPrices != null && !Array.isArray(inputs.otherPrices))) throw new Error('Invalid price list');
	const cleanInputs: FormulaInputs = { jewelryBuyback: inputs.jewelryBuyback, jewelryPure: inputs.jewelryPure, sellPerGram: [...inputs.sellPerGram], buybackPerGram: [...inputs.buybackPerGram], ...(inputs.otherPrices != null ? { otherPrices: [...inputs.otherPrices] } : {}) };
	const select = 'SELECT id, published_at::text AS published_at, entries, inputs, price_table FROM reference_price_publications';
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query(lock);
		const existing = await client.query(`${select} WHERE id = $1 AND published_by = $2 AND inputs = $3::jsonb`, [id, actorId, JSON.stringify(cleanInputs)]);
		if (existing.rows.length) { await client.query('COMMIT'); return { status: 'published', publication: existing.rows[0] }; }
		const latest = await client.query('SELECT id FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1');
		if ((latest.rows[0]?.id ?? null) !== expectedId) { await client.query('COMMIT'); return { status: 'conflict', publication: null }; }
		const formula = (await client.query('SELECT id, parameters FROM reference_price_formulas ORDER BY saved_at DESC, id DESC LIMIT 1')).rows[0];
		if ((formula?.id ?? null) !== formulaId) { await client.query('COMMIT'); return { status: 'formula_changed', publication: null }; }
		const parameters: FormulaParameters = formula ? upgradeParameters(formula.parameters) : defaultParameters;
		const problem = inputsProblem(cleanInputs, parameters);
		if (problem) throw new Error(problem);
		const table = computePriceTable(cleanInputs, parameters);
		// The stored list is the website's choice in "Tampilan harga" (the formula's own list when none of it is left).
		const website = chosenEntries(table, (await currentPriceDisplay(client, parameters)).settings.website.prices);
		const entries = website.length ? website : publicEntries(table, parameters);
		const result = await client.query(`INSERT INTO reference_price_publications (id, published_by, entries, inputs, parameters, price_table) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb) RETURNING id, published_at::text AS published_at, entries, inputs, price_table`,
			[id, actorId, JSON.stringify(entries), JSON.stringify(cleanInputs), JSON.stringify(parameters), JSON.stringify(table)]);
		await client.query('COMMIT');
		return { status: 'published', publication: result.rows[0] };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
