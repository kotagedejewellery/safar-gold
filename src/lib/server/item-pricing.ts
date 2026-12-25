import type { Pool, PoolClient } from 'pg';
import { itemPrice, type ItemPrice } from '../item-price';
import { isKaratChoice, karatChoices } from '../karat';
import { pmvMismatch, type Lane } from '../customer-inspection';
import type { PriceTable } from '../reference-price-formula';
import { advanceStage } from './service-stage';
import { refuseWhenPaid } from './payment-lock';

// The purity the CS types per item below the checklist, and the prices the session takes from Harga acuan
// (specs/modul-cs-pelanggan.md, bagian 3 and 4).

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A purity typed by the CS: percent with at most two decimals, 0 to 100. */
export function validItemPurity(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(value);
	return Boolean(match) && Number(match![1]) * 100 + Number((match![2] ?? '').padEnd(2, '0')) <= 10000;
}

type Queryable = Pool | PoolClient;
type Phase = 'initial' | 'validation';
const latestNoteSql = (item: string, phase: string, kind: string) => `(SELECT jsonb_build_object('status', n.status, 'note', n.note, 'weight_grams', n.weight_grams::text, 'purity_percent', n.purity_percent::text, 'result', n.customer_result)
	FROM inspection_notes n WHERE n.item_id = ${item} AND n.phase = ${phase} AND n.kind = '${kind}' ORDER BY n.created_at DESC, n.id DESC LIMIT 1)`;
// A karat picked as Kadar final reads as the lower bound of its range for the price (karatChoices), and is kept apart.
const karatLowSql = (column: string) => `CASE ${column} ${karatChoices.map((choice) => `WHEN '${choice.value}' THEN '${choice.low}'`).join(' ')} END`;
const latestAssessmentSql = (item: string, phase: string, value: string) => `(SELECT ${value} FROM item_purity_assessments a WHERE a.item_id = ${item} AND a.phase = ${phase} ORDER BY a.created_at DESC, a.id DESC LIMIT 1)`;
type Note = { status: string; note: string; weight_grams: string | null; purity_percent: string | null; result: string | null } | null;
type PhaseRow = { magnet: Note; weight: Note; water: Note; xrf: Note; pmv: Note; purity: string | null; karat?: string | null };

/**
 * The checklist of one phase is complete: every check of the lane (jewellery: magnet, water and XRF; logam mulia: XRF
 * and PMV) recorded or waiting with a reason, and the weight recorded with its grams.
 */
export function checklistComplete(row: PhaseRow, lane: Lane) {
	const done = (note: Note) => note !== null && (note.status === 'recorded' || note.note.trim().length > 0);
	return (lane === 'lm' ? done(row.pmv) : done(row.magnet) && done(row.water)) && done(row.xrf) && row.weight?.status === 'recorded' && row.weight.weight_grams !== null;
}
/**
 * Weight and purity of one phase: the recorded weight, and the purity set for the item, otherwise its XRF result.
 * karat: the karat picked as Kadar final, whose lower bound is the purity; null for a percent.
 */
function phaseBasis(row: PhaseRow) {
	return {
		weight: row.weight?.status === 'recorded' ? row.weight.weight_grams : null,
		purity: row.purity ?? (row.xrf?.status === 'recorded' ? row.xrf.purity_percent : null),
		karat: row.purity !== null ? row.karat ?? null : null
	};
}

const phaseSql = (item: string, phase: string) => `jsonb_build_object('magnet', ${latestNoteSql(item, phase, 'magnet')}, 'weight', ${latestNoteSql(item, phase, 'weight')},
	'water', ${latestNoteSql(item, phase, 'water')}, 'xrf', ${latestNoteSql(item, phase, 'xrf')}, 'pmv', ${latestNoteSql(item, phase, 'pmv')},
	'purity', ${latestAssessmentSql(item, phase, `COALESCE(a.purity_percent::text, ${karatLowSql('a.karat')})`)}, 'karat', ${latestAssessmentSql(item, phase, 'a.karat')})`;
