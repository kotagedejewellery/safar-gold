import { randomUUID } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addServiceItem } from './service-items';
import { addInspectionNote, type InspectionInput } from './inspection';
import { validateItem } from './validated-item.fixture';
import { openDraftOrder } from './order-drafts';
import { saveTransactionIntent } from './service-session';
import { getServiceStage, saveServiceStage } from './service-stage';
import { saveTransactionVersion } from './transaction-versions';
import { saveItemPurity, sessionPricing } from './item-pricing';
import { removeServiceItem } from './item-removal';
import { reportPdf } from './documents';
import { pmvMismatchReason } from '../intake-options';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
const table = { jewelry: [], sell: [], buyback: [{ id: 'rm-3-5', label: 'RM 3-5 gr', perGram: '2100000' }], other: [] };

// The text drawn in a PDF: its content streams inflated, with text shown as hex; hex(text) finds a phrase in it.
function pdfContent(bytes: Uint8Array) {
	const raw = Buffer.from(bytes), parts: string[] = [];
	for (let at = raw.indexOf('stream'); at !== -1; at = raw.indexOf('stream', at + 6)) {
		if (raw.subarray(at - 3, at).toString() === 'end') continue;
		const begin = at + (raw[at + 6] === 13 ? 8 : 7), end = raw.indexOf('endstream', begin);
		try { parts.push(inflateSync(raw.subarray(begin, end)).toString('latin1')); } catch { parts.push(raw.subarray(begin, end).toString('latin1')); }
	}
	return parts.join(' ');
}
const hex = (text: string) => Buffer.from(text, 'latin1').toString('hex').toUpperCase();

