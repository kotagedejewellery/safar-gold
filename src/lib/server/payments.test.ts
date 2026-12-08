import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { addServiceItem } from './service-items';
import { addInspectionNote } from './inspection';
import { openDraftOrder } from './order-drafts';
import { cancelServiceSession, completeServiceSession, saveServiceIntake, saveTransactionIntent } from './service-session';
import { listTransactionVersions, saveTransactionVersion } from './transaction-versions';
import { cancelPaymentConfirmation, cashDay, closeCashDay, confirmPayment, financeDashboard, getPayment, listCashClosings, listPayments, paymentSummary, sessionPayment, submitPayment } from './payments';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

async function account(role: 'admin' | 'cs' | 'finance', accounts: string[]) {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const user = (await auth.api.createUser({ body: { email, password, name: `Pembayaran ${role}`, role } })).user;
	accounts.push(user.id);
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
}

async function graphql(query: string, variables: Record<string, unknown>, cookie: string) {
	const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query, variables }) });
	return response.json();
}

describe.skipIf(!local)('Finance payment confirmation', () => {
	afterAll(async () => { await authPool.end(); });
	it('submits the current version, confirms it once, locks the amounts while paid and keeps the history', async () => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID(), randomUUID()], items = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
		const pastDay = `19${String(10 + Math.floor(Math.random() * 80))}-0${1 + Math.floor(Math.random() * 9)}-1${Math.floor(Math.random() * 9)}`;
		try {
			const owner = await account('cs', accounts), other = await account('cs', accounts), finance = await account('finance', accounts), admin = await account('admin', accounts);
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 3; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','lm',$2)", [tickets[i], number + i]);
			for (const ticket of tickets) await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [ticket, owner.id]);
			const [buys, sells, late] = tickets;
			const version = async (ticket: string) => (await listTransactionVersions(authPool, ticket, owner.id))!.versions[0];

			// Customer buying: one LM product at a manual amount, saved as version 1.
			await saveTransactionIntent(authPool, buys, owner.id, 'customer_buys', 0);
			await openDraftOrder(authPool, buys, owner.id);
			await addServiceItem(authPool, buys, owner.id, items[0], 'LM 1 gram');
			expect(await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 0, [{ itemId: items[0], amount: '2813000' }])).toEqual({ status: 'saved', version: 1 });
			const v1 = await version(buys);

			// Only the session's CS submits, only the current version, and a replay or second submission returns the same invoice.
			await expect(submitPayment(authPool, buys, other.id, randomUUID(), v1.id)).rejects.toThrow('Session unavailable');
			expect(await submitPayment(authPool, buys, owner.id, randomUUID(), randomUUID())).toMatchObject({ status: 'outdated' });
			const requestId = randomUUID();
			const submitted = await submitPayment(authPool, buys, owner.id, requestId, v1.id);
			expect(submitted).toMatchObject({ status: 'submitted', request_id: requestId });
			expect(submitted.invoice_number).toMatch(/^J-\d{8}-\d{3,}$/);
			expect(await submitPayment(authPool, buys, owner.id, requestId, v1.id)).toEqual(submitted);
			expect(await submitPayment(authPool, buys, owner.id, randomUUID(), v1.id)).toEqual(submitted);
			await expect(submitPayment(authPool, sells, owner.id, requestId, v1.id)).rejects.toThrow('Request identifier already used');
			expect(await sessionPayment(authPool, buys)).toMatchObject({ id: requestId, status: 'pending', direction: 'receive', total_rupiah: '2813000', customer_name: null });

			// A transfer needs a reference or a note; two confirmations at once record one payment.
			expect(await confirmPayment(authPool, requestId, finance.id, randomUUID(), { method: 'transfer', reference: '  ' })).toEqual({ status: 'reference_required' });
			await expect(confirmPayment(authPool, requestId, finance.id, randomUUID(), { method: 'card' })).rejects.toThrow('Invalid payment detail');
			const confirmation = randomUUID();
			const results = await Promise.all([confirmPayment(authPool, requestId, finance.id, confirmation, { method: 'cash' }), confirmPayment(authPool, requestId, finance.id, randomUUID(), { method: 'cash' })]);
			expect(results.map((result) => result.status).sort()).toEqual(['confirmed', 'paid']);
			expect(await confirmPayment(authPool, requestId, finance.id, confirmation, { method: 'cash' })).toEqual({ status: 'confirmed' });
			await expect(confirmPayment(authPool, requestId, finance.id, confirmation, { method: 'transfer', reference: 'X' })).rejects.toThrow('Request identifier already used');

			// While paid: no new amounts, no new submission, no session cancellation.
			expect(await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 1, [{ itemId: items[0], amount: '1' }])).toEqual({ status: 'paid', version: 1 });
			expect(await submitPayment(authPool, buys, owner.id, randomUUID(), v1.id)).toMatchObject({ status: 'paid' });
			await expect(cancelServiceSession(authPool, buys, owner.id, 'Uji batal')).rejects.toThrow('Payment confirmed');
			// Nor anything that changes what Finance confirmed: items, intent or checks.
			await expect(addServiceItem(authPool, buys, owner.id, randomUUID(), 'LM 5 gram')).rejects.toThrow('Payment confirmed');
			await expect(saveTransactionIntent(authPool, buys, owner.id, 'customer_sells', 1)).rejects.toThrow('Payment confirmed');
			await expect(addInspectionNote(authPool, buys, owner.id, { id: randomUUID(), itemId: items[0], phase: 'validation', kind: 'magnet', status: 'recorded', note: 'Dicatat' })).rejects.toThrow('Payment confirmed');
			expect((await graphql('mutation($t: ID!, $id: ID!) { addServiceItem(ticketId: $t, id: $id, description: "LM 5 gram") { id } }', { t: buys, id: randomUUID() }, owner.cookie)).errors).toBeDefined();

			// Finance cancels its confirmation with a reason; the request waits again and the history keeps both events.
			expect(await cancelPaymentConfirmation(authPool, requestId, finance.id, randomUUID(), 'ok')).toEqual({ status: 'reason_required' });
			const cancellation = randomUUID();
			expect(await cancelPaymentConfirmation(authPool, requestId, finance.id, cancellation, 'Salah metode')).toEqual({ status: 'cancelled' });
			expect(await cancelPaymentConfirmation(authPool, requestId, finance.id, cancellation, 'Salah metode')).toEqual({ status: 'cancelled' });
			expect(await cancelPaymentConfirmation(authPool, requestId, finance.id, randomUUID(), 'Salah metode')).toEqual({ status: 'not_paid' });
			const detail = await getPayment(authPool, requestId, 'finance');
			expect(detail).toMatchObject({ status: 'pending', items: [{ description: 'LM 1 gram', amount_rupiah: '2813000' }] });
			expect(detail!.events.map((event: { action: string; method: string | null; reason: string | null }) => [event.action, event.method, event.reason])).toEqual([['cancelled', null, 'Salah metode'], ['confirmed', 'cash', null]]);

			// A changed session makes the request outdated; the CS submits the new version and the old request is replaced.
			await addServiceItem(authPool, buys, owner.id, items[1], 'LM 2 gram');
			expect((await getPayment(authPool, requestId, 'finance'))!.status).toBe('outdated');
			expect(await confirmPayment(authPool, requestId, finance.id, randomUUID(), { method: 'cash' })).toEqual({ status: 'outdated' });
			expect(await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 1, [{ itemId: items[0], amount: '2813000' }, { itemId: items[1], amount: '5600000' }])).toEqual({ status: 'saved', version: 2 });
			const second = await submitPayment(authPool, buys, owner.id, randomUUID(), (await version(buys)).id);
			expect(second.invoice_number).not.toBe(submitted.invoice_number);
			expect((await getPayment(authPool, requestId, 'finance'))!.status).toBe('replaced');
			expect(await confirmPayment(authPool, second.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-001' })).toEqual({ status: 'confirmed' });

			// Customer selling: a transfer to the customer needs the bank account Finance saw.
			await saveTransactionIntent(authPool, sells, owner.id, 'customer_sells', 0);
			await openDraftOrder(authPool, sells, owner.id);
			await addServiceItem(authPool, sells, owner.id, items[2], 'Cincin uji');
			await addInspectionNote(authPool, sells, owner.id, { id: randomUUID(), itemId: items[2], phase: 'validation', kind: 'magnet', status: 'recorded', note: 'Dicatat' });
			expect(await saveTransactionVersion(authPool, sells, owner.id, randomUUID(), 0, [{ itemId: items[2], amount: '1500000' }])).toEqual({ status: 'saved', version: 1 });
			const payout = await submitPayment(authPool, sells, owner.id, randomUUID(), (await version(sells)).id);
			expect(payout.invoice_number).toMatch(/^BB-\d{8}-\d{3,}$/);
			expect(await completeServiceSession(authPool, sells, owner.id)).toEqual({ status: 'not_paid', completed_at: null });
			expect(await confirmPayment(authPool, payout.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-002' })).toEqual({ status: 'account_missing' });
			await authPool.query("UPDATE service_sessions SET customer_name = 'Pelanggan Uji', payout_bank = 'Bank Uji', payout_account_number = '1234567890', payout_account_name = 'Pelanggan Uji', payout_version = payout_version + 1 WHERE ticket_id = $1", [sells]);
			const seen = (await getPayment(authPool, payout.request_id!, 'finance'))!;
			expect(seen).toMatchObject({ direction: 'pay', customer_name: 'Pelanggan Uji', payout_bank: 'Bank Uji', payout_account_number: '1234567890' });
			expect(await getPayment(authPool, payout.request_id!, 'admin')).toMatchObject({ customer_name: null, payout_bank: null, payout_account_number: null });
			expect(await confirmPayment(authPool, payout.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-002', expectedPayoutVersion: (seen.payout_version as number) - 1 })).toEqual({ status: 'account_changed' });
			expect(await confirmPayment(authPool, payout.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-002', expectedPayoutVersion: seen.payout_version as number })).toEqual({ status: 'confirmed' });

			// Lists and today's totals by confirmation date.
			const paid = await listPayments(authPool, { status: 'paid' }, 'finance');
			expect(paid.requests.map((request) => request.id)).toEqual(expect.arrayContaining([second.request_id, payout.request_id]));
			expect((await listPayments(authPool, { status: 'pending' }, 'finance')).requests.some((request) => request.ticket_id === buys || request.ticket_id === sells)).toBe(false);
			expect((await listPayments(authPool, { status: 'all' }, 'finance')).requests.find((request) => request.id === requestId)).toMatchObject({ status: 'replaced' });
			await expect(listPayments(authPool, { status: 'unknown' }, 'finance')).rejects.toThrow('Invalid filter');
			const summary = await paymentSummary(authPool);
			expect(BigInt(summary.receive_transfer)).toBeGreaterThanOrEqual(8413000n);
			expect(BigInt(summary.pay_transfer)).toBeGreaterThanOrEqual(1500000n);

			// Search by invoice number or queue number, across dates.
			expect((await listPayments(authPool, { status: 'all', q: submitted.invoice_number.toLowerCase() }, 'finance')).requests.map((request) => request.id)).toEqual([requestId]);
			expect((await listPayments(authPool, { status: 'all', q: `LM-${number}` }, 'finance')).requests.map((request) => request.id).sort()).toEqual([requestId, second.request_id].sort());

			// The CS completes the paid service: read-only, desk released, and the confirmation can no longer be cancelled.
			await expect(completeServiceSession(authPool, buys, other.id)).rejects.toThrow('Session unavailable');
			const completed = await completeServiceSession(authPool, buys, owner.id);
			expect(completed).toMatchObject({ status: 'completed' });
			expect(await completeServiceSession(authPool, buys, owner.id)).toEqual(completed);
			await expect(saveServiceIntake(authPool, buys, owner.id, { discovery_source: null, gold_ownership: null, item_count: 3, intake_version: 1 })).rejects.toThrow('Session unavailable or changed');
			expect(await cancelPaymentConfirmation(authPool, second.request_id!, finance.id, randomUUID(), 'Salah metode')).toEqual({ status: 'service_completed' });
			expect((await getPayment(authPool, second.request_id!, 'finance'))!.completed_at).toBe(completed.completed_at);

			// Cash closing of a past day: the payout confirmed that day, recorded once; afterwards it cannot be cancelled.
			await authPool.query(`UPDATE payment_events SET created_at = ($2::date + time '10:00') AT TIME ZONE 'Asia/Jakarta' WHERE request_id = $1`, [payout.request_id, pastDay]);
			const before = await cashDay(authPool, pastDay);
			expect(before).toMatchObject({ date: pastDay, closed: false, closable: true, pay_count: 1, pay_transfer: '1500000', receive_cash: '0' });
			expect(before.lines.map((line: { invoice_number: string }) => line.invoice_number)).toEqual([payout.invoice_number]);
			expect(JSON.stringify(before.lines)).not.toContain('Pelanggan Uji');
			const closingId = randomUUID();
			expect(await closeCashDay(authPool, finance.id, closingId, pastDay, 'Kas cocok')).toEqual({ status: 'closed', date: pastDay });
			expect(await closeCashDay(authPool, finance.id, closingId, pastDay, 'Kas cocok')).toEqual({ status: 'closed', date: pastDay });
			await expect(closeCashDay(authPool, finance.id, closingId, pastDay, 'Lain')).rejects.toThrow('Request identifier already used');
			expect(await closeCashDay(authPool, finance.id, randomUUID(), pastDay)).toEqual({ status: 'already_closed', date: pastDay });
			expect(await closeCashDay(authPool, finance.id, randomUUID(), '2999-01-01')).toEqual({ status: 'future_date', date: '2999-01-01' });
			expect(await cashDay(authPool, pastDay)).toMatchObject({ id: closingId, closed: true, pay_transfer: '1500000', note: 'Kas cocok', closed_by_name: 'Pembayaran finance' });
			expect((await listCashClosings(authPool)).some((closing: { id: string }) => closing.id === closingId)).toBe(true);
			expect(await cancelPaymentConfirmation(authPool, payout.request_id!, finance.id, randomUUID(), 'Salah rekening')).toEqual({ status: 'day_closed' });

			// Once today is closed, no confirmation is recorded today.
			await saveTransactionIntent(authPool, late, owner.id, 'customer_buys', 0);
			await openDraftOrder(authPool, late, owner.id);
			await addServiceItem(authPool, late, owner.id, items[3], 'LM 3 gram');
			await saveTransactionVersion(authPool, late, owner.id, randomUUID(), 0, [{ itemId: items[3], amount: '8000000' }]);
			const lateRequest = await submitPayment(authPool, late, owner.id, randomUUID(), (await version(late)).id);
			const today = (await cashDay(authPool)).date;
			expect((await closeCashDay(authPool, finance.id, randomUUID(), today)).status).toMatch(/^(closed|already_closed)$/);
			expect(await confirmPayment(authPool, lateRequest.request_id!, finance.id, randomUUID(), { method: 'cash' })).toEqual({ status: 'day_closed' });
			expect((await graphql('mutation($id: ID!, $d: String!) { closeCashDay(id: $id, date: $d) { status } }', { id: randomUUID(), d: '1901-01-01' }, admin.cookie)).errors).toBeDefined();
			expect((await graphql('query($d: String) { financeCashDay(date: $d) { closed pay_transfer } }', { d: pastDay }, admin.cookie)).data.financeCashDay).toEqual({ closed: true, pay_transfer: '1500000' });
			const closings = await graphql('{ financeCashClosings { id date closed closable lines { invoice_number } } }', {}, finance.cookie);
			expect(closings.errors).toBeUndefined();
			expect(closings.data.financeCashClosings.find((closing: { id: string }) => closing.id === closingId)).toMatchObject({ date: pastDay, closed: true, closable: false });

			// Finance dashboard: oldest waiting first with its age, today's cash, earlier unclosed days, today's activity.
			let board = await financeDashboard(authPool, 'finance');
			expect(board.waiting.find((request) => request.id === lateRequest.request_id)).toMatchObject({ status: 'pending', earlier: false });
			expect(board.waiting.every((request) => request.waiting_minutes >= 0)).toBe(true);
			expect(board.waiting.map((request) => request.submitted_at)).toEqual([...board.waiting.map((request) => request.submitted_at)].sort());
			expect(board.today).toMatchObject({ date: today, closed: true, lines: null });
			expect(board.activity.some((event: { invoice_number: string; action: string }) => event.invoice_number === second.invoice_number && event.action === 'confirmed')).toBe(true);
			expect(JSON.stringify(board.activity)).not.toContain('Pelanggan Uji');
			await authPool.query(`UPDATE payment_events SET created_at = created_at - interval '1 day' WHERE request_id = $1`, [second.request_id]);
			const yesterday = (await authPool.query(`SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date - 1)::text AS day`)).rows[0].day;
			board = await financeDashboard(authPool, 'finance');
			expect(board.unclosed_days).toContain(yesterday);
			const adminBoard = await graphql('{ financeDashboard { waiting { id customer_name } unclosed_days today { closed } activity { invoice_number } } }', {}, admin.cookie);
			expect(adminBoard.data.financeDashboard.waiting.every((request: { customer_name: string | null }) => request.customer_name === null)).toBe(true);
			expect((await graphql('{ financeDashboard { unclosed_days } }', {}, owner.cookie)).errors).toBeDefined();

			// GraphQL access: Finance reads and confirms; admins only read; CS and anonymous users are refused.
			const list = '{ financePayments(status: "all") { requests { id customer_name } } }';
			expect((await graphql(list, {}, finance.cookie)).data.financePayments.requests.length).toBeGreaterThan(0);
			const adminList = await graphql(list, {}, admin.cookie);
			expect(adminList.data.financePayments.requests.every((request: { customer_name: string | null }) => request.customer_name === null)).toBe(true);
			// Vitest loads a second copy of graphql, so denials surface as masked errors here; the codes are checked in the browser.
			for (const cookie of [owner.cookie, '']) expect((await graphql(list, {}, cookie)).errors).toBeDefined();
			const confirm = 'mutation($r: ID!, $id: ID!) { confirmPayment(requestId: $r, id: $id, method: "cash") { status } }';
			for (const cookie of [admin.cookie, owner.cookie]) expect((await graphql(confirm, { r: requestId, id: randomUUID() }, cookie)).errors).toBeDefined();
			expect((await graphql('mutation($t: ID!, $r: String!) { cancelServiceSession(ticketId: $t, reason: $r) { cancelled_at } }', { t: buys, r: 'Uji batal' }, owner.cookie)).errors).toBeDefined();
			expect((await graphql('query($t: ID!) { transactionDetail(ticketId: $t) { payment { invoice_number status last_event { action method reference } } } }', { t: buys }, owner.cookie)).data.transactionDetail.payment)
				.toEqual({ invoice_number: second.invoice_number, status: 'paid', last_event: { action: 'confirmed', method: 'transfer', reference: 'TRF-001' } });
		} finally {
			// These closings exist only in the disposable test database.
			await authPool.query("DELETE FROM cash_closings WHERE closing_date = $1::date OR closing_date = (now() AT TIME ZONE 'Asia/Jakarta')::date", [pastDay]);
			await authPool.query('DELETE FROM payment_events WHERE request_id IN (SELECT id FROM payment_requests WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM payment_requests WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM order_drafts WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const id of accounts) { await authPool.query('DELETE FROM session WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM account WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	}, 90000);
});
