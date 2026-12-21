import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addServiceItem, listServiceItems, saleStockItems } from './service-items';
import { saveTransactionIntent } from './service-session';
import { openDraftOrder } from './order-drafts';
import { adjustStock, createStockItem, getStockItem, previewStockCorrection, stockHistory } from './manual-stock';
import { deductSoldStock } from './sold-stock';
import { saveStockBatch, stockCatalog } from './stock-catalog';
import { plainQuantity, quantityPatternFor } from '../stock-quantity';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe('stock quantities', () => {
	it('reads typed quantities without padding and checks them by item', () => {
		expect(['1,0', '1,50', '007', '0.5', '12'].map(plainQuantity)).toEqual(['1', '1.5', '7', '0.5', '12']);
		expect(quantityPatternFor('lm:5').test('2')).toBe(true);
		expect(['1,5', '1.0', '1000000'].some((value) => quantityPatternFor('lm:5').test(value))).toBe(false);
		expect(quantityPatternFor('pure').test('12,3456')).toBe(true);
		expect(quantityPatternFor('pure').test('12,34567')).toBe(false);
		expect(quantityPatternFor(null).test('1234567,123456')).toBe(true);
		expect(['12345678', '1,1234567', '1,1234567890123456789'].some((value) => quantityPatternFor(null).test(value))).toBe(false);
	});
});

