import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addServiceItem } from './service-items';
import { validateItem } from './validated-item.fixture';
import { adjustStock, createStockItem } from './manual-stock';
import { addInspectionNote } from './inspection';
import { openDraftOrder } from './order-drafts';
import { saveServiceIntake, saveTransactionIntent } from './service-session';
import { listTransactionVersions, saveTransactionVersion } from './transaction-versions';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('transaction detail versions', () => {
	afterAll(async () => { await authPool.end(); });
	it('saves manual amounts as versions only when the session is ready, never twice, and marks versions that no longer match', async () => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID(), randomUUID()], items = [randomUUID(), randomUUID(), randomUUID(), randomUUID()], stock = randomUUID();
		try {
			for (const role of ['cs', 'cs'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				accounts.push((await auth.api.createUser({ body: { email, password, name: 'Rincian Test', role } })).user.id);
			}
			const [owner, other] = accounts;
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 3; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2)", [tickets[i], number + i]);
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id,item_count) VALUES ($1,$2,2)', [tickets[0], owner]);
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [tickets[1], owner]);
			await authPool.query("INSERT INTO service_sessions (ticket_id,owner_id,transaction_intent,cancelled_at,cancel_reason,cancelled_by) VALUES ($1,$2,'customer_buys',now(),'Uji rincian',$2)", [tickets[2], owner]);
			const sells = tickets[0], buys = tickets[1];
			const save = (ticket: string, expected: number, amounts: { itemId: string; amount: string }[], id = randomUUID(), actor = owner) => saveTransactionVersion(authPool, ticket, actor, id, expected, amounts);
			const note = (itemId: string, kind: 'magnet' | 'xrf', status: 'pending' | 'recorded' = 'recorded') =>
				addInspectionNote(authPool, sells, owner, { id: randomUUID(), itemId, phase: 'validation', kind, status, note: status === 'recorded' ? 'Dicatat' : '' });

			// Customer selling: a draft, an intent and the Tinjau informasi readiness come first.
			await addServiceItem(authPool, sells, owner, items[0], 'Cincin uji');
			await expect(save(sells, 0, [{ itemId: items[0], amount: '1500000' }])).rejects.toThrow('Draft unavailable');
			await saveTransactionIntent(authPool, sells, owner, 'customer_sells', 0);
			await openDraftOrder(authPool, sells, owner);
			expect(await listTransactionVersions(authPool, sells, owner)).toMatchObject({ ready: false, latest_version: 0, versions: [] });
			await note(items[0], 'magnet');
			// One declared item is still missing.
			expect(await save(sells, 0, [{ itemId: items[0], amount: '1500000' }])).toEqual({ status: 'not_ready', version: 0 });
			await addServiceItem(authPool, sells, owner, items[1], 'Gelang uji');
			expect(await save(sells, 0, [{ itemId: items[0], amount: '1500000' }])).toEqual({ status: 'items_changed', version: 0 });
			await note(items[1], 'xrf', 'pending');
			expect(await save(sells, 0, [{ itemId: items[0], amount: '1500000' }, { itemId: items[1], amount: '2250000' }])).toEqual({ status: 'not_ready', version: 0 });
			await note(items[1], 'xrf');
			// A check recorded for each item is not enough: the whole validation and the Kadar final of each are (UAT T1).
			expect(await save(sells, 0, [{ itemId: items[0], amount: '1500000' }, { itemId: items[1], amount: '2250000' }])).toEqual({ status: 'not_ready', version: 0 });
			await validateItem(sells, owner, items[0]);
			await validateItem(sells, owner, items[1]);

			// Amounts are whole rupiah from 1 up to 12 digits, one per recorded item.
			for (const amount of ['0', '-5', '1500000.5', '1.500.000', '1000000000000', '']) await expect(save(sells, 0, [{ itemId: items[0], amount }, { itemId: items[1], amount: '1' }])).rejects.toThrow('Invalid transaction detail');
			await expect(save(sells, 0, [{ itemId: items[0], amount: '1' }, { itemId: items[0], amount: '2' }])).rejects.toThrow('Invalid transaction detail');
			await expect(save(sells, 0, [{ itemId: items[0], amount: '1' }, { itemId: items[1], amount: '1' }], randomUUID(), other)).rejects.toThrow('Session unavailable');
			expect(await listTransactionVersions(authPool, sells, other)).toBeNull();

			// Version 1; a replay returns it, a reused id with other content is refused, a stale expected version conflicts.
			const first = randomUUID(), amounts = [{ itemId: items[0], amount: '1500000' }, { itemId: items[1], amount: '2250000' }];
			const results = await Promise.all([save(sells, 0, amounts, first), save(sells, 0, amounts, randomUUID())]);
			expect(results.map((result) => result.status).sort()).toEqual(['conflict', 'saved']);
			const winner = results[0].status === 'saved' ? first : null;
			const detail = await listTransactionVersions(authPool, sells, owner);
			expect(detail).toMatchObject({ ready: true, latest_version: 1 });
			expect(detail!.versions).toHaveLength(1);
			expect(detail!.versions[0]).toMatchObject({ version: 1, intent: 'customer_sells', amount_source: 'manual', total_rupiah: '3750000', status: 'current', author: 'Rincian Test' });
			expect(detail!.versions[0].items.map((item: { description: string; amount_rupiah: string }) => [item.description, item.amount_rupiah])).toEqual([['Cincin uji', '1500000'], ['Gelang uji', '2250000']]);
			expect(detail!.versions[0].items[1].inspections).toContainEqual(expect.objectContaining({ phase: 'validation', kind: 'xrf', status: 'recorded' }));
			const savedId = winner ?? detail!.versions[0].id;
			expect(await save(sells, 0, amounts, savedId)).toEqual({ status: 'saved', version: 1 });
			await expect(save(sells, 0, [{ itemId: items[0], amount: '1' }, { itemId: items[1], amount: '1' }], savedId)).rejects.toThrow('Request identifier already used');
			expect(await save(sells, 0, amounts)).toEqual({ status: 'conflict', version: 1 });

			// A later inspection result makes version 1 stale; version 2 replaces it and version 1 becomes superseded.
			await note(items[0], 'xrf');
			expect((await listTransactionVersions(authPool, sells, owner))!.versions[0].status).toBe('stale');
			expect(await save(sells, 1, [{ itemId: items[0], amount: '1600000' }, { itemId: items[1], amount: '2250000' }])).toEqual({ status: 'saved', version: 2 });
			expect((await listTransactionVersions(authPool, sells, owner))!.versions.map((version: { version: number; status: string; total_rupiah: string }) => [version.version, version.status, version.total_rupiah]))
				.toEqual([[2, 'current', '3850000'], [1, 'superseded', '3750000']]);
			// A higher "Barang dibawa" leaves the session not ready: the newest version is no longer current until it matches again.
			const count = async (itemCount: number) => {
				const version = (await authPool.query('SELECT intake_version FROM service_sessions WHERE ticket_id = $1', [sells])).rows[0].intake_version;
				await saveServiceIntake(authPool, sells, owner, { discovery_source: null, gold_ownership: null, item_count: itemCount, intake_version: version });
			};
			await count(3);
			expect(await listTransactionVersions(authPool, sells, owner)).toMatchObject({ ready: false, versions: [{ version: 2, status: 'stale' }, { version: 1, status: 'superseded' }] });
			await count(2);
			expect(await listTransactionVersions(authPool, sells, owner)).toMatchObject({ ready: true, versions: [{ version: 2, status: 'current' }, { version: 1, status: 'superseded' }] });
			// Changing the intent also makes the newest version stale (with items recorded it can no longer become buying).
			await saveTransactionIntent(authPool, sells, owner, null, (await authPool.query('SELECT intake_version FROM service_sessions WHERE ticket_id = $1', [sells])).rows[0].intake_version);
			expect((await listTransactionVersions(authPool, sells, owner))!.versions[0].status).toBe('stale');

			// Customer buying (LM sale): products come from stock and need no inspection.
			await createStockItem(authPool, owner, stock, `LM 1 gram ${stock.slice(0, 8)}`, 'keping');
			await adjustStock(authPool, owner, randomUUID(), stock, 'in', '3', 'Stok uji');
			await saveTransactionIntent(authPool, buys, owner, 'customer_buys', 0);
			await openDraftOrder(authPool, buys, owner);
			expect((await listTransactionVersions(authPool, buys, owner))!.ready).toBe(false);
			await addServiceItem(authPool, buys, owner, items[2], '', { itemId: stock, quantity: '1' });
			expect((await listTransactionVersions(authPool, buys, owner))!.ready).toBe(true);
			expect(await save(buys, 0, [{ itemId: items[2], amount: '2813000' }])).toEqual({ status: 'saved', version: 1 });

			// A cancelled session saves nothing.
			await expect(save(tickets[2], 0, [{ itemId: items[3], amount: '1' }])).rejects.toThrow('Session unavailable');
			expect((await listTransactionVersions(authPool, tickets[2], owner))!.ready).toBe(false);
		} finally {
			await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM order_drafts WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM item_purity_assessments WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM stock_movements WHERE item_id = $1', [stock]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [stock]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	}, 30000);
});
