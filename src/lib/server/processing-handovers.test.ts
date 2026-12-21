import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { cancelProcessingHandover, createProcessingHandover, fixStockIntake, getProcessingHandover, recordProcessingResult, resultStockItems, stockIntake, stockTabCounts } from './processing-handovers';
import { buybackCategories } from './stock-catalog';
import { createStockItem, getStockItem, previewStockCorrection, stockHistory } from './manual-stock';
import { processingHandoverPdf } from './documents';
import { writeFileSync } from 'node:fs';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
type Check = { phase: string; kind: string; status: string; weight_grams: string | null; purity_percent: string | null };
const weight = (phase: string, grams: string): Check => ({ phase, kind: 'weight', status: 'recorded', weight_grams: grams, purity_percent: null });
const xrf = (phase: string, percent: string): Check => ({ phase, kind: 'xrf', status: 'recorded', weight_grams: null, purity_percent: percent });

describe.skipIf(!local)('barang masuk and serah terima pengolahan', () => {
	afterAll(async () => { await authPool.end(); });

	// A session with items and a version submitted to Finance; `paid` confirms it, `completed` completes the session.
	async function session(owner: string, finance: string, { lane = 'perhiasan', direction = 'pay', paid = true, completed = true, items }: { lane?: string; direction?: string; paid?: boolean; completed?: boolean; items: { description: string; amount: number; checks: Check[] }[] }) {
		const ticket = randomUUID(), version = randomUUID(), request = randomUUID(), ids = items.map(() => randomUUID());
		await authPool.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1900-01-02', $2, $3)", [ticket, lane, Math.floor(Math.random() * 1000000000) + 1]);
		await authPool.query('INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent) VALUES ($1, $2, $3)', [ticket, owner, direction === 'pay' ? 'customer_sells' : 'customer_buys']);
		for (const [index, item] of items.entries()) await authPool.query('INSERT INTO service_items (id, ticket_id, description) VALUES ($1, $2, $3)', [ids[index], ticket, item.description]);
		const draft = randomUUID();
		await authPool.query('INSERT INTO order_drafts (id, ticket_id, created_by) VALUES ($1, $2, $3)', [draft, ticket, owner]);
		const total = items.reduce((sum, item) => sum + item.amount, 0);
		await authPool.query(`INSERT INTO transaction_versions (id, ticket_id, draft_id, version, intent, amount_source, total_rupiah, basis, created_by) VALUES ($1, $2, $3, 1, $4, 'manual', $5, $6, $7)`,
			[version, ticket, draft, direction === 'pay' ? 'customer_sells' : 'customer_buys', total, randomUUID().replaceAll('-', ''), owner]);
		for (const [index, item] of items.entries()) await authPool.query('INSERT INTO transaction_version_items (version_id, position, item_id, description, inspections, amount_rupiah) VALUES ($1, $2, $3, $4, $5::jsonb, $6)',
			[version, index + 1, ids[index], item.description, JSON.stringify(item.checks), item.amount]);
		await authPool.query(`INSERT INTO payment_requests (id, ticket_id, version_id, invoice_number, direction, total_rupiah, submitted_by) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
			[request, ticket, version, `${direction === 'pay' ? 'BB' : 'J'}-19000102-${Math.floor(Math.random() * 1000000000) + 1000}`, direction, total, owner]);
		if (paid) await authPool.query("INSERT INTO payment_events (id, request_id, sequence, action, method, actor_id) VALUES ($1, $2, 1, 'confirmed', 'cash', $3)", [randomUUID(), request, finance]);
		if (completed) await authPool.query('UPDATE service_sessions SET completed_at = now(), completed_by = owner_id WHERE ticket_id = $1', [ticket]);
		return ids;
	}
	const mine = async (ids: string[]) => (await stockIntake(authPool)).items.filter((item) => ids.includes(item.item_id));

	it('takes every item Safar paid for into the store, hands it over once with fixed data and records the result into stock', async () => {
		const accounts: string[] = [];
		for (const role of ['cs', 'finance', 'admin'] as const) {
			const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
			accounts.push((await auth.api.createUser({ body: { email, password, name: `Uji ${role}`, role } })).user.id);
		}
		const [owner, finance, admin] = accounts;
		// The validation result wins over the first check; an item without XRF has no purity yet.
		const [ring, chain] = await session(owner, finance, { items: [
			{ description: 'Cincin emas', amount: 1012500, checks: [weight('initial', '1.3'), weight('validation', '1.25'), xrf('initial', '41.667')] },
			{ description: 'Kalung', amount: 3110400, checks: [weight('initial', '3.84')] }
		] });
		const [bar] = await session(owner, finance, { lane: 'lm', items: [{ description: 'LM Antam 5 gr', amount: 11000000, checks: [weight('initial', '5'), xrf('initial', '99.99')] }] });
		// Not in the store: unpaid, not completed, a confirmation cancelled, or the customer buying.
		const [unpaid] = await session(owner, finance, { paid: false, completed: false, items: [{ description: 'Belum dibayar', amount: 1000, checks: [] }] });
		const [open] = await session(owner, finance, { completed: false, items: [{ description: 'Belum selesai', amount: 1000, checks: [] }] });
		const [bought] = await session(owner, finance, { direction: 'receive', items: [{ description: 'LM dibeli', amount: 1000, checks: [] }] });
		const cancelledItem = (await session(owner, finance, { completed: false, items: [{ description: 'Konfirmasi dibatalkan', amount: 1000, checks: [] }] }))[0];
		const request = (await authPool.query('SELECT r.id FROM payment_requests r JOIN transaction_version_items i ON i.version_id = r.version_id WHERE i.item_id = $1', [cancelledItem])).rows[0].id;
		await authPool.query("INSERT INTO payment_events (id, request_id, sequence, action, reason, actor_id) VALUES ($1, $2, 2, 'cancelled', 'Salah konfirmasi', $3)", [randomUUID(), request, finance]);

		const listed = await mine([ring, chain, bar, unpaid, open, bought, cancelledItem]);
		expect(listed.map((item) => item.item_id).sort()).toEqual([ring, chain, bar].sort());
		// The Barang masuk tab counts every item in the store (other tests may add theirs at the same time).
		expect((await stockTabCounts(authPool)).intake).toBeGreaterThanOrEqual(3);
		expect(listed.find((item) => item.item_id === ring)).toMatchObject({ description: 'Cincin emas', lane: 'perhiasan', amount_rupiah: '1012500', weight_grams: '1.25', purity_percent: '41.667', estimate_grams: '0.52', fix: null });
		expect(listed.find((item) => item.item_id === ring)!.source_label).toMatch(/^P-\d{3,}, 2 Jan 1900$/);
		expect(listed.find((item) => item.item_id === chain)).toMatchObject({ weight_grams: '3.84', purity_percent: null, estimate_grams: null });
		expect(listed.find((item) => item.item_id === bar)!.source_label).toMatch(/^LM-/);

		// An item without purity cannot be handed over until an admin completes it with a reason.
		const handover = { id: randomUUID(), purpose: 'Pemurnian perhiasan', giverName: 'Uji Penyerah', receiverName: 'Uji Penerima', sealNumber: 'SG-01', packageCount: 1, note: null, itemIds: [ring, chain] };
		await expect(createProcessingHandover(authPool, admin, handover)).rejects.toThrow('Items incomplete');
		await expect(fixStockIntake(authPool, admin, { id: randomUUID(), itemId: chain, weight: '3,84', purity: '101', reason: 'XRF susulan' })).rejects.toThrow('Invalid fix');
		await expect(fixStockIntake(authPool, admin, { id: randomUUID(), itemId: chain, weight: '3,84', purity: '41,667', reason: 'ok' })).rejects.toThrow('Invalid fix');
		await expect(fixStockIntake(authPool, admin, { id: randomUUID(), itemId: bought, weight: '1', purity: '75', reason: 'Bukan barang masuk' })).rejects.toThrow('Item unavailable');
		const fix = { id: randomUUID(), itemId: chain, weight: '3,84', purity: '41,667', reason: 'XRF susulan di gudang' };
		expect(await fixStockIntake(authPool, admin, fix)).toMatchObject({ item_id: chain, weight_grams: '3.84', purity_percent: '41.667', estimate_grams: '1.6', recorded_purity: null, fix: { reason: 'XRF susulan di gudang', actor_name: 'Uji admin' } });
		expect(await fixStockIntake(authPool, admin, fix)).toMatchObject({ purity_percent: '41.667' });
		await expect(fixStockIntake(authPool, admin, { ...fix, purity: '50' })).rejects.toThrow('Fix unavailable');

		// Logam mulia carries the Harga acuan buyback row the CS chose (kept with its label then); an admin may set or change
		// it while completing the item. Jewelry has none, and a row not in Harga acuan is refused.
		const [row] = await buybackCategories(authPool);
		expect((await mine([bar]))[0]).toMatchObject({ buyback_key: null, buyback_label: null });
		await authPool.query("UPDATE service_items SET buyback_key = 'uji-lama', buyback_label = 'Kategori lama' WHERE id = $1", [bar]);
		expect((await mine([bar]))[0]).toMatchObject({ buyback_key: 'uji-lama', buyback_label: 'Kategori lama' });
		await expect(fixStockIntake(authPool, admin, { id: randomUUID(), itemId: bar, weight: '5', purity: '99.99', reason: 'Kategori uji', buybackKey: 'tidak-ada' })).rejects.toThrow('Invalid fix');
		await expect(fixStockIntake(authPool, admin, { id: randomUUID(), itemId: chain, weight: '3,84', purity: '41,667', reason: 'Kategori perhiasan', buybackKey: row.key })).rejects.toThrow('Invalid fix');
		const categorised = { id: randomUUID(), itemId: bar, weight: '5', purity: '99.99', reason: 'Kategori sesuai Harga acuan', buybackKey: row.key };
		expect(await fixStockIntake(authPool, admin, categorised)).toMatchObject({ buyback_key: row.key, buyback_label: row.label, weight_grams: '5' });
		expect(await fixStockIntake(authPool, admin, categorised)).toMatchObject({ buyback_key: row.key });
		await expect(fixStockIntake(authPool, admin, { ...categorised, buybackKey: null })).rejects.toThrow('Fix unavailable');
		// A later fix without a row keeps the one set before.
		expect(await fixStockIntake(authPool, admin, { id: randomUUID(), itemId: bar, weight: '5', purity: '99.99', reason: 'Timbang ulang saja' })).toMatchObject({ buyback_key: row.key, buyback_label: row.label });

		// Published once with a number and a fixed copy, ordered by purity; a replay returns it; the items leave the store.
		const created = await createProcessingHandover(authPool, admin, handover);
		expect((await stockTabCounts(authPool)).processing).toBeGreaterThanOrEqual(1);
		expect(created.number).toMatch(/^ST-\d{4}-\d{4,}$/);
		expect(await createProcessingHandover(authPool, admin, handover)).toEqual(created);
		await expect(createProcessingHandover(authPool, admin, { ...handover, itemIds: [ring] })).rejects.toThrow('Handover unavailable');
		expect((await mine([ring, chain, bar])).map((item) => item.item_id)).toEqual([bar]);
		await expect(createProcessingHandover(authPool, admin, { ...handover, id: randomUUID(), itemIds: [ring, bar] })).rejects.toThrow('Items unavailable');
		await expect(fixStockIntake(authPool, admin, { id: randomUUID(), itemId: ring, weight: '1', purity: '50', reason: 'Sudah diserahkan' })).rejects.toThrow('Item unavailable');
		const detail = await getProcessingHandover(authPool, created.id);
		expect(detail).toMatchObject({ number: created.number, purpose: 'Pemurnian perhiasan', giver_name: 'Uji Penyerah', receiver_name: 'Uji Penerima', seal_number: 'SG-01', package_count: 1, status: 'open', item_count: 2, total_weight: '5.09', total_estimate: '2.12', total_amount: '4122900' });
		expect(detail!.items.map((item: { item_id: string; estimate_grams: string }) => [item.item_id, item.estimate_grams])).toEqual(
			// Same purity and same session: the tie falls to the item id.
			[[ring, '0.52'], [chain, '1.6']].sort(([a], [b]) => a.localeCompare(b)));

		// The result: a finish date between the handover's day and today, once; its fine weight enters a stock item.
		const fine = randomUUID();
		await createStockItem(authPool, admin, fine, `Emas murni uji ${randomUUID().slice(0, 8)}`, 'gram');
		const today = (await authPool.query(`SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date::text AS today`)).rows[0].today as string;
		const result = { handoverId: created.id, finishedOn: today, fineWeight: '2,05', note: 'Susut wajar', stockItemId: fine, movementId: randomUUID() };
		await expect(recordProcessingResult(authPool, admin, { ...result, finishedOn: '2999-01-01' })).rejects.toThrow('Invalid finish date');
		await expect(recordProcessingResult(authPool, admin, { ...result, finishedOn: '2000-01-01' })).rejects.toThrow('Invalid finish date');
		await expect(recordProcessingResult(authPool, admin, { ...result, movementId: null })).rejects.toThrow('Invalid result');
		// A result is fine gold in gram: an item counted otherwise is neither offered nor accepted.
		const box = randomUUID();
		await createStockItem(authPool, admin, box, `Kotak uji ${randomUUID().slice(0, 8)}`, 'pcs');
		const targets = (await resultStockItems(authPool)).map((stock: { id: string }) => stock.id);
		expect(targets).toContain(fine);
		expect(targets).not.toContain(box);
		await expect(recordProcessingResult(authPool, admin, { ...result, stockItemId: box })).rejects.toThrow('Stock unavailable');
		expect((await getStockItem(authPool, box)).balance).toBe('0');
		await authPool.query('DELETE FROM stock_items WHERE id = $1', [box]);
		expect(await recordProcessingResult(authPool, admin, result)).toMatchObject({ status: 'done', finished_on: today, fine_weight: '2.05', result_note: 'Susut wajar', result_by_name: 'Uji admin', result_stock_unit: 'gram' });
		expect(await recordProcessingResult(authPool, admin, result)).toMatchObject({ status: 'done' });
		await expect(recordProcessingResult(authPool, admin, { ...result, fineWeight: '2' })).rejects.toThrow('Result recorded');
		await expect(cancelProcessingHandover(authPool, admin, created.id, 'Terlambat')).rejects.toThrow('Result recorded');
		expect((await getStockItem(authPool, fine)).balance).toBe('2.05');
		const movement = (await stockHistory(authPool, fine, null)).movements[0];
		expect(movement).toMatchObject({ direction: 'in', quantity: '2.05', reason: `Hasil pengolahan ${created.number}`, kind: 'processing' });
		// Like a sale, the result movement is not corrected in the Stock menu.
		expect(await previewStockCorrection(authPool, fine, movement.id, '1')).toBeNull();

		// A cancelled handover returns its items to the store and takes no result; cancelling again returns it.
		const second = await createProcessingHandover(authPool, admin, { ...handover, id: randomUUID(), purpose: 'Lebur', itemIds: [bar], sealNumber: null, packageCount: null });
		expect(second.number).not.toBe(created.number);
		await expect(cancelProcessingHandover(authPool, admin, second.id, 'ok')).rejects.toThrow('Invalid cancellation');
		expect(await cancelProcessingHandover(authPool, admin, second.id, 'Salah pilih barang')).toMatchObject({ status: 'cancelled', cancel_reason: 'Salah pilih barang', cancelled_by_name: 'Uji admin' });
		expect(await cancelProcessingHandover(authPool, admin, second.id, 'Salah pilih barang')).toMatchObject({ status: 'cancelled' });
		await expect(recordProcessingResult(authPool, admin, { handoverId: second.id, finishedOn: today, fineWeight: '5' })).rejects.toThrow('Handover cancelled');
		expect((await mine([bar])).map((item) => item.item_id)).toEqual([bar]);
		expect((await getProcessingHandover(authPool, second.id))!.items).toHaveLength(1);
		// Fine gold chosen by its key ("pure"): its item is made when missing, and the result enters it.
		const third = await createProcessingHandover(authPool, admin, { ...handover, id: randomUUID(), purpose: 'Lebur', itemIds: [bar], sealNumber: null, packageCount: null });
		await expect(recordProcessingResult(authPool, admin, { handoverId: third.id, finishedOn: today, fineWeight: '4,9', stockKey: 'lm:1', movementId: randomUUID() })).rejects.toThrow('Invalid result');
		const pureResult = { handoverId: third.id, finishedOn: today, fineWeight: '4,9', stockKey: 'pure', movementId: randomUUID() };
		expect(await recordProcessingResult(authPool, admin, pureResult)).toMatchObject({ status: 'done', result_stock_name: 'Emas murni', result_stock_unit: 'gram' });
		expect(await recordProcessingResult(authPool, admin, pureResult)).toMatchObject({ status: 'done' });
		// Fine gold is shared with the stock test, which may weigh it at the same time: the result is checked by its own
		// movement (once, 4,9 gram in), not by the balance.
		const pure = (await authPool.query("SELECT id FROM stock_items WHERE catalog_key = 'pure'")).rows[0];
		const entered = (await stockHistory(authPool, pure.id, null, 'processing')).movements.filter((movement: { reason: string }) => movement.reason === `Hasil pengolahan ${third.number}`);
		expect(entered).toEqual([expect.objectContaining({ direction: 'in', quantity: '4.9', kind: 'processing' })]);
		// The form renders for a handover with a result and a cancelled one; HANDOVER_PDF_OUT keeps copies to look at.
		for (const [id, name] of [[created.id, 'done'], [second.id, 'cancelled']]) {
			const pdf = await processingHandoverPdf(authPool, id);
			expect(Buffer.from(pdf!.bytes).subarray(0, 5).toString()).toBe('%PDF-');
			if (process.env.HANDOVER_PDF_OUT) writeFileSync(`${process.env.HANDOVER_PDF_OUT}/${name}.pdf`, pdf!.bytes);
		}
		expect(await processingHandoverPdf(authPool, randomUUID())).toBeNull();
	}, 30000);
});