describe.skipIf(!local)('stock integrity', () => {
	afterAll(async () => { await authPool.end(); });
	it('sells logam mulia in whole keping, holds it for open sessions of today, and keeps balances plain', async () => {
		const accounts: string[] = [], tickets = [randomUUID(), randomUUID(), randomUUID()], stock = randomUUID(), batch = randomUUID();
		const key = `lm:${Math.floor(Math.random() * 90000) + 10000}`;
		try {
			for (const role of ['cs', 'cs', 'admin'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				accounts.push((await auth.api.createUser({ body: { email, password, name: 'Stock Integrity', role } })).user.id);
			}
			const [first, second, admin] = accounts;
			await authPool.query(`INSERT INTO stock_items (id, name, unit, balance, created_by, catalog_key) VALUES ($1, $2, 'keping', 3, $3, $4)`, [stock, `Logam mulia uji ${key}`, admin, key]);
			const number = Math.floor(Math.random() * 1000000000) + 1;
			// Two sessions of today and one left open from an earlier day.
			await authPool.query(`INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'lm', $4),
				($2, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'lm', $5), ($3, '1900-01-01', 'lm', $4)`, [...tickets, number, number + 1]);
			const owners = [first, second, first];
			for (let i = 0; i < 3; i++) {
				await authPool.query('INSERT INTO service_sessions (ticket_id, owner_id) VALUES ($1, $2)', [tickets[i], owners[i]]);
				await saveTransactionIntent(authPool, tickets[i], owners[i], 'customer_buys', 0);
			}
			const [today, other, stale] = tickets;

			// Half a keping is refused; "1,0" is one keping and is stored as 1.
			await expect(addServiceItem(authPool, today, first, randomUUID(), '', { itemId: stock, quantity: '0,5' })).rejects.toThrow('Invalid item');
			const one = randomUUID();
			expect(await addServiceItem(authPool, today, first, one, '', { itemId: stock, quantity: '1,0' })).toEqual({ id: one, description: `Logam mulia uji ${key}, 1 keping` });
			expect((await listServiceItems(authPool, today, first))[0].quantity).toBe('1');

			// Another session of today sees what is left after the first; a session from an earlier day holds nothing.
			expect((await saleStockItems(authPool, other)).find((entry) => entry.id === stock)?.balance).toBe('2');
			expect(await addServiceItem(authPool, stale, first, randomUUID(), '', { itemId: stock, quantity: '2' })).toMatchObject({ description: `Logam mulia uji ${key}, 2 keping` });
			expect(await addServiceItem(authPool, other, second, randomUUID(), '', { itemId: stock, quantity: '2' })).toMatchObject({ description: `Logam mulia uji ${key}, 2 keping` });
			await expect(addServiceItem(authPool, other, second, randomUUID(), '', { itemId: stock, quantity: '1' })).rejects.toThrow('Stock insufficient');
			await expect(addServiceItem(authPool, today, first, randomUUID(), '', { itemId: stock, quantity: '1' })).rejects.toThrow('Stock insufficient');
			expect((await saleStockItems(authPool, other)).find((entry) => entry.id === stock)?.balance).toBe('2');

			// Completing the first sale leaves a plain balance.
			const client = await authPool.connect();
			try { await client.query('BEGIN'); await deductSoldStock(client, today, first); await client.query('COMMIT'); }
			catch (error) { await client.query('ROLLBACK'); throw error; }
			finally { client.release(); }
			expect((await getStockItem(authPool, stock)).balance).toBe('2');

			// A stock-in of logam mulia is corrected in whole keping only.
			const version = (await authPool.query('SELECT version::text AS version FROM stock_items WHERE id = $1', [stock])).rows[0].version as string;
			await saveStockBatch(authPool, admin, { id: batch, mode: 'in', reason: 'Stok masuk uji', lines: [{ key, quantity: '2', expectedVersion: version }] });
			const stockIn = (await stockHistory(authPool, stock, null, 'stock_in')).movements[0];
			await expect(previewStockCorrection(authPool, stock, stockIn.id, '1,5')).rejects.toThrow('Invalid correction');
			expect(await previewStockCorrection(authPool, stock, stockIn.id, '1')).toMatchObject({ current_balance: '4', resulting_balance: '3', original_quantity: '2', allowed: true });

			// A balance stored with a scale ("4.0", from before this fix) reads as plain keping.
			await authPool.query(`UPDATE stock_items SET balance = '4.0' WHERE id = $1`, [stock]);
			expect((await getStockItem(authPool, stock)).balance).toBe('4');
			expect((await stockCatalog(authPool)).rows.find((row) => row.key === key)?.balance).toBe('4');
		} finally {
			await authPool.query('DELETE FROM stock_movements WHERE item_id = $1', [stock]);
			await authPool.query('DELETE FROM stock_batches WHERE id = $1', [batch]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [stock]);
		}
	}, 30000);

	it('keeps holding the items of a paid session from an earlier day until it is completed', async () => {
		const accounts: string[] = [], tickets = [randomUUID(), randomUUID()], stock = randomUUID(), versionId = randomUUID(), requestId = randomUUID();
		try {
			for (const role of ['cs', 'admin'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				accounts.push((await auth.api.createUser({ body: { email, password, name: 'Stock Integrity', role } })).user.id);
			}
			const [cs, admin] = accounts;
			await authPool.query(`INSERT INTO stock_items (id, name, unit, balance, created_by) VALUES ($1, $2, 'keping', 2, $3)`, [stock, `Barang dibayar ${randomUUID().slice(0, 8)}`, admin]);
			const number = Math.floor(Math.random() * 1000000000) + 1;
			await authPool.query(`INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1900-01-02', 'lm', $3), ($2, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'lm', $3)`, [...tickets, number]);
			const [paid, today] = tickets;
			for (const ticket of tickets) {
				await authPool.query('INSERT INTO service_sessions (ticket_id, owner_id) VALUES ($1, $2)', [ticket, cs]);
				await saveTransactionIntent(authPool, ticket, cs, 'customer_buys', 0);
			}
			await addServiceItem(authPool, paid, cs, randomUUID(), '', { itemId: stock, quantity: '2' });
			// Unpaid and from an earlier day, the session holds nothing.
			expect((await saleStockItems(authPool, today)).find((entry) => entry.id === stock)?.balance).toBe('2');

			// Finance confirmed its payment, but the CS has not completed it: the 2 keping stay held.
			const draft = await openDraftOrder(authPool, paid, cs);
			await authPool.query(`INSERT INTO transaction_versions (id, ticket_id, draft_id, version, intent, amount_source, total_rupiah, basis, created_by)
				VALUES ($1, $2, $3, 1, 'customer_buys', 'manual', 1000, repeat('a', 32), $4)`, [versionId, paid, draft.id, cs]);
			await authPool.query(`INSERT INTO payment_requests (id, ticket_id, version_id, invoice_number, direction, total_rupiah, submitted_by, submitted_at)
				VALUES ($1, $2, $3, $4, 'receive', 1000, $5, '1900-01-02 10:00+07')`, [requestId, paid, versionId, `J-19000102-${number}`, cs]);
			await authPool.query(`INSERT INTO payment_events (id, request_id, sequence, action, method, actor_id, created_at) VALUES ($1, $2, 1, 'confirmed', 'cash', $3, '1900-01-02 10:05+07')`, [randomUUID(), requestId, admin]);
			expect((await saleStockItems(authPool, today)).find((entry) => entry.id === stock)?.balance).toBe('0');
			await expect(addServiceItem(authPool, today, cs, randomUUID(), '', { itemId: stock, quantity: '1' })).rejects.toThrow('Stock insufficient');

			// Once completed, the session holds nothing more.
			await authPool.query('UPDATE service_sessions SET completed_at = now(), completed_by = $2 WHERE ticket_id = $1', [paid, cs]);
			expect((await saleStockItems(authPool, today)).find((entry) => entry.id === stock)?.balance).toBe('2');
		} finally {
			await authPool.query('DELETE FROM payment_events WHERE request_id = $1', [requestId]);
			await authPool.query('DELETE FROM payment_requests WHERE id = $1', [requestId]);
			await authPool.query('DELETE FROM transaction_versions WHERE id = $1', [versionId]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [stock]);
		}
	}, 30000);

	it('refuses a second item with the same name and quantities beyond 7 digits and 6 decimals', async () => {
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		const admin = (await auth.api.createUser({ body: { email, password, name: 'Stock Integrity', role: 'admin' } })).user.id;
		const item = randomUUID(), name = `Kotak uji ${randomUUID().slice(0, 8)}`;
		try {
			await createStockItem(authPool, admin, item, name, 'pcs');
			expect(await createStockItem(authPool, admin, item, name, 'pcs')).toMatchObject({ id: item, balance: '0' });
			await expect(createStockItem(authPool, admin, randomUUID(), `  ${name.toUpperCase()} `, 'pcs')).rejects.toThrow('Item name exists');
			for (const quantity of ['12345678', '1,1234567']) await expect(adjustStock(authPool, admin, randomUUID(), item, 'in', quantity, 'Uji batas')).rejects.toThrow('Invalid movement');
			expect(await adjustStock(authPool, admin, randomUUID(), item, 'in', '1234567,120000', 'Uji batas')).toMatchObject({ balance: '1234567.12' });
		} finally {
			await authPool.query('DELETE FROM stock_movements WHERE item_id = $1', [item]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [item]);
		}
	});
});
