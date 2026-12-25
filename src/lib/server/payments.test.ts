import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { addServiceItem } from './service-items';
import { adjustStock, createStockItem } from './manual-stock';
import { addInspectionNote } from './inspection';
import { validateItem } from './validated-item.fixture';
import { openDraftOrder } from './order-drafts';
import { cancelServiceSession, completeServiceSession, saveServiceIntake, saveTransactionIntent } from './service-session';
import { listTransactionVersions, saveTransactionVersion } from './transaction-versions';
import { connectTablet, customerView, tabletToken } from './customer-pairing';
import { currentInspectionConsentPublication, listInspectionConsentDrafts, publishInspectionConsentDraft, saveInspectionConsentDraft } from './inspection-consent-drafts';
import { createSaleAgreementRequest, decideSaleAgreement, saleAgreementState } from './sale-agreements';
import { answerCustomerConfirmation, requestCustomerConfirmation } from './customer-confirmations';
import { getServiceStage } from './service-stage';
import { actions } from '../../routes/pelanggan/+page.server';
import { inflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { agreementPdf, financeReportPdf, handoverPdf, invoicePdf, needsStamp, reportPdf } from './documents';
import { createDocumentLink, documentSharing, openSharedDocument } from './document-links';
import { GET as openLink } from '../../routes/dokumen/[token]/+server';
import { discountReport } from './discount-report';
import { load as discountLoad } from '../../routes/admin/diskon/+page.server';

// The text drawn in a PDF: its content streams inflated, with text shown as hex; hex(text) finds a phrase in it.
function pdfContent(bytes: Uint8Array) {
	const raw = Buffer.from(bytes), parts: string[] = [];
	for (let at = raw.indexOf('stream'); at !== -1; at = raw.indexOf('stream', at + 6)) {
		if (raw.subarray(at - 3, at).toString() === 'end') continue;
		const begin = at + (raw[at + 6] === 13 ? 8 : 7), end = raw.indexOf('endstream', begin);
		try { parts.push(inflateSync(raw.subarray(begin, end)).toString('latin1')); } catch { parts.push(raw.subarray(begin, end).toString('latin1')); }
	}
	return parts.join(' ');
}
const hex = (text: string) => Buffer.from(text, 'latin1').toString('hex').toUpperCase();
import { cancelPaymentConfirmation, cashDay, closeCashDay, confirmPayment, financeDashboard, getPayment, listCashClosings, listPayments, paidUnfinished, paymentSummary, sessionPayment, submitPayment } from './payments';

// A customer buys from stock: each product is a stock item with a balance, sold one at a time.
const stocks: string[] = [];
async function fromStock(actor: string, ticket: string, itemId: string, name: string) {
	const stock = randomUUID(); stocks.push(stock);
	await createStockItem(authPool, actor, stock, name, 'keping');
	await adjustStock(authPool, actor, randomUUID(), stock, 'in', '5', 'Stok uji');
	return addServiceItem(authPool, ticket, actor, itemId, '', { itemId: stock, quantity: '1' });
}

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

async function account(role: 'admin' | 'cs' | 'finance' | 'customer_tablet', accounts: string[]) {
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
		const akadDraft = randomUUID(), akadPublication = randomUUID();
		const pastDay = `19${String(10 + Math.floor(Math.random() * 80))}-0${1 + Math.floor(Math.random() * 9)}-1${Math.floor(Math.random() * 9)}`;
		try {
			const owner = await account('cs', accounts), other = await account('cs', accounts), finance = await account('finance', accounts), admin = await account('admin', accounts);
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 3; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01',$3,$2)", [tickets[i], number + i, i === 1 ? 'perhiasan' : 'lm']);
			for (const ticket of tickets) await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [ticket, owner.id]);
			const [buys, sells, late] = tickets;
			const version = async (ticket: string) => (await listTransactionVersions(authPool, ticket, owner.id))!.versions[0];
			// Finance receives only a version the customer signed; the tablet flow itself is tested below.
			await authPool.query("INSERT INTO inspection_consent_drafts (id,body,created_by,kind) VALUES ($1,'Akad uji',$2,'akad')", [akadDraft, owner.id]);
			await authPool.query("INSERT INTO inspection_consent_publications (id,draft_id,body,published_by,kind) VALUES ($1,$2,'Akad uji',$3,'akad')", [akadPublication, akadDraft, owner.id]);
			const agree = async (ticket: string, versionId: string) => {
				const assignment = randomUUID(), request = randomUUID();
				await authPool.query("INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by,released_at) VALUES ($1,$2,'Uji bayar',$3,now())", [assignment, ticket, owner.id]);
				await authPool.query("INSERT INTO sale_agreement_requests (id,ticket_id,version_id,akad_publication_id,assignment_id,device_hash,created_by) VALUES ($1,$2,$3,$4,$5,'uji',$6)", [request, ticket, versionId, akadPublication, assignment, owner.id]);
				await authPool.query(`INSERT INTO sale_agreement_decisions (request_id,decision,signature) VALUES ($1,'agree','[[[0,0],[500,0]]]')`, [request]);
			};

			// Customer buying: one LM product at a manual amount, saved as version 1.
			await saveTransactionIntent(authPool, buys, owner.id, 'customer_buys', 0);
			await openDraftOrder(authPool, buys, owner.id);
			await fromStock(owner.id, buys, items[0], 'LM 1 gram');
			expect(await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 0, [{ itemId: items[0], amount: '2813000' }])).toEqual({ status: 'saved', version: 1 });
			const v1 = await version(buys);
			expect(await submitPayment(authPool, buys, owner.id, randomUUID(), v1.id)).toEqual({ status: 'agreement_required', request_id: null, invoice_number: null });
			await agree(buys, v1.id);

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
			// The invoice of a purchase lists the stock item with its quantity and price per unit, not weight and price per gram.
			const buyInvoice = pdfContent((await invoicePdf(authPool, requestId, owner.id))!.bytes);
			for (const text of ['Jumlah', 'Harga satuan', 'LM 1 gram', '1 keping', 'Rp 2.813.000']) expect(buyInvoice, text).toContain(hex(text));
			for (const text of ['Harga per gram', 'Berat bersih', 'LM 1 gram, 1 keping']) expect(buyInvoice, text).not.toContain(hex(text));
			// A purchase from stock has no checks: Finance gets no check report for it.
			expect(await financeReportPdf(authPool, buys)).toBeNull();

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
			expect(detail).toMatchObject({ status: 'pending', items: [{ description: 'LM 1 gram, 1 keping', amount_rupiah: '2813000' }] });
			expect(detail!.events.map((event: { action: string; method: string | null; reason: string | null }) => [event.action, event.method, event.reason])).toEqual([['cancelled', null, 'Salah metode'], ['confirmed', 'cash', null]]);

			// A changed session makes the request outdated; the CS submits the new version and the old request is replaced.
			await fromStock(owner.id, buys, items[1], 'LM 2 gram');
			expect((await getPayment(authPool, requestId, 'finance'))!.status).toBe('outdated');
			expect(await confirmPayment(authPool, requestId, finance.id, randomUUID(), { method: 'cash' })).toEqual({ status: 'outdated' });
			// A cancelled service shows as such to Finance, with the CS's reason, and cannot be confirmed.
			await authPool.query("UPDATE service_sessions SET cancelled_at = now(), cancelled_by = $2, cancel_reason = 'Harga kurang sesuai' WHERE ticket_id = $1", [buys, owner.id]);
			expect(await getPayment(authPool, requestId, 'finance')).toMatchObject({ status: 'service_cancelled', cancel_reason: 'Harga kurang sesuai' });
			expect(await confirmPayment(authPool, requestId, finance.id, randomUUID(), { method: 'cash' })).toEqual({ status: 'service_cancelled' });
			await authPool.query('UPDATE service_sessions SET cancelled_at = NULL, cancelled_by = NULL, cancel_reason = NULL WHERE ticket_id = $1', [buys]);
			// Version 2 carries a discount from the CS: the request and its documents use the amount after it.
			expect(await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 1, [{ itemId: items[0], amount: '2813000' }, { itemId: items[1], amount: '5600000' }], { amount: '13000', reason: 'Pembelian dua barang' })).toEqual({ status: 'saved', version: 2 });
			const v2 = await version(buys);
			// The customer's agreement to version 1 does not carry over to version 2.
			expect(await submitPayment(authPool, buys, owner.id, randomUUID(), v2.id)).toMatchObject({ status: 'agreement_required' });
			await agree(buys, v2.id);
			const second = await submitPayment(authPool, buys, owner.id, randomUUID(), v2.id);
			expect(second.invoice_number).not.toBe(submitted.invoice_number);
			expect((await getPayment(authPool, requestId, 'finance'))!.status).toBe('replaced');
			expect(await getPayment(authPool, second.request_id!, 'finance')).toMatchObject({ total_rupiah: '8400000', discount_rupiah: '13000', discount_reason: 'Pembelian dua barang' });
			expect(await confirmPayment(authPool, second.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-001' })).toEqual({ status: 'confirmed' });
			const discountedInvoice = pdfContent((await invoicePdf(authPool, second.request_id!, owner.id))!.bytes);
			for (const phrase of ['Subtotal', 'Rp 8.413.000', 'Diskon', '- Rp 13.000', 'Total dibayar pelanggan', 'Rp 8.400.000']) expect(discountedInvoice, phrase).toContain(hex(phrase));
			// The admin Diskon page: the confirmed purchase counts today under the CS who saved the version; the replaced request does not.
			const jakartaDay = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
			const discounts = await discountReport(authPool, { from: jakartaDay, to: jakartaDay, cs: owner.id });
			expect(discounts.entries).toEqual([expect.objectContaining({ id: second.request_id, status: 'paid', cs_id: owner.id, subtotal: '8413000', discount: '13000', reason: 'Pembelian dua barang' })]);
			expect(discounts.people.find((person) => person.id === owner.id)).toMatchObject({ sales: 1, gross: '8413000', discounted: 1, discount: '13000', discounted_gross: '8413000', pending: 0 });
			expect((await discountReport(authPool, { from: jakartaDay, to: jakartaDay, cs: other.id })).entries).toEqual([]);
			await expect(discountReport(authPool, { from: jakartaDay, to: '2000-01-01' })).rejects.toThrow('Invalid range');
			await expect(discountReport(authPool, { from: jakartaDay, to: jakartaDay, cs: "x' OR 1=1" })).rejects.toThrow('Invalid CS');
			const discountPage = (cookie: string) => discountLoad({ request: new Request('http://localhost/admin/diskon', { headers: { cookie } }), url: new URL(`http://localhost/admin/diskon?dari=${jakartaDay}&sampai=${jakartaDay}`), setHeaders: () => {} } as any);
			await expect(discountPage(owner.cookie)).rejects.toMatchObject({ status: 403 });
			await expect(discountPage(finance.cookie)).rejects.toMatchObject({ status: 403 });
			expect(((await discountPage(admin.cookie)) as { report: Awaited<ReturnType<typeof discountReport>> }).report.entries.some((entry) => entry.id === second.request_id)).toBe(true);

			// Customer selling: a transfer to the customer needs the bank account Finance saw.
			await saveTransactionIntent(authPool, sells, owner.id, 'customer_sells', 0);
			await openDraftOrder(authPool, sells, owner.id);
			await addServiceItem(authPool, sells, owner.id, items[2], 'Cincin uji');
			await validateItem(sells, owner.id, items[2]);
			// Only a purchase can carry a discount.
			await expect(saveTransactionVersion(authPool, sells, owner.id, randomUUID(), 0, [{ itemId: items[2], amount: '1500000', note: 'Disepakati dengan pelanggan' }], { amount: '10000', reason: 'Diskon' })).rejects.toThrow('Invalid transaction detail');
			expect(await saveTransactionVersion(authPool, sells, owner.id, randomUUID(), 0, [{ itemId: items[2], amount: '1500000', note: 'Disepakati dengan pelanggan' }])).toEqual({ status: 'saved', version: 1 });
			await agree(sells, (await version(sells)).id);
			const payout = await submitPayment(authPool, sells, owner.id, randomUUID(), (await version(sells)).id);
			expect(payout.invoice_number).toMatch(/^BB-\d{8}-\d{3,}$/);
			expect(await completeServiceSession(authPool, sells, owner.id)).toEqual({ status: 'not_paid', completed_at: null });
			expect(await confirmPayment(authPool, payout.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-002' })).toEqual({ status: 'account_missing' });
			await authPool.query("UPDATE service_sessions SET customer_name = 'Pelanggan Uji', payout_bank = 'Bank Uji', payout_account_number = '1234567890', payout_account_name = 'Pelanggan Uji', payout_version = payout_version + 1 WHERE ticket_id = $1", [sells]);
			const seen = (await getPayment(authPool, payout.request_id!, 'finance'))!;
			expect(seen).toMatchObject({ direction: 'pay', customer_name: 'Pelanggan Uji', payout_bank: 'Bank Uji', payout_account_number: '1234567890' });
			// Finance sees the CS's reason for an amount other than the Harga acuan price.
			expect(seen.items[0]).toMatchObject({ amount_rupiah: '1500000', price_note: 'Disepakati dengan pelanggan' });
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
			expect(BigInt(summary.receive_transfer)).toBeGreaterThanOrEqual(8400000n);
			expect(BigInt(summary.pay_transfer)).toBeGreaterThanOrEqual(1500000n);

			// Search by invoice number or queue number, across dates.
			expect((await listPayments(authPool, { status: 'all', q: submitted.invoice_number.toLowerCase() }, 'finance')).requests.map((request) => request.id)).toEqual([requestId]);
			expect((await listPayments(authPool, { status: 'all', q: `LM-${number}` }, 'finance')).requests.map((request) => request.id).sort()).toEqual([requestId, second.request_id].sort());

			// The CS completes the paid service: read-only, desk released, and the confirmation can no longer be cancelled.
			await expect(completeServiceSession(authPool, buys, other.id)).rejects.toThrow('Session unavailable');
			const completed = await completeServiceSession(authPool, buys, owner.id);
			expect(completed).toMatchObject({ status: 'completed' });
			expect(await completeServiceSession(authPool, buys, owner.id)).toEqual(completed);
			// The stepper's last step: Selesai once the service is completed.
			expect(await getServiceStage(authPool, buys, owner.id)).toMatchObject({ completed: true });
			await expect(saveServiceIntake(authPool, buys, owner.id, { discovery_source: null, gold_ownership: null, item_count: 3, intake_version: 1 })).rejects.toThrow('Session unavailable or changed');
			expect(await cancelPaymentConfirmation(authPool, second.request_id!, finance.id, randomUUID(), 'Salah metode')).toEqual({ status: 'service_completed' });
			expect((await getPayment(authPool, second.request_id!, 'finance'))!.completed_at).toBe(completed.completed_at);

			// Cash closing of a past day: the payout confirmed that day, recorded once; afterwards it cannot be cancelled.
			await authPool.query(`UPDATE payment_events SET created_at = ($2::date + time '10:00') AT TIME ZONE 'Asia/Jakarta' WHERE request_id = $1`, [payout.request_id, pastDay]);
			// The Dibayar list goes by confirmation date, like the summary and the cash closing.
			expect((await listPayments(authPool, { status: 'paid', date: pastDay }, 'finance')).requests.map((request) => request.id)).toContain(payout.request_id);
			expect((await listPayments(authPool, { status: 'paid' }, 'finance')).requests.map((request) => request.id)).not.toContain(payout.request_id);
			const before = await cashDay(authPool, pastDay);
			expect(before).toMatchObject({ date: pastDay, closed: false, closable: true, pay_count: 1, pay_transfer: '1500000', receive_cash: '0' });
			expect(before.lines.map((line: { invoice_number: string }) => line.invoice_number)).toEqual([payout.invoice_number]);
			expect(before.lines[0]).toMatchObject({ reference: 'TRF-002', note: null });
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

			// A paid service the CS has not completed is listed for admin and Finance, without customer data for the admin.
			const unfinished = await paidUnfinished(authPool, 'admin');
			expect(unfinished.map((request) => request.id)).toContain(payout.request_id);
			expect(unfinished.map((request) => request.id)).not.toContain(second.request_id);
			expect(unfinished.every((request) => request.customer_name === null)).toBe(true);
			expect((await graphql('{ paidUnfinishedServices { id } }', {}, owner.cookie)).errors).toBeDefined();

			// Once today is closed, no confirmation is recorded today.
			await saveTransactionIntent(authPool, late, owner.id, 'customer_buys', 0);
			await openDraftOrder(authPool, late, owner.id);
			await fromStock(owner.id, late, items[3], 'LM 3 gram');
			await saveTransactionVersion(authPool, late, owner.id, randomUUID(), 0, [{ itemId: items[3], amount: '8000000' }]);
			await agree(late, (await version(late)).id);
			const lateRequest = await submitPayment(authPool, late, owner.id, randomUUID(), (await version(late)).id);
			const today = (await cashDay(authPool)).date;
			// An earlier day counts only requests submitted by then; without confirmations it has nothing to close.
			const emptyDay = `18${String(10 + Math.floor(Math.random() * 80))}-0${1 + Math.floor(Math.random() * 9)}-1${Math.floor(Math.random() * 9)}`;
			expect(await cashDay(authPool, emptyDay)).toMatchObject({ closed: false, closable: false, pending_count: 0 });
			expect(await closeCashDay(authPool, finance.id, randomUUID(), emptyDay)).toEqual({ status: 'nothing_to_close', date: emptyDay });
			expect((await cashDay(authPool)).pending_count).toBeGreaterThanOrEqual(1);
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
			// Every earlier unclosed day is listed, not only the last two weeks.
			await authPool.query(`UPDATE payment_events SET created_at = created_at - interval '29 days' WHERE request_id = $1`, [second.request_id]);
			const monthAgo = (await authPool.query(`SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date - 30)::text AS day`)).rows[0].day;
			expect((await financeDashboard(authPool, 'finance')).unclosed_days).toContain(monthAgo);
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
			await authPool.query('DELETE FROM sale_agreement_decisions WHERE request_id IN (SELECT id FROM sale_agreement_requests WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM sale_agreement_requests WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_desk_assignments WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM inspection_consent_publications WHERE id = $1', [akadPublication]);
			await authPool.query('DELETE FROM inspection_consent_drafts WHERE id = $1', [akadDraft]);
			await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM order_drafts WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM item_purity_assessments WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM stock_movements WHERE item_id = ANY($1::uuid[])', [stocks]);
			await authPool.query('DELETE FROM stock_items WHERE id = ANY($1::uuid[])', [stocks]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const id of accounts) { await authPool.query('DELETE FROM session WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM account WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	}, 90000);

	it('lets the customer agree to and sign the current version on the desk tablet before it goes to Finance', async () => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID()], items = [randomUUID(), randomUUID(), randomUUID()], desks = [randomUUID(), randomUUID()];
		const drafts: string[] = [], publications: string[] = [], requests: string[] = [];
		const safarAccounts: string[] = [];
		const signature = JSON.stringify([[[100, 200], [300, 220], [500, 180]]]);
		try {
			const owner = await account('cs', accounts), other = await account('cs', accounts), admin = await account('admin', accounts), finance = await account('finance', accounts);
			const tablet = await account('customer_tablet', accounts), otherTablet = await account('customer_tablet', accounts);
			// Each kind of text has its own drafts and its own publication chain.
			const publish = async (kind: 'akad' | 'akad_buy' | 'declaration', body: string) => {
				const draft = randomUUID(), id = randomUUID(); drafts.push(draft);
				await saveInspectionConsentDraft(authPool, admin.id, draft, body, kind);
				const current = await currentInspectionConsentPublication(authPool, kind);
				expect(await publishInspectionConsentDraft(authPool, admin.id, randomUUID(), draft, randomUUID(), kind)).toBe('conflict');
				expect(await publishInspectionConsentDraft(authPool, admin.id, id, draft, current?.id ?? null, kind)).toBe('published');
				publications.unshift(id);
				return id;
			};
			const inspection = await currentInspectionConsentPublication(authPool);
			const akad = await publish('akad', 'Akad uji: bukan redaksi resmi.');
			const declaration = await publish('declaration', 'Pernyataan uji: bukan redaksi resmi.');
			// Buying from Safar has its own akad.
			const purchase = await publish('akad_buy', 'Akad pembelian uji: {sapaan} membeli {barang} seharga {harga}, dibayar lunas {pembayaran}.');
			expect((await currentInspectionConsentPublication(authPool, 'akad_buy')).id).toBe(purchase);
			expect((await currentInspectionConsentPublication(authPool, 'akad')).id).toBe(akad);
			expect((await currentInspectionConsentPublication(authPool))?.id ?? null).toBe(inspection?.id ?? null);
			expect((await currentInspectionConsentPublication(authPool, 'akad')).id).toBe(akad);
			expect((await listInspectionConsentDrafts(authPool, 'declaration')).map((d: { id: string }) => d.id)).toContain(drafts[1]);
			expect((await listInspectionConsentDrafts(authPool)).map((d: { id: string }) => d.id)).not.toContain(drafts[1]);
			await expect(listInspectionConsentDrafts(authPool, 'other')).rejects.toThrow('Invalid kind');
			await expect(publishInspectionConsentDraft(authPool, admin.id, randomUUID(), drafts[0], declaration, 'declaration')).rejects.toThrow('Draft unavailable');

			// The customer sells a ring (declaration needed); another customer buys LM (no declaration).
			const number = Math.floor(Math.random() * 1000000000) + 1;
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2), ($3,'1900-01-01','lm',$4)", [tickets[0], number, tickets[1], number]);
			for (const ticket of tickets) await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [ticket, owner.id]);
			const [sells, buys] = tickets;
			const version = async (ticket: string) => (await listTransactionVersions(authPool, ticket, owner.id))!.versions[0];
			await saveTransactionIntent(authPool, sells, owner.id, 'customer_sells', 0);
			await openDraftOrder(authPool, sells, owner.id);
			await addServiceItem(authPool, sells, owner.id, items[0], 'Cincin uji');
			await validateItem(sells, owner.id, items[0]);
			await addInspectionNote(authPool, sells, owner.id, { id: randomUUID(), itemId: items[0], phase: 'validation', kind: 'magnet', status: 'recorded', note: 'Catatan internal uji', customer_result: 'Tidak menempel' });

			await saveTransactionVersion(authPool, sells, owner.id, randomUUID(), 0, [{ itemId: items[0], amount: '1500000' }]);
			const v = await version(sells);
			await saveTransactionIntent(authPool, buys, owner.id, 'customer_buys', 0);
			await openDraftOrder(authPool, buys, owner.id);
			await fromStock(owner.id, buys, items[1], 'LM 1 gram');
			await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 0, [{ itemId: items[1], amount: '2813000' }]);
			const b1 = await version(buys);

			// The customer confirms the identity saved now on the tablet at the session's desk (answering No to WhatsApp).
			const confirmIdentity = async (ticket: string, deviceToken: string, deviceId: string) => {
				await authPool.query("UPDATE service_sessions SET customer_name = COALESCE(customer_name, 'Pelanggan Uji'), customer_phone = COALESCE(customer_phone, '081200000099'), customer_address = COALESCE(customer_address, 'Jl. Uji Nomor 2, Bantul') WHERE ticket_id = $1", [ticket]);
				const id = randomUUID(), { identity_version } = (await authPool.query('SELECT identity_version FROM service_sessions WHERE ticket_id = $1', [ticket])).rows[0];
				await requestCustomerConfirmation(authPool, owner.id, { id, ticketId: ticket, version: identity_version });
				await answerCustomerConfirmation(authPool, deviceToken, deviceId, id, 'correct', 'no');
			};
			const input = { id: randomUUID(), ticketId: sells, versionId: v.id, akadPublicationId: akad, declarationPublicationId: declaration, paymentMethod: 'transfer' };
			requests.push(input.id);
			// Without a tablet at the desk nothing is sent; only the session's CS sends, the texts read aloud must be in force.
			expect(await createSaleAgreementRequest(authPool, owner.id, input)).toEqual({ status: 'no_device' });
			await authPool.query("INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by) VALUES ($1,$2,$3,$4), ($5,$6,$7,$4)", [desks[0], sells, `Uji ${desks[0]}`, owner.id, desks[1], buys, `Uji ${desks[1]}`]);
			const token = tabletToken(tablet.id), otherToken = tabletToken(otherTablet.id);
			await connectTablet(authPool, desks[0], token, owner.id);
			await expect(createSaleAgreementRequest(authPool, other.id, input)).rejects.toThrow('Session unavailable');
			expect(await createSaleAgreementRequest(authPool, owner.id, { ...input, akadPublicationId: randomUUID() })).toEqual({ status: 'text_changed' });
			expect(await createSaleAgreementRequest(authPool, owner.id, { ...input, declarationPublicationId: null })).toEqual({ status: 'text_changed' });
			expect(await createSaleAgreementRequest(authPool, owner.id, { ...input, versionId: randomUUID() })).toEqual({ status: 'outdated' });
			expect(await submitPayment(authPool, sells, owner.id, randomUUID(), v.id)).toMatchObject({ status: 'agreement_required' });
			// The signed agreement carries the identity, so the customer confirms it on the tablet first; a payout by
			// transfer needs the account, and a method must be named.
			expect(await createSaleAgreementRequest(authPool, owner.id, input)).toEqual({ status: 'identity_unconfirmed' });
			expect((await saleAgreementState(authPool, sells, owner.id))!.identity_confirmed).toBe(false);
			await confirmIdentity(sells, token, tablet.id);
			expect(await createSaleAgreementRequest(authPool, owner.id, input)).toEqual({ status: 'account_missing' });
			await expect(createSaleAgreementRequest(authPool, owner.id, { ...input, id: randomUUID(), paymentMethod: 'qris' })).rejects.toThrow('Invalid request');
			// The payout account recorded now is the one the customer sees and signs.
			await authPool.query("UPDATE service_sessions SET payout_bank = 'BCA', payout_account_number = '1234567890', payout_account_name = 'Pelanggan Uji' WHERE ticket_id = $1", [sells]);
			expect(await createSaleAgreementRequest(authPool, owner.id, input)).toEqual({ status: 'sent' });
			expect(await createSaleAgreementRequest(authPool, owner.id, input)).toEqual({ status: 'sent' });
			// Persetujuan in the stepper waits for the signed answer.
			expect(await getServiceStage(authPool, sells, owner.id)).toMatchObject({ agreed: false, completed: false });
			expect((await customerView(authPool, token)).agreed).toBe(false);
			await expect(createSaleAgreementRequest(authPool, owner.id, { ...input, versionId: b1.id })).rejects.toThrow('Request unavailable');
			await expect(createSaleAgreementRequest(authPool, owner.id, { ...input, paymentMethod: 'cash' })).rejects.toThrow('Request unavailable');
			// The salutation is part of what was sent (default Bapak/Ibu); only the three choices are accepted.
			await expect(createSaleAgreementRequest(authPool, owner.id, { ...input, salutation: 'Ibu' })).rejects.toThrow('Request unavailable');
			await expect(createSaleAgreementRequest(authPool, owner.id, { ...input, id: randomUUID(), salutation: 'Tuan' })).rejects.toThrow('Invalid request');
			expect((await saleAgreementState(authPool, sells, owner.id))!.request).toMatchObject({ salutation: 'Bapak/Ibu' });

			// The tablet shows the version's lines, total, akad and declaration.
			expect((await customerView(authPool, token)).sale_agreement).toMatchObject({ id: input.id, intent: 'customer_sells', version: 1, total_rupiah: '1500000',
				items: [{ description: 'Cincin uji', amount_rupiah: '1500000', formula_rupiah: null }], akad: 'Akad uji: bukan redaksi resmi.', declaration: 'Pernyataan uji: bukan redaksi resmi.', decision: null,
				payout: { bank: 'BCA', account: '1234567890', name: 'Pelanggan Uji' }, payment_method: 'transfer', akad_parts: null });
			expect(await customerView(authPool, otherToken)).toBeNull();

			// Agreeing needs this tablet, a real signature and the declaration ticked.
			await expect(decideSaleAgreement(authPool, otherToken, input.id, 'agree', true, signature)).rejects.toThrow('Request unavailable');
			await expect(decideSaleAgreement(authPool, token, input.id, 'agree', true, '[[[0,0],[10,0]]]')).rejects.toThrow('Signature required');
			// Nothing signed yet in this session on this tablet: there is no signature to agree with.
			expect((await customerView(authPool, token)).session_signature).toBeNull();
			await expect(decideSaleAgreement(authPool, token, input.id, 'agree', true, 'session')).rejects.toThrow('Signature required');
			await expect(decideSaleAgreement(authPool, token, input.id, 'agree', false, signature)).rejects.toThrow('Declaration required');
			// An identity changed after sending can no longer be signed for.
			await authPool.query('UPDATE service_sessions SET identity_version = identity_version + 1 WHERE ticket_id = $1', [sells]);
			await expect(decideSaleAgreement(authPool, token, input.id, 'agree', true, signature)).rejects.toThrow('Identity changed');
			await authPool.query('UPDATE service_sessions SET identity_version = identity_version - 1 WHERE ticket_id = $1', [sells]);
			const agreeForm = (decision: string, extra: Record<string, string>, cookie: string) => actions.agree!({ request: new Request('http://localhost/pelanggan?/agree', { method: 'POST', body: new URLSearchParams({ requestId: input.id, decision, ...extra }), headers: { cookie } }) } as any);
			expect(await agreeForm('agree', { signature }, tablet.cookie)).toMatchObject({ status: 400, data: { agreementMessage: expect.stringContaining('Centang pernyataan') } });
			expect(await agreeForm('agree', { declared: 'yes' }, tablet.cookie)).toMatchObject({ status: 400, data: { agreementMessage: expect.stringContaining('tanda tangan') } });
			expect(await agreeForm('agree', { declared: 'yes', signature }, '')).toMatchObject({ status: 400 });
			await expect(agreeForm('agree', { declared: 'yes', signature }, tablet.cookie)).rejects.toMatchObject({ status: 303, location: '/pelanggan' });
			await decideSaleAgreement(authPool, token, input.id, 'agree', true, signature);
			await expect(decideSaleAgreement(authPool, token, input.id, 'decline', false, null)).rejects.toThrow('Already decided');
			expect((await customerView(authPool, token)).sale_agreement).toMatchObject({ id: input.id, decision: 'agree', payout: { bank: 'BCA', account: '•••• 7890' } });
			expect(await getServiceStage(authPool, sells, owner.id)).toMatchObject({ agreed: true, completed: false });
			expect((await customerView(authPool, token)).agreed).toBe(true);
			const state = await saleAgreementState(authPool, sells, owner.id);
			expect(state).toMatchObject({ akad: { id: akad }, declaration: { id: declaration }, identity_confirmed: true, has_payout_account: true, request: { id: input.id, version: 1, decision: 'agree', declared: true, with_declaration: true, connected: true, payment_method: 'transfer' } });
			expect(JSON.parse(state!.request.signature)).toEqual(JSON.parse(signature));
			expect(await saleAgreementState(authPool, sells, other.id)).toBeNull();
			expect(state!.request).toMatchObject({ payout_bank: 'BCA', payout_account_number: '1234567890', payout_account_name: 'Pelanggan Uji', payout_current: true });
			// A changed account voids the signed agreement until it is sent and signed again; the same account counts again.
			await authPool.query("UPDATE service_sessions SET payout_account_number = '9999999999' WHERE ticket_id = $1", [sells]);
			expect((await saleAgreementState(authPool, sells, owner.id))!.request).toMatchObject({ payout_current: false });
			expect(await getServiceStage(authPool, sells, owner.id)).toMatchObject({ agreed: false });
			expect(await submitPayment(authPool, sells, owner.id, randomUUID(), v.id)).toMatchObject({ status: 'agreement_required' });
			await authPool.query("UPDATE service_sessions SET payout_account_number = '1234567890' WHERE ticket_id = $1", [sells]);
			expect(await getServiceStage(authPool, sells, owner.id)).toMatchObject({ agreed: true });
			// Finance opens a buyback's check report only once it came to Finance as a payment request.
			expect(await financeReportPdf(authPool, sells)).toBeNull();
			const sale = await submitPayment(authPool, sells, owner.id, randomUUID(), v.id);
			expect(sale).toMatchObject({ status: 'submitted' });
			const financeReport = await financeReportPdf(authPool, sells);
			expect(financeReport!.filename).toBe(`laporan-hasil-uji-P-${String(number).padStart(3, '0')}.pdf`);
			for (const phrase of ['Laporan hasil uji', 'Cincin uji']) expect(pdfContent(financeReport!.bytes), phrase).toContain(hex(phrase));
			expect(await financeReportPdf(authPool, randomUUID())).toBeNull();
			expect(await financeReportPdf(authPool, 'bukan-id')).toBeNull();
			// An account changed after the request went to Finance holds it: Finance cannot pay an account the customer did not sign.
			await authPool.query("UPDATE service_sessions SET payout_account_number = '9999999999', payout_version = payout_version + 1 WHERE ticket_id = $1", [sells]);
			const held = (await getPayment(authPool, sale.request_id!, 'finance'))!;
			expect(held.status).toBe('payout_changed');
			expect(await confirmPayment(authPool, sale.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-UJI-0', expectedPayoutVersion: held.payout_version as number })).toEqual({ status: 'payout_changed' });
			await authPool.query("UPDATE service_sessions SET payout_account_number = '1234567890', payout_version = payout_version + 1 WHERE ticket_id = $1", [sells]);
			expect((await getPayment(authPool, sale.request_id!, 'finance'))!.status).toBe('pending');

			// PDFs: the signed agreement for the session's CS; the customer invoice only once Finance confirmed it.
			await authPool.query("UPDATE service_sessions SET customer_name = 'Pelanggan Uji 🙂' WHERE ticket_id = $1", [sells]);
			const agreementDoc = await agreementPdf(authPool, input.id, owner.id);
			expect(agreementDoc!.filename).toBe(`persetujuan-P-${String(number).padStart(3, '0')}-versi-1.pdf`);
			expect((await PDFDocument.load(agreementDoc!.bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
			const agreementText = pdfContent(agreementDoc!.bytes);
			for (const phrase of ['Persetujuan transaksi', 'Cincin uji', 'Rp 1.500.000', 'Cara pembayaran', 'Transfer ke rekening pelanggan', 'Rekening tujuan pembayaran', 'BCA 1234567890', 'Atas nama Pelanggan Uji', 'Akad uji: bukan redaksi resmi.', 'Pelanggan mencentang pernyataan ini.', 'Pelanggan Uji ?'])
				expect(agreementText, phrase).toContain(hex(phrase));
			expect(await agreementPdf(authPool, input.id, other.id)).toBeNull();
			expect(await agreementPdf(authPool, randomUUID(), owner.id)).toBeNull();
			expect(await agreementPdf(authPool, 'bukan-id', owner.id)).toBeNull();
			expect(await invoicePdf(authPool, sale.request_id!, owner.id)).toBeNull();
			expect(await handoverPdf(authPool, sale.request_id!, owner.id)).toBeNull();
			// Finance confirms with the method the customer signed for.
			expect((await getPayment(authPool, sale.request_id!, 'finance'))!.agreed_method).toBe('transfer');
			expect(await confirmPayment(authPool, sale.request_id!, finance.id, randomUUID(), { method: 'cash' })).toEqual({ status: 'method_mismatch' });
			expect((await customerView(authPool, token)).payment).toEqual({ direction: 'pay', total_rupiah: '1500000', paid: false });
			const payoutVersion = (await authPool.query('SELECT payout_version FROM service_sessions WHERE ticket_id = $1', [sells])).rows[0].payout_version;
			expect(await confirmPayment(authPool, sale.request_id!, finance.id, randomUUID(), { method: 'transfer', reference: 'TRF-UJI-1', expectedPayoutVersion: payoutVersion })).toEqual({ status: 'confirmed' });
			expect((await customerView(authPool, token)).payment).toEqual({ direction: 'pay', total_rupiah: '1500000', paid: true });
			const invoiceDoc = await invoicePdf(authPool, sale.request_id!, owner.id);
			expect(invoiceDoc!.filename).toBe(`invoice-${sale.invoice_number}.pdf`);
			const invoiceText = pdfContent(invoiceDoc!.bytes);
			for (const phrase of ['Invoice pelanggan', sale.invoice_number!, 'Total dibayarkan Safar kepada pelanggan', 'Rp 1.500.000', 'Lunas', 'Transfer, ref. TRF-UJI-1', 'Barang dan karat', 'Cincin uji', 'Alamat', 'Jl. Uji Nomor 2, Bantul', 'Rekening tujuan', 'BCA 1234567890', 'Pernyataan asal barang', 'Pelanggan mencentang pernyataan ini pada persetujuan transaksi.', 'Disetujui oleh (pelanggan)', 'Dibayar oleh (Safar Gold)', 'Diperiksa oleh']) expect(invoiceText, phrase).toContain(hex(phrase));
			expect(await invoicePdf(authPool, sale.request_id!, other.id)).toBeNull();
			// An amount agreed apart from the Harga acuan price is named under the table; an amount equal to it is not.
			expect(invoiceText).not.toContain(hex('disesuaikan menjadi'));
			await authPool.query("UPDATE transaction_version_items SET formula_rupiah = 1500500, per_gram_rupiah = 1260000, price_key = 'buyback:perhiasan_k18', price_label = 'Buyback perhiasan K18', price_note = 'Disepakati' WHERE version_id = $1", [v.id]);
			const adjustedText = pdfContent((await invoicePdf(authPool, sale.request_id!, owner.id))!.bytes);
			for (const phrase of ['Harga acuan Rp 1.500.500', 'disesuaikan menjadi Rp 1.500.000']) expect(adjustedText, phrase).toContain(hex(phrase));
			// Every page is numbered, and one item always fits one page: even with the full identity, the longest address and
			// purchase place, a long item name, a 1.000-character declaration and the meterai place of an amount above Rp5.000.000.
			expect(invoiceText).toContain(hex('Halaman 1 dari 1'));
			const before = (await authPool.query('SELECT customer_nik, customer_address, gold_ownership, gold_origin, purchase_place, purchase_year FROM service_sessions WHERE ticket_id = $1', [sells])).rows[0];
			const declarationBody = (await authPool.query('SELECT body FROM inspection_consent_publications WHERE id = $1', [declaration])).rows[0].body;
			const itemName = (await authPool.query('SELECT description FROM transaction_version_items WHERE version_id = $1', [v.id])).rows[0].description;
			await authPool.query("UPDATE service_sessions SET customer_nik = '3404012345678901', customer_address = $2, gold_ownership = 'Milik pribadi', gold_origin = 'Beli', purchase_place = $3, purchase_year = 2015 WHERE ticket_id = $1",
				[sells, 'Jl. Alamat Panjang Uji Nomor 12, '.repeat(10).slice(0, 300), 'Toko Emas Uji Kotagede '.repeat(5).slice(0, 100)]);
			await authPool.query('UPDATE inspection_consent_publications SET body = $2 WHERE id = $1', [declaration, 'Saya menyatakan barang ini milik saya yang sah dan tidak dalam sengketa. '.repeat(14).slice(0, 1000)]);
			await authPool.query('UPDATE transaction_version_items SET description = $2 WHERE version_id = $1', [v.id, 'Cincin uji dengan nama barang yang cukup panjang '.repeat(4).slice(0, 180)]);
			await authPool.query('UPDATE payment_requests SET total_rupiah = 7500000 WHERE id = $1', [sale.request_id]);
			const fullInvoice = (await invoicePdf(authPool, sale.request_id!, owner.id))!.bytes;
			expect((await PDFDocument.load(fullInvoice)).getPageCount()).toBe(1);
			for (const phrase of ['Halaman 1 dari 1', 'NIK', 'Asal usul perolehan', 'Disetujui oleh (pelanggan)', 'Tempelkan meterai']) expect(pdfContent(fullInvoice), phrase).toContain(hex(phrase));
			// A declaration at its 6.000-character limit continues on a second page; each page says which one it is.
			await authPool.query('UPDATE inspection_consent_publications SET body = $2 WHERE id = $1', [declaration, 'Saya menyatakan barang ini milik saya yang sah dan tidak dalam sengketa. '.repeat(90).slice(0, 6000)]);
			const longInvoice = (await invoicePdf(authPool, sale.request_id!, owner.id))!.bytes;
			expect((await PDFDocument.load(longInvoice)).getPageCount()).toBe(2);
			for (const phrase of ['Halaman 1 dari 2', 'Halaman 2 dari 2']) expect(pdfContent(longInvoice), phrase).toContain(hex(phrase));
			await authPool.query('UPDATE service_sessions SET customer_nik = $2, customer_address = $3, gold_ownership = $4, gold_origin = $5, purchase_place = $6, purchase_year = $7 WHERE ticket_id = $1',
				[sells, before.customer_nik, before.customer_address, before.gold_ownership, before.gold_origin, before.purchase_place, before.purchase_year]);
			await authPool.query('UPDATE inspection_consent_publications SET body = $2 WHERE id = $1', [declaration, declarationBody]);
			await authPool.query('UPDATE transaction_version_items SET description = $2 WHERE version_id = $1', [v.id, itemName]);
			await authPool.query('UPDATE payment_requests SET total_rupiah = 1500000 WHERE id = $1', [sale.request_id]);
			// No e-Meterai text any more; a physical meterai place only above Rp5.000.000 (Safar bears its cost).
			for (const phrase of ['e-Meterai', 'Tempelkan meterai']) expect(invoiceText, phrase).not.toContain(hex(phrase));
			expect([needsStamp('5000000'), needsStamp('5000001'), needsStamp('1500000')]).toEqual([false, true, false]);
			// The handover record (BAST) of the paid sale: the customer hands over, Safar receives; boxes to sign by hand.
			const handoverDoc = await handoverPdf(authPool, sale.request_id!, owner.id);
			expect(handoverDoc!.filename).toBe(`bast-P-${String(number).padStart(3, '0')}-${sale.invoice_number}.pdf`);
			const handoverText = pdfContent(handoverDoc!.bytes);
			// The invoice and the BAST print the customer's tablet signature in the customer's box (one signature per session).
			for (const text of [invoiceText, handoverText]) expect(text).toContain(hex('Ditandatangani di tablet,'));
			for (const phrase of ['Berita acara serah terima barang', sale.invoice_number!, 'Yang menyerahkan', 'Pelanggan Uji ?', 'Yang menerima', 'Safar Gold', 'Cincin uji', 'persetujuan transaksi versi 1', 'Yang menyerahkan (pelanggan)', 'Yang menerima (Safar Gold)', 'Nama dan tanda tangan'])
				expect(handoverText, phrase).toContain(hex(phrase));
			for (const phrase of ['Rp 1.500.000', 'templat resmi']) expect(handoverText, phrase).not.toContain(hex(phrase));
			expect(await handoverPdf(authPool, sale.request_id!, other.id)).toBeNull();
			expect(await handoverPdf(authPool, 'bukan-id', owner.id)).toBeNull();

			// WhatsApp: only with the customer's consent and a number; the link opens the PDF without signing in for 24 hours.
			const origin = 'http://localhost:5173';
			expect(await documentSharing(authPool, sells, owner.id)).toEqual({ whatsapp_ready: false, links: [] });
			expect(await createDocumentLink(authPool, owner.id, sells, 'invoice', sale.request_id!, origin)).toMatchObject({ status: 'no_consent' });
			await authPool.query("UPDATE service_sessions SET customer_phone = '0812-3456-7890', whatsapp_consent = true, whatsapp_consent_at = now(), whatsapp_consent_by = $2 WHERE ticket_id = $1", [sells, owner.id]);
			await expect(createDocumentLink(authPool, other.id, sells, 'invoice', sale.request_id!, origin)).rejects.toThrow('Session unavailable');
			await expect(createDocumentLink(authPool, owner.id, sells, 'other', sale.request_id!, origin)).rejects.toThrow('Invalid document');
			expect(await createDocumentLink(authPool, owner.id, sells, 'agreement', sale.request_id!, origin)).toMatchObject({ status: 'unavailable' });
			const shared = await createDocumentLink(authPool, owner.id, sells, 'invoice', sale.request_id!, origin);
			expect(shared.status).toBe('created');
			expect(shared.whatsapp_url).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/);
			const text = decodeURIComponent(shared.whatsapp_url!.split('?text=')[1]);
			expect(text).toContain(`invoice Safar Gold untuk nomor antrean P-${String(number).padStart(3, '0')}`);
			const linkToken = text.match(/\/dokumen\/([A-Za-z0-9_-]{43})/)![1];
			expect(new Date(shared.expires_at!).getTime() - Date.now()).toBeGreaterThan(23.9 * 3600 * 1000);
			expect(Buffer.from((await openSharedDocument(authPool, linkToken))!.bytes).subarray(0, 5).toString()).toBe('%PDF-');
			const served = await openLink({ params: { token: linkToken } } as any);
			expect(served.status).toBe(200);
			expect(served.headers.get('content-type')).toBe('application/pdf');
			expect(served.headers.get('x-robots-tag')).toContain('noindex');
			expect((await openLink({ params: { token: 'x'.repeat(43) } } as any)).status).toBe(404);
			expect(await openSharedDocument(authPool, 'bukan token')).toBeNull();
			const sharing = await documentSharing(authPool, sells, owner.id);
			expect(sharing).toMatchObject({ whatsapp_ready: true, links: [{ kind: 'invoice', document_id: sale.request_id, expired: false, access_count: 2 }] });
			expect((await authPool.query('SELECT count(*)::int AS n FROM document_share_links WHERE token_hash = $1', [linkToken])).rows[0].n).toBe(0);
			const agreementLink = await createDocumentLink(authPool, owner.id, sells, 'agreement', input.id, origin);
			const agreementToken = decodeURIComponent(agreementLink.whatsapp_url!.split('?text=')[1]).match(/\/dokumen\/([A-Za-z0-9_-]{43})/)![1];
			expect(await openSharedDocument(authPool, agreementToken)).not.toBeNull();
			// An expired link, or an invoice whose confirmation Finance cancelled, no longer opens.
			await authPool.query("UPDATE document_share_links SET created_at = now() - interval '2 days', expires_at = now() - interval '1 day' WHERE ticket_id = $1 AND kind = 'agreement'", [sells]);
			expect(await openSharedDocument(authPool, agreementToken)).toBeNull();
			expect(await cancelPaymentConfirmation(authPool, sale.request_id!, finance.id, randomUUID(), 'Uji tautan')).toEqual({ status: 'cancelled' });
			expect(await openSharedDocument(authPool, linkToken)).toBeNull();
			const detailShare = await graphql('query($t: ID!) { transactionDetail(ticketId: $t) { sharing { whatsapp_ready links { kind expired } } } }', { t: sells }, owner.cookie);
			expect(detailShare.data.transactionDetail.sharing).toEqual({ whatsapp_ready: true, links: [{ kind: 'invoice', expired: false }, { kind: 'agreement', expired: true }] });

			// The check report: the session's items and the results meant for the customer, never the CS's internal note.
			// The final purity set on the checklist is part of the report (it is kept apart from the notes).
			await authPool.query("INSERT INTO item_purity_assessments (id, item_id, actor_id, phase, purity_percent) VALUES ($1, $2, $3, 'validation', 75.5)", [randomUUID(), items[0], owner.id]);
			const report = await reportPdf(authPool, sells, owner.id);
			expect(report!.filename).toBe(`laporan-hasil-uji-P-${String(number).padStart(3, '0')}.pdf`);
			const reportText = pdfContent(report!.bytes);
			for (const phrase of ['Laporan hasil uji', 'Cincin uji', 'Validasi ulang: Magnet', 'Tidak menempel', 'Validasi ulang: Kadar final', '75,50% · 18 karat']) expect(reportText, phrase).toContain(hex(phrase));
			expect(reportText).not.toContain(hex('Catatan internal uji'));
			expect(await reportPdf(authPool, sells, other.id)).toBeNull();
			expect(await reportPdf(authPool, randomUUID(), owner.id)).toBeNull();
			expect(await createDocumentLink(authPool, owner.id, sells, 'report', buys, origin)).toMatchObject({ status: 'unavailable' });
			const reportLink = await createDocumentLink(authPool, owner.id, sells, 'report', sells, origin);
			const reportMessage = decodeURIComponent(reportLink.whatsapp_url!.split('?text=')[1]);
			expect(reportMessage).toContain('laporan hasil uji Safar Gold');
			expect(Buffer.from((await openSharedDocument(authPool, reportMessage.match(/\/dokumen\/([A-Za-z0-9_-]{43})/)![1]))!.bytes).subarray(0, 5).toString()).toBe('%PDF-');

			// Buying needs no declaration. A version that changes before the answer drops off the tablet and cannot be signed.
			await connectTablet(authPool, desks[1], otherToken, owner.id);
			await confirmIdentity(buys, otherToken, otherTablet.id);
			// A purchase is signed on the purchase akad, never on the akad for selling; its payment reads for a purchase.
			expect(await saleAgreementState(authPool, buys, owner.id)).toMatchObject({ akad: { id: purchase } });
			expect(await createSaleAgreementRequest(authPool, owner.id, { id: randomUUID(), ticketId: buys, versionId: b1.id, akadPublicationId: akad, paymentMethod: 'cash' })).toEqual({ status: 'text_changed' });
			// A purchase by transfer needs the Safar account an admin set; only an admin sets it.
			const byTransfer = { id: randomUUID(), ticketId: buys, versionId: b1.id, akadPublicationId: purchase, paymentMethod: 'transfer' };
			requests.push(byTransfer.id);
			expect(await createSaleAgreementRequest(authPool, owner.id, byTransfer)).toEqual({ status: 'safar_account_missing' });
			const saveAccount = 'mutation($id: ID!, $expectedId: ID, $bank: String!, $number: String!, $name: String!) { saveSafarAccount(id: $id, expectedId: $expectedId, bank: $bank, accountNumber: $number, accountName: $name) { status account { id bank account_number account_name } } }';
			const firstAccount = randomUUID(); safarAccounts.push(firstAccount);
			expect((await graphql(saveAccount, { id: firstAccount, expectedId: null, bank: 'BCA', number: '123 456-7890', name: 'PT Safar Uji' }, owner.cookie)).errors).toBeDefined();
			expect((await graphql(saveAccount, { id: randomUUID(), expectedId: null, bank: 'BCA', number: '12a4', name: 'PT Safar Uji' }, admin.cookie)).errors).toBeDefined();
			expect((await graphql(saveAccount, { id: firstAccount, expectedId: null, bank: 'BCA', number: '123 456-7890', name: 'PT Safar Uji' }, admin.cookie)).data.saveSafarAccount)
				.toEqual({ status: 'saved', account: { id: firstAccount, bank: 'BCA', account_number: '1234567890', account_name: 'PT Safar Uji' } });
			expect((await graphql(saveAccount, { id: randomUUID(), expectedId: null, bank: 'BRI', number: '999999', name: 'Lain' }, admin.cookie)).data.saveSafarAccount).toMatchObject({ status: 'conflict', account: { id: firstAccount } });
			expect((await graphql('{ safarAccount { bank account_number account_name } }', {}, owner.cookie)).data.safarAccount).toEqual({ bank: 'BCA', account_number: '1234567890', account_name: 'PT Safar Uji' });
			// The request keeps the account in force when sent; the tablet shows it in full and the akad names it.
			expect(await createSaleAgreementRequest(authPool, owner.id, byTransfer)).toEqual({ status: 'sent' });
			const secondAccount = randomUUID(); safarAccounts.push(secondAccount);
			expect((await graphql(saveAccount, { id: secondAccount, expectedId: firstAccount, bank: 'Mandiri', number: '5550001111', name: 'PT Safar Baru' }, admin.cookie)).data.saveSafarAccount).toMatchObject({ status: 'saved' });
			expect((await customerView(authPool, otherToken)).sale_agreement).toMatchObject({ id: byTransfer.id, safar_account: { bank: 'BCA', account: '1234567890', name: 'PT Safar Uji' },
				akad: expect.stringMatching(/dibayar lunas melalui transfer ke rekening Safar Gold BCA atas nama PT Safar Uji\.$/) });
			expect(await saleAgreementState(authPool, buys, owner.id)).toMatchObject({ request: { id: byTransfer.id, safar_bank: 'BCA', safar_account_number: '1234567890', safar_account_name: 'PT Safar Uji' } });
			await decideSaleAgreement(authPool, otherToken, byTransfer.id, 'agree', false, signature);
			const transferPdf = pdfContent((await agreementPdf(authPool, byTransfer.id, owner.id))!.bytes);
			for (const text of ['Rekening tujuan pembayaran', 'BCA 1234567890', 'Atas nama PT Safar Uji', 'Akad pembelian uji: Bapak/Ibu Pelanggan Uji membeli']) expect(transferPdf).toContain(hex(text));
			// Finance sees the Safar account the customer signed to transfer to, not the one in force now.
			const viaTransfer = await submitPayment(authPool, buys, owner.id, randomUUID(), b1.id);
			expect(viaTransfer).toMatchObject({ status: 'submitted' });
			expect((await getPayment(authPool, viaTransfer.request_id!, 'finance'))!.safar_account).toEqual({ bank: 'BCA', account_number: '1234567890', account_name: 'PT Safar Uji' });
			const buy = { id: randomUUID(), ticketId: buys, versionId: b1.id, akadPublicationId: purchase, declarationPublicationId: declaration, paymentMethod: 'cash' };
			requests.push(buy.id);
			expect(await createSaleAgreementRequest(authPool, owner.id, buy)).toEqual({ status: 'sent' });
			expect((await customerView(authPool, otherToken)).sale_agreement).toMatchObject({ id: buy.id, intent: 'customer_buys', declaration: null, akad: expect.stringMatching(/^Akad pembelian uji: Bapak\/Ibu Pelanggan Uji membeli .+ seharga Rp [0-9.]+, dibayar lunas secara tunai\.$/) });
			// The akad names the customer in full, kept on the request when sent (owner, 2026-12-24): the CS reads the same
			// filled akad as the tablet, and a name changed later leaves it as sent while the preview follows the new name.
			const sentState = (await saleAgreementState(authPool, buys, owner.id))!;
			expect(sentState.request).toMatchObject({ id: buy.id, akad_name: 'Pelanggan Uji', akad_text: (await customerView(authPool, otherToken)).sale_agreement.akad });
			expect(sentState.request!.akad_parts![0]).toContainEqual({ text: 'Bapak/Ibu Pelanggan Uji', value: true });
			await authPool.query("UPDATE service_sessions SET customer_name = 'Nama Berubah' WHERE ticket_id = $1", [buys]);
			expect(await saleAgreementState(authPool, buys, owner.id)).toMatchObject({ customer_name: 'Nama Berubah', request: { akad_name: 'Pelanggan Uji', akad_text: sentState.request!.akad_text } });
			await authPool.query("UPDATE service_sessions SET customer_name = 'Pelanggan Uji' WHERE ticket_id = $1", [buys]);
			await fromStock(owner.id, buys, items[2], 'LM 2 gram');
			expect((await customerView(authPool, otherToken)).sale_agreement).toBeNull();
			await expect(decideSaleAgreement(authPool, otherToken, buy.id, 'agree', false, signature)).rejects.toThrow('Version changed');
			await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 1, [{ itemId: items[1], amount: '2813000' }, { itemId: items[2], amount: '5600000' }]);
			const b2 = await version(buys);
			expect(await createSaleAgreementRequest(authPool, owner.id, buy)).toEqual({ status: 'sent' });
			const next = { ...buy, id: randomUUID(), versionId: b2.id };
			requests.push(next.id);
			expect(await createSaleAgreementRequest(authPool, owner.id, next)).toEqual({ status: 'sent' });
			await decideSaleAgreement(authPool, otherToken, next.id, 'decline', false, null);
			expect(await getServiceStage(authPool, buys, owner.id)).toMatchObject({ agreed: false });
			expect(await agreementPdf(authPool, next.id, owner.id)).toBeNull();
			expect(await submitPayment(authPool, buys, owner.id, randomUUID(), b2.id)).toMatchObject({ status: 'agreement_required' });
			expect(await saleAgreementState(authPool, buys, owner.id)).toMatchObject({ request: { id: next.id, decision: 'decline', signature: null, with_declaration: false } });

			// GraphQL: the session's CS reads the state and sends; other roles cannot.
			const detail = await graphql('query($t: ID!) { transactionDetail(ticketId: $t) { agreement { akad { id } request { id decision } } } }', { t: buys }, owner.cookie);
			expect(detail.data.transactionDetail.agreement).toEqual({ akad: { id: purchase }, request: { id: next.id, decision: 'decline' } });
			const send = 'mutation($id: ID!, $t: ID!, $v: ID!, $a: ID!) { createSaleAgreementRequest(id: $id, ticketId: $t, versionId: $v, akadPublicationId: $a, paymentMethod: "cash") { status } }';
			for (const cookie of [admin.cookie, tablet.cookie, '']) expect((await graphql(send, { id: randomUUID(), t: buys, v: b2.id, a: purchase }, cookie)).errors).toBeDefined();
			const again = randomUUID(); requests.push(again);
			expect((await graphql(send, { id: again, t: buys, v: b2.id, a: purchase }, owner.cookie)).data.createSaleAgreementRequest).toEqual({ status: 'sent' });
			// Persetujuan holds while the signed version is current and drops back when the items change.
			await decideSaleAgreement(authPool, otherToken, again, 'agree', false, signature);
			expect((await graphql('query($t: ID!) { serviceStage(ticketId: $t) { agreed completed } }', { t: buys }, owner.cookie)).data.serviceStage).toEqual({ agreed: true, completed: false });
			expect((await graphql('{ myQueueDesk { active { ticket_id agreed } } }', {}, owner.cookie)).data.myQueueDesk.active).toContainEqual({ ticket_id: buys, agreed: true });
			const extra = randomUUID(); items.push(extra);
			await fromStock(owner.id, buys, extra, 'LM 5 gram');
			expect(await getServiceStage(authPool, buys, owner.id)).toMatchObject({ agreed: false });
			expect((await customerView(authPool, otherToken)).agreed).toBe(false);
		} finally {
			await authPool.query('DELETE FROM document_share_links WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM payment_events WHERE request_id IN (SELECT id FROM payment_requests WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM payment_requests WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM sale_agreement_decisions WHERE request_id = ANY($1::uuid[])', [requests]);
			await authPool.query('DELETE FROM sale_agreement_requests WHERE id = ANY($1::uuid[])', [requests]);
			await authPool.query('DELETE FROM customer_confirmation_answers WHERE request_id IN (SELECT id FROM customer_confirmation_requests WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM whatsapp_consent_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM customer_confirmation_requests WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = ANY($1::uuid[])', [desks]);
			await authPool.query('DELETE FROM service_desk_assignments WHERE id = ANY($1::uuid[])', [desks]);
			await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM order_drafts WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM item_purity_assessments WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM stock_movements WHERE item_id = ANY($1::uuid[])', [stocks]);
			await authPool.query('DELETE FROM stock_items WHERE id = ANY($1::uuid[])', [stocks]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM safar_bank_accounts WHERE id = ANY($1::uuid[])', [safarAccounts]);
			for (const id of publications) await authPool.query('DELETE FROM inspection_consent_publications WHERE id = $1', [id]);
			for (const id of drafts) await authPool.query('DELETE FROM inspection_consent_drafts WHERE id = $1', [id]);
			for (const id of accounts) { await authPool.query('DELETE FROM session WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM account WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	}, 90000);
});
