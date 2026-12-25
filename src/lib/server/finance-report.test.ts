import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { authPool } from './auth';
import { cashDay, closeCashDay } from './payments';
import { financeReport, salesAudit, salesAuditRows } from './finance-report';
import { account, cleanUp, dayBefore, pastDay, requestOf, transaction } from './paid-transaction.fixture';
import { load as reportLoad } from '../../routes/admin/laporan-keuangan/+page.server';
import { load as auditLoad } from '../../routes/admin/audit-penjualan/+page.server';
import { GET as auditCsv } from '../../routes/admin/audit-penjualan/unduh/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
const status = (promise: Promise<unknown>) => promise.then(() => 200, (error: { status?: number }) => error.status);

describe.skipIf(!local)('Finance reports', () => {
	afterAll(async () => { await authPool.end(); });

	it('adds up sales and buybacks by method, lane, day and CS, in agreement with the cash day', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay(), before = dayBefore(day);
		try {
			const rina = await account(created, 'cs', 'Laporan Rina'), budi = await account(created, 'cs', 'Laporan Budi'), finance = await account(created, 'finance', 'Laporan Finance');
			const discounted = await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 3000000, initial: '1' }], [{ action: 'confirmed', method: 'cash', at: `${day} 10:00` }]);
			const jewellery = await transaction(created, day, budi.id, finance.id, 'customer_buys', [{ amount: 5000000, initial: '2' }], [{ action: 'confirmed', method: 'transfer', at: `${day} 23:59` }]);
			await transaction(created, day, rina.id, finance.id, 'customer_sells', [{ amount: 4500000, validation: '3.5' }], [{ action: 'confirmed', method: 'cash', at: `${day} 13:00` }]);
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 1000000, initial: '0.5' }], [{ action: 'confirmed', method: 'transfer', at: `${before} 15:00` }]);
			// A cancelled confirmation is not money.
			await transaction(created, day, rina.id, finance.id, 'customer_buys', [{ amount: 9000000 }], [{ action: 'confirmed', method: 'cash', at: `${day} 12:00` }, { action: 'cancelled', at: `${day} 12:30` }]);
			await authPool.query("UPDATE queue_tickets SET lane = 'perhiasan' WHERE id = $1", [jewellery]);
			await authPool.query("UPDATE transaction_versions SET discount_rupiah = 50000, discount_reason = 'Pelanggan tetap' WHERE ticket_id = $1", [discounted]);

			const report = await financeReport(authPool, { from: before, to: day });
			expect(report.sales).toEqual({ count: 3, total: '9000000', cash: '3000000', transfer: '6000000', discount: '50000', items: 3, items_without_weight: 0, grams: '3.5', per_gram: '2571429' });
			expect(report.buyback).toEqual({ count: 1, total: '4500000', cash: '4500000', transfer: '0', discount: '0', items: 1, items_without_weight: 0, grams: '3.5', per_gram: '1285714' });
			expect(report.total).toMatchObject({ net: '4500000', net_cash: '-1500000', net_transfer: '6000000' });
			expect(report.lanes.map((lane) => [lane.lane, lane.sales.total, lane.sales.grams, lane.buyback.total])).toEqual([['lm', '4000000', '1.5', '4500000'], ['perhiasan', '5000000', '2', '0']]);
			expect(report.days.map((row) => [row.day, row.sales.total, row.buyback.total, row.net])).toEqual([[day, '8000000', '4500000', '3500000'], [before, '1000000', '0', '1000000']]);
			expect(report.by_cs.map((row) => [row.name, row.sales.count, row.sales.total, row.buyback.total])).toEqual([['Laporan Budi', 1, '5000000', '0'], ['Laporan Rina', 2, '4000000', '4500000']]);
			const cash = await cashDay(authPool, day), shown = report.days[0];
			expect([shown.sales.cash, shown.sales.transfer, shown.buyback.cash, shown.buyback.transfer]).toEqual([cash.receive_cash, cash.receive_transfer, cash.pay_cash, cash.pay_transfer]);
			// GP and margin stay with admins.
			expect(JSON.stringify(report)).not.toMatch(/gp|margin/i);
			await expect(financeReport(authPool, { from: day, to: before })).rejects.toThrow('Invalid range');
		} finally { await cleanUp(created, [day, before]); }
	}, 30000);

	it('traces every request and flags what deserves a look', async () => {
		const created = { tickets: [] as string[], accounts: [] as string[] };
		const day = pastDay(), before = dayBefore(day), stock = randomUUID();
		try {
			const cs = await account(created, 'cs', 'Audit CS'), finance = await account(created, 'finance', 'Audit Finance'), admin = await account(created, 'admin', 'Audit Admin');
			await authPool.query("INSERT INTO stock_items (id, name, unit, balance, created_by) VALUES ($1, $2, 'keping', 10, $3)", [stock, `Stok audit ${stock}`, admin.id]);
			const sale = [{ amount: 3000000, stock: { id: stock, quantity: '2' } }];
			const confirmed = (at: string) => ({ action: 'confirmed' as const, method: 'cash' as const, at });
			const finish = (ticket: string) => authPool.query('UPDATE service_sessions SET completed_at = now(), completed_by = $2 WHERE ticket_id = $1', [ticket, cs.id]);
			const take = (ticket: string, quantity: string, sequence: number) => authPool.query(`INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence, ticket_id)
				VALUES ($1, $2, $3, 'out', $4, 'Penjualan uji', 1, $5, $6)`, [randomUUID(), stock, cs.id, quantity, sequence, ticket]);

			const clean = await transaction(created, day, cs.id, finance.id, 'customer_buys', sale, [confirmed(`${day} 09:00`)]);
			await finish(clean); await take(clean, '2', 1);
			const short = await transaction(created, day, cs.id, finance.id, 'customer_buys', sale, [confirmed(`${day} 10:00`)]);
			await finish(short); await take(short, '1', 2);
			const again = await transaction(created, day, cs.id, finance.id, 'customer_buys', [{ amount: 1000000 }], [confirmed(`${day} 11:00`), { action: 'cancelled', at: `${day} 11:10` }, confirmed(`${day} 11:20`)]);
			const dead = await transaction(created, day, cs.id, finance.id, 'customer_sells', [{ amount: 2000000 }], []);
			const open = await transaction(created, day, cs.id, finance.id, 'customer_sells', [{ amount: 700000 }], [confirmed(`${before} 15:00`)]);
			await authPool.query("UPDATE service_sessions SET customer_name = 'Pelanggan Audit' WHERE ticket_id = $1", [clean]);
			await authPool.query("UPDATE transaction_versions SET discount_rupiah = 50000, discount_reason = 'Pelanggan tetap' WHERE ticket_id = $1", [again]);
			await authPool.query(`UPDATE transaction_version_items SET formula_rupiah = 750000, price_key = 'uji', price_label = 'Uji', per_gram_rupiah = 750000, price_note = 'Nego'
				WHERE version_id = (SELECT id FROM transaction_versions WHERE ticket_id = $1)`, [open]);
			expect((await closeCashDay(authPool, finance.id, randomUUID(), day)).status).toBe('closed');

			const range = { from: before, to: day };
			let audit = await salesAudit(authPool, 'finance', range);
			const checksOf = async (ticket: string) => { const id = await requestOf(ticket); return audit.entries.find((entry) => entry.id === id)!.checks; };
			expect(await checksOf(clean)).toEqual([]);
			expect(await checksOf(short)).toEqual(['stock']);
			expect(await checksOf(again)).toEqual(['cancelled_confirmation', 'unfinished', 'discount']);
			expect(await checksOf(dead)).toEqual(['not_valid']);
			expect(await checksOf(open)).toEqual(['unfinished', 'unclosed', 'price']);
			expect([audit.total, audit.flagged]).toEqual([5, 4]);
			expect(audit.counts).toEqual({ cancelled_confirmation: 1, not_valid: 1, unfinished: 2, stock: 1, unclosed: 1, closing_differs: 0, discount: 1, price: 1 });
			expect(audit.days.map((row) => [row.day, row.state, row.net_cash, row.closed_net_cash])).toEqual([[day, 'closed', '7000000', '7000000'], [before, 'unclosed', '-700000', null]]);
			const againId = await requestOf(again);
			expect(audit.entries.find((entry) => entry.id === againId)!.events.map((event) => event.action)).toEqual(['confirmed', 'cancelled', 'confirmed']);

			// The closing's record no longer matches: the request and its day both say so.
			const invoice = (await authPool.query('SELECT invoice_number FROM payment_requests WHERE ticket_id = $1', [clean])).rows[0].invoice_number as string;
			await authPool.query(`UPDATE cash_closings SET receive_cash = receive_cash - 1000, lines = (SELECT jsonb_agg(CASE WHEN l->>'invoice_number' = $2 THEN jsonb_set(l, '{total_rupiah}', '"2999000"') ELSE l END) FROM jsonb_array_elements(lines) l)
				WHERE closing_date = $1::date`, [day, invoice]);
			audit = await salesAudit(authPool, 'finance', { ...range, check: 'closing_differs' });
			expect(audit.entries.map((entry) => entry.invoice_number)).toEqual([invoice]);
			expect(audit.days[0]).toMatchObject({ day, state: 'differs', net_cash: '7000000', closed_net_cash: '6999000' });

			// Filters, and the customer's name for Finance only, never in the CSV.
			expect((await salesAudit(authPool, 'finance', { ...range, direction: 'pay' })).entries).toHaveLength(2);
			expect((await salesAudit(authPool, 'finance', { ...range, check: 'any' })).entries).toHaveLength(5);
			expect((await salesAudit(authPool, 'finance', { ...range, q: invoice.toLowerCase() })).entries.map((entry) => entry.customer_name)).toEqual(['Pelanggan Audit']);
			expect((await salesAudit(authPool, 'admin', { ...range, q: invoice })).entries.map((entry) => entry.customer_name)).toEqual([null]);
			const second = await salesAudit(authPool, 'finance', { ...range, after: audit.entries[0].id });
			expect(second.entries.map((entry) => entry.ticket_id)).toEqual([dead, open].filter((ticket) => second.entries.some((entry) => entry.ticket_id === ticket)));
			expect(JSON.stringify(await salesAuditRows(authPool, range))).not.toContain('Pelanggan Audit');
			for (const filter of [{ check: 'lain' }, { direction: 'x' }, { after: 'x' }, { q: "J-'" }]) await expect(salesAudit(authPool, 'finance', { ...range, ...filter })).rejects.toThrow('Invalid filter');

			// Finance and admins open both pages and the CSV; a CS and a visitor do not.
			const url = new URL(`http://localhost/admin/audit-penjualan?dari=${before}&sampai=${day}`);
			const event = (cookie: string) => ({ request: new Request(url, { headers: { cookie } }), url, setHeaders: () => {} });
			for (const load of [reportLoad, auditLoad, auditCsv] as unknown as ((event: unknown) => Promise<unknown>)[]) {
				expect(await status(load(event(finance.cookie)))).toBe(200);
				expect(await status(load(event(admin.cookie)))).toBe(200);
				expect(await status(load(event(cs.cookie)))).toBe(403);
				expect(await status(load(event('')))).toBe(303);
			}
			const csv = await (await auditCsv(event(finance.cookie) as never)).text();
			expect(csv).toContain(invoice);
			expect(csv).not.toContain('Pelanggan Audit');
			expect(csv.trim().split('\r\n')).toHaveLength(6);
		} finally {
			await authPool.query('DELETE FROM stock_movements WHERE item_id = $1', [stock]);
			await cleanUp(created, [day, before]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [stock]);
		}
	}, 30000);
});
