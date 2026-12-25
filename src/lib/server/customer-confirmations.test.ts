import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { connectTablet, customerView, tabletToken } from './customer-pairing';
import { answerCustomerConfirmation, customerConfirmationStatus, requestCustomerConfirmation } from './customer-confirmations';
import { actions } from '../../routes/pelanggan/+page.server';
import { GET as getIdentity, POST as saveIdentity } from '../../routes/api/customer-identity/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('customer confirmation on the desk tablet', () => {
	afterAll(async () => { await authPool.end(); });
	it('lets the customer confirm the saved identity and answer the WhatsApp question on the tablet showing the session', async () => {
		const accounts: string[] = [], cookies: string[] = [];
		const tickets = [randomUUID(), randomUUID(), randomUUID()], desks = [randomUUID(), randomUUID()];
		const requests = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
		try {
			for (const role of ['cs', 'cs', 'customer_tablet', 'customer_tablet'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				accounts.push((await auth.api.createUser({ body: { email, password, name: 'Confirmation Test', role } })).user.id);
				const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				cookies.push(response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; '));
			}
			const [owner, other, tablet, otherTablet] = accounts;
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 3; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','lm',$2)", [tickets[i], number + i]);
			// Ticket 0: identity saved and shown on a tablet. Ticket 1: shown on another tablet, no identity. Ticket 2: identity, no tablet.
			await authPool.query("INSERT INTO service_sessions (ticket_id,owner_id,customer_name,customer_phone,customer_nik,identity_version) VALUES ($1,$2,'Pelanggan Uji','081234567890','3401234567890012',3)", [tickets[0], owner]);
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [tickets[1], owner]);
			await authPool.query("INSERT INTO service_sessions (ticket_id,owner_id,customer_name,customer_phone) VALUES ($1,$2,'Tanpa Tablet','0811111111')", [tickets[2], owner]);
			for (let i = 0; i < 2; i++) await authPool.query('INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by) VALUES ($1,$2,$3,$4)', [desks[i], tickets[i], `Uji ${desks[i]}`, owner]);
			const token = tabletToken(tablet), otherToken = tabletToken(otherTablet);
			await connectTablet(authPool, desks[0], token, owner);
			await connectTablet(authPool, desks[1], otherToken, owner);

			// Only the owner, with the identity version on screen, a complete identity and a connected tablet.
			const input = { id: requests[0], ticketId: tickets[0], version: 3 };
			await expect(requestCustomerConfirmation(authPool, other, input)).rejects.toThrow('Session unavailable');
			await expect(requestCustomerConfirmation(authPool, owner, { ...input, version: 2 })).rejects.toThrow('Identity changed');
			await expect(requestCustomerConfirmation(authPool, owner, { id: randomUUID(), ticketId: tickets[1], version: 0 })).rejects.toThrow('Identity incomplete');
			await expect(requestCustomerConfirmation(authPool, owner, { id: randomUUID(), ticketId: tickets[2], version: 0 })).rejects.toThrow('Device unavailable');
			expect(await customerConfirmationStatus(authPool, owner, tickets[0])).toEqual({ version: 3, confirmation: null });
			// A double tap sends the same request twice at once: one is stored, the other returns it, neither deadlocks.
			await Promise.all([requestCustomerConfirmation(authPool, owner, input), requestCustomerConfirmation(authPool, owner, input)]);
			// Asking the customer to check the data on the tablet starts the welcome step, once.
			expect((await authPool.query('SELECT service_stage, stage_version FROM service_sessions WHERE ticket_id = $1', [tickets[0]])).rows[0]).toEqual({ service_stage: 'welcome', stage_version: 1 });
			expect((await customerConfirmationStatus(authPool, owner, tickets[0]))?.confirmation?.state).toBe('pending');
			expect(await customerConfirmationStatus(authPool, other, tickets[0])).toBeNull();

			// A customer who sells also checks the account Safar pays to, in full; without one saved nothing is shown.
			expect((await customerView(authPool, token)).customer_confirmation.payout).toBeNull();
			await authPool.query("UPDATE service_sessions SET transaction_intent = 'customer_sells', payout_bank = 'BCA', payout_account_number = '1234567890', payout_account_name = 'Pemilik Rekening' WHERE ticket_id = $1", [tickets[0]]);
			expect((await customerView(authPool, token)).customer_confirmation.payout).toEqual({ bank: 'BCA', account: '1234567890', name: 'Pemilik Rekening' });
			// The tablet shows the identity with the NIK masked; the full NIK never reaches it, nor another tablet.
			const view = await customerView(authPool, token);
			expect(view.customer_confirmation).toMatchObject({ id: requests[0], status: 'open', name: 'Pelanggan Uji', phone: '081234567890' });
			expect(view.customer_confirmation.nik_masked).not.toContain('3401234567890012');
			expect(JSON.stringify(view)).not.toContain('3401234567890012');
			expect((await customerView(authPool, otherToken)).customer_confirmation).toBeNull();
			// The tablet names the CS responsible for the session (as on the review screen and the signed documents).
			expect(view.cs_name).toBe('Confirmation Test');
			await authPool.query('UPDATE service_sessions SET owner_id = $2 WHERE ticket_id = $1', [tickets[1], other]);
			expect((await customerView(authPool, otherToken)).cs_name).toBe('Confirmation Test');
			await authPool.query('UPDATE "user" SET name = $2 WHERE id = $1', [other, 'Confirmation Other']);
			expect((await customerView(authPool, otherToken)).cs_name).toBe('Confirmation Other');

			// Only the tablet showing the request may answer, and only with a valid combination.
			await expect(answerCustomerConfirmation(authPool, otherToken, otherTablet, requests[0], 'correct', 'yes')).rejects.toThrow();
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[0], 'fix', 'yes')).rejects.toThrow();
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[0], 'correct', '')).rejects.toThrow();
			const submit = (cookie: string, values: Record<string, string>) => actions.confirm!({ request: new Request('http://localhost/pelanggan?/confirm', { method: 'POST', body: new URLSearchParams(values), headers: { cookie } }) } as any);
			expect(await submit(cookies[3], { requestId: requests[0], identity: 'correct', whatsapp: 'yes' })).toMatchObject({ status: 400 });
			expect(await submit(cookies[2], { requestId: requests[0], identity: 'correct' })).toMatchObject({ status: 400 });
			await expect(submit(cookies[2], { requestId: requests[0], identity: 'correct', whatsapp: 'yes' })).rejects.toMatchObject({ status: 303, location: '/pelanggan' });
			await answerCustomerConfirmation(authPool, token, tablet, requests[0], 'correct', 'yes');
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[0], 'correct', 'no')).rejects.toThrow('Already answered');

			// The answer becomes the session's WhatsApp answer with history, and the identity version moves on.
			const session = await authPool.query('SELECT whatsapp_consent, whatsapp_consent_by, identity_version FROM service_sessions WHERE ticket_id = $1', [tickets[0]]);
			expect(session.rows[0]).toEqual({ whatsapp_consent: true, whatsapp_consent_by: tablet, identity_version: 4 });
			const events = await authPool.query('SELECT consent, recorded_by, wording_version FROM whatsapp_consent_events WHERE request_id = $1', [requests[0]]);
			expect(events.rows).toEqual([{ consent: true, recorded_by: tablet, wording_version: '2026-12-v1' }]);
			// The owning CS sees that answer in the session's consent history, marked as given on the tablet.
			const identityUrl = new URL(`http://localhost:5173/api/customer-identity?ticketId=${tickets[0]}`);
			const identity = await (await getIdentity({ request: new Request(identityUrl, { headers: { cookie: cookies[0] } }), url: identityUrl } as Parameters<typeof getIdentity>[0])).json();
			expect(identity.whatsapp_history).toMatchObject([{ consent: true, wording_version: '2026-12-v1', on_tablet: true }]);
			// A NIK never starts with 0 (its first two digits are a province code), so saving one is refused.
			const leadingZero = { request: new Request(identityUrl, { method: 'POST', headers: { cookie: cookies[0], origin: identityUrl.origin, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Pelanggan Uji', phone: '081234567890', nik: '0321354684840001', version: identity.version }) }), url: identityUrl } as Parameters<typeof saveIdentity>[0];
			await expect(saveIdentity(leadingZero)).rejects.toMatchObject({ status: 400 });
			expect((await customerConfirmationStatus(authPool, owner, tickets[0]))).toMatchObject({ version: 4, confirmation: { state: 'confirmed', whatsapp_consent: true } });
			const answered = await customerView(authPool, token);
			expect(answered.customer_confirmation).toEqual({ id: requests[0], status: 'answered', identity_correct: true, whatsapp_consent: true, fix_fields: null });
			expect(JSON.stringify(answered)).not.toMatch(/Pelanggan Uji|1234567890|Pemilik Rekening/);

			// Changing the identity afterwards voids the confirmation.
			await authPool.query("UPDATE service_sessions SET customer_phone = '081299999999', identity_version = identity_version + 1 WHERE ticket_id = $1", [tickets[0]]);
			expect((await customerConfirmationStatus(authPool, owner, tickets[0]))?.confirmation?.state).toBe('changed');
			expect((await customerView(authPool, token)).customer_confirmation).toBeNull();

			// A request whose identity changes before the answer is stale and cannot be answered.
			await requestCustomerConfirmation(authPool, owner, { id: requests[1], ticketId: tickets[0], version: 5 });
			await authPool.query('UPDATE service_sessions SET identity_version = identity_version + 1 WHERE ticket_id = $1', [tickets[0]]);
			expect((await customerConfirmationStatus(authPool, owner, tickets[0]))?.confirmation?.state).toBe('stale');
			expect((await customerView(authPool, token)).customer_confirmation).toBeNull();
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[1], 'correct', 'no')).rejects.toThrow('Request unavailable');

			// "Perlu diperbaiki" names the wrong fields, records no WhatsApp answer and leaves the session unchanged.
			await requestCustomerConfirmation(authPool, owner, { id: requests[2], ticketId: tickets[0], version: 6 });
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[2], 'fix', '')).rejects.toThrow('Fields required');
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[2], 'fix', '', ['alamat'])).rejects.toThrow('Fields required');
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[2], 'fix', '', ['nik', 'nik'])).rejects.toThrow('Fields required');
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[2], 'correct', 'yes', ['nik'])).rejects.toThrow('Fields required');
			await answerCustomerConfirmation(authPool, token, tablet, requests[2], 'fix', '', ['account', 'nik', 'name']);
			await answerCustomerConfirmation(authPool, token, tablet, requests[2], 'fix', '', ['name', 'nik', 'account']);
			await expect(answerCustomerConfirmation(authPool, token, tablet, requests[2], 'fix', '', ['phone'])).rejects.toThrow('Already answered');
			expect((await customerConfirmationStatus(authPool, owner, tickets[0]))).toMatchObject({ version: 6, confirmation: { state: 'needs_fix', whatsapp_consent: null, fix_fields: ['name', 'nik', 'account'] } });
			expect((await authPool.query('SELECT count(*)::int AS n FROM whatsapp_consent_events WHERE ticket_id = $1', [tickets[0]])).rows[0].n).toBe(1);
			expect((await customerView(authPool, token)).customer_confirmation).toEqual({ id: requests[2], status: 'answered', identity_correct: false, whatsapp_consent: null, fix_fields: ['name', 'nik', 'account'] });
			// Once the CS saves the corrected data, the "perlu diperbaiki" answer leaves the tablet too.
			await authPool.query("UPDATE service_sessions SET customer_name = 'Pelanggan Uji Benar', identity_version = identity_version + 1 WHERE ticket_id = $1", [tickets[0]]);
			expect((await customerView(authPool, token)).customer_confirmation).toBeNull();

			// A cancelled session takes no new request.
			await authPool.query("UPDATE service_sessions SET cancelled_at = now(), cancel_reason = 'Uji', cancelled_by = $2 WHERE ticket_id = $1", [tickets[0], owner]);
			await expect(requestCustomerConfirmation(authPool, owner, { id: requests[3], ticketId: tickets[0], version: 7 })).rejects.toThrow('Session unavailable');
		} finally {
			await authPool.query('DELETE FROM whatsapp_consent_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM customer_confirmation_answers WHERE request_id = ANY($1::uuid[])', [requests]);
			await authPool.query('DELETE FROM customer_confirmation_requests WHERE id = ANY($1::uuid[])', [requests]);
			await authPool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = ANY($1::uuid[])', [desks]);
			await authPool.query('DELETE FROM service_desk_assignments WHERE id = ANY($1::uuid[])', [desks]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	}, 30000);
});
