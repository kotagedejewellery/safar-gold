import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { cashDay } from './payments';
import { dailySummary } from './daily-summary';
import { saveGp } from './payment-gp';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

type Item = { amount: number; initial?: string; validation?: string; stock?: { id: string; quantity: string } };
type Event = { action: 'confirmed' | 'cancelled'; method?: 'cash' | 'transfer'; at: string };

// A paid (or once paid) transaction recorded directly: the session, its one version with items and inspection
// weights, the request to Finance and Finance's events at the given times (WIB).
async function transaction(created: { tickets: string[] }, day: string, ownerId: string, financeId: string, intent: 'customer_buys' | 'customer_sells', items: Item[], events: Event[]) {
	const ticket = randomUUID(), draft = randomUUID(), version = randomUUID(), request = randomUUID();
	created.tickets.push(ticket);
	await authPool.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, $2, 'lm', $3)", [ticket, day, Math.floor(Math.random() * 1000000000) + 1]);
	await authPool.query('INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent) VALUES ($1, $2, $3)', [ticket, ownerId, intent]);
	await authPool.query('INSERT INTO order_drafts (id, ticket_id, created_by) VALUES ($1, $2, $3)', [draft, ticket, ownerId]);
	const total = items.reduce((sum, item) => sum + item.amount, 0);
	await authPool.query("INSERT INTO transaction_versions (id, ticket_id, draft_id, version, intent, amount_source, total_rupiah, basis, created_by) VALUES ($1, $2, $3, 1, $4, 'manual', $5, md5('uji'), $6)",
		[version, ticket, draft, intent, total, ownerId]);
	for (const [index, item] of items.entries()) {
		const itemId = randomUUID();
		await authPool.query("INSERT INTO service_items (id, ticket_id, description, stock_item_id, quantity) VALUES ($1, $2, 'Barang uji', $3, $4)", [itemId, ticket, item.stock?.id ?? null, item.stock?.quantity ?? null]);
		const inspections = [
			...(item.initial ? [{ phase: 'initial', kind: 'weight', status: 'recorded', weight_grams: item.initial, purity_percent: null, customer_result: null }] : []),
			...(item.validation ? [{ phase: 'validation', kind: 'weight', status: 'recorded', weight_grams: item.validation, purity_percent: null, customer_result: null }] : [])
		];
		await authPool.query("INSERT INTO transaction_version_items (version_id, position, item_id, description, inspections, amount_rupiah) VALUES ($1, $2, $3, 'Barang uji', $4::jsonb, $5)",
			[version, index + 1, itemId, JSON.stringify(inspections), item.amount]);
	}
	const prefix = intent === 'customer_buys' ? 'J' : 'BB';
	await authPool.query(`INSERT INTO payment_requests (id, ticket_id, version_id, invoice_number, direction, total_rupiah, submitted_by, submitted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date + time '09:00' AT TIME ZONE 'Asia/Jakarta')`,
		[request, ticket, version, `${prefix}-${day.replaceAll('-', '')}-${Math.floor(Math.random() * 900000000) + 100000}`, intent === 'customer_buys' ? 'receive' : 'pay', total, ownerId, day]);
	for (const [index, event] of events.entries()) {
		await authPool.query(`INSERT INTO payment_events (id, request_id, sequence, action, method, reference, reason, actor_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamp AT TIME ZONE 'Asia/Jakarta')`,
			[randomUUID(), request, index + 1, event.action, event.action === 'confirmed' ? event.method : null, event.method === 'transfer' ? 'TRF-UJI' : null,
				event.action === 'cancelled' ? 'Salah konfirmasi' : null, financeId, event.at]);
	}
	return ticket;
}

async function cleanUp(created: { tickets: string[]; accounts: string[] }, days: string[]) {
	for (const ticket of created.tickets) {
		await authPool.query('DELETE FROM payment_gp_entries WHERE request_id IN (SELECT id FROM payment_requests WHERE ticket_id = $1)', [ticket]);
		await authPool.query('DELETE FROM payment_events WHERE request_id IN (SELECT id FROM payment_requests WHERE ticket_id = $1)', [ticket]);
		await authPool.query('DELETE FROM payment_requests WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = $1)', [ticket]);
		await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM service_items WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM order_drafts WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM queue_tickets WHERE id = $1', [ticket]);
	}
	await authPool.query('DELETE FROM cash_closings WHERE closing_date = ANY($1::date[]) AND closed_by = ANY($2::text[])', [days, created.accounts]);
}

