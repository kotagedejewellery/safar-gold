import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addServiceItem, listServiceItems, saleStockItems } from './service-items';
import { addInspectionNote } from './inspection';
import { openDraftOrder } from './order-drafts';
import { saveTransactionIntent } from './service-session';
import { getServiceStage, saveServiceStage } from './service-stage';
import { adjustStock, createStockItem, getStockItem, previewStockCorrection, stockHistory } from './manual-stock';
import { deductSoldStock } from './sold-stock';
import { buybackCategories } from './stock-catalog';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('customer buying from stock', () => {
	afterAll(async () => { await authPool.end(); });
	it('sells only stock items within the balance, skips checks, reaches Tinjau informasi with the draft and takes the stock once', async () => {
		const accounts: string[] = [], tickets = [randomUUID(), randomUUID()], items = [randomUUID(), randomUUID(), randomUUID()];
		const stock = randomUUID(), empty = randomUUID();
		try {
			for (const role of ['cs', 'admin'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				accounts.push((await auth.api.createUser({ body: { email, password, name: 'Buy Test', role } })).user.id);
			}
			const [owner, admin] = accounts;
			const name = `LM uji ${randomUUID().slice(0, 8)}`;
			await createStockItem(authPool, admin, stock, name, 'keping');
			await createStockItem(authPool, admin, empty, `${name} kosong`, 'keping');
			await adjustStock(authPool, admin, randomUUID(), stock, 'in', '5', 'Stok awal uji');
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 2; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','lm',$2)", [tickets[i], number + i]);
			for (const ticket of tickets) await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [ticket, owner]);
			const buys = tickets[0], sells = tickets[1];
			await saveTransactionIntent(authPool, buys, owner, 'customer_buys', 0);

			// The CS picks from stock with a balance; an empty stock item is not offered.
			const offered = await saleStockItems(authPool);
			expect(offered.find((entry) => entry.id === stock)).toEqual({ id: stock, name, unit: 'keping', balance: '5', catalog_key: null, price: null });
			expect(offered.some((entry) => entry.id === empty)).toBe(false);

			// A typed item, an unknown or empty stock item, or more than the balance is refused.
			await expect(addServiceItem(authPool, buys, owner, items[0], 'LM 1 gram')).rejects.toThrow('Stock item required');
			await expect(addServiceItem(authPool, buys, owner, items[0], '', { itemId: empty, quantity: '1' })).rejects.toThrow('Stock insufficient');
			await expect(addServiceItem(authPool, buys, owner, items[0], '', { itemId: stock, quantity: '6' })).rejects.toThrow('Stock insufficient');
			expect(await addServiceItem(authPool, buys, owner, items[0], '', { itemId: stock, quantity: '2' })).toEqual({ id: items[0], description: `${name}, 2 keping` });
			// A replay returns the same item; the quantities in the session count against the balance.
			expect(await addServiceItem(authPool, buys, owner, items[0], '', { itemId: stock, quantity: '2' })).toEqual({ id: items[0], description: `${name}, 2 keping` });
			await expect(addServiceItem(authPool, buys, owner, items[1], '', { itemId: stock, quantity: '4' })).rejects.toThrow('Stock insufficient');
			expect(await listServiceItems(authPool, buys, owner)).toEqual([{ id: items[0], description: `${name}, 2 keping`, stock_item_id: stock, quantity: '2', unit: 'keping', buyback_key: null, buyback_label: null, lm_weight: null }]);
			// A seller's session keeps typed items and refuses stock.
			await expect(addServiceItem(authPool, sells, owner, items[2], '', { itemId: stock, quantity: '1' })).rejects.toThrow('Invalid item');
			// A logam mulia item the customer sells takes a buyback row of Harga acuan, its label kept; not when buying, and
			// not a row Harga acuan does not have. A replay with another row is refused.
			const [row] = await buybackCategories(authPool);
			const sold = randomUUID();
			await expect(addServiceItem(authPool, buys, owner, randomUUID(), '', { itemId: stock, quantity: '1' }, row.key)).rejects.toThrow('Invalid item');
			await expect(addServiceItem(authPool, sells, owner, sold, 'LM Antam 5 gr', null, 'tidak-ada')).rejects.toThrow('Invalid item');
			expect(await addServiceItem(authPool, sells, owner, sold, 'LM Antam 5 gr', null, row.key)).toEqual({ id: sold, description: 'LM Antam 5 gr' });
			expect(await addServiceItem(authPool, sells, owner, sold, 'LM Antam 5 gr', null, row.key)).toEqual({ id: sold, description: 'LM Antam 5 gr' });
			await expect(addServiceItem(authPool, sells, owner, sold, 'LM Antam 5 gr', null, null)).rejects.toThrow('Buyback category required');
			expect(await listServiceItems(authPool, sells, owner)).toEqual([expect.objectContaining({ id: sold, buyback_key: row.key, buyback_label: row.label })]);

			// No checks when the customer buys; the intent cannot change once an item is recorded.
			await expect(addInspectionNote(authPool, buys, owner, { id: randomUUID(), itemId: items[0], phase: 'initial', kind: 'magnet', status: 'recorded', note: 'Uji' })).rejects.toThrow('Inspection unavailable');
			await expect(saveTransactionIntent(authPool, buys, owner, 'customer_sells', 1)).rejects.toThrow('Items recorded');

			// The first item is "Pilih barang" (stored as inspection); preparing the draft order reaches Tinjau informasi.
			expect(await getServiceStage(authPool, buys, owner)).toMatchObject({ stage: 'inspection', auto: true, intent: 'customer_buys' });
			await openDraftOrder(authPool, buys, owner);
			expect(await getServiceStage(authPool, buys, owner)).toMatchObject({ stage: 'review', auto: true, review_ready: true });

			// Completing takes the stock once, as a sale movement linked to the session that cannot be corrected by hand.
			const take = async () => { const client = await authPool.connect(); try { await client.query('BEGIN'); await deductSoldStock(client, buys, owner); await client.query('COMMIT'); } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); } };
			await take();
			await take();
			expect((await getStockItem(authPool, stock)).balance).toBe('3');
			const sale = (await stockHistory(authPool, stock, null)).movements[0];
			expect(sale).toMatchObject({ direction: 'out', quantity: '2', kind: 'sale', reason: `Penjualan LM-${String(number).padStart(3, '0')}` });
			expect(await previewStockCorrection(authPool, stock, sale.id, '1')).toBeNull();

			// A shortage found at completion stops it, naming the item.
			await authPool.query("UPDATE service_items SET quantity = 9 WHERE id = $1", [items[0]]);
			await authPool.query('DELETE FROM stock_movements WHERE ticket_id = $1', [buys]);
			await expect(take()).rejects.toThrow(`Stock short: ${name}`);
			expect((await getStockItem(authPool, stock)).balance).toBe('3');
		} finally {
			await authPool.query('DELETE FROM stock_movements WHERE item_id = ANY($1::uuid[])', [[stock, empty]]);
			await authPool.query('DELETE FROM order_drafts WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM stock_items WHERE id = ANY($1::uuid[])', [[stock, empty]]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	}, 60000);

	it('records a stage correction only with a reason and only to a step the session has reached', async () => {
		const accounts: string[] = [], tickets = [randomUUID(), randomUUID()];
		try {
			const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
			accounts.push((await auth.api.createUser({ body: { email, password, name: 'Correction Test', role: 'cs' } })).user.id);
			const [owner] = accounts;
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 2; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2)", [tickets[i], number + i]);
			for (const ticket of tickets) await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [ticket, owner]);
			const [sells, buys] = tickets;
			await expect(saveServiceStage(authPool, sells, owner, randomUUID(), 'welcome', 0, '')).rejects.toThrow('Invalid stage request');
			await expect(saveServiceStage(authPool, sells, owner, randomUUID(), 'welcome', 0, 'ab')).rejects.toThrow('Invalid stage request');
			// Validasi ulang needs an item and Tinjau informasi a ready review.
			expect(await saveServiceStage(authPool, sells, owner, randomUUID(), 'validation', 0, 'Pelanggan sudah ditimbang')).toEqual({ status: 'not_allowed', stage: null, version: 0 });
			expect(await saveServiceStage(authPool, sells, owner, randomUUID(), 'review', 0, 'Pelanggan sudah ditimbang')).toEqual({ status: 'not_allowed', stage: null, version: 0 });
			expect(await saveServiceStage(authPool, sells, owner, randomUUID(), 'inspection', 0, 'Mulai memeriksa barang')).toEqual({ status: 'saved', stage: 'inspection', version: 1 });
			expect((await authPool.query('SELECT reason, source FROM service_stage_events WHERE ticket_id = $1', [sells])).rows).toEqual([{ reason: 'Mulai memeriksa barang', source: 'manual' }]);
			// A buying session has no Validasi ulang.
			await saveTransactionIntent(authPool, buys, owner, 'customer_buys', 0);
			expect(await saveServiceStage(authPool, buys, owner, randomUUID(), 'validation', 0, 'Koreksi uji')).toEqual({ status: 'not_allowed', stage: null, version: 0 });
		} finally {
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	}, 60000);
});
