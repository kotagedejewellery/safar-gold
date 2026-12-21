import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { adjustStock, createStockItem } from './manual-stock';
import { historyRange } from './history';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

async function account(role: 'admin' | 'cs' | 'finance', accounts: string[]) {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const user = (await auth.api.createUser({ body: { email, password, name: `Riwayat ${role} ${accounts.length}`, role } })).user;
	accounts.push(user.id);
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
}
async function graphql(query: string, variables: Record<string, unknown>, cookie: string) {
	const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query, variables }) });
	return response.json();
}

describe('history range', () => {
	it('defaults to the last 30 days and refuses a reversed, invalid or over-long range', () => {
		expect(historyRange({ to: '2026-03-31' })).toEqual({ from: '2026-03-02', to: '2026-03-31' });
		expect(historyRange({ from: '2026-01-01', to: '2026-12-31' })).toEqual({ from: '2026-01-01', to: '2026-12-31' });
		for (const range of [{ from: '2026-02-01', to: '2026-01-01' }, { from: '2026-02-30', to: '2026-03-01' }, { from: '2025-01-01', to: '2026-01-02' }, { from: '1/1/2026', to: '2026-01-02' }])
			expect(() => historyRange(range)).toThrow('Invalid range');
	});
});

describe.skipIf(!local)('Riwayat pages', () => {
	afterAll(async () => { await authPool.end(); });
	it('lists services, stock movements and transfers by date with each role seeing only what it may', async () => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
		const day = `19${String(10 + Math.floor(Math.random() * 80))}-0${1 + Math.floor(Math.random() * 9)}-1${Math.floor(Math.random() * 9)}`;
		const stock = randomUUID(), transfer = randomUUID();
		try {
			const cs = await account('cs', accounts), other = await account('cs', accounts), admin = await account('admin', accounts), finance = await account('finance', accounts);
			const number = Math.floor(Math.random() * 1000000) + 1;
			const [done, cancelled, absent, waiting] = tickets;
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number,status,called_by,call_name) VALUES ($1,$2,'lm',$3,'called',$4,'Budi')", [done, day, number, cs.id]);
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number,status,called_by) VALUES ($1,$2,'perhiasan',$3,'called',$4)", [cancelled, day, number, other.id]);
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number,status,called_by) VALUES ($1,$2,'lm',$3,'absent',$4)", [absent, day, number + 1, cs.id]);
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,$2,'lm',$3)", [waiting, day, number + 2]);
			await authPool.query("INSERT INTO service_sessions (ticket_id,owner_id,transaction_intent,completed_at,completed_by) VALUES ($1,$2,'customer_buys',now(),$2)", [done, cs.id]);
			await authPool.query("INSERT INTO service_sessions (ticket_id,owner_id,cancelled_at,cancelled_by,cancel_reason) VALUES ($1,$2,now(),$2,'Hanya cek saja')", [cancelled, other.id]);

			const query = `query($from: String, $to: String, $status: String, $lane: String, $owner: ID) { serviceHistory(from: $from, to: $to, status: $status, lane: $lane, owner: $owner) {
				entries { ticket_id lane number status cancel_reason intent owner_name call_name paid } nextCursor summary { total completed cancelled open not_served } owners { id name } } }`;
			// Admins see every number of the day with its CS and outcome, but not the customer's call name.
			const all = (await graphql(query, { from: day, to: day }, admin.cookie)).data.serviceHistory;
			expect(all.summary).toEqual({ total: 4, completed: 1, cancelled: 1, open: 0, not_served: 2 });
			expect(all.entries.map((entry: { ticket_id: string }) => entry.ticket_id)).toEqual([waiting, absent, cancelled, done]);
			expect(all.entries.find((entry: { ticket_id: string }) => entry.ticket_id === done)).toMatchObject({ status: 'completed', intent: 'customer_buys', owner_name: 'Riwayat cs 0', call_name: null, paid: false });
			expect(all.entries.find((entry: { ticket_id: string }) => entry.ticket_id === cancelled)).toMatchObject({ status: 'cancelled', cancel_reason: 'Hanya cek saja', owner_name: 'Riwayat cs 1' });
			expect(all.entries.find((entry: { ticket_id: string }) => entry.ticket_id === absent)).toMatchObject({ status: 'absent', owner_name: null });
			expect(all.owners.map((owner: { id: string }) => owner.id)).toEqual(expect.arrayContaining([cs.id, other.id]));
			expect((await graphql(query, { from: day, to: day, status: 'cancelled' }, admin.cookie)).data.serviceHistory.entries.map((entry: { ticket_id: string }) => entry.ticket_id)).toEqual([cancelled]);
			expect((await graphql(query, { from: day, to: day, lane: 'perhiasan' }, admin.cookie)).data.serviceHistory.summary.total).toBe(1);
			expect((await graphql(query, { from: day, to: day, owner: other.id }, admin.cookie)).data.serviceHistory.entries.map((entry: { ticket_id: string }) => entry.ticket_id)).toEqual([cancelled]);

			// A CS sees only the sessions they hold, with the call name, whatever owner they ask for.
			const mine = (await graphql(query, { from: day, to: day, owner: other.id }, cs.cookie)).data.serviceHistory;
			expect(mine.entries).toEqual([expect.objectContaining({ ticket_id: done, call_name: 'Budi' })]);
			expect(mine.summary.total).toBe(1);
			expect(mine.owners).toEqual([]);
			expect((await graphql(query, { from: day, to: day }, finance.cookie)).errors).toHaveLength(1);
			expect((await graphql(query, { from: day, to: '1800-01-01' }, admin.cookie)).errors).toBeDefined();

			// Payment requests: Finance and admins only; a day without requests is empty.
			const payments = 'query($from: String, $to: String) { paymentHistory(from: $from, to: $to) { requests { id } summary { count paid receive_rupiah pay_rupiah } } }';
			expect((await graphql(payments, { from: day, to: day }, finance.cookie)).data.paymentHistory).toEqual({ requests: [], summary: { count: 0, paid: 0, receive_rupiah: '0', pay_rupiah: '0' } });
			expect((await graphql(payments, { from: day, to: day }, admin.cookie)).data.paymentHistory.summary.count).toBe(0);
			expect((await graphql(payments, { from: day, to: day }, cs.cookie)).errors).toHaveLength(1);

			// Stock movements of every item, filtered by item name and kind; admins only.
			const name = `Riwayat uji ${randomUUID().slice(0, 8)}`;
			await createStockItem(authPool, admin.id, stock, name, 'keping');
			await adjustStock(authPool, admin.id, randomUUID(), stock, 'in', '3', 'Masuk uji');
			await adjustStock(authPool, admin.id, randomUUID(), stock, 'out', '1', 'Keluar uji');
			const movements = 'query($q: String, $kind: String) { stockMovementHistory(q: $q, kind: $kind) { movements { item_id item_name kind direction quantity balance reason actor_name } nextCursor } }';
			const moved = (await graphql(movements, { q: name }, admin.cookie)).data.stockMovementHistory;
			expect(moved.movements.map((entry: { direction: string; balance: string; kind: string }) => [entry.direction, entry.balance, entry.kind])).toEqual([['out', '2', 'manual'], ['in', '3', 'manual']]);
			expect(moved.movements[0]).toMatchObject({ item_id: stock, item_name: name, reason: 'Keluar uji', actor_name: 'Riwayat admin 2' });
			expect((await graphql(movements, { q: name, kind: 'sale' }, admin.cookie)).data.stockMovementHistory.movements).toEqual([]);
			expect((await graphql(movements, { q: name }, finance.cookie)).errors).toHaveLength(1);

			// Session transfers with the queue number they moved.
			await authPool.query('INSERT INTO session_transfer_events (id,ticket_id,previous_owner_id,new_owner_id,actor_id) VALUES ($1,$2,$3,$4,$5)', [transfer, done, other.id, cs.id, admin.id]);
			const transfers = (await graphql('{ transferHistoryLog { events { id previous_owner_name new_owner_name actor_name service_date lane number } } }', {}, admin.cookie)).data.transferHistoryLog.events;
			expect(transfers.find((event: { id: string }) => event.id === transfer)).toEqual({ id: transfer, previous_owner_name: 'Riwayat cs 1', new_owner_name: 'Riwayat cs 0', actor_name: 'Riwayat admin 2', service_date: day, lane: 'lm', number });
			expect((await graphql('{ transferHistoryLog { events { id } } }', {}, cs.cookie)).errors).toHaveLength(1);
		} finally {
			await authPool.query('DELETE FROM session_transfer_events WHERE id = $1', [transfer]);
			await authPool.query('DELETE FROM stock_movements WHERE item_id = $1', [stock]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [stock]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const id of accounts) { await authPool.query('DELETE FROM session WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM account WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	});
});
