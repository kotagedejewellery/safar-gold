import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { GET as getPayout, POST as savePayout } from '../../routes/api/customer-payout/+server';
import { POST as saveIdentity } from '../../routes/api/customer-identity/+server';
import { POST as eraseIdentity } from '../../routes/api/customer-identity/erase/+server';
import { cancelServiceSession, listServiceSessions, saveServiceIntake, saveTransactionIntent } from './service-session';
import { addServiceItem } from './service-items';
import { assignDesk } from './service-desks';
import { saveServiceStage } from './service-stage';
import { openDraftOrder } from './order-drafts';
import { addInspectionNote } from './inspection';
import { saveItemPhoto } from './item-photos';
import { saveNote } from './temporary-signed-notes';
import { findTransferSession, transferSession } from './session-transfer';
import { listTodayTicketPage, myQueueDesk, recallTicket } from './queue';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);

describe.skipIf(!local)('session cancellation and payout account', () => {
	afterAll(async () => { await authPool.end(); });
	it('records the payout account for the owner only and makes a cancelled session read-only', async () => {
		const accounts: string[] = [], tickets: string[] = [];
		const signIn = async (role: 'admin' | 'cs') => {
			const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
			const created = await auth.api.createUser({ body: { email, password, name: 'Batal Uji', role } });
			accounts.push(created.user.id);
			const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
			return { id: created.user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
		};
		const version = async (ticket: string, column: string) => (await authPool.query(`SELECT ${column} AS v FROM service_sessions WHERE ticket_id = $1`, [ticket])).rows[0].v as number;
		try {
			const cs = await signIn('cs'), other = await signIn('cs'), admin = await signIn('admin');
			// Two sessions of the same CS today: one stays open as a control, the other is cancelled.
			for (let index = 0; index < 2; index++) {
				const id = randomUUID(); tickets.push(id);
				const number = 2000000000 + Math.floor(Math.random() * 100000000) + index;
				await authPool.query("INSERT INTO queue_tickets (id, service_date, lane, number, status, called_by) VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', $2, 'called', $3)", [id, number, cs.id]);
				await authPool.query("INSERT INTO service_sessions (ticket_id, owner_id, customer_name, customer_phone, transaction_intent) VALUES ($1, $2, 'Batal Uji', '0811-2222-3333', 'customer_sells')", [id, cs.id]);
			}
			const [open, closing] = tickets;

			// Payout account: CS owner only; all three fields together; digits only are stored.
			const payoutUrl = (ticket: string) => new URL(`http://localhost:5173/api/customer-payout?ticketId=${ticket}`);
			const readPayout = (cookie: string, ticket: string) => getPayout({ request: new Request(payoutUrl(ticket), { headers: { cookie } }), url: payoutUrl(ticket) } as Parameters<typeof getPayout>[0]);
			const writePayout = (cookie: string, ticket: string, body: Record<string, unknown>, origin = 'http://localhost:5173') => savePayout({ request: new Request(payoutUrl(ticket), { method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), url: payoutUrl(ticket) } as Parameters<typeof savePayout>[0]);
			const account = { bank: 'BCA', account_number: '1234 5678-90', account_name: 'Batal Uji' };
			await expect(readPayout('', open)).rejects.toMatchObject({ status: 401 });
			await expect(readPayout(admin.cookie, open)).rejects.toMatchObject({ status: 403 });
			await expect(readPayout(other.cookie, open)).rejects.toMatchObject({ status: 404 });
			expect(await (await readPayout(cs.cookie, open)).json()).toEqual({ bank: null, account_number: null, account_name: null, version: 0 });
			await expect(writePayout(cs.cookie, open, { ...account, version: 0 }, 'https://other.example')).rejects.toMatchObject({ status: 403 });
			await expect(writePayout(cs.cookie, open, { ...account, account_name: '', version: 0 })).rejects.toMatchObject({ status: 400 });
			await expect(writePayout(cs.cookie, open, { ...account, account_number: '12a45', version: 0 })).rejects.toMatchObject({ status: 400 });
			await expect(writePayout(other.cookie, open, { ...account, version: 0 })).rejects.toMatchObject({ status: 409 });
			expect(await (await writePayout(cs.cookie, open, { ...account, version: 0 })).json()).toEqual({ version: 1 });
			expect(await (await readPayout(cs.cookie, open)).json()).toEqual({ bank: 'BCA', account_number: '1234567890', account_name: 'Batal Uji', version: 1 });
			await expect(writePayout(cs.cookie, open, { ...account, version: 0 })).rejects.toMatchObject({ status: 409 });
			expect(await (await writePayout(cs.cookie, open, { bank: ' ', account_number: '', account_name: '', version: 1 })).json()).toEqual({ version: 2 });
			expect(await (await readPayout(cs.cookie, open)).json()).toMatchObject({ bank: null, account_number: null, account_name: null });
			await writePayout(cs.cookie, closing, { ...account, version: 0 });

			// Cancellation: owner only, reason required, desk released (ending tablet access), retry keeps the first reason.
			await assignDesk(authPool, closing, cs.id, randomUUID(), `Meja uji ${closing.slice(0, 6)}`);
			await expect(cancelServiceSession(authPool, closing, cs.id, 'ab')).rejects.toThrow();
			await expect(cancelServiceSession(authPool, closing, other.id, 'Pelanggan pulang')).rejects.toThrow();
			const cancelled = await cancelServiceSession(authPool, closing, cs.id, 'Pelanggan tidak jadi menjual');
			expect(cancelled.cancel_reason).toBe('Pelanggan tidak jadi menjual');
			expect((await cancelServiceSession(authPool, closing, cs.id, 'Alasan lain')).cancel_reason).toBe('Pelanggan tidak jadi menjual');
			expect((await authPool.query('SELECT count(*)::int AS n FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [closing])).rows[0].n).toBe(0);

			// Every service write succeeds on the open session and is refused on the cancelled one.
			const writes = async (ticket: string, itemId: string) => [
				() => addServiceItem(authPool, ticket, cs.id, randomUUID(), 'Cincin uji'),
				() => assignDesk(authPool, ticket, cs.id, randomUUID(), `Meja ${randomUUID().slice(0, 8)}`).then((desk) => { if (!desk) throw new Error('Desk unavailable'); }),
				async () => saveServiceStage(authPool, ticket, cs.id, randomUUID(), 'inspection', await version(ticket, 'stage_version'), 'Koreksi uji'),
				async () => saveTransactionIntent(authPool, ticket, cs.id, 'customer_sells', await version(ticket, 'intake_version')),
				async () => saveServiceIntake(authPool, ticket, cs.id, { discovery_source: null, gold_ownership: null, item_count: 1, intake_version: await version(ticket, 'intake_version') }),
				() => openDraftOrder(authPool, ticket, cs.id),
				() => addInspectionNote(authPool, ticket, cs.id, { id: randomUUID(), itemId, phase: 'initial', kind: 'magnet', status: 'recorded', note: 'Tidak menempel' }),
				() => saveItemPhoto(authPool, ticket, cs.id, itemId, randomUUID(), 'image/jpeg', jpeg),
				() => saveNote(authPool, ticket, cs.id, randomUUID(), 'image/jpeg', jpeg)
			];
			const items: Record<string, string> = {};
			for (const ticket of tickets) {
				items[ticket] = randomUUID();
				await authPool.query("INSERT INTO service_items (id, ticket_id, description) VALUES ($1, $2, 'Gelang uji')", [items[ticket], ticket]);
			}
			for (const write of await writes(open, items[open])) await expect(write()).resolves.not.toThrow();
			for (const [index, write] of (await writes(closing, items[closing])).entries()) await expect(write(), `write ${index}`).rejects.toThrow();
			const identityUrl = new URL(`http://localhost:5173/api/customer-identity?ticketId=${closing}`);
			await expect(saveIdentity({ request: new Request(identityUrl, { method: 'POST', headers: { cookie: cs.cookie, origin: identityUrl.origin, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Batal Uji', phone: '0811-2222-3333', nik: '', version: await version(closing, 'identity_version') }) }), url: identityUrl } as Parameters<typeof saveIdentity>[0])).rejects.toMatchObject({ status: 409 });
			await expect(writePayout(cs.cookie, closing, { ...account, version: await version(closing, 'payout_version') })).rejects.toMatchObject({ status: 409 });
			// The admin transfer search shows the cancellation so the form can refuse it up front.
			const found = (await authPool.query('SELECT service_date::text AS d, number FROM queue_tickets WHERE id = $1', [closing])).rows[0];
			expect(await findTransferSession(authPool, found.d, 'perhiasan', found.number)).toMatchObject({ ticket_id: closing, cancel_reason: 'Pelanggan tidak jadi menjual' });
			expect((await findTransferSession(authPool, found.d, 'perhiasan', (await authPool.query('SELECT number FROM queue_tickets WHERE id = $1', [open])).rows[0].number)).cancelled_at).toBeNull();
			await expect(transferSession(authPool, admin.id, randomUUID(), closing, cs.id, other.id, await version(closing, 'intake_version'))).rejects.toThrow();

			// The customer has left: the number of a cancelled service is not called again, and the ticket list says why.
			await expect(recallTicket(authPool, closing, randomUUID(), cs.id)).rejects.toThrow();
			await expect(recallTicket(authPool, open, randomUUID(), cs.id)).resolves.toMatchObject({ id: open });
			const page = (await listTodayTicketPage(authPool, null, cs.id)).tickets.filter((row: { id: string }) => tickets.includes(row.id));
			expect(Object.fromEntries(page.map((row: { id: string; service_cancelled: boolean }) => [row.id, row.service_cancelled]))).toEqual({ [open]: false, [closing]: true });

			// Lists: the cancelled session leaves the dashboard's active services but stays in the session list, marked.
			const desk = await myQueueDesk(authPool, cs.id);
			expect(desk.active.map((row: { ticket_id: string }) => row.ticket_id)).toContain(open);
			expect(desk.active.map((row: { ticket_id: string }) => row.ticket_id)).not.toContain(closing);
			const listed = (await listServiceSessions(authPool, cs.id, null)).sessions.filter((row: { ticket_id: string }) => tickets.includes(row.ticket_id));
			expect(Object.fromEntries(listed.map((row: { ticket_id: string; cancelled: boolean }) => [row.ticket_id, row.cancelled]))).toEqual({ [open]: false, [closing]: true });

			// Erasure on request works on a cancelled session and also clears the payout account, but not while another
			// session of the same customer is still running: that one still needs the identity.
			const eraseUrl = new URL('http://localhost:5173/api/customer-identity/erase');
			const eraseRequest = () => eraseIdentity({ request: new Request(eraseUrl, { method: 'POST', headers: { cookie: cs.cookie, origin: eraseUrl.origin, 'content-type': 'application/json' }, body: JSON.stringify({ ticketId: closing, reason: 'Permintaan pelanggan' }) }), url: eraseUrl } as Parameters<typeof eraseIdentity>[0]);
			await expect(eraseRequest()).rejects.toMatchObject({ status: 409 });
			expect((await authPool.query('SELECT customer_name FROM service_sessions WHERE ticket_id = $1', [closing])).rows[0].customer_name).not.toBeNull();
			await cancelServiceSession(authPool, open, cs.id, 'Pelanggan pulang');
			await eraseIdentity({ request: new Request(eraseUrl, { method: 'POST', headers: { cookie: cs.cookie, origin: eraseUrl.origin, 'content-type': 'application/json' }, body: JSON.stringify({ ticketId: closing, reason: 'Permintaan pelanggan' }) }), url: eraseUrl } as Parameters<typeof eraseIdentity>[0]);
			expect((await authPool.query('SELECT customer_name, payout_bank, payout_account_number, payout_account_name, cancel_reason FROM service_sessions WHERE ticket_id = $1', [closing])).rows[0])
				.toEqual({ customer_name: null, payout_bank: null, payout_account_number: null, payout_account_name: null, cancel_reason: 'Pelanggan tidak jadi menjual' });
		} finally {
			for (const id of tickets) {
				await authPool.query('DELETE FROM customer_pairings WHERE desk_assignment_id IN (SELECT id FROM service_desk_assignments WHERE ticket_id = $1)', [id]);
				await authPool.query('DELETE FROM service_desk_assignments WHERE ticket_id = $1', [id]);
				await authPool.query('DELETE FROM inspection_notes WHERE item_id IN (SELECT id FROM service_items WHERE ticket_id = $1)', [id]);
				await authPool.query('DELETE FROM item_photos WHERE item_id IN (SELECT id FROM service_items WHERE ticket_id = $1)', [id]);
				for (const table of ['queue_recall_events', 'service_items', 'order_drafts', 'service_stage_events', 'temporary_signed_notes', 'queue_audio_events', 'session_transfer_events', 'whatsapp_consent_events']) await authPool.query(`DELETE FROM ${table} WHERE ticket_id = $1`, [id]);
				await authPool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [id]);
				await authPool.query('DELETE FROM queue_tickets WHERE id = $1', [id]);
			}
			for (const id of accounts) { await authPool.query('DELETE FROM identity_erasure_events WHERE erased_by = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	}, 30000);
});
