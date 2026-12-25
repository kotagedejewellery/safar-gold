import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { connectTablet, customerView, decideInspectionConsent, tabletToken } from './customer-pairing';
import { assignDesk } from './service-desks';
import { createInspectionConsentRequest, inspectionConsentContext, inspectionConsentHistory, resolveInspectionConsentRequest } from './inspection-consent-requests';
import { actions } from '../../routes/pelanggan/+page.server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('inspection consent request', () => {
	afterAll(async () => { await authPool.end(); });
	it('ties the reviewed information to the owner, item, publication and paired device', async ({ skip }) => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID()], items = [randomUUID(), randomUUID()], desks = [randomUUID(), randomUUID()], transferredDesk = randomUUID();
		const draft = randomUUID(), publication = randomUUID(), id = randomUUID(), raceId = randomUUID(), nextId = randomUUID(), simultaneousId = randomUUID(), transferRequestId = randomUUID(), transferId = randomUUID(), afterTransferId = randomUUID(), replacementId = randomUUID();
		const historyIds: string[] = [], reuseId = randomUUID(), reuseFreshId = randomUUID();
		try {
			if ((await authPool.query("SELECT 1 FROM inspection_consent_publications WHERE kind = 'inspection' LIMIT 1")).rowCount) skip();
			const cookies: string[] = [];
			for (const role of ['cs', 'cs', 'finance', 'admin', 'customer_tablet', 'customer_tablet'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const account = await auth.api.createUser({ body: { email, password, name: 'Consent Request Test', role } }); accounts.push(account.user.id);
				const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				cookies.push(response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; '));
			}
			await authPool.query('INSERT INTO inspection_consent_drafts (id,body,created_by) VALUES ($1,$2,$3)', [draft, 'Naskah contoh, bukan persetujuan.', accounts[0]]);
			await authPool.query('INSERT INTO inspection_consent_publications (id,draft_id,body,published_by) VALUES ($1,$2,$3,$4)', [publication, draft, 'Naskah contoh, bukan persetujuan.', accounts[0]]);
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 2; i++) {
				await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2)", [tickets[i], number + i]);
				await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [tickets[i], accounts[i]]);
				await authPool.query('INSERT INTO service_items (id,ticket_id,description) VALUES ($1,$2,$3)', [items[i], tickets[i], `Barang contoh ${i}`]);
				await authPool.query('INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by) VALUES ($1,$2,$3,$4)', [desks[i], tickets[i], `Uji ${desks[i]}`, accounts[i]]);
			}
			// Each desk tablet signs in with its own account; the server derives its device token.
			const token = tabletToken(accounts[4]);
			await connectTablet(authPool, desks[0], token, accounts[0]);
			const otherToken = tabletToken(accounts[5]);
			await connectTablet(authPool, desks[1], otherToken, accounts[1]);
			const signature = JSON.stringify([[[100, 200], [300, 220], [500, 180]]]);
			const input = { id, ticketId: tickets[0], itemId: items[0], publicationId: publication, action: 'Pengujian contoh' };
			expect(await inspectionConsentContext(authPool, tickets[0], accounts[1])).toBeNull();
			await expect(createInspectionConsentRequest(authPool, accounts[1], input)).rejects.toThrow();
			await expect(createInspectionConsentRequest(authPool, accounts[0], { ...input, itemId: items[1] })).rejects.toThrow();
			await expect(createInspectionConsentRequest(authPool, accounts[0], { ...input, publicationId: randomUUID() })).rejects.toThrow();
			const query = 'mutation($id: ID!, $ticketId: ID!, $itemId: ID!, $publicationId: ID!, $action: String!) { createInspectionConsentRequest(id: $id, ticketId: $ticketId, itemId: $itemId, publicationId: $publicationId, action: $action) { id } }';
			const request = async (cookie: string) => (await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables: input }) })).json();
			for (const cookie of ['', cookies[2], cookies[1]]) expect((await request(cookie)).errors).toBeDefined();
			expect((await request(cookies[0])).data.createInspectionConsentRequest).toEqual({ id });
			expect((await request(cookies[0])).data.createInspectionConsentRequest).toEqual({ id });
			await expect(createInspectionConsentRequest(authPool, accounts[0], { ...input, action: 'Berbeda' })).rejects.toThrow();
			expect((await customerView(authPool, token)).inspection_consent_request).toEqual({ id, item_description: 'Barang contoh 0', action_description: 'Pengujian contoh', body: 'Naskah contoh, bukan persetujuan.', decision: null });
			expect((await customerView(authPool, otherToken)).inspection_consent_request).toBeNull();
			await expect(decideInspectionConsent(authPool, otherToken, id, 'agree', signature)).rejects.toThrow();
			await expect(decideInspectionConsent(authPool, token, id, 'invalid')).rejects.toThrow();
			const submit = (device: string | undefined, requestId: string, decision: string) => {
				const body = new URLSearchParams({ requestId, decision });
				const cookie = device === token ? cookies[4] : device === otherToken ? cookies[5] : '';
				return actions.decide!({ request: new Request('http://localhost/pelanggan?/decide', { method: 'POST', body, headers: { cookie } }) } as any);
			};
			expect(await submit(undefined, id, 'decline')).toMatchObject({ status: 400 });
			expect(await submit(otherToken, id, 'decline')).toMatchObject({ status: 400 });
			await expect(submit(token, id, 'decline')).rejects.toMatchObject({ status: 303, location: '/pelanggan' });
			await expect(submit(token, id, 'decline')).rejects.toMatchObject({ status: 303, location: '/pelanggan' });
			expect(await submit(token, id, 'agree')).toMatchObject({ status: 400 });
			await decideInspectionConsent(authPool, token, id, 'decline');
			await expect(decideInspectionConsent(authPool, token, id, 'agree', signature)).rejects.toThrow();
			expect((await customerView(authPool, token)).inspection_consent_request.decision).toBe('decline');
			expect((await inspectionConsentContext(authPool, tickets[0], accounts[0])).request.decision).toBe('decline');
			// Each item says where its answer stands, from its newest request.
			expect((await inspectionConsentContext(authPool, tickets[0], accounts[0])).items).toContainEqual({ item_id: input.itemId, status: 'decline' });
			expect(await resolveInspectionConsentRequest(authPool, accounts[0], id, tickets[0])).toBe('saved');
			const race = await Promise.allSettled([createInspectionConsentRequest(authPool, accounts[0], { ...input, id: raceId }), resolveInspectionConsentRequest(authPool, accounts[0], raceId, tickets[0])]);
			if (race[1].status !== 'fulfilled') throw race[1].reason;
			expect(race[1].value).toBe(race[0].status === 'fulfilled' ? 'saved' : 'cancelled');
			await createInspectionConsentRequest(authPool, accounts[0], { ...input, id: nextId });
			await expect(decideInspectionConsent(authPool, token, id, 'decline')).rejects.toThrow();
			// Agreeing needs a real signature, on the tablet form as well.
			await expect(decideInspectionConsent(authPool, token, nextId, 'agree')).rejects.toThrow('Signature required');
			await expect(decideInspectionConsent(authPool, token, nextId, 'agree', '[[[0,0],[10,0]]]')).rejects.toThrow('Signature required');
			expect(await submit(token, nextId, 'agree')).toMatchObject({ status: 400, data: { message: expect.stringContaining('Bubuhkan tanda tangan') } });
			await decideInspectionConsent(authPool, token, nextId, 'agree', signature);
			expect(JSON.parse((await inspectionConsentContext(authPool, tickets[0], accounts[0])).request.signature)).toEqual(JSON.parse(signature));
			expect(JSON.parse((await inspectionConsentHistory(authPool, tickets[0], accounts[0], null)).entries[0].signature)).toEqual(JSON.parse(signature));
			expect((await customerView(authPool, token)).inspection_consent_request.decision).toBe('agree');
			// One signature per session (owner, 2026-12-24): the next request on the same tablet may be agreed with the
			// signature already drawn there; the server copies it, and another tablet never sees or uses it.
			expect(JSON.parse((await customerView(authPool, token)).session_signature)).toEqual(JSON.parse(signature));
			expect((await customerView(authPool, otherToken)).session_signature).toBeNull();
			await createInspectionConsentRequest(authPool, accounts[0], { ...input, id: reuseId });
			await expect(decideInspectionConsent(authPool, otherToken, reuseId, 'agree', 'session')).rejects.toThrow();
			await decideInspectionConsent(authPool, token, reuseId, 'agree', 'session');
			expect(JSON.parse((await inspectionConsentContext(authPool, tickets[0], accounts[0])).request.signature)).toEqual(JSON.parse(signature));
			for (let i = 0; i < 10; i++) { const historyId = randomUUID(); historyIds.push(historyId); await createInspectionConsentRequest(authPool, accounts[0], { ...input, id: historyId }); }
			const page = await inspectionConsentHistory(authPool, tickets[0], accounts[0], null);
			expect(page.entries).toHaveLength(10);
			expect(page.nextCursor).toBeTruthy();
			const older = await inspectionConsentHistory(authPool, tickets[0], accounts[0], page.nextCursor);
			expect(older.entries).toEqual(expect.arrayContaining([expect.objectContaining({ id, decision: 'decline', body: 'Naskah contoh, bukan persetujuan.' }), expect.objectContaining({ id: nextId, decision: 'agree' })]));
			expect((await inspectionConsentHistory(authPool, tickets[0], accounts[1], null)).entries).toEqual([]);
			expect((await inspectionConsentHistory(authPool, tickets[1], accounts[1], page.nextCursor)).entries).toEqual([]);
			await expect(inspectionConsentHistory(authPool, tickets[0], accounts[0], 'invalid')).rejects.toThrow();
			const historyQuery = 'query($ticketId: ID!) { inspectionConsentHistory(ticketId: $ticketId) { entries { id body } } }';
			const getHistory = async (cookie: string) => (await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ query: historyQuery, variables: { ticketId: tickets[0] } }) })).json();
			for (const cookie of ['', cookies[2]]) expect((await getHistory(cookie)).errors).toBeDefined();
			expect((await getHistory(cookies[1])).data.inspectionConsentHistory.entries).toEqual([]);
			expect((await getHistory(cookies[0])).data.inspectionConsentHistory.entries).toHaveLength(10);
			await authPool.query('UPDATE service_sessions SET owner_id=$2 WHERE ticket_id=$1', [tickets[0], accounts[1]]);
			expect((await inspectionConsentHistory(authPool, tickets[0], accounts[0], null)).entries).toEqual([]);
			expect((await inspectionConsentHistory(authPool, tickets[0], accounts[1], null)).entries).toHaveLength(10);
			await authPool.query('UPDATE service_sessions SET owner_id=$2 WHERE ticket_id=$1', [tickets[0], accounts[0]]);
			const freshToken = randomBytes(32).toString('base64url');
			await connectTablet(authPool, desks[0], freshToken, accounts[0]);
			await expect(decideInspectionConsent(authPool, token, id, 'decline')).rejects.toThrow();
			await expect(decideInspectionConsent(authPool, freshToken, id, 'decline')).rejects.toThrow();
			expect(await customerView(authPool, token)).toBeNull();
			expect((await customerView(authPool, freshToken)).inspection_consent_request).toBeNull();
			// A newly paired tablet has no signature of its own yet, so it cannot reuse the old tablet's.
			expect((await customerView(authPool, freshToken)).session_signature).toBeNull();
			await createInspectionConsentRequest(authPool, accounts[0], { ...input, id: reuseFreshId });
			await expect(decideInspectionConsent(authPool, freshToken, reuseFreshId, 'agree', 'session')).rejects.toThrow('Signature required');
			await createInspectionConsentRequest(authPool, accounts[0], { ...input, id: simultaneousId });
			const competing = await Promise.allSettled([decideInspectionConsent(authPool, freshToken, simultaneousId, 'agree', signature), decideInspectionConsent(authPool, freshToken, simultaneousId, 'decline')]);
			expect(competing.filter(result => result.status === 'fulfilled')).toHaveLength(1);
			const chosen = (await customerView(authPool, freshToken)).inspection_consent_request.decision;
			expect(chosen).toBe(competing[0].status === 'fulfilled' ? 'agree' : 'decline');
			await createInspectionConsentRequest(authPool, accounts[0], { ...input, id: transferRequestId });
			const transferQuery = 'mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { transferServiceSession(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) { id } }';
			const transfer = async () => (await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { cookie: cookies[3], 'content-type': 'application/json' }, body: JSON.stringify({ query: transferQuery, variables: { id: transferId, ticketId: tickets[0], previousOwnerId: accounts[0], newOwnerId: accounts[1], expectedVersion: 0 } }) })).json();
			const concurrent = await Promise.allSettled([decideInspectionConsent(authPool, freshToken, transferRequestId, 'agree', signature), transfer()]);
			if (concurrent[1].status !== 'fulfilled') throw concurrent[1].reason;
			expect(concurrent[1].value.data.transferServiceSession.id).toBe(transferId);
			expect(await customerView(authPool, freshToken)).toBeNull();
			await expect(decideInspectionConsent(authPool, freshToken, transferRequestId, 'agree', signature)).rejects.toThrow();
			expect((await inspectionConsentHistory(authPool, tickets[0], accounts[0], null)).entries).toEqual([]);
			const transferredHistory = await inspectionConsentHistory(authPool, tickets[0], accounts[1], null);
			expect(transferredHistory.entries.find((entry: { id: string }) => entry.id === transferRequestId).decision).toBe(concurrent[0].status === 'fulfilled' ? 'agree' : null);
			expect((await authPool.query('SELECT 1 FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [tickets[0]])).rowCount).toBe(0);
			const transferredToken = randomBytes(32).toString('base64url');
			await assignDesk(authPool, tickets[0], accounts[1], transferredDesk, `Meja ${randomUUID().slice(0, 8)}`);
			await connectTablet(authPool, transferredDesk, transferredToken, accounts[1]);
			expect((await customerView(authPool, transferredToken)).inspection_consent_request).toBeNull();
			await createInspectionConsentRequest(authPool, accounts[1], { ...input, id: afterTransferId });
			expect((await customerView(authPool, transferredToken)).inspection_consent_request.id).toBe(afterTransferId);
			const replaceRace = await Promise.allSettled([decideInspectionConsent(authPool, transferredToken, afterTransferId, 'decline'), createInspectionConsentRequest(authPool, accounts[1], { ...input, id: replacementId })]);
			expect(replaceRace[1].status).toBe('fulfilled');
			expect((await customerView(authPool, transferredToken)).inspection_consent_request).toMatchObject({ id: replacementId, decision: null });
			await expect(decideInspectionConsent(authPool, transferredToken, afterTransferId, 'decline')).rejects.toThrow();
			const finalHistory = await inspectionConsentHistory(authPool, tickets[0], accounts[1], null);
			expect(finalHistory.entries.find((entry: { id: string }) => entry.id === afterTransferId).decision).toBe(replaceRace[0].status === 'fulfilled' ? 'decline' : null);
		} finally {
			if (accounts[0] && accounts[1]) await authPool.query('UPDATE service_sessions SET owner_id=$2 WHERE ticket_id=$1 AND owner_id=$3', [tickets[0], accounts[0], accounts[1]]);
			for (const requestId of [id, raceId, nextId, reuseId, reuseFreshId, simultaneousId, transferRequestId, afterTransferId, replacementId, ...historyIds]) {
				await authPool.query('DELETE FROM inspection_consent_decisions WHERE request_id=$1', [requestId]);
				await authPool.query('DELETE FROM inspection_consent_request_cancellations WHERE id=$1 AND actor_id=$2', [requestId, accounts[0] ?? '']);
				await authPool.query('DELETE FROM inspection_consent_requests WHERE id=$1 AND ticket_id=$2 AND created_by = ANY($3::text[])', [requestId, tickets[0], accounts]);
			}
			await authPool.query('DELETE FROM session_transfer_events WHERE id=$1 AND ticket_id=$2 AND actor_id=$3', [transferId, tickets[0], accounts[3] ?? '']);
			// The desk the new owner placed the session at after the transfer.
			await authPool.query('DELETE FROM customer_pairings WHERE desk_assignment_id=$1', [transferredDesk]);
			await authPool.query('DELETE FROM service_desk_assignments WHERE id=$1 AND ticket_id=$2', [transferredDesk, tickets[0]]);
			for (let i = 0; i < 2; i++) {
				await authPool.query('DELETE FROM customer_pairings WHERE desk_assignment_id=$1', [desks[i]]);
				await authPool.query('DELETE FROM service_desk_assignments WHERE id=$1 AND assigned_by=$2', [desks[i], accounts[i] ?? '']);
				await authPool.query('DELETE FROM service_items WHERE id=$1 AND ticket_id=$2', [items[i], tickets[i]]);
				await authPool.query('DELETE FROM service_sessions WHERE ticket_id=$1 AND owner_id=$2', [tickets[i], accounts[i] ?? '']);
				await authPool.query('DELETE FROM queue_tickets WHERE id=$1', [tickets[i]]);
			}
			await authPool.query('DELETE FROM inspection_consent_publications WHERE id=$1 AND published_by=$2', [publication, accounts[0] ?? '']);
			await authPool.query('DELETE FROM inspection_consent_drafts WHERE id=$1 AND created_by=$2', [draft, accounts[0] ?? '']);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id=$1', [account]);
		}
	}, 30000);
});
