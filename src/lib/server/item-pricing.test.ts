import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addServiceItem } from './service-items';
import { addInspectionNote } from './inspection';
import { openDraftOrder } from './order-drafts';
import { saveTransactionIntent } from './service-session';
import { listTransactionVersions, saveTransactionVersion } from './transaction-versions';
import { saveItemPurity, sessionPricing, useLatestPrices } from './item-pricing';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
const table = {
	jewelry: [{ key: 'jewelry:K17', label: 'K17', purity: '70,83%–74,99%', percent: '80,00%', amount: '1306000' }, { key: 'jewelry:K18', label: 'K18', purity: '75,00%–79,16%', percent: '80,00%', amount: '1383000' }],
	sell: [], buyback: [], other: []
};

describe.skipIf(!local)('item purity and Harga acuan prices', () => {
	afterAll(async () => { await authPool.end(); });
	it('needs the checklist before the purity, prices from the session publication and asks a reason for another amount', async () => {
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		const owner = (await auth.api.createUser({ body: { email, password, name: 'Harga Test', role: 'cs' } })).user.id;
		const ticket = randomUUID(), item = randomUUID(), publication = randomUUID();
		await authPool.query("INSERT INTO reference_price_publications (id, published_by, published_at, entries, inputs, parameters, price_table) VALUES ($1, $2, '1900-01-01', $3, '{}', '{}', $4)",
			[publication, owner, JSON.stringify([{ name: 'Buyback perhiasan K17', unit: 'gram', amount: '1306000' }]), JSON.stringify(table)]);
		await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2)", [ticket, Math.floor(Math.random() * 1000000000) + 1]);
		// The session's prices are fixed to the test publication, so publications from other tests do not matter.
		await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id,item_count,price_publication_id) VALUES ($1,$2,1,$3)', [ticket, owner, publication]);
		await saveTransactionIntent(authPool, ticket, owner, 'customer_sells', 0);
		await addServiceItem(authPool, ticket, owner, item, 'Gelang uji');
		const check = (phase: 'initial' | 'validation', kind: 'magnet' | 'weight' | 'water' | 'xrf', extra: { status?: 'pending' | 'recorded'; note?: string; weight_grams?: string } = {}) =>
			addInspectionNote(authPool, ticket, owner, { id: randomUUID(), itemId: item, phase, kind, status: extra.status ?? 'recorded', note: extra.note ?? '', weight_grams: extra.weight_grams ?? null });
		const purity = (phase: 'initial' | 'validation', value: string, id = randomUUID()) => saveItemPurity(authPool, ticket, owner, { id, itemId: item, phase, purity: value });

		// A tick alone is a recorded check; a new weight has exactly two decimals.
		await check('initial', 'magnet');
		for (const weight of ['3.5', '3.555', '3']) await expect(check('initial', 'weight', { weight_grams: weight })).rejects.toThrow('Invalid weight');
		await check('initial', 'weight', { weight_grams: '3,55' });
		await check('initial', 'water', { status: 'pending' });
		// Purity waits for the checklist: water is waiting without a reason and XRF is missing.
		expect(await purity('initial', '71,05')).toMatchObject({ status: 'checklist_incomplete' });
		await check('initial', 'water', { status: 'pending', note: 'Menunggu timbangan air' });
		await check('initial', 'xrf');
		for (const value of ['71.055', '100.01', '-1', 'abc']) await expect(purity('initial', value)).rejects.toThrow('Invalid purity');
		const first = randomUUID();
		expect(await purity('initial', '71,05', first)).toMatchObject({ status: 'saved', purity_percent: '71.05' });
		expect(await purity('initial', '71,05', first)).toMatchObject({ status: 'saved' });
		await expect(purity('initial', '72', first)).rejects.toThrow('Request identifier already used');

		// The preview: 3,55 gr × K17 Rp1.306.000 = Rp4.636.300 (the reference receipt).
		const preview = await sessionPricing(authPool, ticket, owner);
		expect(preview).toMatchObject({ publication: { id: publication }, fixed: true });
		const latest = async () => (await authPool.query('SELECT id FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1')).rows[0].id;
		expect(preview!.newer).toBe((await latest()) !== publication);
		expect(preview!.items[0].initial).toMatchObject({ weight: '3.55', purity: '71.05', checklist_complete: true, price: { ok: true, karat: 17, per_gram: '1306000', amount: '4636300' } });
		expect(preview!.items[0].validation).toMatchObject({ weight: null, purity: null, checklist_complete: false, price: { ok: false, problem: 'no_weight' } });

		// After cutting: the checklist again and the final purity; the price rests on the final values.
		await check('validation', 'magnet'); await check('validation', 'water'); await check('validation', 'xrf');
		await check('validation', 'weight', { weight_grams: '3.50' });
		expect(await purity('validation', '75')).toMatchObject({ status: 'saved', purity_percent: '75.00' });
		expect((await sessionPricing(authPool, ticket, owner))!.items[0].basis).toMatchObject({ weight: '3.50', purity: '75.00', price: { karat: 18, amount: '4840500' } });

		// The version keeps the formula price and its basis; another amount needs a reason.
		// Tinjau informasi waits for every check, so the water check of the first round is recorded now.
		await check('initial', 'water');
		await openDraftOrder(authPool, ticket, owner);
		expect(await saveTransactionVersion(authPool, ticket, owner, randomUUID(), 0, [{ itemId: item, amount: '4800000' }])).toEqual({ status: 'reason_required', version: 0 });
		expect(await saveTransactionVersion(authPool, ticket, owner, randomUUID(), 0, [{ itemId: item, amount: '4800000', note: 'Disepakati dengan pelanggan' }])).toEqual({ status: 'saved', version: 1 });
		const version = (await listTransactionVersions(authPool, ticket, owner))!.versions[0];
		expect(version).toMatchObject({ amount_source: 'formula', total_rupiah: '4800000', status: 'current' });
		expect(version.items[0]).toMatchObject({ amount_rupiah: '4800000', formula_rupiah: '4840500', per_gram_rupiah: '1383000', price_label: 'Buyback perhiasan K18', weight_grams: '3.50', purity_percent: '75.00', price_note: 'Disepakati dengan pelanggan' });
		// A new purity changes what the version rests on.
		await purity('validation', '75.10');
		expect((await listTransactionVersions(authPool, ticket, owner))!.versions[0].status).toBe('stale');
		expect(await saveTransactionVersion(authPool, ticket, owner, randomUUID(), 1, [{ itemId: item, amount: '4840500' }])).toEqual({ status: 'saved', version: 2 });

		// Moving to the newest publication is a choice of the CS.
		expect(await useLatestPrices(authPool, ticket, owner)).toBe(true);
		expect((await sessionPricing(authPool, ticket, owner))!.publication!.id).toBe(await latest());
		expect(await sessionPricing(authPool, ticket, randomUUID())).toBeNull();
	});
});