async function sessionItems(client: Queryable, ticketId: string) {
	return (await client.query(`SELECT i.id, i.description, i.buyback_key, t.lane, ${phaseSql('i.id', "'initial'")} AS initial, ${phaseSql('i.id', "'validation'")} AS validation
		FROM service_items i JOIN queue_tickets t ON t.id = i.ticket_id WHERE i.ticket_id = $1 AND i.removed_at IS NULL ORDER BY i.created_at, i.id`, [ticketId])).rows as { id: string; description: string; buyback_key: string | null; lane: Lane; initial: PhaseRow; validation: PhaseRow }[];
}

/** The weight and purity an item's amount rests on: the final (validation) values, otherwise the first check's, each on its own. */
export function priceBasis(item: { initial: PhaseRow; validation: PhaseRow }) {
	const first = phaseBasis(item.initial), final = phaseBasis(item.validation);
	return { weight: final.weight ?? first.weight, purity: final.purity ?? first.purity, karat: final.purity !== null ? final.karat : first.karat };
}

type Publication = { id: string; published_at: string; price_table: PriceTable | null };
const publicationSql = 'SELECT id, published_at::text AS published_at, price_table FROM reference_price_publications';
async function latestPublication(client: Queryable): Promise<Publication | null> {
	return (await client.query(`${publicationSql} ORDER BY published_at DESC, id DESC LIMIT 1`)).rows[0] ?? null;
}
/** The publication the session's prices come from: the one fixed for it, otherwise the newest. */
export async function sessionPublication(client: Queryable, ticketId: string): Promise<Publication | null> {
	const fixed = (await client.query(`${publicationSql} p WHERE p.id = (SELECT price_publication_id FROM service_sessions WHERE ticket_id = $1)`, [ticketId])).rows[0];
	return fixed ?? latestPublication(client);
}
/** Fixes the newest publication for a session that has none yet, inside the caller's transaction. */
export async function fixSessionPublication(client: PoolClient, ticketId: string) {
	await client.query(`UPDATE service_sessions SET price_publication_id = (SELECT id FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1 FOR KEY SHARE)
		WHERE ticket_id = $1 AND price_publication_id IS NULL`, [ticketId]);
}

/** The price of every item of a session from its publication, for the formula and its readers (CS, tablet, versions). */
export async function priceItems(client: Queryable, ticketId: string) {
	const [items, publication] = await Promise.all([sessionItems(client, ticketId), sessionPublication(client, ticketId)]);
	const table = publication?.price_table ?? null;
	return {
		publication,
		items: items.map((item) => {
			const first = phaseBasis(item.initial), final = phaseBasis(item.validation), basis = priceBasis(item);
			const price = (weight: string | null, purity: string | null): ItemPrice => itemPrice({ weight, purity, buybackKey: item.buyback_key }, table);
			return {
				item_id: item.id, description: item.description, buyback_key: item.buyback_key,
				// PMV found the item not matching: Safar does not buy it, it leaves the transaction.
				rejected: item.initial.pmv?.status === 'recorded' && item.initial.pmv.result === pmvMismatch,
				initial: { ...first, checklist_complete: checklistComplete(item.initial, item.lane), price: price(first.weight, first.purity) },
				validation: { ...final, checklist_complete: checklistComplete(item.validation, item.lane), price: price(final.weight, final.purity) },
				basis: { ...basis, price: price(basis.weight, basis.purity) }
			};
		})
	};
}

/**
 * What the CS sees under Cek emas, Validasi and Tinjau: per item the weight and purity of each phase with the price
 * they give, from the session's publication. newer: a newer publication exists than the one fixed for the session.
 */
export async function sessionPricing(pool: Pool, ticketId: string, ownerId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const session = await pool.query('SELECT price_publication_id FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2', [ticketId, ownerId]);
	if (!session.rowCount) return null;
	const [{ publication, items }, latest] = await Promise.all([priceItems(pool, ticketId), latestPublication(pool)]);
	const view = (price: ItemPrice) => price.ok ? { ...price, problem: null } : { ok: false, key: null, label: null, karat: null, per_gram: null, amount: null, problem: price.problem };
	const phase = (entry: { weight: string | null; purity: string | null; karat: string | null; price: ItemPrice; checklist_complete?: boolean }) => ({ ...entry, price: view(entry.price) });
	return {
		publication: publication && { id: publication.id, published_at: publication.published_at },
		fixed: session.rows[0].price_publication_id !== null,
		newer: Boolean(latest && publication && latest.id !== publication.id),
		items: items.map((item) => ({ ...item, initial: phase(item.initial), validation: phase(item.validation), basis: phase(item.basis) }))
	};
}