// Logam mulia the customer sells is checked once, by XRF and PMV, without cutting or validation (owner, 2026-12-25).
describe.skipIf(!local)('logam mulia buyback: one check, XRF and PMV', () => {
	afterAll(async () => { await authPool.end(); });
	async function session(lane: 'lm' | 'perhiasan') {
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		const owner = (await auth.api.createUser({ body: { email, password, name: 'LM Test', role: 'cs' } })).user.id;
		const ticket = randomUUID(), publication = randomUUID();
		await authPool.query("INSERT INTO reference_price_publications (id, published_by, published_at, entries, inputs, parameters, price_table) VALUES ($1, $2, '1900-01-01', $3, '{}', '{}', $4)",
			[publication, owner, JSON.stringify([{ name: 'Buyback RM 3-5 gr', unit: 'gram', amount: '2100000' }]), JSON.stringify(table)]);
		await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01',$2,$3)", [ticket, lane, Math.floor(Math.random() * 1000000000) + 1]);
		await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id,item_count,price_publication_id) VALUES ($1,$2,1,$3)', [ticket, owner, publication]);
		await saveTransactionIntent(authPool, ticket, owner, 'customer_sells', 0);
		const check = (itemId: string, kind: string, extra: Partial<InspectionInput> = {}) =>
			addInspectionNote(authPool, ticket, owner, { id: randomUUID(), itemId, phase: 'initial', kind, status: 'recorded', note: '', ...extra });
		return { owner, ticket, check, stage: () => getServiceStage(authPool, ticket, owner) };
	}

	it('goes from the check straight to Tinjau informasi and can be priced and saved', async () => {
		const { owner, ticket, check, stage } = await session('lm');
		const bar = randomUUID();
		await expect(addServiceItem(authPool, ticket, owner, bar, 'Antam 5 gram')).rejects.toThrow('Buyback category required');
		await addServiceItem(authPool, ticket, owner, bar, 'Antam 5 gram', null, 'rm-3-5');

		// Only the weight read from the packaging, XRF with its percent and PMV with its verdict exist, and only once.
		await expect(check(bar, 'magnet')).rejects.toThrow('Invalid inspection note');
		await expect(check(bar, 'water')).rejects.toThrow('Invalid inspection note');
		await expect(check(bar, 'xrf', { phase: 'validation', purity_percent: '99,99' })).rejects.toThrow('Invalid inspection note');
		await expect(check(bar, 'xrf')).rejects.toThrow('Invalid purity');
		await expect(check(bar, 'pmv')).rejects.toThrow('Invalid PMV result');
		await expect(check(bar, 'pmv', { customer_result: 'Bagus' })).rejects.toThrow('Invalid PMV result');
		await expect(saveItemPurity(authPool, ticket, owner, { id: randomUUID(), itemId: bar, phase: 'initial', purity: '99' })).rejects.toThrow('Invalid purity');

		await check(bar, 'weight', { weight_grams: '5,00' });
		await check(bar, 'xrf', { purity_percent: '99,99' });
		expect(await stage()).toMatchObject({ stage: 'inspection', review_ready: false, lane: 'lm' });
		expect(await saveServiceStage(authPool, ticket, owner, randomUUID(), 'validation', (await stage())!.version, 'Koreksi uji')).toMatchObject({ status: 'not_allowed' });
		await check(bar, 'pmv', { customer_result: 'Sesuai' });
		expect(await stage()).toMatchObject({ stage: 'review', review_ready: true });

		expect((await sessionPricing(authPool, ticket, owner))!.items[0]).toMatchObject({ rejected: false,
			initial: { weight: '5.00', purity: '99.99', checklist_complete: true }, basis: { price: { ok: true, amount: '10500000' } } });
		await openDraftOrder(authPool, ticket, owner);
		expect(await saveTransactionVersion(authPool, ticket, owner, randomUUID(), 0, [{ itemId: bar, amount: '10500000' }])).toEqual({ status: 'saved', version: 1 });
	});

	it('prints one check without phases, the PMV verdict and where the weight comes from', async () => {
		const { owner, ticket, check } = await session('lm');
		const bar = randomUUID();
		await addServiceItem(authPool, ticket, owner, bar, 'Antam 5 gram', null, 'rm-3-5');
		await check(bar, 'weight', { weight_grams: '5,00' });
		await check(bar, 'xrf', { purity_percent: '99,99' });
		await check(bar, 'pmv', { customer_result: 'Sesuai' });
		const text = pdfContent((await reportPdf(authPool, ticket, owner))!.bytes);
		for (const phrase of ['Pemeriksaan: Berat (kemasan atau sertifikat)', '5,00 gram', 'Pemeriksaan: XRF', '99,99%', 'Pemeriksaan: PMV', 'Sesuai']) expect(text, phrase).toContain(hex(phrase));
		for (const phrase of ['Pemeriksaan awal', 'Validasi ulang']) expect(text, phrase).not.toContain(hex(phrase));
	});

	it('an item PMV finds not matching cannot reach the agreement and leaves the transaction', async () => {
		const { owner, ticket, check, stage } = await session('lm');
		const bar = randomUUID(), other = randomUUID();
		for (const id of [bar, other]) {
			await addServiceItem(authPool, ticket, owner, id, 'Antam 5 gram', null, 'rm-3-5');
			await check(id, 'weight', { weight_grams: '5,00' });
			await check(id, 'xrf', { purity_percent: '99,99' });
		}
		await check(other, 'pmv', { customer_result: 'Sesuai' });
		await check(bar, 'pmv', { customer_result: 'Tidak sesuai' });
		expect(await stage()).toMatchObject({ stage: 'inspection', review_ready: false });
		await openDraftOrder(authPool, ticket, owner);
		expect(await saveTransactionVersion(authPool, ticket, owner, randomUUID(), 0, [bar, other].map((itemId) => ({ itemId, amount: '10500000' })))).toEqual({ status: 'not_ready', version: 0 });
		expect((await sessionPricing(authPool, ticket, owner))!.items.map((item) => item.rejected).sort()).toEqual([false, true]);
		expect(await removeServiceItem(authPool, ticket, owner, bar, pmvMismatchReason)).toEqual({ status: 'removed' });
		expect(await stage()).toMatchObject({ stage: 'review', review_ready: true });
	});

	it('leaves jewellery with its four checks and validation', async () => {
		const { owner, ticket, check, stage } = await session('perhiasan');
		const ring = randomUUID();
		await addServiceItem(authPool, ticket, owner, ring, 'Cincin uji');
		await expect(check(ring, 'pmv', { customer_result: 'Sesuai' })).rejects.toThrow('Invalid inspection note');
		await check(ring, 'weight', { weight_grams: '5,00' });
		await check(ring, 'xrf');
		expect(await stage()).toMatchObject({ stage: 'inspection', review_ready: false, lane: 'perhiasan' });
		await check(ring, 'xrf', { phase: 'validation' });
		expect(await stage()).toMatchObject({ stage: 'validation', review_ready: false });
		await validateItem(ticket, owner, ring);
		expect(await stage()).toMatchObject({ stage: 'review' });
	});
});
