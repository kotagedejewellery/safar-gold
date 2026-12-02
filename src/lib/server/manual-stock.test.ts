import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

async function user(role: 'admin' | 'cs' | 'finance' | 'kiosk') {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const created = await auth.api.createUser({ body: { email, password, name: 'Stock Test', role } });
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: created.user.id, cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') };
}
async function graphql(cookie: string, query: string, variables: Record<string, unknown> = {}) {
	const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
	return response.json();
}

describe.skipIf(!local)('manual stock', () => {
	afterAll(async () => { await authPool.end(); });
	it('limits access, preserves exact values and safely handles retries and competing deductions', async () => {
		const admin = await user('admin'), cs = await user('cs'), finance = await user('finance'), kiosk = await user('kiosk');
		const itemId = randomUUID(), inId = randomUUID(), cancelledId = randomUUID(), outIds = [randomUUID(), randomUUID()];
		const extraIds = Array.from({ length: 21 }, () => randomUUID()), raceId = randomUUID();
		const create = 'mutation($id: ID!, $name: String!, $unit: String!) { createStockItem(id: $id, name: $name, unit: $unit) { id balance } }';
		const adjust = 'mutation($id: ID!, $itemId: ID!, $direction: String!, $quantity: String!, $reason: String!) { adjustStock(id: $id, itemId: $itemId, direction: $direction, quantity: $quantity, reason: $reason) { id balance } }';
		const list = '{ adminStockItems { items { id balance } } }';
		const resolve = 'mutation($id: ID!, $itemId: ID!) { resolveStockMovement(id: $id, itemId: $itemId) }';
		try {
			for (const cookie of ['', cs.cookie, finance.cookie, kiosk.cookie]) {
				expect((await graphql(cookie, list)).errors).toBeDefined();
				expect((await graphql(cookie, create, { id: itemId, name: 'Uji', unit: 'gram' })).errors).toBeDefined();
				expect((await graphql(cookie, adjust, { id: inId, itemId, direction: 'in', quantity: '1', reason: 'Uji' })).errors).toBeDefined();
				expect((await graphql(cookie, resolve, { id: cancelledId, itemId })).errors).toBeDefined();
				expect((await graphql(cookie, 'query($itemId: ID!) { adminStockHistory(itemId: $itemId) { movements { id } } }', { itemId })).errors).toBeDefined();
				expect((await graphql(cookie, 'query($itemId: ID!) { adminStockAdjustmentPreview(itemId: $itemId, direction: "in", quantity: "1") { allowed } }', { itemId })).errors).toBeDefined();
			}
			const createArgs = { id: itemId, name: 'Uji stok', unit: 'gram' };
			expect((await graphql(admin.cookie, create, createArgs)).data.createStockItem).toEqual({ id: itemId, balance: '0' });
			expect((await graphql(admin.cookie, create, createArgs)).data.createStockItem.id).toBe(itemId);
			const incoming = { id: inId, itemId, direction: 'in', quantity: '1,1234567890123456789', reason: 'Stok awal uji' };
			expect((await graphql(admin.cookie, adjust, incoming)).data.adjustStock.balance).toBe('1.1234567890123456789');
			expect((await graphql(admin.cookie, adjust, incoming)).data.adjustStock.balance).toBe('1.1234567890123456789');
			expect((await graphql(admin.cookie, adjust, { ...incoming, quantity: '2' })).errors).toBeDefined();
			expect((await graphql(admin.cookie, adjust, { ...incoming, id: randomUUID(), quantity: '0' })).errors).toBeDefined();
			expect((await graphql(admin.cookie, resolve, { id: cancelledId, itemId })).data.resolveStockMovement).toBe('cancelled');
			expect((await graphql(admin.cookie, adjust, { ...incoming, id: cancelledId })).errors).toBeDefined();
			const outcomes = await Promise.all(outIds.map(id => graphql(admin.cookie, adjust, { id, itemId, direction: 'out', quantity: '1', reason: 'Pengurangan uji' })));
			expect(outcomes.filter(result => result.data?.adjustStock)).toHaveLength(1);
			expect(outcomes.filter(result => result.errors)).toHaveLength(1);
			const history = await graphql(admin.cookie, 'query($itemId: ID!) { adminStockItem(id: $itemId) { balance } adminStockHistory(itemId: $itemId) { movements { id direction quantity reason } } }', { itemId });
			expect(history.data.adminStockItem.balance).toBe('0.1234567890123456789');
			expect(history.data.adminStockHistory.movements).toHaveLength(2);
			expect(history.data.adminStockHistory.movements.map((movement: { direction: string }) => movement.direction)).toEqual(['out', 'in']);
			const racing = await Promise.all([graphql(admin.cookie, adjust, { ...incoming, id: raceId }), graphql(admin.cookie, resolve, { id: raceId, itemId })]);
			expect(racing[1].data.resolveStockMovement).toBe(racing[0].data?.adjustStock ? 'saved' : 'cancelled');
			for (const id of extraIds) expect((await graphql(admin.cookie, adjust, { ...incoming, id, quantity: '0.1' })).data.adjustStock.id).toBe(id);
			const paged = 'query($itemId: ID!, $after: ID) { adminStockHistory(itemId: $itemId, after: $after) { movements { id } nextCursor } }';
			const first = (await graphql(admin.cookie, paged, { itemId })).data.adminStockHistory;
			const second = (await graphql(admin.cookie, paged, { itemId, after: first.nextCursor })).data.adminStockHistory;
			expect(first.movements).toHaveLength(20);
			expect(new Set([...first.movements, ...second.movements].map((movement: { id: string }) => movement.id)).size).toBe(23 + (racing[0].data?.adjustStock ? 1 : 0));
			expect(second.nextCursor).toBeNull();
		} finally {
			for (const id of [inId, cancelledId, raceId, ...outIds, ...extraIds]) { await authPool.query('DELETE FROM stock_movements WHERE id = $1 AND item_id = $2', [id, itemId]); await authPool.query('DELETE FROM stock_movement_cancellations WHERE id = $1 AND item_id = $2', [id, itemId]); }
			await authPool.query('DELETE FROM stock_items WHERE id = $1 AND created_by = $2', [itemId, admin.id]);
			for (const id of [admin.id, cs.id, finance.id, kiosk.id]) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]);
		}
	}, 30000);
	it('previews, atomically corrects and preserves a repeatable correction history', async () => {
		const admin = await user('admin'), cs = await user('cs');
		const itemId = randomUUID(), incoming = randomUUID(), outgoing = randomUUID(), extra = randomUUID();
		const first = { id: randomUUID(), itemId, originalId: incoming, reversalId: randomUUID(), replacementId: randomUUID(), quantity: '9', reason: 'Jumlah awal keliru', expectedVersion: '2' };
		const second = { id: randomUUID(), itemId, originalId: first.replacementId, reversalId: randomUUID(), replacementId: randomUUID(), quantity: '8.5', reason: 'Koreksi ulang', expectedVersion: '4' };
		const stale = { id: randomUUID(), itemId, originalId: outgoing, reversalId: randomUUID(), replacementId: randomUUID(), quantity: '9', reason: 'Uji konflik', expectedVersion: '6' };
		const competing = [1, 2].map(() => ({ id: randomUUID(), itemId, originalId: outgoing, reversalId: randomUUID(), replacementId: randomUUID(), quantity: '7', reason: 'Koreksi bersamaan', expectedVersion: '7' }));
		const create = 'mutation($id: ID!, $name: String!, $unit: String!) { createStockItem(id: $id, name: $name, unit: $unit) { id } }';
		const adjust = 'mutation($id: ID!, $itemId: ID!, $direction: String!, $quantity: String!, $reason: String!) { adjustStock(id: $id, itemId: $itemId, direction: $direction, quantity: $quantity, reason: $reason) { id } }';
		const preview = 'query($itemId: ID!, $originalId: ID!, $quantity: String!) { adminStockCorrectionPreview(itemId: $itemId, originalId: $originalId, quantity: $quantity) { current_balance resulting_balance original_quantity version allowed } }';
		const correct = 'mutation($input: StockCorrectionInput!) { correctStockMovement(input: $input) { id } }';
		const resolve = 'mutation($id: ID!, $itemId: ID!) { resolveStockCorrection(id: $id, itemId: $itemId) }';
		try {
			await graphql(admin.cookie, create, { id: itemId, name: 'Koreksi uji', unit: 'gram' });
			await graphql(admin.cookie, adjust, { id: incoming, itemId, direction: 'in', quantity: '10', reason: 'Masuk' });
			await graphql(admin.cookie, adjust, { id: outgoing, itemId, direction: 'out', quantity: '8', reason: 'Keluar' });
			for (const cookie of ['', cs.cookie]) expect((await graphql(cookie, correct, { input: first })).errors).toBeDefined();
			const before = (await graphql(admin.cookie, preview, first)).data.adminStockCorrectionPreview;
			expect(before).toMatchObject({ current_balance: '2', resulting_balance: '1', original_quantity: '10', version: '2', allowed: true });
			expect((await graphql(admin.cookie, correct, { input: first })).data.correctStockMovement.id).toBe(first.id);
			expect((await graphql(admin.cookie, correct, { input: first })).data.correctStockMovement.id).toBe(first.id);
			expect((await graphql(admin.cookie, correct, { input: { ...first, id: randomUUID(), expectedVersion: '4' } })).errors).toBeDefined();
			expect((await graphql(admin.cookie, preview, second)).data.adminStockCorrectionPreview).toMatchObject({ current_balance: '1', resulting_balance: '0.5', version: '4', allowed: true });
			expect((await graphql(admin.cookie, correct, { input: second })).data.correctStockMovement.id).toBe(second.id);
			expect((await graphql(admin.cookie, preview, stale)).data.adminStockCorrectionPreview).toMatchObject({ allowed: false });
			await graphql(admin.cookie, adjust, { id: extra, itemId, direction: 'in', quantity: '1', reason: 'Perubahan bersamaan' });
			expect((await graphql(admin.cookie, correct, { input: stale })).errors).toBeDefined();
			expect((await graphql(admin.cookie, resolve, { id: stale.id, itemId })).data.resolveStockCorrection).toBe('cancelled');
			expect((await graphql(admin.cookie, correct, { input: stale })).errors).toBeDefined();
			const history = (await graphql(admin.cookie, 'query($itemId: ID!) { adminStockItem(id: $itemId) { balance } adminStockHistory(itemId: $itemId) { movements { id kind corrected correction_original_id } } }', { itemId })).data;
			expect(history.adminStockItem.balance).toBe('1.5');
			expect(history.adminStockHistory.movements).toEqual(expect.arrayContaining([expect.objectContaining({ id: incoming, corrected: true }), expect.objectContaining({ id: first.reversalId, kind: 'reversal', correction_original_id: incoming }), expect.objectContaining({ id: first.replacementId, kind: 'replacement', corrected: true }), expect.objectContaining({ id: second.replacementId, kind: 'replacement', corrected: false })]));
			const outcomes = await Promise.all(competing.map(input => graphql(admin.cookie, correct, { input })));
			expect(outcomes.filter(result => result.data?.correctStockMovement)).toHaveLength(1);
			expect(outcomes.filter(result => result.errors)).toHaveLength(1);
			expect((await graphql(admin.cookie, 'query($itemId: ID!) { adminStockItem(id: $itemId) { balance } }', { itemId })).data.adminStockItem.balance).toBe('2.5');
		} finally {
			for (const id of [first.id, second.id, stale.id, ...competing.map(value => value.id)]) { await authPool.query('DELETE FROM stock_corrections WHERE id = $1 AND item_id = $2', [id, itemId]); await authPool.query('DELETE FROM stock_correction_cancellations WHERE id = $1 AND item_id = $2', [id, itemId]); }
			for (const id of [incoming, outgoing, extra, first.reversalId, first.replacementId, second.reversalId, second.replacementId, ...competing.flatMap(value => [value.reversalId, value.replacementId])]) await authPool.query('DELETE FROM stock_movements WHERE id = $1 AND item_id = $2', [id, itemId]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1 AND created_by = $2', [itemId, admin.id]);
			for (const id of [admin.id, cs.id]) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]);
		}
	}, 30000);
	it('previews exact adjustments and rejects a stale preview without duplicating retries', async () => {
		const admin = await user('admin'), cs = await user('cs');
		const itemId = randomUUID(), initialId = randomUUID(), concurrentId = randomUUID(), staleId = randomUUID(), finalId = randomUUID();
		const raceIds: string[] = [randomUUID(), randomUUID()];
		const create = 'mutation($id: ID!, $name: String!, $unit: String!) { createStockItem(id: $id, name: $name, unit: $unit) { id } }';
		const adjust = 'mutation($id: ID!, $itemId: ID!, $direction: String!, $quantity: String!, $reason: String!, $expectedVersion: String) { adjustStock(id: $id, itemId: $itemId, direction: $direction, quantity: $quantity, reason: $reason, expectedVersion: $expectedVersion) { id balance } }';
		const preview = 'query($itemId: ID!, $direction: String!, $quantity: String!) { adminStockAdjustmentPreview(itemId: $itemId, direction: $direction, quantity: $quantity) { current_balance resulting_balance version allowed } }';
		const resolve = 'mutation($id: ID!, $itemId: ID!) { resolveStockMovement(id: $id, itemId: $itemId) }';
		try {
			await graphql(admin.cookie, create, { id: itemId, name: 'Pratinjau uji', unit: 'gram' });
			const incoming = { itemId, direction: 'in', quantity: '1.1234567890123456789', reason: 'Uji' };
			await graphql(admin.cookie, adjust, { ...incoming, id: initialId });
			for (const cookie of ['', cs.cookie]) expect((await graphql(cookie, preview, { itemId, direction: 'out', quantity: '0.2' })).errors).toBeDefined();
			expect((await graphql(admin.cookie, preview, { itemId, direction: 'out', quantity: '0.2' })).data.adminStockAdjustmentPreview).toEqual({ current_balance: '1.1234567890123456789', resulting_balance: '0.9234567890123456789', version: '1', allowed: true });
			expect((await graphql(admin.cookie, preview, { itemId, direction: 'out', quantity: '2' })).data.adminStockAdjustmentPreview.allowed).toBe(false);
			await graphql(admin.cookie, adjust, { ...incoming, id: concurrentId, quantity: '0.1' });
			const stale = { id: staleId, itemId, direction: 'out', quantity: '0.2', reason: 'Uji', expectedVersion: '1' };
			expect((await graphql(admin.cookie, adjust, stale)).errors).toBeDefined();
			const fresh = { ...stale, id: finalId, expectedVersion: '2' };
			expect((await graphql(admin.cookie, adjust, fresh)).data.adjustStock.balance).toBe('1.0234567890123456789');
			expect((await graphql(admin.cookie, adjust, fresh)).data.adjustStock.balance).toBe('1.0234567890123456789');
			const concurrentPreview = (await graphql(admin.cookie, preview, { itemId, direction: 'out', quantity: '0.1' })).data.adminStockAdjustmentPreview;
			const outcomes = await Promise.all(raceIds.map(id => graphql(admin.cookie, adjust, { id, itemId, direction: 'out', quantity: '0.1', reason: 'Uji bersamaan', expectedVersion: concurrentPreview.version })));
			expect(outcomes.filter(result => result.data?.adjustStock)).toHaveLength(1);
			expect(outcomes.filter(result => result.errors)).toHaveLength(1);
			const winningIndex = outcomes.findIndex(result => result.data?.adjustStock);
			expect((await graphql(admin.cookie, resolve, { id: raceIds[winningIndex], itemId })).data.resolveStockMovement).toBe('saved');
			expect((await graphql(admin.cookie, resolve, { id: raceIds[1 - winningIndex], itemId })).data.resolveStockMovement).toBe('cancelled');
			const history = (await graphql(admin.cookie, 'query($itemId: ID!) { adminStockItem(id: $itemId) { balance } adminStockHistory(itemId: $itemId) { movements { id } } }', { itemId })).data;
			expect(history.adminStockItem.balance).toBe('0.9234567890123456789');
			expect(history.adminStockHistory.movements.filter((movement: { id: string }) => raceIds.includes(movement.id))).toHaveLength(1);
		} finally {
			for (const id of [initialId, concurrentId, staleId, finalId, ...raceIds]) { await authPool.query('DELETE FROM stock_movements WHERE id = $1 AND item_id = $2', [id, itemId]); await authPool.query('DELETE FROM stock_movement_cancellations WHERE id = $1 AND item_id = $2', [id, itemId]); }
			await authPool.query('DELETE FROM stock_items WHERE id = $1 AND created_by = $2', [itemId, admin.id]);
			for (const id of [admin.id, cs.id]) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]);
		}
	}, 30000);
});