async function account(created: { accounts: string[] }, role: 'admin' | 'cs' | 'finance', name: string) {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const user = (await auth.api.createUser({ body: { email, password, name, role } })).user;
	created.accounts.push(user.id);
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
}

const requestOf = async (ticket: string) => (await authPool.query('SELECT id FROM payment_requests WHERE ticket_id = $1', [ticket])).rows[0].id as string;

// A past day nobody else uses, so other tests' payments do not count in it.
const pastDay = () => `19${String(10 + Math.floor(Math.random() * 80))}-0${1 + Math.floor(Math.random() * 9)}-1${1 + Math.floor(Math.random() * 8)}`;
const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);

describe.skipIf(!local)('daily summary', () => {
	afterAll(async () => { await authPool.end(); });

	it('counts the day\'s confirmed sales as turnover and buybacks apart, with weights, and agrees with the cash day', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay(), before = dayBefore(day);
		try {
			const rina = await account(created, 'cs', 'Ringkasan Rina'), finance = await account(created, 'finance', 'Ringkasan Finance');
			// Sale paid cash: a validated 0,99 gram LM (the validation replaces the first weight) and an item without weight.
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 2813000, initial: '1.00', validation: '0.99' }, { amount: 1000000 }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]);
			// Sale paid by transfer, weighed only at the first check.
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 5000000, initial: '2' }], [{ action: 'confirmed', method: 'transfer', at: `${day} 11:00` }]);
			// A confirmation Finance cancelled is not turnover.
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 1000000, initial: '0.5' }], [{ action: 'confirmed', method: 'cash', at: `${day} 12:00` }, { action: 'cancelled', at: `${day} 12:30` }]);
			// Buyback paid cash.
			await transaction(created, day, rina.id, finance.id, 'customer_sells', [{ amount: 4500000, validation: '3.5' }], [{ action: 'confirmed', method: 'cash', at: `${day} 13:00` }]);
			// Confirmed the day before: not this day's.
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 2000000, initial: '1' }], [{ action: 'confirmed', method: 'transfer', at: `${before} 15:00` }]);

			const summary = await dailySummary(authPool, day);
			expect(summary.date).toBe(day);
			expect(summary.sales).toEqual({ count: 2, total: '8813000', cash: '3813000', transfer: '5000000', items: 3, items_without_weight: 1, grams: '2.99', per_gram: '2613043' });
			expect(summary.buyback).toEqual({ count: 1, total: '4500000', cash: '4500000', transfer: '0', items: 1, items_without_weight: 0, grams: '3.5', per_gram: '1285714' });
			expect(summary.net_cash).toBe('-687000');

			// The same confirmations as the cash closing of that day.
			const cash = await cashDay(authPool, day);
			expect([cash.receive_count, cash.receive_cash, cash.receive_transfer, cash.pay_count, cash.pay_cash, cash.pay_transfer])
				.toEqual([summary.sales.count, summary.sales.cash, summary.sales.transfer, summary.buyback.count, summary.buyback.cash, summary.buyback.transfer]);
		} finally { await cleanUp(created, [day, before]); }
	}, 30000);

	it('takes the weight of logam mulia sold from the stock catalog from its catalog size when it was not weighed', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay(), stock = randomUUID(), size = String(Math.floor(Math.random() * 90000) + 10000);
		try {
			const rina = await account(created, 'cs', 'Ringkasan Rina'), finance = await account(created, 'finance', 'Ringkasan Finance'), admin = await account(created, 'admin', 'Ringkasan Admin');
			await authPool.query(`INSERT INTO stock_items (id, name, unit, balance, created_by, catalog_key) VALUES ($1, $2, 'keping', 10, $3, $4)`, [stock, `Logam mulia uji ${size}`, admin.id, `lm:${size}`]);
			// Two keping of the catalog size, not weighed; and one weighed item, whose weighing still counts.
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 3000000, stock: { id: stock, quantity: '2' } }, { amount: 1000000, initial: '0.5' }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]);
			const summary = await dailySummary(authPool, day);
			expect(summary.sales).toMatchObject({ items: 2, items_without_weight: 0, grams: String(Number(size) * 2 + 0.5) });
			expect(summary.sales.per_gram).toBe(String(Math.round(4000000 / (Number(size) * 2 + 0.5))));
		} finally {
			await cleanUp(created, [day]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [stock]);
		}
	}, 30000);

	it('splits the day by the CS who submitted each transaction and shows the 30 days up to it', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay(), before = dayBefore(day);
		try {
			const rina = await account(created, 'cs', 'Ringkasan Rina'), budi = await account(created, 'cs', 'Ringkasan Budi'), finance = await account(created, 'finance', 'Ringkasan Finance');
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 3000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]);
			await transaction(created, day, rina.id, finance.id, 'customer_sells', [{ amount: 1000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${day} 11:00` }]);
			await transaction(created, day, budi.id, finance.id, 'customer_buys', [{ amount: 5000000, initial: '2' }], [{ action: 'confirmed', method: 'cash', at: `${day} 12:00` }]);
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 2000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${before} 16:00` }]);

			const summary = await dailySummary(authPool, day);
			// Highest turnover first.
			expect(summary.by_cs).toEqual([
				{ id: budi.id, name: 'Ringkasan Budi', sales_count: 1, sales_total: '5000000', buyback_count: 0, buyback_total: '0' },
				{ id: rina.id, name: 'Ringkasan Rina', sales_count: 1, sales_total: '3000000', buyback_count: 1, buyback_total: '1000000' }
			]);
			expect(summary.trend).toHaveLength(30);
			expect(summary.trend[0].date).toBe(new Date(Date.parse(`${day}T00:00:00Z`) - 29 * 86400000).toISOString().slice(0, 10));
			expect(summary.trend[0]).toMatchObject({ sales_count: 0, sales_total: '0', buyback_total: '0' });
			expect(summary.trend[28]).toEqual({ date: before, sales_count: 1, sales_total: '2000000', buyback_total: '0' });
			expect(summary.trend[29]).toEqual({ date: day, sales_count: 2, sales_total: '8000000', buyback_total: '1000000' });
		} finally { await cleanUp(created, [day, before]); }
	}, 30000);

	it('reports the services completed and cancelled that day and whether its cash is closed', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay();
		try {
			const rina = await account(created, 'cs', 'Ringkasan Rina'), finance = await account(created, 'finance', 'Ringkasan Finance');
			const done = await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 3000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]);
			await authPool.query(`UPDATE service_sessions SET completed_at = $2::timestamp AT TIME ZONE 'Asia/Jakarta', completed_by = $3 WHERE ticket_id = $1`, [done, `${day} 10:30`, rina.id]);
			const dropped = await transaction(created, day, rina.id, finance.id, 'customer_sells', [{ amount: 1000000 }], []);
			await authPool.query(`UPDATE service_sessions SET cancelled_at = $2::timestamp AT TIME ZONE 'Asia/Jakarta', cancelled_by = $3, cancel_reason = 'Pelanggan batal' WHERE ticket_id = $1`, [dropped, `${day} 06:30`, rina.id]); // the day before in UTC

			// Reasons from the list (bagian 7) are counted each; "Lainnya" with any detail as one; older free text as one.
			for (const reason of ['Harga kurang sesuai', 'Lainnya: pindah ke toko lain', 'Harga kurang sesuai', 'Lainnya']) {
				const ticket = await transaction(created, day, rina.id, finance.id, 'customer_sells', [{ amount: 1000000 }], []);
				await authPool.query(`UPDATE service_sessions SET cancelled_at = $2::timestamp AT TIME ZONE 'Asia/Jakarta', cancelled_by = $3, cancel_reason = $4 WHERE ticket_id = $1`, [ticket, `${day} 11:00`, rina.id, reason]);
			}

			const open = await dailySummary(authPool, day);
			expect(open.services).toEqual({ completed: 1, cancelled: 5, cancel_reasons: [{ reason: 'Harga kurang sesuai', count: 2 }, { reason: 'Lainnya', count: 2 }, { reason: 'Alasan tertulis bebas', count: 1 }] });
			expect(open.closing).toEqual({ closed: false, closed_at: null, closed_by_name: null });
			expect(open.pending_payments).toEqual(expect.any(Number));

			const { closeCashDay } = await import('./payments');
			expect(await closeCashDay(authPool, finance.id, randomUUID(), day)).toEqual({ status: 'closed', date: day });
			const closed = await dailySummary(authPool, day);
			expect(closed.closing).toEqual({ closed: true, closed_at: expect.any(String), closed_by_name: 'Ringkasan Finance' });
			expect(closed.sales.total).toBe('3000000');
		} finally { await cleanUp(created, [day]); }
	}, 30000);

	it('opens the page for admins only, for the date asked', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay();
		const { load } = await import('../../routes/admin/ringkasan-harian/+page.server');
		const open = (cookie: string, query = '') => load({ request: new Request(`http://localhost/admin/ringkasan-harian${query}`, { headers: { cookie } }),
			url: new URL(`http://localhost/admin/ringkasan-harian${query}`), setHeaders: () => {} } as unknown as Parameters<typeof load>[0]);
		try {
			const admin = await account(created, 'admin', 'Ringkasan Admin'), cs = await account(created, 'cs', 'Ringkasan Rina'), finance = await account(created, 'finance', 'Ringkasan Finance');
			await expect(open(cs.cookie)).rejects.toMatchObject({ status: 403 });
			await expect(open(finance.cookie)).rejects.toMatchObject({ status: 403 });
			await transaction(created, day, cs.id, finance.id, 'customer_buys', [{ amount: 3000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]);
			expect(await open(admin.cookie, `?tanggal=${day}`)).toMatchObject({ summary: { date: day, sales: { total: '3000000' } } });
			await expect(open(admin.cookie, '?tanggal=kemarin')).rejects.toMatchObject({ status: 400 });
			await expect(open(admin.cookie, '?tanggal=2026-02-30')).rejects.toMatchObject({ status: 400 });
			await expect(open(admin.cookie, '?tanggal=2026-13-45')).rejects.toMatchObject({ status: 400 });
		} finally { await cleanUp(created, [day]); }
	}, 30000);

	it('lets an admin record GP by hand on paid transactions, keeps every change and totals the day', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay();
		try {
			const admin = await account(created, 'admin', 'Ringkasan Admin'), rina = await account(created, 'cs', 'Ringkasan Rina'), finance = await account(created, 'finance', 'Ringkasan Finance');
			const saleA = await requestOf(await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 3000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]));
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 5000000, initial: '2' }], [{ action: 'confirmed', method: 'cash', at: `${day} 11:00` }]);
			const buyback = await requestOf(await transaction(created, day, rina.id, finance.id, 'customer_sells', [{ amount: 4500000, initial: '3' }], [{ action: 'confirmed', method: 'cash', at: `${day} 12:00` }]));
			const unpaid = await requestOf(await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 1000000 }], [{ action: 'confirmed', method: 'cash', at: `${day} 13:00` }, { action: 'cancelled', at: `${day} 13:10` }]));

			const before = await dailySummary(authPool, day);
			expect(before.gp).toEqual({ total: '0', sales: '0', buyback: '0', filled: 0, count: 3, sales_margin: null });
			expect(before.transactions.map((t) => [t.id, t.gp])).toEqual([[saleA, null], [expect.any(String), null], [buyback, null]]);
			// The day's transactions carry no customer data.
			expect(before.transactions[0]).not.toHaveProperty('customer_name');

			// Dots and a minus are read as typed; a replay of the same request saves once.
			const first = randomUUID();
			expect(await saveGp(authPool, saleA, admin.id, first, { gp: '150.000', note: null, expectedSequence: 0 })).toEqual({ status: 'saved', sequence: 1 });
			expect(await saveGp(authPool, saleA, admin.id, first, { gp: '150.000', note: null, expectedSequence: 0 })).toEqual({ status: 'saved', sequence: 1 });
			await expect(saveGp(authPool, saleA, admin.id, first, { gp: '1', note: null, expectedSequence: 0 })).rejects.toThrow('Request identifier already used');
			// A change made from an older value is refused, so two admins never overwrite each other blindly.
			expect(await saveGp(authPool, saleA, admin.id, randomUUID(), { gp: '200000', note: null, expectedSequence: 0 })).toEqual({ status: 'conflict', sequence: 1 });
			expect(await saveGp(authPool, saleA, admin.id, randomUUID(), { gp: '120000', note: '  Koreksi modal  ', expectedSequence: 1 })).toEqual({ status: 'saved', sequence: 2 });
			// A loss is a negative GP.
			expect(await saveGp(authPool, buyback, admin.id, randomUUID(), { gp: '−50.000', note: null, expectedSequence: 0 })).toEqual({ status: 'saved', sequence: 1 });
			// Only a paid transaction takes GP; the amount must be whole rupiah within 12 digits.
			expect(await saveGp(authPool, unpaid, admin.id, randomUUID(), { gp: '10000', note: null, expectedSequence: 0 })).toEqual({ status: 'not_paid' });
			for (const gp of ['', '12abc', '1,5', '1000000000000']) expect(await saveGp(authPool, saleA, admin.id, randomUUID(), { gp, note: null, expectedSequence: 2 })).toEqual({ status: 'invalid' });
			expect(await saveGp(authPool, saleA, admin.id, randomUUID(), { gp: '1', note: 'x'.repeat(301), expectedSequence: 2 })).toEqual({ status: 'invalid' });

			const after = await dailySummary(authPool, day);
			// GP 120.000 on a Rp 3.000.000 sale: a 4,0% margin over the sales whose GP is filled.
			expect(after.gp).toEqual({ total: '70000', sales: '120000', buyback: '-50000', filled: 2, count: 3, sales_margin: '4.0' });
			const a = after.transactions.find((t) => t.id === saleA)!;
			expect(a).toMatchObject({ gp: '120000', gp_sequence: 2, direction: 'receive', total: '3000000', cs_name: 'Ringkasan Rina' });
			expect(a.gp_history).toEqual([
				{ gp: '120000', note: 'Koreksi modal', actor_name: 'Ringkasan Admin', created_at: expect.any(String) },
				{ gp: '150000', note: null, actor_name: 'Ringkasan Admin', created_at: expect.any(String) }
			]);
		} finally { await cleanUp(created, [day]); }
	}, 30000);

	it('saves GP from the page for admins only and explains every refusal', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay();
		const { actions } = await import('../../routes/admin/ringkasan-harian/+page.server');
		const post = (cookie: string, fields: Record<string, string>) => {
			const body = new FormData();
			for (const [key, value] of Object.entries(fields)) body.set(key, value);
			const url = `http://localhost/admin/ringkasan-harian?tanggal=${day}`;
			return actions.default({ request: new Request(url, { method: 'POST', body, headers: { cookie } }), url: new URL(url) } as unknown as Parameters<typeof actions.default>[0]);
		};
		try {
			const admin = await account(created, 'admin', 'Ringkasan Admin'), cs = await account(created, 'cs', 'Ringkasan Rina'), finance = await account(created, 'finance', 'Ringkasan Finance');
			const paid = await requestOf(await transaction(created, day, cs.id, finance.id, 'customer_buys', [{ amount: 3000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]));
			const unpaid = await requestOf(await transaction(created, day, cs.id, finance.id, 'customer_buys', [{ amount: 1000000 }], [{ action: 'confirmed', method: 'cash', at: `${day} 11:00` }, { action: 'cancelled', at: `${day} 11:05` }]));
			const fields = (requestId: string, gp: string, expectedSequence = '0') => ({ requestId, id: randomUUID(), gp, note: '', expectedSequence });

			await expect(post(cs.cookie, fields(paid, '100000'))).rejects.toMatchObject({ status: 403 });
			await expect(post(finance.cookie, fields(paid, '100000'))).rejects.toMatchObject({ status: 403 });
			expect(await post(admin.cookie, fields(paid, '150.000'))).toEqual({ gpRequest: paid, gpMessage: 'GP tersimpan: Rp 150.000.' });
			expect(await post(admin.cookie, fields(paid, '-20.000', '1'))).toEqual({ gpRequest: paid, gpMessage: 'GP tersimpan: − Rp 20.000.' });
			expect(await post(admin.cookie, fields(paid, '90000', '1'))).toMatchObject({ status: 409, data: { gpRequest: paid, gp: '90000', gpError: expect.stringContaining('baru saja diubah admin lain') } });
			expect(await post(admin.cookie, fields(paid, '9,5', '2'))).toMatchObject({ status: 400, data: { gpRequest: paid, gp: '9,5', gpError: expect.stringContaining('rupiah bulat') } });
			expect(await post(admin.cookie, fields(unpaid, '1000'))).toMatchObject({ status: 409, data: { gpRequest: unpaid, gpError: expect.stringContaining('tidak lagi berstatus dibayar') } });
			expect(await post(admin.cookie, { ...fields(paid, '1000'), requestId: 'bukan-id' })).toMatchObject({ status: 400, data: { gpError: expect.stringContaining('Muat ulang') } });
			expect((await dailySummary(authPool, day)).gp).toMatchObject({ total: '-20000', filled: 1 });
		} finally { await cleanUp(created, [day]); }
	}, 30000);
});
