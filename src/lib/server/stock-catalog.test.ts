import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { saveStockBatch, sellPrices, stockCatalog } from './stock-catalog';
import { createStockItem, listStockItems, previewStockCorrection, stockHistory } from './manual-stock';
import { saleStockItems } from './service-items';
import { resultStockItems } from './processing-handovers';
import { yoga } from './graphql';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

// Logam mulia sizes are shared by the whole database; this file is the only one that saves stock into them.
describe.skipIf(!local)('stock following Harga acuan', () => {
	afterAll(async () => { await authPool.end(); });

	it('lists every size of the price list, takes stock in and counts it at once, and offers the sizes to the CS', async () => {
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		const admin = (await auth.api.createUser({ body: { email, password, name: 'Uji admin stok', role: 'admin' } })).user.id;
		const row = async (key: string) => (await stockCatalog(authPool)).rows.find((entry) => entry.key === key)!;

		// Every size of the formula in force, smallest first, then fine gold; prices from the latest publication.
		const catalog = await stockCatalog(authPool);
		const sizes = catalog.rows.filter((entry) => entry.kind === 'lm').map((entry) => Number(entry.weight));
		expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
		expect(catalog.rows.map((entry) => entry.key)).toEqual(expect.arrayContaining(['lm:0.5', 'lm:1', 'lm:5', 'pure']));
		expect(catalog.rows.at(-1)).toMatchObject({ key: 'pure', name: 'Emas murni', unit: 'gram', price: null });
		const prices = await sellPrices(authPool);
		expect((await row('lm:1')).price).toBe(prices.byWeight.get('1') ?? null);
		expect(await row('lm:0.5')).toMatchObject({ name: 'Logam mulia 0,5 gram', unit: 'keping', in_price_list: true });

		const one = await row('lm:1'), five = await row('lm:5'), half = await row('lm:0.5');
		const before = { one: Number(one.balance), five: Number(five.balance), half: Number(half.balance) };

		// Refused: keping must be whole, a stock-in adds more than 0, a key outside the list, a key twice, a short reason.
		const input = { id: randomUUID(), mode: 'in', reason: 'Kiriman Antam faktur 12', lines: [{ key: 'lm:1', quantity: '10', expectedVersion: one.version }, { key: 'lm:5', quantity: '2', expectedVersion: five.version }] };
		for (const wrong of [
			{ ...input, lines: [{ ...input.lines[0], quantity: '1,5' }] }, { ...input, lines: [{ ...input.lines[0], quantity: '0' }] },
			{ ...input, lines: [{ key: 'lm:7.5', quantity: '1', expectedVersion: '0' }] }, { ...input, lines: [input.lines[0], input.lines[0]] },
			{ ...input, reason: 'ok' }, { ...input, mode: 'out' }
		]) await expect(saveStockBatch(authPool, admin, wrong)).rejects.toThrow('Invalid batch');

		// Stock-in: each size goes up as one movement of the batch; a retry returns it, a different batch under its id is refused.
		expect(await saveStockBatch(authPool, admin, input)).toEqual({ id: input.id, changed: 2 });
		expect(await saveStockBatch(authPool, admin, input)).toEqual({ id: input.id, changed: 2 });
		await expect(saveStockBatch(authPool, admin, { ...input, reason: 'Kiriman lain' })).rejects.toThrow('Batch unavailable');
		const afterIn = await row('lm:1');
		expect(Number(afterIn.balance)).toBe(before.one + 10);
		expect(afterIn.item_id).not.toBeNull();
		expect(Number((await row('lm:5')).balance)).toBe(before.five + 2);
		const moved = (await stockHistory(authPool, afterIn.item_id!, null)).movements[0];
		expect(moved).toMatchObject({ direction: 'in', quantity: '10', reason: 'Kiriman Antam faktur 12', kind: 'stock_in', corrected: false });
		// Like any admin entry, a stock-in movement can be corrected.
		expect(await previewStockCorrection(authPool, afterIn.item_id!, moved.id, '9')).toMatchObject({ allowed: true });

		// A row changed since the review: nothing of the batch is saved.
		const stale = { id: randomUUID(), mode: 'count', reason: 'Opname uji', lines: [{ key: 'lm:1', quantity: '3', expectedVersion: one.version }, { key: 'lm:0.5', quantity: '1', expectedVersion: half.version }] };
		await expect(saveStockBatch(authPool, admin, stale)).rejects.toThrow('Stock changed');
		expect((await row('lm:0.5')).balance).toBe(half.balance);

		// Count: what is on hand; the difference moves (down for 1 gram, up for 0,5 gram), a size already right does not.
		const five2 = await row('lm:5'), half2 = await row('lm:0.5');
		const count = { id: randomUUID(), mode: 'count', reason: 'Opname akhir hari', lines: [
			{ key: 'lm:1', quantity: '7', expectedVersion: afterIn.version }, { key: 'lm:0.5', quantity: String(before.half + 3), expectedVersion: half2.version }, { key: 'lm:5', quantity: five2.balance, expectedVersion: five2.version }] };
		expect(await saveStockBatch(authPool, admin, count)).toEqual({ id: count.id, changed: 2 });
		expect(await row('lm:1')).toMatchObject({ balance: '7' });
		expect(Number((await row('lm:0.5')).balance)).toBe(before.half + 3);
		expect((await row('lm:5')).version).toBe(five2.version);
		const counted = (await stockHistory(authPool, afterIn.item_id!, null)).movements[0];
		expect(counted).toMatchObject({ direction: 'out', quantity: String(before.one + 10 - 7), balance: '7', kind: 'count', reason: 'Opname akhir hari' });

		// Sizes are not "Barang lain"; the CS sees them first, smallest first, with their price per keping.
		const other = randomUUID();
		await createStockItem(authPool, admin, other, `Kotak uji ${randomUUID().slice(0, 8)}`, 'pcs');
		const listed = (await listStockItems(authPool, null)).items.map((item: { id: string }) => item.id);
		expect(listed).toContain(other);
		expect(listed).not.toContain(afterIn.item_id);
		const offered = await saleStockItems(authPool);
		const sizesOffered = offered.filter((item) => item.catalog_key?.startsWith('lm:'));
		expect(offered.slice(0, sizesOffered.length)).toEqual(sizesOffered);
		expect(sizesOffered.map((item) => Number(item.catalog_key!.slice(3)))).toEqual(sizesOffered.map((item) => Number(item.catalog_key!.slice(3))).sort((a, b) => a - b));
		expect(sizesOffered.find((item) => item.catalog_key === 'lm:1')).toMatchObject({ name: 'Logam mulia 1 gram', unit: 'keping', balance: '7', price: prices.byWeight.get('1') ?? null });
		// A processing result goes into fine gold or another item, never a size counted in keping.
		const destinations = await resultStockItems(authPool);
		expect(destinations.some((item: { catalog_key: string | null }) => item.catalog_key?.startsWith('lm:'))).toBe(false);
		expect(destinations.map((item: { id: string }) => item.id)).toContain(other);
	}, 30000);

	// The pages' own queries, through GraphQL: the CS buying form, the stock page and the result form.
	it('answers the queries the pages send, and keeps the stock catalog to admins', async () => {
		const session = async (role: 'admin' | 'cs') => {
			const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
			await auth.api.createUser({ body: { email, password, name: `Uji ${role}`, role } });
			return (await auth.api.signInEmail({ body: { email, password }, asResponse: true })).headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
		};
		const send = async (cookie: string, query: string, variables: Record<string, unknown> = {}) => (await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) })).json();
		const admin = await session('admin'), cs = await session('cs');
		const catalog = '{ adminStockCatalog { rows { key kind weight name unit item_id balance version price in_price_list } published_at } }';
		const sale = await send(cs, '{ saleStockItems { id name unit balance catalog_key price } }');
		expect(sale.errors).toBeUndefined();
		expect(Array.isArray(sale.data.saleStockItems)).toBe(true);
		expect((await send(cs, catalog)).errors).toBeDefined();
		expect((await send(cs, 'mutation($input: StockBatchInput!) { saveStockBatch(input: $input) { id changed } }', { input: { id: randomUUID(), mode: 'in', reason: 'Uji akses', lines: [{ key: 'lm:1', quantity: '1', expectedVersion: '0' }] } })).errors).toBeDefined();
		const rows = await send(admin, catalog);
		expect(rows.errors).toBeUndefined();
		expect(rows.data.adminStockCatalog.rows.at(-1).key).toBe('pure');
		expect((await send(admin, 'query { adminResultStockItems { id name unit balance catalog_key } }')).errors).toBeUndefined();
		// A batch reviewed on an older balance is refused and changes nothing. (Its STOCK_CHANGED code reaches the page on
		// the running server; under Vitest the error is masked, so only the refusal is checked here.)
		const one = rows.data.adminStockCatalog.rows.find((row: { key: string }) => row.key === 'lm:1');
		const stale = await send(admin, 'mutation($input: StockBatchInput!) { saveStockBatch(input: $input) { id changed } }', { input: { id: randomUUID(), mode: 'in', reason: 'Uji versi lama', lines: [{ key: 'lm:1', quantity: '1', expectedVersion: String(Number(one.version) + 100) }] } });
		expect(stale.errors).toBeDefined();
		expect((await send(admin, catalog)).data.adminStockCatalog.rows.find((row: { key: string }) => row.key === 'lm:1')).toEqual(one);
	}, 30000);
});
