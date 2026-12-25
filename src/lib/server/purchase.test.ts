import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { addServiceItem, listServiceItems, saleStockItems } from './service-items';
import { openDraftOrder } from './order-drafts';
import { saveTransactionIntent } from './service-session';
import { listTransactionVersions, saveTransactionVersion } from './transaction-versions';
import { connectTablet, customerView, tabletToken } from './customer-pairing';
import { applyPurchasePick, lineRupiah, lmSellPrice, purchasePricing, sendPurchasePick, sessionPurchasePick } from './purchase';
import { getServiceStage } from './service-stage';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
// Sizes no real price list has, so stock and prices of other tests do not meet these.
const small = '777.5', big = '7777';
const table = (smallPrice: string) => ({ jewelry: [], buyback: [], other: [], sell: [
	{ weight: small, perGram: '2000000', amount: smallPrice }, { weight: big, perGram: '1900000', amount: '14776300000' }, { weight: '7776', perGram: '1', amount: '0' }] });

async function account(role: 'cs' | 'customer_tablet', accounts: string[]) {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const user = (await auth.api.createUser({ body: { email, password, name: `Beli ${role}`, role } })).user;
	accounts.push(user.id);
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
}
async function graphql(query: string, variables: Record<string, unknown>, cookie: string) {
	const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query, variables }) });
	return response.json();
}

describe('purchase prices', () => {
	it('reads the sell price per keping and multiplies it by the quantity, rounding half up', () => {
		expect(lmSellPrice(table('1555000000'), small)).toEqual({ key: `sell:${small}`, label: 'Jual LM 777,5 gr', per_unit: '1555000000', per_gram: '2000000' });
		expect(lmSellPrice(table('1555000000'), '7776')).toBeNull();
		expect(lmSellPrice(table('1555000000'), '1')).toBeNull();
		expect(lmSellPrice(null, small)).toBeNull();
		expect(lineRupiah('1555000.5', '3')).toBe('4665002');
		expect(lineRupiah('2813000', '2')).toBe('5626000');
	});
});