export type PurityInput = { id: string; itemId: string; phase: string; purity?: string | null; karat?: string | null };

/**
 * Saves an item's purity for a phase ("Estimasi kadar awal" or "Kadar final"): a percent, or for the Kadar final of a
 * jewelry item the karat picked from Harga acuan's rows (never both). It needs that phase's checklist done
 * first (P14): magnet, water and XRF recorded or waiting with a reason, and the weight recorded. The first purity of
 * a session fixes the Harga acuan publication its prices come from. A replayed request (same id) returns the saved purity.
 */
export async function saveItemPurity(pool: Pool, ticketId: string, actorId: string, input: PurityInput) {
	if (!uuid.test(ticketId) || !input || !uuid.test(input.id) || !uuid.test(input.itemId) || !['initial', 'validation'].includes(input.phase)) throw new Error('Invalid purity');
	const karat = input.karat ?? null;
	if (karat !== null ? !isKaratChoice(karat) || input.purity != null || input.phase !== 'validation' : !validItemPurity(input.purity)) throw new Error('Invalid purity');
	const phase = input.phase as Phase, purity = karat === null ? input.purity!.replace(',', '.') : null;
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const owned = await client.query(`SELECT transaction_intent FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE`, [ticketId, actorId]);
		if (!owned.rowCount || owned.rows[0].transaction_intent === 'customer_buys') throw new Error('Inspection unavailable');
		const saved = await client.query('SELECT item_id, actor_id, phase, purity_percent::text AS purity_percent, karat, created_at::text AS created_at FROM item_purity_assessments WHERE id = $1', [input.id]);
		if (saved.rowCount) {
			const row = saved.rows[0];
			if (row.item_id !== input.itemId.toLowerCase() || row.actor_id !== actorId || row.phase !== phase || row.karat !== karat || (purity !== null && Number(row.purity_percent) !== Number(purity))) throw new Error('Request identifier already used');
			await client.query('COMMIT');
			return { status: 'saved', id: input.id, item_id: row.item_id, phase, purity_percent: row.purity_percent, karat: row.karat, created_at: row.created_at };
		}
		await refuseWhenPaid(client, ticketId);
		const item = (await client.query(`SELECT i.id, t.lane, ${phaseSql('i.id', '$2')} AS checks FROM service_items i JOIN queue_tickets t ON t.id = i.ticket_id WHERE i.id = $1 AND i.ticket_id = $3 AND i.removed_at IS NULL`, [input.itemId, phase, ticketId])).rows[0];
		if (!item) throw new Error('Inspection unavailable');
		// Logam mulia is priced by its buyback category: its purity is the percent of its XRF check.
		if (item.lane === 'lm') throw new Error('Invalid purity');
		if (!checklistComplete(item.checks, item.lane)) { await client.query('COMMIT'); return { status: 'checklist_incomplete', id: input.id, item_id: item.id, phase, purity_percent: null, karat: null, created_at: null }; }
		const row = (await client.query(`INSERT INTO item_purity_assessments (id, item_id, actor_id, phase, purity_percent, karat) VALUES ($1, $2, $3, $4, $5::numeric, $6)
			RETURNING purity_percent::text AS purity_percent, karat, created_at::text AS created_at`, [input.id, item.id, actorId, phase, purity, karat])).rows[0];
		await fixSessionPublication(client, ticketId);
		await advanceStage(client, ticketId, actorId, phase === 'validation' ? 'validation' : 'inspection');
		await client.query('COMMIT');
		return { status: 'saved', id: input.id, item_id: item.id, phase, ...row };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

/** Moves the session's prices to the newest Harga acuan publication, on purpose (P4). */
export async function useLatestPrices(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await refuseWhenPaid(client, ticketId);
		const result = await client.query(`UPDATE service_sessions SET price_publication_id = (SELECT id FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1 FOR KEY SHARE)
			WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL AND completed_at IS NULL RETURNING price_publication_id`, [ticketId, actorId]);
		if (!result.rowCount) throw new Error('Session unavailable');
		await client.query('COMMIT');
		return true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