describe.skipIf(!local)('buying logam mulia at Harga acuan prices', () => {
	afterAll(async () => { await authPool.end(); });
	it('locks the amount to Harga acuan and lets the customer pick on the tablet for the CS to use', async () => {
		const accounts: string[] = [];
		const ticket = randomUUID(), desk = randomUUID(), publications = [randomUUID(), randomUUID()], stocks = [randomUUID(), randomUUID(), randomUUID()];
		try {
			const owner = await account('cs', accounts), other = await account('cs', accounts), tablet = await account('customer_tablet', accounts);
			for (const [index, id] of publications.entries()) await authPool.query("INSERT INTO reference_price_publications (id, published_by, published_at, entries, inputs, parameters, price_table) VALUES ($1, $2, '1900-01-01', $3, '{}', '{}', $4)",
				[id, owner.id, JSON.stringify([{ name: 'Jual LM uji', unit: 'keping', amount: '1555000000' }]), JSON.stringify(table(index === 0 ? '1555000000' : '1600000000'))]);
			await authPool.query(`INSERT INTO stock_items (id, name, unit, balance, created_by, catalog_key) VALUES ($1, 'Logam mulia 777,5 gram', 'keping', 3, $4, $5),
				($2, 'Logam mulia 7777 gram', 'keping', 1, $4, $6), ($3, 'Kotak perhiasan uji', 'buah', 5, $4, NULL)`, [...stocks, owner.id, `lm:${small}`, `lm:${big}`]);
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','lm',$2)", [ticket, Math.floor(Math.random() * 1000000000) + 1]);
			// The session's prices are fixed to the first test publication, so publications from other tests do not matter.
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id,price_publication_id) VALUES ($1,$2,$3)', [ticket, owner.id, publications[0]]);
			await saveTransactionIntent(authPool, ticket, owner.id, 'customer_buys', 0);
			await authPool.query("INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by) VALUES ($1,$2,$3,$4)", [desk, ticket, `Uji ${desk}`, owner.id]);
			const token = tabletToken(tablet.id);
			await connectTablet(authPool, desk, token, owner.id);

			// The tablet lists the sizes Harga acuan sells with a price (smallest first) and the keping in stock.
			const view = await customerView(authPool, token);
			expect(view!.purchase).toEqual({ publication: { id: publications[0], published_at: expect.any(String) }, pick: null, amounts: [], options: [
				{ key: `lm:${small}`, weight: small, label: '777,5 gr', per_unit: '1555000000', available: 3 },
				{ key: `lm:${big}`, weight: big, label: '7777 gr', per_unit: '14776300000', available: 1 }] });
			// The CS sees the session's price per keping next to the stock.
			expect((await saleStockItems(authPool, ticket)).find((row) => row.id === stocks[0])).toMatchObject({ price: '1555000000' });

			// The customer sends a pick; prices other than the session's, too many keping or a broken pick are refused.
			const pick = (lines: unknown, publicationId = publications[0], id = randomUUID()) => sendPurchasePick(authPool, token, { id, publicationId, lines: JSON.stringify(lines) });
			expect(await pick([{ key: `lm:${small}`, quantity: 1 }], publications[1])).toEqual({ status: 'prices_changed' });
			expect(await pick([{ key: 'lm:7776', quantity: 1 }])).toEqual({ status: 'prices_changed' });
			expect(await pick([{ key: `lm:${big}`, quantity: 2 }])).toEqual({ status: 'stock_short' });
			for (const lines of [[], [{ key: `lm:${small}`, quantity: 0 }], [{ key: `lm:${small}`, quantity: 1.5 }], [{ key: `lm:${small}`, quantity: 1 }, { key: `lm:${small}`, quantity: 1 }], [{ key: 'pure', quantity: 1 }]]) {
				await expect(pick(lines)).rejects.toThrow('Invalid pick');
			}
			await expect(sendPurchasePick(authPool, tabletToken(owner.id), { id: randomUUID(), publicationId: publications[0], lines: JSON.stringify([{ key: `lm:${small}`, quantity: 1 }]) })).rejects.toThrow('Pick unavailable');
			const first = randomUUID(), lines = [{ key: `lm:${small}`, quantity: 2 }, { key: `lm:${big}`, quantity: 1 }];
			expect(await pick(lines, publications[0], first)).toEqual({ status: 'sent' });
			expect(await pick(lines, publications[0], first)).toEqual({ status: 'sent' });
			await expect(pick([{ key: `lm:${small}`, quantity: 1 }], publications[0], first)).rejects.toThrow('Pick unavailable');
			const priced = { id: first, applied: false, total: '17886300000', lines: [
				{ key: `lm:${small}`, label: '777,5 gr', quantity: 2, per_unit: '1555000000', amount: '3110000000' },
				{ key: `lm:${big}`, label: '7777 gr', quantity: 1, per_unit: '14776300000', amount: '14776300000' }] };
			expect((await customerView(authPool, token))!.purchase.pick).toMatchObject(priced);

			// Only the session's CS sees and uses the pick; using it records both items at once and reaches "Pilih barang".
			expect(await sessionPurchasePick(authPool, ticket, other.id)).toBeNull();
			expect(await sessionPurchasePick(authPool, ticket, owner.id)).toMatchObject(priced);
			await expect(applyPurchasePick(authPool, ticket, other.id, first)).rejects.toThrow('Pick unavailable');
			expect(await applyPurchasePick(authPool, ticket, owner.id, randomUUID())).toEqual({ status: 'outdated' });
			expect((await graphql('mutation($t: ID!, $p: ID!) { applyPurchasePick(ticketId: $t, pickId: $p) { status } }', { t: ticket, p: first }, owner.cookie)).data.applyPurchasePick).toEqual({ status: 'applied' });
			expect(await applyPurchasePick(authPool, ticket, owner.id, first)).toEqual({ status: 'applied' });
			const items = (await authPool.query('SELECT id, description, trim_scale(quantity)::text AS quantity FROM service_items WHERE ticket_id = $1 ORDER BY description', [ticket])).rows;
			expect(items.map((item) => [item.description, item.quantity])).toEqual([['Logam mulia 777,5 gram, 2 keping', '2'], ['Logam mulia 7777 gram, 1 keping', '1']]);
			expect(await getServiceStage(authPool, ticket, owner.id)).toMatchObject({ stage: 'inspection' });
			// The stock left for the tablet counts the items of the session.
			expect((await customerView(authPool, token))!.purchase.options.map((option: { available: number }) => option.available)).toEqual([1, 0]);
			// After the CS takes the pick in, the tablet keeps the Harga acuan amount of each item, in the order of the items.
			const applied = (await customerView(authPool, token))!;
			const expected: Record<string, string> = { 'Logam mulia 777,5 gram, 2 keping': '3110000000', 'Logam mulia 7777 gram, 1 keping': '14776300000' };
			expect(applied.purchase.amounts).toEqual(applied.items.map((item: { description: string }) => expected[item.description]));
			expect(await pick([{ key: `lm:${small}`, quantity: 2 }])).toEqual({ status: 'stock_short' });

			// A typed item from other stock keeps the CS's amount; logam mulia is locked to price × keping.
			const box = randomUUID();
			await addServiceItem(authPool, ticket, owner.id, box, '', { itemId: stocks[2], quantity: '1' });
			const [smallItem, bigItem] = items;
			const pricing = await purchasePricing(authPool, ticket, owner.id);
			expect(await purchasePricing(authPool, ticket, other.id)).toBeNull();
			expect(pricing!.publication).toMatchObject({ id: publications[0] });
			expect(new Map(pricing!.items.map((line) => [line.item_id, line]))).toEqual(new Map([
				[smallItem.id, { item_id: smallItem.id, locked: true, quantity: '2', price: { key: `sell:${small}`, label: 'Jual LM 777,5 gr', per_unit: '1555000000', per_gram: '2000000' }, amount: '3110000000', lm_weight: small }],
				[bigItem.id, { item_id: bigItem.id, locked: true, quantity: '1', price: { key: `sell:${big}`, label: 'Jual LM 7777 gr', per_unit: '14776300000', per_gram: '1900000' }, amount: '14776300000', lm_weight: big }],
				[box, { item_id: box, locked: false, quantity: '1', price: null, amount: null, lm_weight: null }]]));
			// The drawn bars: the tablet and the CS list get each logam mulia item's size and keping; other stock has none.
			expect((await customerView(authPool, token))!.items.map((item: { lm_weight: string | null; quantity: string | null }) => [item.lm_weight, item.quantity])).toEqual(expect.arrayContaining([[small, '2'], [big, '1'], [null, '1']]));
			expect((await listServiceItems(authPool, ticket, owner.id)).map((item) => item.lm_weight).sort()).toEqual([big, small, null].sort());
			await openDraftOrder(authPool, ticket, owner.id);
			const save = (amounts: { itemId: string; amount: string; note?: string }[], version = 0, discount: { amount: string; reason?: string } | null = null) => saveTransactionVersion(authPool, ticket, owner.id, randomUUID(), version, amounts, discount);
			expect(await save([{ itemId: smallItem.id, amount: '3000000000' }, { itemId: bigItem.id, amount: '14776300000' }, { itemId: box, amount: '50000' }])).toMatchObject({ status: 'price_fixed' });
			expect(await save([{ itemId: smallItem.id, amount: '3000000000', note: 'Diskon' }, { itemId: bigItem.id, amount: '14776300000' }, { itemId: box, amount: '50000' }])).toMatchObject({ status: 'price_fixed' });
			expect(await save([{ itemId: smallItem.id, amount: '3110000000' }, { itemId: bigItem.id, amount: '14776300000' }, { itemId: box, amount: '50000' }])).toEqual({ status: 'saved', version: 1 });
			const saved = (await listTransactionVersions(authPool, ticket, owner.id))!.versions[0];
			expect(saved).toMatchObject({ total_rupiah: '17886350000', price_published_at: expect.any(String) });
			const lines2 = (await authPool.query('SELECT item_id, price_key, price_label, per_gram_rupiah::text AS per_gram, formula_rupiah::text AS formula FROM transaction_version_items WHERE version_id = $1', [saved.id])).rows;
			expect(lines2.find((line) => line.item_id === smallItem.id)).toEqual({ item_id: smallItem.id, price_key: `sell:${small}`, price_label: 'Jual LM 777,5 gr', per_gram: '2000000', formula: '3110000000' });
			expect(lines2.find((line) => line.item_id === box)).toMatchObject({ price_key: null, formula: null });
			expect((await authPool.query('SELECT amount_source, price_publication_id FROM transaction_versions WHERE id = $1', [saved.id])).rows[0]).toEqual({ amount_source: 'formula', price_publication_id: publications[0] });
			expect(saved).toMatchObject({ discount_rupiah: '0', discount_reason: null });

			// One discount on the whole purchase (owner, 2026-12-24): whole thousands, with a reason, below the subtotal.
			// The prices per keping stay locked; the total is what the customer pays.
			const right = [{ itemId: smallItem.id, amount: '3110000000' }, { itemId: bigItem.id, amount: '14776300000' }, { itemId: box, amount: '50000' }];
			await expect(save(right, 1, { amount: '150500', reason: 'Pelanggan tetap' })).rejects.toThrow('Invalid transaction detail');
			await expect(save(right, 1, { amount: '150000' })).rejects.toThrow('Invalid transaction detail');
			await expect(save(right, 1, { amount: '150000', reason: '   ' })).rejects.toThrow('Invalid transaction detail');
			await expect(save(right, 1, { amount: '0', reason: 'Tanpa diskon' })).rejects.toThrow('Invalid transaction detail');
			await expect(save(right, 1, { amount: '-1000', reason: 'Pelanggan tetap' })).rejects.toThrow('Invalid transaction detail');
			expect(await save(right, 1, { amount: '17886350000', reason: 'Gratis' })).toMatchObject({ status: 'discount_too_large' });
			expect(await save(right, 1, { amount: '150000', reason: '  Pelanggan tetap  ' })).toEqual({ status: 'saved', version: 2 });
			const discounted = (await listTransactionVersions(authPool, ticket, owner.id))!.versions[0];
			expect(discounted).toMatchObject({ version: 2, total_rupiah: '17886200000', discount_rupiah: '150000', discount_reason: 'Pelanggan tetap' });
			// A replay with the same id needs the same discount.
			const replayId = randomUUID();
			expect(await saveTransactionVersion(authPool, ticket, owner.id, replayId, 2, right, { amount: '50000', reason: 'Ulang' })).toEqual({ status: 'saved', version: 3 });
			expect(await saveTransactionVersion(authPool, ticket, owner.id, replayId, 2, right, { amount: '50000', reason: 'Ulang' })).toEqual({ status: 'saved', version: 3 });
			await expect(saveTransactionVersion(authPool, ticket, owner.id, replayId, 2, right, { amount: '60000', reason: 'Ulang' })).rejects.toThrow('Request identifier already used');
			// The database keeps the rule too: a discount needs its reason.
			await expect(authPool.query('UPDATE transaction_versions SET discount_reason = NULL WHERE id = $1', [discounted.id])).rejects.toThrow();

			// A publication without a price for a chosen size cannot price it: nothing is saved.
			await authPool.query('UPDATE service_sessions SET price_publication_id = $2 WHERE ticket_id = $1', [ticket, publications[1]]);
			await authPool.query("UPDATE reference_price_publications SET price_table = jsonb_set(price_table, '{sell}', (price_table->'sell') - 1) WHERE id = $1", [publications[1]]);
			expect(await save([{ itemId: smallItem.id, amount: '3200000000' }, { itemId: bigItem.id, amount: '14776300000' }, { itemId: box, amount: '50000' }], 3)).toMatchObject({ status: 'price_missing' });
		} finally {
			await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = $1)', [ticket]);
			await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = $1', [ticket]);
			await authPool.query('DELETE FROM order_drafts WHERE ticket_id = $1', [ticket]);
			await authPool.query('DELETE FROM purchase_picks WHERE ticket_id = $1', [ticket]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = $1', [ticket]);
			await authPool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [desk]);
			await authPool.query('DELETE FROM service_desk_assignments WHERE id = $1', [desk]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = $1', [ticket]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticket]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = $1', [ticket]);
			await authPool.query('DELETE FROM stock_items WHERE id = ANY($1::uuid[])', [stocks]);
			await authPool.query('DELETE FROM reference_price_publications WHERE id = ANY($1::uuid[])', [publications]);
			for (const id of accounts) { await authPool.query('DELETE FROM session WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM account WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	}, 90000);
});
