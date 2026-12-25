import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { callTicket, issueTicket as issueQueueTicket, publicQueueAudio, publicQueueDisplay, recallTicket } from './queue';
import { cancelWaitingTestTickets, removeTestDesks } from './test-ticket-cleanup';
const testDesks = new Set<string>();
import { openServiceSession, saveTransactionIntent } from './service-session';
import { openDraftOrder } from './order-drafts';
import { addServiceItem } from './service-items';
import { adjustStock, createStockItem } from './manual-stock';
import { addInspectionNote } from './inspection';
import { removeServiceItem } from './item-removal';
import { connectTablet, customerView, tabletToken } from './customer-pairing';
import { assignDesk, releaseDesk, renameDesk, selectMyDesk, setDeskTablet } from './service-desks';
import { transferSession } from './session-transfer';
import { getItemPhoto, resolvePhotoRequest, saveItemPhoto } from './item-photos';
import { getNote, saveNote } from './temporary-signed-notes';
import { load as loadTicket } from '../../routes/admin/antrean/tiket/[id]/+page.server';
import { load as loadKiosk } from '../../routes/kios/+page.server';
import { GET as kioskState } from '../../routes/kios/state/+server';
import { load as loadAdminLayout } from '../../routes/admin/+layout.server';
import { GET as customerState } from '../../routes/pelanggan/state/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

// Every number this file issues is tracked so the ones left waiting are cancelled afterwards.
const issuedTickets = new Set<string>();
const issueTicket: typeof issueQueueTicket = (pool, id, ...rest) => { issuedTickets.add(id); return issueQueueTicket(pool, id, ...rest); };

async function graphql(query: string, variables: Record<string, unknown> = {}, cookie = '') {
	if (/\bissue(Kiosk)?Ticket\(/.test(query) && typeof variables.id === 'string') issuedTickets.add(variables.id);
	const response = await yoga.fetch('http://localhost:5173/api/graphql', {
		method: 'POST',
		headers: { 'content-type': 'application/json', cookie },
		body: JSON.stringify({ query, variables })
	});
	return response.json();
}

// A CS calls only from a desk of their own.
async function giveDesk(cookie: string) {
	const user = (await auth.api.getSession({ headers: new Headers({ cookie }) }))!.user.id, deskId = randomUUID();
	await authPool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [deskId, `Meja ${deskId.slice(0, 8)}`, user]);
	testDesks.add(deskId);
	await selectMyDesk(authPool, user, deskId);
}

async function signIn(role: 'admin' | 'cs' | 'finance' | 'kiosk' | 'customer_tablet') {
	const email = `${randomUUID()}@example.test`;
	const password = `${randomUUID()}-${randomUUID()}`;
	await auth.api.createUser({ body: { email, password, name: 'GraphQL Test', role } });
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

async function moveTicketToPast(id: string) {
	const result = await authPool.query(`UPDATE queue_tickets t SET service_date = (
		SELECT date '1900-01-01' - days FROM generate_series(0, 365000) AS days
		WHERE NOT EXISTS (SELECT 1 FROM queue_tickets existing WHERE existing.service_date = date '1900-01-01' - days AND existing.lane = t.lane AND existing.number = t.number)
		LIMIT 1) WHERE t.id = $1 RETURNING service_date::text AS service_date`, [id]);
	return result.rows[0].service_date;
}

describe.skipIf(!local)('queue GraphQL access', () => {
	afterAll(async () => { await cancelWaitingTestTickets(authPool, issuedTickets); await removeTestDesks(authPool, testDesks); await authPool.end(); });
	it('rejects old owner writes waiting behind an ownership change', async () => {
		const oldCookie = await signIn('cs'), nextCookie = await signIn('cs');
		const oldUser = await auth.api.getSession({ headers: new Headers({ cookie: oldCookie }) });
		const nextUser = await auth.api.getSession({ headers: new Headers({ cookie: nextCookie }) });
		const ticketId = randomUUID(), itemId = randomUUID(), deskId = randomUUID();
		await issueTicket(authPool, ticketId, 'lm');
		await callTicket(authPool, ticketId, oldUser!.user.id);
		await openServiceSession(authPool, ticketId, oldUser!.user.id);
		await addServiceItem(authPool, ticketId, oldUser!.user.id, itemId, 'Barang uji', null, 'rm-3-5');
		await saveTransactionIntent(authPool, ticketId, oldUser!.user.id, 'customer_sells', 0);
		await assignDesk(authPool, ticketId, oldUser!.user.id, deskId, `Meja ${randomUUID().slice(0, 8)}`);
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('UPDATE service_sessions SET owner_id = $2 WHERE ticket_id = $1', [ticketId, nextUser!.user.id]);
			const newItem = randomUUID(), actor = oldUser!.user.id;
			let settled = 0;
			const operations = [
				addServiceItem(authPool, ticketId, actor, newItem, 'Tidak boleh tersimpan'),
				addInspectionNote(authPool, ticketId, actor, { id: randomUUID(), itemId, phase: 'initial', kind: 'magnet', status: 'pending', note: '' }),
				openDraftOrder(authPool, ticketId, actor),
				assignDesk(authPool, ticketId, actor, randomUUID(), `Meja ${randomUUID().slice(0, 8)}`),
				releaseDesk(authPool, ticketId, actor, deskId),
				saveItemPhoto(authPool, ticketId, actor, itemId, randomUUID(), 'image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
				resolvePhotoRequest(authPool, ticketId, actor, itemId, randomUUID())
			];
			const requests = Promise.allSettled(operations.map((operation) => operation.finally(() => { settled++; })));
			await new Promise((resolve) => setTimeout(resolve, 100));
			expect(settled).toBe(0);
			await client.query('COMMIT');
			expect((await requests).map((result) => result.status)).toEqual(Array(7).fill('rejected'));
			expect((await authPool.query('SELECT 1 FROM service_items WHERE id = $1', [newItem])).rowCount).toBe(0);
		} finally { await client.query('ROLLBACK'); client.release(); }
	}, 30000);
	it('transfers a session only by admin, revokes the paired tablet and preserves the draft', async () => {
		const admin = await signIn('admin'), first = await signIn('cs'), second = await signIn('cs'), finance = await signIn('finance'), disabled = await signIn('cs'), kiosk = await signIn('kiosk');
		const a = await auth.api.getSession({ headers: new Headers({ cookie: first }) });
		const b = await auth.api.getSession({ headers: new Headers({ cookie: second }) });
		const financeUser = await auth.api.getSession({ headers: new Headers({ cookie: finance }) });
		const disabledUser = await auth.api.getSession({ headers: new Headers({ cookie: disabled }) });
		await authPool.query('UPDATE "user" SET banned = true WHERE id = $1', [disabledUser!.user.id]);
		const ticketId = randomUUID(), deskId = randomUUID(), itemId = randomUUID(), secondItemId = randomUUID();
		const issued = (await graphql('mutation($id: ID!, $lane: QueueLane!) { issueKioskTicket(id: $id, lane: $lane, callName: "Bu Uji") { id service_date number } }', { id: ticketId, lane: 'lm' }, kiosk)).data.issueKioskTicket;
		await callTicket(authPool, ticketId, a!.user.id);
		await openServiceSession(authPool, ticketId, a!.user.id);
		await addServiceItem(authPool, ticketId, a!.user.id, itemId, 'Barang uji alih', null, 'rm-3-5');
		await addServiceItem(authPool, ticketId, a!.user.id, secondItemId, 'Barang uji kedua', null, 'rm-3-5');
		const inspectionId = randomUUID(), photoId = randomUUID();
		await addInspectionNote(authPool, ticketId, a!.user.id, { id: inspectionId, itemId, phase: 'initial', kind: 'xrf', status: 'pending', note: 'Menunggu alat' });
		const photoBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		await saveItemPhoto(authPool, ticketId, a!.user.id, itemId, photoId, 'image/png', photoBytes);
		const noteId = randomUUID(), noteBytes = Buffer.from('%PDF-1.7 synthetic');
		await saveNote(authPool, ticketId, a!.user.id, noteId, 'application/pdf', noteBytes);
		await saveTransactionIntent(authPool, ticketId, a!.user.id, 'customer_sells', 0);
		const draft = await openDraftOrder(authPool, ticketId, a!.user.id);
		const queueAccessQuery = '{ todayTicketPage { tickets { id can_open_service can_start_service can_change_absence } } }';
		const ticketAccess = async (cookie: string) => (await graphql(queueAccessQuery, {}, cookie)).data.todayTicketPage.tickets.find((ticket: { id: string }) => ticket.id === ticketId);
		expect(await ticketAccess(first)).toMatchObject({ can_open_service: true, can_start_service: true, can_change_absence: false });
		expect(await ticketAccess(second)).toMatchObject({ can_open_service: false, can_start_service: false });
		const draftReview = 'query($ticketId: ID!) { draftOrderReview(ticketId: $ticketId) { id intent items { id description inspections { phase kind status } } } }';
		const expectedReview = { id: draft.id, intent: 'customer_sells', items: [{ id: itemId, description: 'Barang uji alih', inspections: [{ phase: 'initial', kind: 'xrf', status: 'pending' }] }, { id: secondItemId, description: 'Barang uji kedua', inspections: [] }] };
		expect((await graphql(draftReview, { ticketId }, first)).data.draftOrderReview).toEqual(expectedReview);
		expect((await graphql(draftReview, { ticketId }, second)).data.draftOrderReview).toBeNull();
		await assignDesk(authPool, ticketId, a!.user.id, deskId, `Alih ${randomUUID().slice(0, 8)}`);
		const token = randomBytes(32).toString('base64url');
		await connectTablet(authPool, deskId, token, a!.user.id);
		const otherTicket = randomUUID(), otherDesk = randomUUID();
		await issueTicket(authPool, otherTicket, 'perhiasan');
		await callTicket(authPool, otherTicket, b!.user.id);
		await openServiceSession(authPool, otherTicket, b!.user.id);
		await assignDesk(authPool, otherTicket, b!.user.id, otherDesk, `Lain ${randomUUID().slice(0, 8)}`);
		const otherToken = randomBytes(32).toString('base64url');
		await connectTablet(authPool, otherDesk, otherToken, b!.user.id);
		const mutation = 'mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { transferServiceSession(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) { id ticket_id previous_owner_id new_owner_id actor_id created_at } }';
		const vars = { id: randomUUID(), ticketId, previousOwnerId: a!.user.id, newOwnerId: b!.user.id, expectedVersion: 1 };
		for (const cookie of ['', first, second, finance]) expect((await graphql(mutation, vars, cookie)).errors).toBeDefined();
		const search = 'query($date: String!, $lane: QueueLane!, $number: Int!) { adminTransferSession(date: $date, lane: $lane, number: $number) { ticket_id owner_id intake_version } }';
		const searchVars = { date: issued.service_date, lane: 'lm', number: issued.number };
		for (const cookie of ['', first, finance]) expect((await graphql(search, searchVars, cookie)).errors).toBeDefined();
		expect((await graphql(search, searchVars, admin)).data.adminTransferSession).toEqual({ ticket_id: ticketId, owner_id: a!.user.id, intake_version: 1 });
		// The recipient list holds active CS accounts only, for admins only.
		const recipients = '{ adminTransferRecipients { id name email } }';
		for (const cookie of ['', first, finance]) expect((await graphql(recipients, {}, cookie)).errors).toBeDefined();
		const recipientIds = (await graphql(recipients, {}, admin)).data.adminTransferRecipients.map((recipient: { id: string }) => recipient.id);
		expect(recipientIds).toEqual(expect.arrayContaining([a!.user.id, b!.user.id]));
		expect(recipientIds).not.toContain(financeUser!.user.id);
		expect(recipientIds).not.toContain(disabledUser!.user.id);
		expect((await graphql(mutation, { ...vars, id: randomUUID(), newOwnerId: financeUser!.user.id }, admin)).errors).toBeDefined();
		expect((await graphql(mutation, { ...vars, id: randomUUID(), newOwnerId: disabledUser!.user.id }, admin)).errors).toBeDefined();
		const resolve = 'mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { resolveSessionTransfer(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) }';
		const cancelled = randomUUID();
		expect((await graphql(resolve, { ...vars, id: cancelled }, first)).errors).toBeDefined();
		expect((await graphql(resolve, { ...vars, id: cancelled }, admin)).data.resolveSessionTransfer).toBe('cancelled');
		expect((await graphql(resolve, { ...vars, id: cancelled }, admin)).data.resolveSessionTransfer).toBe('cancelled');
		expect((await graphql(mutation, { ...vars, id: cancelled }, admin)).errors).toBeDefined();
		const result = (await graphql(mutation, vars, admin)).data.transferServiceSession;
		expect(result).toMatchObject({ id: vars.id, ticket_id: ticketId, previous_owner_id: a!.user.id, new_owner_id: b!.user.id });
		expect((await graphql(mutation, vars, admin)).data.transferServiceSession).toEqual(result);
		expect((await graphql(resolve, vars, admin)).data.resolveSessionTransfer).toBe('saved');
		expect((await graphql(mutation, { ...vars, newOwnerId: a!.user.id }, admin)).errors).toBeDefined();
		expect(await customerView(authPool, token)).toBeNull();
		expect(await customerView(authPool, otherToken)).toMatchObject({ lane: 'perhiasan' });
		await expect(addServiceItem(authPool, ticketId, a!.user.id, randomUUID(), 'Tidak diizinkan')).rejects.toThrow();
		expect(await getItemPhoto(authPool, ticketId, a!.user.id, photoId)).toBeNull();
		expect((await getItemPhoto(authPool, ticketId, b!.user.id, photoId)).content).toEqual(photoBytes);
		expect(await getNote(authPool, ticketId, a!.user.id, noteId)).toBeNull();
		expect((await getNote(authPool, ticketId, b!.user.id, noteId)).content).toEqual(noteBytes);
		const pendingQuery = '{ myPendingInspections { inspections { id } } }';
		expect((await graphql(pendingQuery, {}, first)).data.myPendingInspections.inspections).toEqual([]);
		expect((await graphql(pendingQuery, {}, second)).data.myPendingInspections.inspections).toContainEqual({ id: inspectionId });
		expect(await openServiceSession(authPool, ticketId, b!.user.id)).toMatchObject({ ticket_id: ticketId });
		expect(await openDraftOrder(authPool, ticketId, b!.user.id)).toEqual(draft);
		expect(await ticketAccess(first)).toMatchObject({ can_open_service: true, can_start_service: false, can_change_absence: false });
		expect(await ticketAccess(second)).toMatchObject({ can_open_service: false, can_start_service: true, can_change_absence: false });
		expect((await graphql(draftReview, { ticketId }, first)).data.draftOrderReview).toBeNull();
		expect((await graphql(draftReview, { ticketId }, second)).data.draftOrderReview).toEqual(expectedReview);
		await addInspectionNote(authPool, ticketId, b!.user.id, { id: randomUUID(), itemId, phase: 'initial', kind: 'xrf', status: 'recorded', note: 'Hasil uji', purity_percent: '75.1234' });
		expect((await graphql(pendingQuery, {}, second)).data.myPendingInspections.inspections).not.toContainEqual({ id: inspectionId });
		// The transfer released the previous CS's desk; the new CS shows the session at their own desk.
		expect((await authPool.query('SELECT 1 FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [ticketId])).rowCount).toBe(0);
		const nextToken = randomBytes(32).toString('base64url'), nextDesk = randomUUID();
		await assignDesk(authPool, ticketId, b!.user.id, nextDesk, `Meja ${randomUUID().slice(0, 8)}`);
		await connectTablet(authPool, nextDesk, nextToken, b!.user.id);
		const resumedView = await customerView(authPool, nextToken);
		expect(resumedView.items.map((item: { description: string }) => item.description)).toEqual(['Barang uji alih', 'Barang uji kedua']);
		expect(resumedView.items[0].inspections).toContainEqual(expect.objectContaining({ kind: 'xrf', status: 'recorded', purity_percent: '75.1234' }));
		// A check waiting with a reason is put off ("Ditunda" on the tablet), one without a reason is under way; the reason stays internal.
		await addInspectionNote(authPool, ticketId, b!.user.id, { id: randomUUID(), itemId, phase: 'initial', kind: 'weight', status: 'pending', note: 'Sertifikat diambil pelanggan' });
		await addInspectionNote(authPool, ticketId, b!.user.id, { id: randomUUID(), itemId, phase: 'initial', kind: 'pmv', status: 'pending', note: '' });
		const waiting = (await customerView(authPool, nextToken)).items[0].inspections as Record<string, unknown>[];
		expect(waiting.find((entry) => entry.kind === 'weight')).toMatchObject({ status: 'pending', deferred: true });
		expect(waiting.find((entry) => entry.kind === 'pmv')).toMatchObject({ status: 'pending', deferred: false });
		expect(JSON.stringify(waiting)).not.toContain('Sertifikat diambil pelanggan');
		const history = await graphql('query($ticketId: ID!) { adminTransferHistory(ticketId: $ticketId) { id actor_name previous_owner_name new_owner_name } }', { ticketId }, admin);
		expect(history.data.adminTransferHistory).toHaveLength(1);
		expect(history.data.adminTransferHistory[0].id).toBe(vars.id);
		const back = { id: randomUUID(), ticketId, previousOwnerId: b!.user.id, newOwnerId: a!.user.id, expectedVersion: 2 };
		expect((await graphql(mutation, back, admin)).data.transferServiceSession.id).toBe(back.id);
		expect((await graphql(mutation, { ...vars, id: randomUUID() }, admin)).errors).toBeDefined();
		expect(await customerView(authPool, nextToken)).toBeNull();
		const lateToken = randomBytes(32).toString('base64url'), lateDesk = randomUUID();
		await assignDesk(authPool, ticketId, a!.user.id, lateDesk, `Meja ${randomUUID().slice(0, 8)}`);
		await connectTablet(authPool, lateDesk, lateToken, a!.user.id);
		expect(await customerView(authPool, lateToken)).toMatchObject({ lane: 'lm' });
		const concurrent = [randomUUID(), randomUUID()].map((id) => ({ ...vars, id, expectedVersion: 3 }));
		const outcomes = await Promise.all(concurrent.map((input) => graphql(mutation, input, admin)));
		expect(outcomes.filter((outcome) => outcome.data?.transferServiceSession)).toHaveLength(1);
		expect(outcomes.filter((outcome) => outcome.errors)).toHaveLength(1);
		expect(await customerView(authPool, lateToken)).toBeNull();
		expect(await customerView(authPool, otherToken)).toMatchObject({ lane: 'perhiasan' });
	}, 30000);
	it('limits kiosks to ticket issuance and retries the same request without duplicates', async () => {
		const kiosk = await signIn('kiosk');
		const cs = await signIn('cs');
		const finance = await signIn('finance');
		const request = (cookie: string) => new Request('http://localhost:5173/kios', { headers: { cookie } });
		await expect(loadKiosk({ request: request(kiosk), setHeaders: () => {} } as unknown as Parameters<typeof loadKiosk>[0])).resolves.toBeUndefined();
		for (const cookie of [cs, finance]) await expect(loadKiosk({ request: request(cookie), setHeaders: () => {} } as unknown as Parameters<typeof loadKiosk>[0])).rejects.toMatchObject({ status: 403 });
		await expect(loadKiosk({ request: request(''), setHeaders: () => {} } as unknown as Parameters<typeof loadKiosk>[0])).rejects.toMatchObject({ status: 303 });
		await expect(loadAdminLayout({ request: request(kiosk) } as unknown as Parameters<typeof loadAdminLayout>[0])).rejects.toMatchObject({ status: 403 });
		const id = randomUUID();
		const issue = 'mutation($id: ID!, $lane: QueueLane!, $callName: String) { issueKioskTicket(id: $id, lane: $lane, callName: $callName) { id number lane status call_name } }';
		for (const cookie of ['', cs, finance]) expect((await graphql(issue, { id, lane: 'lm', callName: 'Bu Rina' }, cookie)).errors).toBeDefined();
		// A new kiosk number needs the name to greet the customer by: missing, too long or with other characters is refused.
		for (const callName of [null, '   ', 'B'.repeat(31), 'Rina 123', '<b>Rina</b>']) expect((await graphql(issue, { id, lane: 'lm', callName }, kiosk)).errors).toBeDefined();
		const result = await Promise.all([graphql(issue, { id, lane: 'lm', callName: '  Bu   Rina ' }, kiosk), graphql(issue, { id, lane: 'lm', callName: 'Bu Rina' }, kiosk)]);
		expect(result[0].data.issueKioskTicket).toEqual(result[1].data.issueKioskTicket);
		// The kiosk never reads the name back.
		expect(result[0].data.issueKioskTicket).toMatchObject({ id, lane: 'lm', status: 'waiting', call_name: null });
		// A replay without the name (the kiosk lost it) returns the same number; another name is refused.
		expect((await graphql(issue, { id, lane: 'lm', callName: null }, kiosk)).data.issueKioskTicket).toEqual(result[0].data.issueKioskTicket);
		expect((await graphql(issue, { id, lane: 'lm', callName: 'Pak Budi' }, kiosk)).errors).toBeDefined();
		expect((await authPool.query('SELECT call_name FROM queue_tickets WHERE id = $1', [id])).rows[0].call_name).toBe('Bu Rina');
		// Staff see it to greet the customer; the TV does not get it, and the kiosk state does not return it.
		const page = (await graphql('query { todayTicketPage { tickets { id call_name } } }', {}, cs)).data.todayTicketPage.tickets;
		expect(page.find((ticket: { id: string }) => ticket.id === id)).toEqual({ id, call_name: 'Bu Rina' });
		expect(JSON.stringify(await publicQueueDisplay(authPool))).not.toContain('Bu Rina');
		const kioskStateBody = await (await kioskState({ request: new Request('http://localhost:5173/kios/state', { headers: { cookie: kiosk } }) } as Parameters<typeof kioskState>[0])).text();
		expect(kioskStateBody).toContain(id);
		expect(kioskStateBody).not.toContain('Rina');
		// Staff may not pass a name, and numbers staff issue carry none.
		expect((await graphql('mutation($id: ID!) { issueTicket(id: $id, lane: lm, callName: "Bu Rina") { id } }', { id: randomUUID() }, cs)).errors).toBeDefined();
		await expect(issueQueueTicket(authPool, randomUUID(), 'lm', undefined, 'Bu Rina')).rejects.toThrow('Invalid call name');
		expect((await graphql(issue, { id, lane: 'perhiasan' }, kiosk)).errors).toBeDefined();
		expect((await graphql('query { todayTickets { id } }', {}, kiosk)).errors).toBeDefined();
		expect((await graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id }, kiosk)).errors).toBeDefined();
		expect((await graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId: id }, kiosk)).errors).toBeDefined();
		await moveTicketToPast(id);
		expect((await graphql(issue, { id, lane: 'lm' }, kiosk)).errors).toBeDefined();
	}, 30000);
	it('exposes only queue numbers and statuses on the public display', async () => {
		const ticketId = randomUUID();
		await issueTicket(authPool, ticketId, 'lm');
		await callTicket(authPool, ticketId, 'display-test');
		const display = await publicQueueDisplay(authPool);
		// Which call is latest depends on tests running in parallel; queue-display.test.ts checks that in isolation.
		expect(display.some((row) => row.lane === 'lm' && row.status === 'called')).toBe(true);
		// A called row may add its desk, its recall count and whether its session has started; a waiting row may add how
		// many wait in its lane (tickets other tests issue today can be waiting); nothing else is public.
		for (const row of display) expect(Object.keys(row).sort()).toEqual([...(row.status === 'called' && 'desk' in row ? ['desk'] : []), ...(row.status === 'called' && 'in_service' in row ? ['in_service'] : []), 'lane', 'number', ...(row.status === 'called' && 'recalls' in row ? ['recalls'] : []), 'status', ...(row.status === 'waiting' && 'waiting_total' in row ? ['waiting_total'] : [])]);
		for (const lane of ['lm', 'perhiasan']) {
			expect(display.filter((row) => row.lane === lane && row.status === 'called').length).toBeLessThanOrEqual(1);
			expect(display.filter((row) => row.lane === lane && row.status === 'waiting').length).toBeLessThanOrEqual(5);
		}
	});
	it('announces a new desk assignment once on the TV audio feed with the desk label', async () => {
		const cs = await signIn('cs');
		const actor = (await auth.api.getSession({ headers: new Headers({ cookie: cs }) }))!.user.id;
		const ticketId = randomUUID();
		const ticket = await issueTicket(authPool, ticketId, 'lm');
		await callTicket(authPool, ticketId, actor);
		await openServiceSession(authPool, ticketId, actor);
		const baseline = (await publicQueueAudio(authPool, null)).cursor;
		const deskId = randomUUID();
		const label = `Meja ${randomUUID().slice(0, 8)}`;
		await assignDesk(authPool, ticketId, actor, deskId, label);
		await assignDesk(authPool, ticketId, actor, deskId, label);
		// Parallel tests may add more than one page of events, so read the feed until it is caught up.
		const readAll = async (after: string) => {
			const calls: Awaited<ReturnType<typeof publicQueueAudio>>['calls'] = [];
			let cursor = after;
			for (;;) {
				const page = await publicQueueAudio(authPool, cursor);
				calls.push(...page.calls); cursor = page.cursor;
				if (page.calls.length < 20) return { calls, cursor };
			}
		};
		const feed = await readAll(baseline);
		const announced = feed.calls.filter((call) => call.number === ticket.number && call.lane === 'lm');
		expect(announced).toHaveLength(1);
		expect(Object.keys(announced[0]).sort()).toEqual(['desk', 'id', 'lane', 'number']);
		expect(announced[0].desk).toBe(label);
		await releaseDesk(authPool, ticketId, actor, deskId);
		expect((await readAll(feed.cursor)).calls.filter((call) => call.number === ticket.number && call.lane === 'lm')).toEqual([]);
	}, 30000);
	it('calls a number once to the desk the CS works at; starting there adds no second announcement', async () => {
		const admin = await signIn('admin'), cs = await signIn('cs');
		const id = async (cookie: string) => (await auth.api.getSession({ headers: new Headers({ cookie }) }))!.user.id;
		const [adminId, actor] = [await id(admin), await id(cs)];
		const deskId = randomUUID(), label = `Meja ${randomUUID().slice(0, 8)}`;
		await authPool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [deskId, label, adminId]);
		testDesks.add(deskId);
		expect((await graphql('mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }', { deskId }, cs)).data.selectMyDesk.desk.id).toBe(deskId);
		const ticketId = randomUUID();
		const ticket = await issueTicket(authPool, ticketId, 'perhiasan');
		const baseline = (await publicQueueAudio(authPool, null)).cursor;
		const mine = async (after: string) => {
			const calls: Awaited<ReturnType<typeof publicQueueAudio>>['calls'] = [];
			let cursor = after;
			for (;;) {
				const page = await publicQueueAudio(authPool, cursor);
				calls.push(...page.calls); cursor = page.cursor;
				if (page.calls.length < 20) return { calls: calls.filter((call) => call.lane === 'perhiasan' && call.number === ticket.number), cursor };
			}
		};
		// The call returns and announces the CS's desk; a retried call neither changes nor repeats it.
		const call = 'mutation($id: ID!) { callTicket(id: $id) { id desk_label } }';
		expect((await graphql(call, { id: ticketId }, cs)).data.callTicket).toEqual({ id: ticketId, desk_label: label });
		expect((await graphql(call, { id: ticketId }, cs)).data.callTicket).toEqual({ id: ticketId, desk_label: label });
		const called = await mine(baseline);
		expect(called.calls.map((entry) => entry.desk)).toEqual([label]);
		// Starting the session places it at the same desk: nothing new is announced.
		expect((await graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId }, cs)).errors).toBeUndefined();
		expect((await authPool.query('SELECT desk_label FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [ticketId])).rows).toEqual([{ desk_label: label }]);
		const started = await mine(called.cursor);
		expect(started.calls).toEqual([]);
		// A recall names the desk the session is at.
		await recallTicket(authPool, ticketId, randomUUID(), actor);
		const recalled = await mine(started.cursor);
		expect(recalled.calls.map((entry) => entry.desk)).toEqual([label]);
		// Moving the session to another desk sends the customer elsewhere, so that one is announced.
		const otherDesk = `Meja ${randomUUID().slice(0, 8)}`;
		await authPool.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1 AND released_at IS NULL', [ticketId]);
		await assignDesk(authPool, ticketId, actor, randomUUID(), otherDesk);
		expect((await mine(recalled.cursor)).calls.map((entry) => entry.desk)).toEqual([otherDesk]);
	}, 30000);
	it('sends a called number to the desk its CS works at now and keeps that desk until the session starts', async () => {
		const admin = await signIn('admin'), csA = await signIn('cs'), csB = await signIn('cs');
		const id = async (cookie: string) => (await auth.api.getSession({ headers: new Headers({ cookie }) }))!.user.id;
		const [adminId, actorA] = [await id(admin), await id(csA)];
		const desks = [randomUUID(), randomUUID()], labels = desks.map(() => `Meja ${randomUUID().slice(0, 8)}`);
		for (const [index, deskId] of desks.entries()) {
			await authPool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [deskId, labels[index], adminId]);
			testDesks.add(deskId);
		}
		const select = (deskId: string | null, cookie: string) => graphql('mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }', { deskId }, cookie);
		const calledDesk = async (cookie: string, ticketId: string) =>
			(await graphql('{ myQueueDesk { active { ticket_id called_desk } } }', {}, cookie)).data.myQueueDesk.active.find((row: { ticket_id: string }) => row.ticket_id === ticketId)?.called_desk;
		expect((await select(desks[0], csA)).errors).toBeUndefined();
		const ticketId = randomUUID();
		const ticket = await issueTicket(authPool, ticketId, 'perhiasan');
		const baseline = (await publicQueueAudio(authPool, null)).cursor;
		const mine = async (after: string) => {
			const calls: Awaited<ReturnType<typeof publicQueueAudio>>['calls'] = [];
			let cursor = after;
			for (;;) {
				const page = await publicQueueAudio(authPool, cursor);
				calls.push(...page.calls); cursor = page.cursor;
				if (page.calls.length < 20) return { calls: calls.filter((call) => call.lane === 'perhiasan' && call.number === ticket.number), cursor };
			}
		};
		const call = 'mutation($id: ID!) { callTicket(id: $id) { id desk_label } }';
		expect((await graphql(call, { id: ticketId }, csA)).data.callTicket.desk_label).toBe(labels[0]);
		expect(await calledDesk(csA, ticketId)).toBe(labels[0]);
		// The customer is on the way to the caller's desk: another CS cannot take it over. (The error code reaches
		// clients in the app; under Vitest Yoga masks it, so the refusal is checked by its effect.)
		const holder = async (deskId: string) => (await authPool.query('SELECT user_id FROM cs_desk_selections WHERE desk_id = $1', [deskId])).rows[0]?.user_id;
		await expect(selectMyDesk(authPool, await id(csB), desks[0])).rejects.toThrow('Desk awaiting customer');
		expect((await select(desks[0], csB)).errors).toBeDefined();
		expect(await holder(desks[0])).toBe(actorA);
		// The caller moves desk: the dashboard, a retried call and a recall all send the customer to the new desk.
		expect((await select(desks[1], csA)).errors).toBeUndefined();
		expect(await calledDesk(csA, ticketId)).toBe(labels[1]);
		expect((await graphql(call, { id: ticketId }, csA)).data.callTicket.desk_label).toBe(labels[1]);
		const called = await mine(baseline);
		await recallTicket(authPool, ticketId, randomUUID(), actorA);
		const recalled = await mine(called.cursor);
		expect(recalled.calls.map((entry) => entry.desk)).toEqual([labels[1]]);
		// The desk the caller left is free again; the one the caller moved to is held.
		await expect(selectMyDesk(authPool, await id(csB), desks[1])).rejects.toThrow('Desk awaiting customer');
		expect(await holder(desks[1])).toBe(actorA);
		expect((await select(desks[0], csB)).errors).toBeUndefined();
		// Starting the session places it at the caller's current desk; that desk was already announced.
		const opened = await graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id unplaced_desk } }', { ticketId }, csA);
		expect(opened.data.openServiceSession).toEqual({ ticket_id: ticketId, unplaced_desk: null });
		expect((await authPool.query('SELECT desk_label FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [ticketId])).rows).toEqual([{ desk_label: labels[1] }]);
		expect((await mine(recalled.cursor)).calls).toEqual([]);
		expect(await calledDesk(csA, ticketId)).toBeNull();
		// A CS without a desk may not call; an administrator may, and the TV then names no desk.
		const second = randomUUID();
		await issueTicket(authPool, second, 'perhiasan');
		const csC = await signIn('cs');
		expect((await graphql(call, { id: second }, csC)).errors).toBeDefined();
		expect((await authPool.query('SELECT status FROM queue_tickets WHERE id = $1', [second])).rows[0].status).toBe('waiting');
		expect((await graphql(call, { id: second }, admin)).data.callTicket.desk_label).toBeNull();
		expect(await calledDesk(admin, second)).toBeNull();
		// Only a CS takes numbers automatically, and only from a desk.
		const ready = 'mutation { setQueueAvailability(accepting: true) { state accepting } }';
		for (const cookie of [admin, csC, await signIn('finance'), undefined]) expect((await graphql(ready, {}, cookie)).errors).toBeDefined();
		expect((await graphql('mutation { setQueueAvailability(accepting: false) { state accepting } }', {}, csB)).data.setQueueAvailability).toEqual({ state: 'paused', accepting: false });
		expect((await graphql('{ adminDeskStatuses { id state cs_name } }', {}, admin)).data.adminDeskStatuses).toEqual(expect.arrayContaining([expect.objectContaining({ id: desks[0], state: 'paused' })]));
		expect((await graphql('{ adminDeskStatuses { id } }', {}, csB)).errors).toBeDefined();
		await select(null, csB);
		await select(null, csA);
	}, 30000);
	it('reopens the same printable ticket without issuing a new number and denies Finance', async () => {
		const ticketId = randomUUID();
		const ticket = await issueTicket(authPool, ticketId, 'lm');
		const event = (role: string, id: string = ticketId) => ({ parent: async () => ({ user: { role } }), params: { id }, setHeaders: () => {} }) as unknown as Parameters<typeof loadTicket>[0];
		const before = await authPool.query('SELECT last_number FROM queue_counters WHERE service_date = $1 AND lane = $2', [ticket.service_date, ticket.lane]);
		expect(await loadTicket(event('cs'))).toEqual({ ticket: { lane: ticket.lane, number: ticket.number, service_date: ticket.service_date } });
		expect(await loadTicket(event('admin'))).toEqual(await loadTicket(event('cs')));
		await expect(loadTicket(event('finance'))).rejects.toMatchObject({ status: 403 });
		await expect(loadTicket(event('cs', 'bad-id'))).rejects.toMatchObject({ status: 404 });
		await expect(loadTicket(event('cs', randomUUID()))).rejects.toMatchObject({ status: 404 });
		const after = await authPool.query('SELECT last_number FROM queue_counters WHERE service_date = $1 AND lane = $2', [ticket.service_date, ticket.lane]);
		expect(after.rows).toEqual(before.rows);
	});
	it('restricts queue history and pages without losing events when new calls arrive', async () => {
		const cs = await signIn('cs');
		const finance = await signIn('finance');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: cs }) });
		const ticketId = randomUUID();
		await issueTicket(authPool, ticketId, 'lm');
		await callTicket(authPool, ticketId, actor!.user.id);
		for (let i = 0; i < 22; i++) await recallTicket(authPool, ticketId, randomUUID(), actor!.user.id);
		const query = 'query($ticketId: ID!, $after: ID) { queueHistory(ticketId: $ticketId, after: $after) { events { event_id action actor_name occurred_at } nextCursor } }';
		expect((await graphql(query, { ticketId })).errors).toBeDefined();
		expect((await graphql(query, { ticketId }, finance)).errors).toBeDefined();
		expect((await graphql(query, { ticketId: 'invalid' }, cs)).errors).toBeDefined();
		expect((await graphql(query, { ticketId, after: 'invalid' }, cs)).errors).toBeDefined();
		const first = (await graphql(query, { ticketId }, cs)).data.queueHistory;
		expect(first.events).toHaveLength(20);
		expect(first.nextCursor).toBeTruthy();
		await recallTicket(authPool, ticketId, randomUUID(), actor!.user.id);
		const second = (await graphql(query, { ticketId, after: first.nextCursor }, cs)).data.queueHistory;
		const combined = [...first.events, ...second.events];
		expect(combined).toHaveLength(23);
		expect(new Set(combined.map((event) => event.event_id)).size).toBe(23);
		expect(combined.filter((event) => event.action === 'call')).toHaveLength(1);
		expect(combined.every((event) => event.actor_name === 'GraphQL Test' && event.occurred_at.endsWith('Z'))).toBe(true);
		expect(second.nextCursor).toBeNull();
	}, 30000);
	it('records and restores absence safely and serializes against session opening', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const ticketId = randomUUID();
		const ticket = await issueTicket(authPool, ticketId, 'perhiasan');
		await callTicket(authPool, ticketId, actor!.user.id);
		const mutation = 'mutation($ticketId: ID!, $requestId: ID!, $action: AbsenceAction!) { setAbsence(ticketId: $ticketId, requestId: $requestId, action: $action) { id status } }';
		const accessQuery = '{ todayTicketPage { tickets { id can_change_absence } } }';
		const absenceAccess = async (cookie: string) => (await graphql(accessQuery, {}, cookie)).data.todayTicketPage.tickets.find((entry: { id: string }) => entry.id === ticketId).can_change_absence;
		expect(await absenceAccess(owner)).toBe(true);
		expect(await absenceAccess(other)).toBe(false);
		// The Antrean list says how often and how long ago a number not yet started was called, and marks the next number per lane.
		const progressQuery = '{ todayTicketPage { tickets { id lane status session_started recall_count called_seconds_ago is_next } } }';
		const progress = async () => (await graphql(progressQuery, {}, owner)).data.todayTicketPage.tickets;
		let listed = (await progress()).find((entry: { id: string }) => entry.id === ticketId);
		expect(listed).toMatchObject({ session_started: false, recall_count: 0, is_next: false });
		expect(listed.called_seconds_ago).toBeGreaterThanOrEqual(0);
		expect(listed.called_seconds_ago).toBeLessThan(60);
		await recallTicket(authPool, ticketId, randomUUID(), actor!.user.id);
		listed = (await progress()).find((entry: { id: string }) => entry.id === ticketId);
		expect(listed.recall_count).toBe(1);
		const page = await progress();
		for (const lane of ['lm', 'perhiasan']) {
			const next = page.filter((entry: { lane: string; is_next: boolean }) => entry.lane === lane && entry.is_next);
			expect(next.length).toBeLessThanOrEqual(1);
			expect(next.every((entry: { status: string }) => entry.status === 'waiting')).toBe(true);
		}
		const vars = { ticketId, requestId: randomUUID(), action: 'absent' };
		for (const cookie of ['', other, finance]) expect((await graphql(mutation, vars, cookie)).errors).toBeDefined();
		const results = await Promise.all([graphql(mutation, vars, owner), graphql(mutation, vars, owner)]);
		expect(results.map((result) => result.data.setAbsence.status)).toEqual(['absent', 'absent']);
		await expect(loadTicket({ parent: async () => ({ user: { role: 'cs' } }), params: { id: ticketId }, setHeaders: () => {} } as unknown as Parameters<typeof loadTicket>[0])).rejects.toMatchObject({ status: 404 });
		expect((await authPool.query('SELECT count(*)::int AS count FROM queue_absence_events WHERE id = $1', [vars.requestId])).rows[0].count).toBe(1);
		expect(await publicQueueDisplay(authPool)).not.toContainEqual({ lane: 'perhiasan', number: ticket.number, status: 'called' });
		expect((await graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId }, owner)).errors).toBeDefined();
		const restore = { ticketId, requestId: randomUUID(), action: 'restore' };
		expect((await graphql(mutation, restore, owner)).data.setAbsence.status).toBe('called');
		expect(await absenceAccess(owner)).toBe(true);
		const absenceHistory = await graphql('query($ticketId: ID!) { queueHistory(ticketId: $ticketId) { events { action } } }', { ticketId }, owner);
		expect(absenceHistory.data.queueHistory.events.map((event: { action: string }) => event.action)).toEqual(expect.arrayContaining(['call', 'absent', 'absence_restored']));
		expect((await graphql(mutation, vars, owner)).data.setAbsence.status).toBe('called');
		const open = 'mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }';
		const concurrent = await Promise.all([
			graphql(open, { ticketId }, owner),
			graphql(mutation, { ...vars, requestId: randomUUID() }, owner)
		]);
		expect(concurrent.filter((result) => !result.errors)).toHaveLength(1);
		const row = (await authPool.query('SELECT t.status, EXISTS(SELECT 1 FROM service_sessions s WHERE s.ticket_id = t.id) AS has_session FROM queue_tickets t WHERE t.id = $1', [ticketId])).rows[0];
		expect((row.status === 'called' && row.has_session) || (row.status === 'absent' && !row.has_session)).toBe(true);
		expect(await absenceAccess(owner)).toBe(!row.has_session);
		if (row.has_session) expect((await progress()).find((entry: { id: string }) => entry.id === ticketId)).toMatchObject({ session_started: true, recall_count: null, called_seconds_ago: null });
	}, 30000);
	it('cancels and restores waiting tickets safely against concurrent calls', async () => {
		const cs = await signIn('cs');
		const admin = await signIn('admin');
		const finance = await signIn('finance');
		const ticketId = randomUUID();
		const ticket = await issueTicket(authPool, ticketId, 'perhiasan');
		const mutation = 'mutation($ticketId: ID!, $requestId: ID!, $action: CancellationAction!) { setCancellation(ticketId: $ticketId, requestId: $requestId, action: $action) { id status } }';
		const vars = { ticketId, requestId: randomUUID(), action: 'cancel' };
		for (const cookie of ['', finance]) expect((await graphql(mutation, vars, cookie)).errors).toBeDefined();
		const result = await Promise.all([graphql(mutation, vars, cs), graphql(mutation, vars, cs)]);
		expect(result.map((row) => row.data.setCancellation.status)).toEqual(['cancelled', 'cancelled']);
		await expect(loadTicket({ parent: async () => ({ user: { role: 'cs' } }), params: { id: ticketId }, setHeaders: () => {} } as unknown as Parameters<typeof loadTicket>[0])).rejects.toMatchObject({ status: 404 });
		expect((await authPool.query('SELECT count(*)::int AS count FROM queue_cancellation_events WHERE id = $1', [vars.requestId])).rows[0].count).toBe(1);
		expect((await publicQueueDisplay(authPool)).some((row) => row.lane === 'perhiasan' && row.number === ticket.number && row.status === 'waiting')).toBe(false);
		expect((await graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id: ticketId }, cs)).errors).toBeDefined();
		const restore = { ticketId, requestId: randomUUID(), action: 'restore' };
		expect((await graphql(mutation, restore, admin)).data.setCancellation.status).toBe('waiting');
		const cancelHistory = await graphql('query($ticketId: ID!) { queueHistory(ticketId: $ticketId) { events { action } } }', { ticketId }, admin);
		expect(cancelHistory.data.queueHistory.events.map((event: { action: string }) => event.action)).toEqual(expect.arrayContaining(['cancelled', 'cancellation_restored']));
		expect((await graphql(mutation, vars, cs)).data.setCancellation.status).toBe('waiting');
		const concurrent = await Promise.all([
			graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id: ticketId }, cs),
			graphql(mutation, { ...vars, requestId: randomUUID() }, cs)
		]);
		expect(concurrent.filter((row) => !row.errors)).toHaveLength(1);
		const state = (await authPool.query('SELECT status, called_by FROM queue_tickets WHERE id = $1', [ticketId])).rows[0];
		expect((state.status === 'called' && state.called_by) || (state.status === 'cancelled' && state.called_by === null)).toBeTruthy();
	}, 30000);
	it('recalls only the owner’s ticket once per request and updates the public display', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const first = randomUUID();
		const second = randomUUID();
		const firstTicket = await issueTicket(authPool, first, 'lm');
		await issueTicket(authPool, second, 'lm');
		await callTicket(authPool, first, actor!.user.id);
		// Another CS calls the second number (one CS calls one customer at a time): the owner cannot recall it.
		const otherActor = await auth.api.getSession({ headers: new Headers({ cookie: other }) });
		await callTicket(authPool, second, otherActor!.user.id);
		const recall = 'mutation($ticketId: ID!, $requestId: ID!) { recallTicket(ticketId: $ticketId, requestId: $requestId) { id number } }';
		const vars = { ticketId: first, requestId: randomUUID() };
		for (const cookie of ['', finance, other]) expect((await graphql(recall, vars, cookie)).errors).toBeDefined();
		const results = await Promise.all([graphql(recall, vars, owner), graphql(recall, vars, owner)]);
		expect(results[0].data.recallTicket).toEqual(results[1].data.recallTicket);
		expect(results[0].data.recallTicket).toEqual({ id: first, number: firstTicket.number });
		expect((await authPool.query('SELECT ticket_id, actor_id FROM queue_recall_events WHERE id = $1', [vars.requestId])).rows).toEqual([{ ticket_id: first, actor_id: actor!.user.id }]);
		expect((await authPool.query('SELECT count(*)::int AS count FROM queue_audio_events WHERE ticket_id = $1', [first])).rows[0].count).toBe(2);
		expect((await graphql(recall, { ...vars, ticketId: second }, owner)).errors).toBeDefined();
		const next = { ...vars, requestId: randomUUID() };
		expect((await graphql(recall, next, owner)).data.recallTicket.id).toBe(first);
		expect((await authPool.query('SELECT count(*)::int AS count FROM queue_recall_events WHERE ticket_id = $1', [first])).rows[0].count).toBe(2);
		expect((await authPool.query('SELECT count(*)::int AS count FROM queue_audio_events WHERE ticket_id = $1', [first])).rows[0].count).toBe(3);
		await moveTicketToPast(first);
		expect((await graphql(recall, { ...vars, requestId: randomUUID() }, owner)).errors).toBeDefined();
	}, 20000);
	it('allows admin and CS, rejects anonymous and Finance, and preserves a retry ID', async () => {
		const query = 'query { todayTickets { id } }';
		const mutation = 'mutation($id: ID!, $lane: QueueLane!) { issueTicket(id: $id, lane: $lane) { id lane number service_date } }';
		const id = randomUUID();
		expect((await graphql(query)).errors).toBeDefined();
		expect((await graphql(mutation, { id, lane: 'lm' })).errors).toBeDefined();
		const finance = await signIn('finance');
		expect((await graphql(query, {}, finance)).errors).toBeDefined();
		expect((await graphql(mutation, { id, lane: 'lm' }, finance)).errors).toBeDefined();
		const cs = await signIn('cs');
		const first = await graphql(mutation, { id, lane: 'lm' }, cs);
		expect(first.data.issueTicket).toMatchObject({ id, lane: 'lm' });
		expect((await graphql(mutation, { id, lane: 'lm' }, cs)).data.issueTicket).toEqual(first.data.issueTicket);
		const admin = await signIn('admin');
		expect((await graphql(query, {}, admin)).data.todayTickets).toEqual(expect.arrayContaining([{ id }]));
	});
	it('authorizes calls, records one caller, and handles concurrent calls and retries', async () => {
		const id = randomUUID();
		const issue = 'mutation($id: ID!, $lane: QueueLane!) { issueTicket(id: $id, lane: $lane) { id status } }';
		const call = 'mutation($id: ID!) { callTicket(id: $id) { id status } }';
		const cs = await signIn('cs');
		const other = await signIn('cs');
		await giveDesk(cs); await giveDesk(other);
		const finance = await signIn('finance');
		expect((await graphql(issue, { id, lane: 'lm' }, cs)).data.issueTicket.status).toBe('waiting');
		expect((await graphql(call, { id })).errors).toBeDefined();
		expect((await graphql(call, { id }, finance)).errors).toBeDefined();
		const results = await Promise.all([graphql(call, { id }, cs), graphql(call, { id }, other)]);
		expect(results.filter((result) => result.data?.callTicket?.status === 'called')).toHaveLength(1);
		expect(results.filter((result) => result.errors)).toHaveLength(1);
		const winner = results[0].data?.callTicket ? cs : other;
		expect((await graphql(call, { id }, winner)).data.callTicket.status).toBe('called');
		const events = await authPool.query('SELECT actor_id FROM queue_call_events WHERE ticket_id = $1', [id]);
		expect(events.rows).toHaveLength(1);
		const session = await auth.api.getSession({ headers: new Headers({ cookie: winner }) });
		expect(events.rows[0].actor_id).toBe(session?.user.id);
	});
	it('pages through today’s tickets without losing older entries when a new ticket arrives', async () => {
		const cs = await signIn('cs');
		const finance = await signIn('finance');
		const query = 'query($after: ID) { todayTicketPage(after: $after) { tickets { id } nextCursor } }';
		expect((await graphql(query)).errors).toBeDefined();
		expect((await graphql(query, {}, finance)).errors).toBeDefined();
		const ids = Array.from({ length: 101 }, () => randomUUID());
		await Promise.all(ids.map((id) => issueTicket(authPool, id, 'perhiasan')));
		let page = (await graphql(query, {}, cs)).data.todayTicketPage;
		expect(page.tickets).toHaveLength(100);
		expect(page.nextCursor).toBeTruthy();
		const seen = page.tickets.map((ticket: { id: string }) => ticket.id);
		await issueTicket(authPool, randomUUID(), 'perhiasan');
		while (page.nextCursor) {
			page = (await graphql(query, { after: page.nextCursor }, cs)).data.todayTicketPage;
			seen.push(...page.tickets.map((ticket: { id: string }) => ticket.id));
		}
		expect(new Set(seen).size).toBe(seen.length);
		expect(seen).toEqual(expect.arrayContaining(ids));
		expect((await graphql(query, { after: 'invalid' }, cs)).errors).toBeDefined();
	}, 30000); // reads every number of the day, so it grows with the local test data of that day
	it('opens one persistent session only for the CS who called the ticket', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const id = randomUUID();
		const issue = 'mutation($id: ID!, $lane: QueueLane!) { issueTicket(id: $id, lane: $lane) { id } }';
		const call = 'mutation($id: ID!) { callTicket(id: $id) { id } }';
		const open = 'mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id started_at } }';
		await giveDesk(owner);
		await graphql(issue, { id, lane: 'lm' }, owner);
		expect((await graphql(open, { ticketId: id }, owner)).errors).toBeDefined();
		await graphql(call, { id }, owner);
		expect((await graphql(open, { ticketId: id })).errors).toBeDefined();
		expect((await graphql(open, { ticketId: id }, finance)).errors).toBeDefined();
		expect((await graphql(open, { ticketId: id }, other)).errors).toBeDefined();
		const results = await Promise.all([graphql(open, { ticketId: id }, owner), graphql(open, { ticketId: id }, owner)]);
		expect(results[0].data.openServiceSession).toEqual(results[1].data.openServiceSession);
		expect(results[0].data.openServiceSession.ticket_id).toBe(id);
		const rows = await authPool.query('SELECT owner_id FROM service_sessions WHERE ticket_id = $1', [id]);
		const session = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		expect(rows.rows).toEqual([{ owner_id: session?.user.id }]);
	});
	it('lists only the signed-in owner’s sessions across days and pages', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const login = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const actorId = login!.user.id;
		const ids = Array.from({ length: 21 }, () => randomUUID());
		for (const id of ids) {
			await issueTicket(authPool, id, 'lm');
			await callTicket(authPool, id, actorId);
			await openServiceSession(authPool, id, actorId);
		}
		const pastDate = await moveTicketToPast(ids[0]);
		const query = 'query($after: ID) { myServiceSessions(after: $after) { sessions { ticket_id service_date } nextCursor } }';
		expect((await graphql(query)).errors).toBeDefined();
		expect((await graphql(query, {}, finance)).errors).toBeDefined();
		expect((await graphql(query, {}, other)).data.myServiceSessions.sessions).toEqual([]);
		const first = (await graphql(query, {}, owner)).data.myServiceSessions;
		expect(first.sessions).toHaveLength(20);
		expect(first.nextCursor).toBeTruthy();
		const second = (await graphql(query, { after: first.nextCursor }, owner)).data.myServiceSessions;
		expect(second.sessions).toEqual([{ ticket_id: ids[0], service_date: pastDate }]);
		expect(second.nextCursor).toBeNull();
		expect((await graphql(query, { after: first.nextCursor }, other)).data.myServiceSessions.sessions).toEqual([]);
	}, 15000);
	it('saves intake for its owner and rejects invalid, unauthorized, and stale writes', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const id = randomUUID();
		await issueTicket(authPool, id, 'perhiasan');
		await callTicket(authPool, id, actor!.user.id);
		await openServiceSession(authPool, id, actor!.user.id);
		const query = 'query($ticketId: ID!) { serviceIntake(ticketId: $ticketId) { ticket_id discovery_source gold_ownership item_count intake_version } }';
		const mutation = 'mutation($ticketId: ID!, $input: ServiceIntakeInput!) { saveServiceIntake(ticketId: $ticketId, input: $input) { discovery_source gold_ownership item_count intake_version } }';
		const input = { discovery_source: 'Lainnya: Pameran emas', gold_ownership: 'Milik pribadi', item_count: 2, intake_version: 0 };
		expect((await graphql(query, { ticketId: id }, other)).data.serviceIntake).toBeNull();
		expect((await graphql(query, { ticketId: id }, finance)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: id, input }, other)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: id, input })).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: id, input: { ...input, item_count: -1 } }, owner)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: id, input: { ...input, discovery_source: 'x'.repeat(201) } }, owner)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: id, input: { ...input, discovery_source: 'Pameran' } }, owner)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: id, input: { ...input, gold_ownership: 'Lainnya: ' } }, owner)).errors).toBeDefined();
		const saved = await graphql(mutation, { ticketId: id, input }, owner);
		expect(saved.data.saveServiceIntake).toEqual({ ...input, intake_version: 1 });
		expect((await graphql(mutation, { ticketId: id, input }, owner)).errors).toBeDefined();
		expect((await graphql(query, { ticketId: id }, owner)).data.serviceIntake).toEqual({ ticket_id: id, ...input, intake_version: 1 });
		const intentQuery = 'query($ticketId: ID!) { serviceIntake(ticketId: $ticketId) { transaction_intent intake_version } }';
		const intentMutation = 'mutation($ticketId: ID!, $intent: TransactionIntent, $version: Int!) { saveTransactionIntent(ticketId: $ticketId, intent: $intent, version: $version) { transaction_intent intake_version } }';
		const vars = { ticketId: id, intent: 'customer_sells', version: 1 };
		for (const cookie of ['', other, finance]) expect((await graphql(intentMutation, vars, cookie)).errors).toBeDefined();
		expect((await graphql(intentMutation, { ...vars, intent: 'unknown' }, owner)).errors).toBeDefined();
		const results = await Promise.all([graphql(intentMutation, vars, owner), graphql(intentMutation, { ...vars, intent: 'customer_buys' }, owner)]);
		expect(results.filter((result) => result.data?.saveTransactionIntent)).toHaveLength(1);
		expect(results.filter((result) => result.errors)).toHaveLength(1);
		const current = (await graphql(intentQuery, { ticketId: id }, owner)).data.serviceIntake;
		expect(current.intake_version).toBe(2);
		expect(['customer_sells', 'customer_buys']).toContain(current.transaction_intent);
		expect((await graphql(intentMutation, { ticketId: id, intent: null, version: 2 }, owner)).data.saveTransactionIntent).toEqual({ transaction_intent: null, intake_version: 3 });
		expect((await graphql(query, { ticketId: id }, owner)).data.serviceIntake).toEqual({ ticket_id: id, ...input, intake_version: 3 });
		const draftQuery = 'query($ticketId: ID!) { draftOrder(ticketId: $ticketId) { id ticket_id created_at } }';
		const draftItemsQuery = 'query($ticketId: ID!) { draftOrderItems(ticketId: $ticketId) { id description } }';
		const draftMutation = 'mutation($ticketId: ID!) { openDraftOrder(ticketId: $ticketId) { id ticket_id created_at } }';
		const reviewQuery = 'query($ticketId: ID!) { draftOrderReview(ticketId: $ticketId) { id intent items { id description } } }';
		const itemId = randomUUID();
		await addServiceItem(authPool, id, actor!.user.id, itemId, 'Barang draf');
		expect((await graphql(draftItemsQuery, { ticketId: id }, owner)).data.draftOrderItems).toEqual([]);
		for (const cookie of ['', other, finance]) expect((await graphql(draftMutation, { ticketId: id }, cookie)).errors).toBeDefined();
		expect((await graphql(draftMutation, { ticketId: id }, owner)).errors).toBeDefined();
		expect((await graphql(draftQuery, { ticketId: id }, owner)).data.draftOrder).toBeNull();
		expect((await graphql(reviewQuery, { ticketId: id }, owner)).data.draftOrderReview).toBeNull();
		expect((await graphql(intentMutation, { ticketId: id, intent: 'customer_sells', version: 3 }, owner)).data.saveTransactionIntent.intake_version).toBe(4);
		const drafts = await Promise.all([graphql(draftMutation, { ticketId: id }, owner), graphql(draftMutation, { ticketId: id }, owner)]);
		expect(drafts[0].data.openDraftOrder).toEqual(drafts[1].data.openDraftOrder);
		expect((await graphql(draftQuery, { ticketId: id }, owner)).data.draftOrder).toEqual(drafts[0].data.openDraftOrder);
		expect((await graphql(draftQuery, { ticketId: id }, other)).data.draftOrder).toBeNull();
		expect((await graphql(draftQuery, { ticketId: id }, finance)).errors).toBeDefined();
		expect((await graphql(reviewQuery, { ticketId: id }, owner)).data.draftOrderReview).toEqual({ id: drafts[0].data.openDraftOrder.id, intent: 'customer_sells', items: [{ id: itemId, description: 'Barang draf' }] });
		expect((await graphql(reviewQuery, { ticketId: id }, other)).data.draftOrderReview).toBeNull();
		for (const cookie of ['', finance]) expect((await graphql(reviewQuery, { ticketId: id }, cookie)).errors).toBeDefined();
		expect((await graphql(draftItemsQuery, { ticketId: id }, owner)).data.draftOrderItems).toEqual([{ id: itemId, description: 'Barang draf' }]);
		expect((await graphql(draftItemsQuery, { ticketId: id }, other)).data.draftOrderItems).toEqual([]);
		for (const cookie of ['', finance]) expect((await graphql(draftItemsQuery, { ticketId: id }, cookie)).errors).toBeDefined();
		const addedId = randomUUID();
		await addServiceItem(authPool, id, actor!.user.id, addedId, 'Barang berikutnya');
		expect((await graphql(draftItemsQuery, { ticketId: id }, owner)).data.draftOrderItems).toEqual([{ id: itemId, description: 'Barang draf' }, { id: addedId, description: 'Barang berikutnya' }]);
		expect((await graphql(reviewQuery, { ticketId: id }, owner)).data.draftOrderReview.items).toHaveLength(2);
		// Items are never removed, so a seller's session with items cannot turn into buying from stock.
		expect((await graphql(intentMutation, { ticketId: id, intent: 'customer_buys', version: 4 }, owner)).errors).toBeDefined();
		expect((await graphql(reviewQuery, { ticketId: id }, owner)).data.draftOrderReview.intent).toBe('customer_sells');
		await addInspectionNote(authPool, id, actor!.user.id, { id: randomUUID(), itemId, phase: 'initial', kind: 'weight', status: 'recorded', note: 'Internal', weight_grams: '1,25', customer_result: 'Ditimbang' });
		await addInspectionNote(authPool, id, actor!.user.id, { id: randomUUID(), itemId: addedId, phase: 'validation', kind: 'xrf', status: 'pending', note: '' });
		const inspectionsQuery = 'query($ticketId: ID!) { draftOrderReview(ticketId: $ticketId) { items { id inspections { phase kind status weight_grams purity_percent customer_result } } } }';
		const review = (await graphql(inspectionsQuery, { ticketId: id }, owner)).data.draftOrderReview;
		expect(review.items).toEqual([
			{ id: itemId, inspections: [{ phase: 'initial', kind: 'weight', status: 'recorded', weight_grams: '1.25', purity_percent: null, customer_result: 'Ditimbang' }] },
			{ id: addedId, inspections: [{ phase: 'validation', kind: 'xrf', status: 'pending', weight_grams: null, purity_percent: null, customer_result: null }] }
		]);
		expect((await graphql(inspectionsQuery, { ticketId: id }, other)).data.draftOrderReview).toBeNull();
		await addInspectionNote(authPool, id, actor!.user.id, { id: randomUUID(), itemId: addedId, phase: 'validation', kind: 'xrf', status: 'recorded', note: 'Hasil', purity_percent: '75.123456789' });
		const updatedReview = (await graphql(inspectionsQuery, { ticketId: id }, owner)).data.draftOrderReview;
		expect(updatedReview.items[1].inspections).toEqual([{ phase: 'validation', kind: 'xrf', status: 'recorded', weight_grams: null, purity_percent: '75.123456789', customer_result: null }]);
		expect((await authPool.query('SELECT count(*)::int AS count FROM order_drafts WHERE ticket_id = $1', [id])).rows[0].count).toBe(1);
		// Transaction detail: only the session's CS reads and saves versions; Finance has no access yet.
		const detailQuery = 'query($ticketId: ID!) { transactionDetail(ticketId: $ticketId) { ready latest_version versions { version status total_rupiah amount_source items { item_id amount_rupiah } } } }';
		const saveDetail = 'mutation($ticketId: ID!, $id: ID!, $expectedVersion: Int!, $amounts: [TransactionAmountInput!]!) { saveTransactionVersion(ticketId: $ticketId, id: $id, expectedVersion: $expectedVersion, amounts: $amounts) { status version } }';
		// The seller's version needs a validation result for every item.
		await addInspectionNote(authPool, id, actor!.user.id, { id: randomUUID(), itemId, phase: 'validation', kind: 'weight', status: 'recorded', note: 'Validasi', weight_grams: '1.10' });
		const detailVars = { ticketId: id, id: randomUUID(), expectedVersion: 0, amounts: [{ itemId, amount: '2813000' }, { itemId: addedId, amount: '1407000' }] };
		for (const cookie of ['', other, finance]) expect((await graphql(saveDetail, detailVars, cookie)).errors).toBeDefined();
		expect((await graphql(saveDetail, detailVars, owner)).data.saveTransactionVersion).toEqual({ status: 'saved', version: 1 });
		expect((await graphql(detailQuery, { ticketId: id }, owner)).data.transactionDetail).toEqual({ ready: true, latest_version: 1, versions: [{ version: 1, status: 'current', total_rupiah: '4220000', amount_source: 'manual',
			items: [{ item_id: itemId, amount_rupiah: '2813000' }, { item_id: addedId, amount_rupiah: '1407000' }] }] });
		expect((await graphql(detailQuery, { ticketId: id }, other)).data.transactionDetail).toBeNull();
		for (const cookie of ['', finance]) expect((await graphql(detailQuery, { ticketId: id }, cookie)).errors).toBeDefined();
	}, 30000);
	it('isolates items by session and safely retries the same item', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const id = randomUUID();
		const secondTicket = randomUUID();
		for (const ticket of [id, secondTicket]) {
			await issueTicket(authPool, ticket, 'perhiasan');
			await callTicket(authPool, ticket, actor!.user.id);
			await openServiceSession(authPool, ticket, actor!.user.id);
		}
		const query = 'query($ticketId: ID!) { serviceItems(ticketId: $ticketId) { id description } }';
		const mutation = 'mutation($ticketId: ID!, $id: ID!, $description: String!) { addServiceItem(ticketId: $ticketId, id: $id, description: $description) { id description } }';
		const item = { ticketId: id, id: randomUUID(), description: 'Cincin' };
		expect((await graphql(query, { ticketId: id })).errors).toBeDefined();
		expect((await graphql(query, { ticketId: id }, finance)).errors).toBeDefined();
		expect((await graphql(mutation, item, other)).errors).toBeDefined();
		expect((await graphql(mutation, { ...item, description: ' ' }, owner)).errors).toBeDefined();
		const results = await Promise.all([graphql(mutation, item, owner), graphql(mutation, item, owner)]);
		expect(results[0].data.addServiceItem).toEqual(results[1].data.addServiceItem);
		expect((await graphql(mutation, { ...item, description: 'Gelang' }, owner)).errors).toBeDefined();
		expect((await graphql(mutation, { ...item, ticketId: secondTicket }, owner)).errors).toBeDefined();
		const second = { ticketId: id, id: randomUUID(), description: 'Gelang' };
		expect((await graphql(mutation, second, owner)).data.addServiceItem.id).toBe(second.id);
		expect((await graphql(query, { ticketId: id }, owner)).data.serviceItems).toEqual(expect.arrayContaining([{ id: item.id, description: 'Cincin' }, { id: second.id, description: 'Gelang' }]));
		expect((await graphql(query, { ticketId: id }, other)).data.serviceItems).toEqual([]);
		expect((await graphql(query, { ticketId: secondTicket }, owner)).data.serviceItems).toEqual([]);
	});
	it('records pending and manual inspection notes only for the owner and correct item', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const tickets = [randomUUID(), randomUUID()];
		const items = [randomUUID(), randomUUID()];
		for (let i = 0; i < 2; i++) {
			await issueTicket(authPool, tickets[i], 'perhiasan');
			await callTicket(authPool, tickets[i], actor!.user.id);
			await openServiceSession(authPool, tickets[i], actor!.user.id);
			await addServiceItem(authPool, tickets[i], actor!.user.id, items[i], `Barang ${i}`);
		}
		const query = 'query($ticketId: ID!) { inspectionNotes(ticketId: $ticketId) { id item_id phase kind status note } }';
		const mutation = 'mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id item_id phase kind status note } }';
		const input = { id: randomUUID(), itemId: items[0], phase: 'initial', kind: 'xrf', status: 'pending', note: 'Alat belum tersedia' };
		expect((await graphql(query, { ticketId: tickets[0] })).errors).toBeDefined();
		expect((await graphql(query, { ticketId: tickets[0] }, finance)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: tickets[0], input }, other)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId: tickets[1], input }, owner)).errors).toBeDefined();
		const results = await Promise.all([graphql(mutation, { ticketId: tickets[0], input }, owner), graphql(mutation, { ticketId: tickets[0], input }, owner)]);
		expect(results[0].data.addInspectionNote).toEqual(results[1].data.addInspectionNote);
		expect((await graphql(mutation, { ticketId: tickets[0], input: { ...input, note: 'Changed' } }, owner)).errors).toBeDefined();
		const validation = { ...input, id: randomUUID(), phase: 'validation', status: 'recorded', note: 'Hasil manual' };
		expect((await graphql(mutation, { ticketId: tickets[0], input: validation }, owner)).data.addInspectionNote.status).toBe('recorded');
		const entries = (await graphql(query, { ticketId: tickets[0] }, owner)).data.inspectionNotes;
		expect(entries).toHaveLength(2);
		expect(entries).toEqual(expect.arrayContaining([expect.objectContaining({ id: input.id, status: 'pending' }), expect.objectContaining({ id: validation.id, phase: 'validation' })]));
		expect((await graphql(query, { ticketId: tickets[0] }, other)).data.inspectionNotes).toEqual([]);
		expect((await graphql(query, { ticketId: tickets[1] }, owner)).data.inspectionNotes).toEqual([]);
	});
	it('stores a weight with exactly two decimals, rejects invalid values and preserves retry identity', async () => {
		const owner = await signIn('cs');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const ticketId = randomUUID();
		const itemId = randomUUID();
		await issueTicket(authPool, ticketId, 'perhiasan');
		await callTicket(authPool, ticketId, actor!.user.id);
		await openServiceSession(authPool, ticketId, actor!.user.id);
		await addServiceItem(authPool, ticketId, actor!.user.id, itemId, 'Barang berat uji');
		const mutation = 'mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id weight_grams } }';
		const query = 'query($ticketId: ID!) { inspectionNotes(ticketId: $ticketId) { id weight_grams } }';
		const input = { id: randomUUID(), itemId, phase: 'initial', kind: 'weight', status: 'recorded', note: 'Timbangan manual', weight_grams: '0,12' };
		// A new weight is typed from the scale with exactly two decimals.
		for (const invalid of ['0', '0,00', '-1', '1e3', 'NaN', '1.2.3', '0.1', '0.123', '3']) expect((await graphql(mutation, { ticketId, input: { ...input, weight_grams: invalid } }, owner)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId, input: { ...input, status: 'pending' } }, owner)).errors).toBeDefined();
		expect((await graphql(mutation, { ticketId, input: { ...input, kind: 'xrf' } }, owner)).errors).toBeDefined();
		const first = (await graphql(mutation, { ticketId, input }, owner)).data.addInspectionNote;
		expect(first.weight_grams).toBe('0.12');
		expect((await graphql(mutation, { ticketId, input }, owner)).data.addInspectionNote).toEqual(first);
		expect((await graphql(mutation, { ticketId, input: { ...input, weight_grams: '0.20' } }, owner)).errors).toBeDefined();
		expect((await graphql(query, { ticketId }, owner)).data.inspectionNotes).toEqual([{ id: input.id, weight_grams: '0.12' }]);
		const xrf = { id: randomUUID(), itemId, phase: 'validation', kind: 'xrf', status: 'recorded', note: 'XRF manual', purity_percent: '99,999999999999999999' };
		const xrfMutation = 'mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id purity_percent } }';
		const xrfResult = (await graphql(xrfMutation, { ticketId, input: xrf }, owner)).data.addInspectionNote;
		expect(xrfResult).toEqual({ id: xrf.id, purity_percent: '99.999999999999999999' });
		expect((await graphql(xrfMutation, { ticketId, input: xrf }, owner)).data.addInspectionNote).toEqual(xrfResult);
		expect((await graphql(xrfMutation, { ticketId, input: { ...xrf, purity_percent: '100.00000000000000001' } }, owner)).errors).toBeDefined();
	});
	it('records a ticked check without an internal note', async () => {
		const owner = await signIn('cs');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const ticketId = randomUUID();
		const itemId = randomUUID();
		await issueTicket(authPool, ticketId, 'perhiasan');
		await callTicket(authPool, ticketId, actor!.user.id);
		await openServiceSession(authPool, ticketId, actor!.user.id);
		await addServiceItem(authPool, ticketId, actor!.user.id, itemId, 'Barang catatan uji');
		const mutation = 'mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id note } }';
		const base = { itemId, phase: 'initial', status: 'recorded', note: '  ' };
		// A tick alone is the result of the checklist (specs/modul-cs-pelanggan.md, bagian 3); the note stays optional.
		const ticked = { ...base, id: randomUUID(), kind: 'magnet' };
		expect((await graphql(mutation, { ticketId, input: ticked }, owner)).data.addInspectionNote).toEqual({ id: ticked.id, note: '  ' });
		// The note still has its length limit, also in the database.
		expect((await graphql(mutation, { ticketId, input: { ...base, id: randomUUID(), kind: 'magnet', note: 'x'.repeat(1001) } }, owner)).errors).toBeDefined();
		await expect(authPool.query(`INSERT INTO inspection_notes (id, item_id, actor_id, phase, kind, status, note) VALUES ($1, $2, $3, 'initial', 'magnet', 'recorded', $4)`, [randomUUID(), itemId, actor!.user.id, 'x'.repeat(1001)])).rejects.toThrow();
		for (const input of [
			{ ...base, id: randomUUID(), kind: 'magnet', customer_result: 'Tidak menempel' },
			{ ...base, id: randomUUID(), kind: 'weight', weight_grams: '2,35' },
			{ ...base, id: randomUUID(), kind: 'xrf', purity_percent: '75,5' }
		]) expect((await graphql(mutation, { ticketId, input }, owner)).data.addInspectionNote).toEqual({ id: input.id, note: '  ' });
		// A pending check still needs neither.
		expect((await graphql(mutation, { ticketId, input: { ...base, id: randomUUID(), kind: 'water', status: 'pending', note: '' } }, owner)).errors).toBeUndefined();
	});
	it('prevents two sessions using one desk and safely retries assignment and release', async () => {
		const first = await signIn('cs');
		const second = await signIn('cs');
		const finance = await signIn('finance');
		const tickets = [randomUUID(), randomUUID()];
		const actors: string[] = [];
		for (const [index, cookie] of [first, second].entries()) {
			const actor = await auth.api.getSession({ headers: new Headers({ cookie }) });
			actors.push(actor!.user.id);
			await issueTicket(authPool, tickets[index], 'lm');
			await callTicket(authPool, tickets[index], actor!.user.id);
			await openServiceSession(authPool, tickets[index], actor!.user.id);
		}
		const label = `M-${randomUUID()}`;
		const ids = [randomUUID(), randomUUID()];
		// Free-text desk names are no longer accepted from the browser; only registered desks are placed.
		const assign = 'mutation($ticketId: ID!, $id: ID!, $label: String!) { assignDesk(ticketId: $ticketId, id: $id, label: $label) { id desk_label released_at } }';
		expect((await graphql(assign, { ticketId: tickets[0], id: ids[0], label }, first)).errors).toBeDefined();
		const release = 'mutation($ticketId: ID!, $id: ID!) { releaseDesk(ticketId: $ticketId, id: $id) { id released_at } }';
		const query = 'query($ticketId: ID!) { activeDesk(ticketId: $ticketId) { id desk_label } }';
		expect((await graphql(release, { ticketId: tickets[0], id: ids[0] }, finance)).errors).toBeDefined();
		await expect(assignDesk(authPool, tickets[0], actors[1], ids[0], label)).rejects.toThrow('Desk unavailable');
		const results = await Promise.all([
			assignDesk(authPool, tickets[0], actors[0], ids[0], label),
			assignDesk(authPool, tickets[1], actors[1], ids[1], label.toUpperCase())
		]);
		expect(results.filter(Boolean)).toHaveLength(1);
		const winner = results[0] ? 0 : 1;
		const loser = 1 - winner;
		const cookies = [first, second];
		const usedLabel = winner === 0 ? label : label.toUpperCase();
		expect((await assignDesk(authPool, tickets[winner], actors[winner], ids[winner], usedLabel))!.id).toBe(ids[winner]);
		expect((await graphql(query, { ticketId: tickets[winner] }, cookies[loser])).data.activeDesk).toBeNull();
		const released = await graphql(release, { ticketId: tickets[winner], id: ids[winner] }, cookies[winner]);
		expect(released.data.releaseDesk.released_at).toBeTruthy();
		expect((await assignDesk(authPool, tickets[loser], actors[loser], ids[loser], label))!.id).toBe(ids[loser]);
		expect((await graphql(release, { ticketId: tickets[winner], id: ids[winner] }, cookies[winner])).data.releaseDesk).toEqual(released.data.releaseDesk);
		expect((await graphql(query, { ticketId: tickets[loser] }, cookies[loser])).data.activeDesk.id).toBe(ids[loser]);
	});
	it('keeps two connected customers and their draft orders isolated when a desk is released', async () => {
		const staff = [await signIn('cs'), await signIn('cs')];
		const tickets = [randomUUID(), randomUUID()];
		const assignments = [randomUUID(), randomUUID()];
		const tokens: string[] = [];
		for (const index of [0, 1]) {
			const actor = await auth.api.getSession({ headers: new Headers({ cookie: staff[index] }) });
			await issueTicket(authPool, tickets[index], index === 0 ? 'lm' : 'perhiasan');
			await callTicket(authPool, tickets[index], actor!.user.id);
			await openServiceSession(authPool, tickets[index], actor!.user.id);
			await saveTransactionIntent(authPool, tickets[index], actor!.user.id, index === 0 ? 'customer_buys' : 'customer_sells', 0);
			await openDraftOrder(authPool, tickets[index], actor!.user.id);
			if (index === 0) {
				const stock = randomUUID();
				await createStockItem(authPool, actor!.user.id, stock, `Barang sesi pertama ${stock.slice(0, 8)}`, 'keping');
				await adjustStock(authPool, actor!.user.id, randomUUID(), stock, 'in', '1', 'Stok uji');
				await addServiceItem(authPool, tickets[index], actor!.user.id, randomUUID(), '', { itemId: stock, quantity: '1' });
			} else await addServiceItem(authPool, tickets[index], actor!.user.id, randomUUID(), 'Barang sesi kedua');
			expect((await assignDesk(authPool, tickets[index], actor!.user.id, assignments[index], `M-${randomUUID()}`))!.id).toBe(assignments[index]);
			const token = randomBytes(32).toString('base64url');
			await connectTablet(authPool, assignments[index], token, actor!.user.id);
			tokens.push(token);
		}
		const first = await customerView(authPool, tokens[0]);
		const second = await customerView(authPool, tokens[1]);
		// The first item moved each session on by itself: the buyer with a prepared draft to Tinjau informasi, the seller to inspection.
		expect(first.service_stage).toBe('review');
		expect(second.service_stage).toBe('inspection');
		const stageQuery = 'query($ticketId: ID!) { serviceStage(ticketId: $ticketId) { stage version } }';
		const stageMutation = 'mutation($ticketId: ID!, $id: ID!, $stage: ServiceStage!, $version: Int!) { saveServiceStage(ticketId: $ticketId, id: $id, stage: $stage, version: $version, reason: "Koreksi uji") { status stage version } }';
		const finance = await signIn('finance');
		for (const cookie of ['', finance]) {
			expect((await graphql(stageQuery, { ticketId: tickets[0] }, cookie)).errors).toBeDefined();
			expect((await graphql(stageMutation, { ticketId: tickets[0], id: randomUUID(), stage: 'inspection', version: 0 }, cookie)).errors).toBeDefined();
		}
		expect((await graphql(stageQuery, { ticketId: tickets[0] }, staff[1])).data.serviceStage).toBeNull();
		expect((await graphql(stageMutation, { ticketId: tickets[0], id: randomUUID(), stage: 'inspection', version: 0 }, staff[1])).errors).toBeDefined();
		const attempts = ['welcome', 'inspection'].map((stage) => ({ ticketId: tickets[0], id: randomUUID(), stage, version: 1 }));
		const results = await Promise.all(attempts.map((input) => graphql(stageMutation, input, staff[0])));
		expect(results.map((result) => result.data.saveServiceStage.status).sort()).toEqual(['conflict', 'saved']);
		const winner = results.findIndex((result) => result.data.saveServiceStage.status === 'saved');
		expect((await graphql(stageMutation, attempts[winner], staff[0])).data.saveServiceStage).toEqual(results[winner].data.saveServiceStage);
		expect((await graphql(stageMutation, { ...attempts[winner], stage: 'review' }, staff[0])).errors).toBeDefined();
		expect((await authPool.query('SELECT count(*)::int AS count FROM service_stage_events WHERE ticket_id = $1', [tickets[0]])).rows[0].count).toBe(2);
		expect((await customerView(authPool, tokens[0])).service_stage).toBe(attempts[winner].stage);
		expect((await customerView(authPool, tokens[1])).service_stage).toBe('inspection');
		expect(first.draft_order).toEqual({ intent: 'customer_buys' });
		expect(second.draft_order).toEqual({ intent: 'customer_sells' });
		expect(first.items.map((item: { description: string }) => item.description)).toEqual([expect.stringMatching(/^Barang sesi pertama \S+, 1 keping$/)]);
		expect(second.items.map((item: { description: string }) => item.description)).toEqual(['Barang sesi kedua']);
		const release = 'mutation($ticketId: ID!, $id: ID!) { releaseDesk(ticketId: $ticketId, id: $id) { id } }';
		await graphql(release, { ticketId: tickets[0], id: assignments[0] }, staff[0]);
		expect(await customerView(authPool, tokens[0])).toBeNull();
		expect(await customerView(authPool, tokens[1])).toMatchObject({ draft_order: { intent: 'customer_sells' }, items: [{ description: 'Barang sesi kedua' }] });
	}, 30000);
	it('shows a service on the tablet of the CS desk without a code and follows the desk', async () => {
		const admin = await signIn('admin'), owner = await signIn('cs'), other = await signIn('cs'), finance = await signIn('finance'), tablet = await signIn('customer_tablet');
		const session = async (cookie: string) => (await auth.api.getSession({ headers: new Headers({ cookie }) }))!.user.id;
		const [adminId, ownerId, otherId, tabletId] = [await session(admin), await session(owner), await session(other), await session(tablet)];
		const deskId = randomUUID(), label = `Meja ${randomUUID().slice(0, 8)}`;
		await authPool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [deskId, label, adminId]);
		testDesks.add(deskId);
		await authPool.query('INSERT INTO customer_tablets (user_id, desk_id) VALUES ($1, $2)', [tabletId, deskId]);
		const deskQuery = '{ myDesk { desk { id label has_tablet } desks { id label held_by } } }';
		const select = 'mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id label has_tablet } } }';
		for (const cookie of ['', finance, tablet]) expect((await graphql(deskQuery, {}, cookie)).errors).toBeDefined();
		expect((await graphql(select, { deskId }, owner)).data.selectMyDesk.desk).toEqual({ id: deskId, label, has_tablet: true });
		expect((await graphql(deskQuery, {}, other)).data.myDesk.desks).toContainEqual({ id: deskId, label, held_by: 'GraphQL Test' });
		const state = (cookie: string) => customerState({ request: new Request('http://localhost:5173/pelanggan/state', { headers: { cookie } }) } as Parameters<typeof customerState>[0]);
		expect((await state('')).status).toBe(401);
		expect((await state(owner)).status).toBe(401);
		const idle = await state(tablet);
		expect(idle.headers.get('cache-control')).toBe('private, no-store');
		expect(await idle.json()).toBeNull();
		const token = tabletToken(tabletId);
		const ticketId = randomUUID();
		const open = 'mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }';
		const deskOf = 'query($ticketId: ID!) { activeDesk(ticketId: $ticketId) { desk_label tablet_connected } }';
		await issueTicket(authPool, ticketId, 'perhiasan');
		await callTicket(authPool, ticketId, ownerId);
		expect((await graphql(open, { ticketId }, owner)).data.openServiceSession.ticket_id).toBe(ticketId);
		expect((await graphql(deskOf, { ticketId }, owner)).data.activeDesk).toEqual({ desk_label: label, tablet_connected: true });
		expect(await customerView(authPool, token)).toMatchObject({ desk_label: label, lane: 'perhiasan' });
		// Another CS can neither take the desk while it serves nor place a session on it.
		expect((await graphql(select, { deskId }, other)).errors).toBeDefined();
		const otherTicketOfOther = randomUUID();
		await issueTicket(authPool, otherTicketOfOther, 'perhiasan');
		await callTicket(authPool, otherTicketOfOther, otherId);
		await openServiceSession(authPool, otherTicketOfOther, otherId);
		await expect(assignDesk(authPool, otherTicketOfOther, otherId, randomUUID(), label)).rejects.toThrow('Desk not selected');
		expect((await customerView(authPool, token)).draft_order).toBeNull();
		await saveTransactionIntent(authPool, ticketId, ownerId, 'customer_sells', 0);
		expect((await customerView(authPool, token)).draft_order).toBeNull();
		await openDraftOrder(authPool, ticketId, ownerId);
		expect((await customerView(authPool, token)).draft_order).toEqual({ intent: 'customer_sells' });
		await saveTransactionIntent(authPool, ticketId, ownerId, 'customer_buys', 1);
		expect((await customerView(authPool, token)).draft_order).toEqual({ intent: 'customer_buys' });
		await saveTransactionIntent(authPool, ticketId, ownerId, 'customer_sells', 2);
		const itemId = randomUUID();
		await addServiceItem(authPool, ticketId, ownerId, itemId, 'Cincin pelanggan');
		await addInspectionNote(authPool, ticketId, ownerId, { id: randomUUID(), itemId, phase: 'initial', kind: 'weight', status: 'recorded', note: 'Catatan internal rahasia', weight_grams: '1.12' });
		const resultInput = { id: randomUUID(), itemId, phase: 'initial', kind: 'xrf', status: 'recorded', note: 'Catatan internal lainnya', customer_result: 'Hasil XRF', purity_percent: '75,1234567890123456789' };
		await addInspectionNote(authPool, ticketId, ownerId, resultInput);
		await addInspectionNote(authPool, ticketId, ownerId, resultInput);
		await expect(addInspectionNote(authPool, ticketId, ownerId, { ...resultInput, customer_result: 'Hasil berubah' })).rejects.toThrow();
		await expect(addInspectionNote(authPool, ticketId, ownerId, { ...resultInput, purity_percent: '75.2' })).rejects.toThrow();
		for (const invalid of ['-1', '100.00000000000000001', '101', 'NaN']) await expect(addInspectionNote(authPool, ticketId, ownerId, { ...resultInput, id: randomUUID(), purity_percent: invalid })).rejects.toThrow();
		await expect(addInspectionNote(authPool, ticketId, ownerId, { ...resultInput, id: randomUUID(), kind: 'weight' })).rejects.toThrow();
		await expect(addInspectionNote(authPool, ticketId, ownerId, { ...resultInput, id: randomUUID(), status: 'pending' })).rejects.toThrow();
		const pendingId = randomUUID();
		await addInspectionNote(authPool, ticketId, ownerId, { id: pendingId, itemId, phase: 'validation', kind: 'xrf', status: 'pending', note: 'Catatan internal lainnya' });
		const pendingQuery = '{ myPendingInspections { inspections { id ticket_id phase kind } } }';
		expect((await graphql(pendingQuery, {}, owner)).data.myPendingInspections.inspections).toContainEqual({ id: pendingId, ticket_id: ticketId, phase: 'validation', kind: 'xrf' });
		const view = await customerView(authPool, token);
		expect(await (await state(tablet)).json()).toEqual(view);
		expect(view.items).toEqual([{ description: 'Cincin pelanggan', lm_weight: null, quantity: null, category: null, active_at: expect.any(Number), photos: [], inspections: [
			{ phase: 'initial', kind: 'weight', status: 'recorded', weight_grams: '1.12', purity_percent: null, customer_result: null, deferred: false, photo_id: null, photo_source: null, photo_area: null },
			{ phase: 'initial', kind: 'xrf', status: 'recorded', weight_grams: null, purity_percent: '75.1234567890123456789', customer_result: 'Hasil XRF', deferred: false, photo_id: null, photo_source: null, photo_area: null },
			{ phase: 'validation', kind: 'xrf', status: 'pending', weight_grams: null, purity_percent: null, customer_result: null, deferred: true, photo_id: null, photo_source: null, photo_area: null }
		] }]);
		expect(JSON.stringify(view)).not.toContain('rahasia');
		expect(Object.keys(view.draft_order)).toEqual(['intent']);
		const resumed = { id: randomUUID(), itemId, phase: 'validation', kind: 'xrf', status: 'recorded', note: 'Catatan rahasia CS', customer_result: 'Validasi XRF', purity_percent: '74,987654321' };
		const record = 'mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id status } }';
		expect((await graphql(record, { ticketId, input: resumed }, owner)).data.addInspectionNote).toEqual({ id: resumed.id, status: 'recorded' });
		const resumedView = await customerView(authPool, token);
		expect(await (await state(tablet)).json()).toEqual(resumedView);
		expect(resumedView.items[0].inspections).toEqual(expect.arrayContaining([
			expect.objectContaining({ phase: 'initial', kind: 'xrf', status: 'recorded', purity_percent: '75.1234567890123456789' }),
			expect.objectContaining({ phase: 'validation', kind: 'xrf', status: 'recorded', purity_percent: '74.987654321', customer_result: 'Validasi XRF' })
		]));
		expect(JSON.stringify(resumedView)).not.toContain('Catatan rahasia CS');
		expect(resumedView.removed).toEqual([]);
		// Items taken out of the sale show with why and their customer results; a wrong entry and the CS's own wording do not.
		const [brass, typo, lent] = [randomUUID(), randomUUID(), randomUUID()];
		for (const [id, name] of [[brass, 'Kalung kuningan'], [typo, 'Salah ketik'], [lent, 'Gelang titipan']]) await addServiceItem(authPool, ticketId, ownerId, id, name);
		await addInspectionNote(authPool, ticketId, ownerId, { id: randomUUID(), itemId: brass, phase: 'initial', kind: 'magnet', status: 'recorded', note: 'Catatan rahasia magnet', customer_result: 'Tertarik magnet' });
		expect((await customerView(authPool, token)).items.reduce((a: { active_at: number }, b: { active_at: number }) => (b.active_at > a.active_at ? b : a)).description).toBe('Kalung kuningan');
		await removeServiceItem(authPool, ticketId, ownerId, brass, 'Bukan emas');
		await removeServiceItem(authPool, ticketId, ownerId, typo, 'Salah catat');
		await removeServiceItem(authPool, ticketId, ownerId, lent, 'Lainnya: titipan saudara');
		const trimmed = await customerView(authPool, token);
		expect(trimmed.removed).toEqual([{ description: 'Kalung kuningan', reason: 'Bukan emas', results: ['Tertarik magnet'] }, { description: 'Gelang titipan', reason: 'Dikeluarkan dari transaksi', results: [] }]);
		expect(JSON.stringify(trimmed)).not.toMatch(/titipan saudara|Salah ketik|rahasia magnet/);
		expect(await customerView(authPool, 'invalid')).toBeNull();
		// A newly started service takes over the desk; the earlier session keeps its data but leaves the tablet.
		const nextTicket = randomUUID();
		await issueTicket(authPool, nextTicket, 'perhiasan');
		// callTicket refuses a new call while the CS's session is at the desk; a number called before that (here set
		// directly) still takes the desk over when its session starts.
		await expect(callTicket(authPool, nextTicket, ownerId)).rejects.toThrow('Caller serving at desk');
		await authPool.query("UPDATE queue_tickets SET status = 'called', called_by = $2 WHERE id = $1", [nextTicket, ownerId]);
		await graphql(open, { ticketId: nextTicket }, owner);
		await addServiceItem(authPool, nextTicket, ownerId, randomUUID(), 'Barang pelanggan berikutnya');
		expect((await customerView(authPool, token)).items).toEqual([{ description: 'Barang pelanggan berikutnya', lm_weight: null, quantity: null, category: null, active_at: expect.any(Number), photos: [], inspections: [] }]);
		expect((await graphql(deskOf, { ticketId }, owner)).data.activeDesk).toBeNull();
		// Reopening the earlier session does not move the desk; placing it explicitly does.
		await graphql(open, { ticketId }, owner);
		expect((await customerView(authPool, token)).items[0].description).toBe('Barang pelanggan berikutnya');
		const place = 'mutation($ticketId: ID!, $id: ID!) { placeSessionAtMyDesk(ticketId: $ticketId, id: $id) { id desk_label tablet_connected } }';
		for (const cookie of ['', other, finance]) expect((await graphql(place, { ticketId, id: randomUUID() }, cookie)).data?.placeSessionAtMyDesk ?? null).toBeNull();
		const placed = (await graphql(place, { ticketId, id: randomUUID() }, owner)).data.placeSessionAtMyDesk;
		expect(placed).toMatchObject({ desk_label: label, tablet_connected: true });
		expect((await graphql(place, { ticketId, id: randomUUID() }, owner)).data.placeSessionAtMyDesk.id).toBe(placed.id);
		expect((await customerView(authPool, token)).items[0].description).toBe('Cincin pelanggan');
		// Releasing the desk returns the tablet to its welcome screen.
		await graphql('mutation($ticketId: ID!, $id: ID!) { releaseDesk(ticketId: $ticketId, id: $id) { id } }', { ticketId, id: placed.id }, owner);
		expect(await (await state(tablet)).json()).toBeNull();
		expect((await graphql(select, { deskId: null }, owner)).data.selectMyDesk.desk).toBeNull();
	}, 30000);
	it('empties the customer tablet for placements of earlier days, a desk the CS leaves, a transfer and a removed tablet', async () => {
		const admin = await signIn('admin'), owner = await signIn('cs'), other = await signIn('cs'), tablet = await signIn('customer_tablet'), spare = await signIn('customer_tablet');
		const session = async (cookie: string) => (await auth.api.getSession({ headers: new Headers({ cookie }) }))!.user.id;
		const [adminId, ownerId, otherId, tabletId, spareId] = [await session(admin), await session(owner), await session(other), await session(tablet), await session(spare)];
		const deskId = randomUUID(), label = `Meja ${randomUUID().slice(0, 8)}`, renamed = `Meja ${randomUUID().slice(0, 8)}`;
		await authPool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [deskId, label, adminId]);
		testDesks.add(deskId);
		await setDeskTablet(authPool, deskId, tabletId);
		const select = 'mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }';
		const place = 'mutation($ticketId: ID!, $id: ID!) { placeSessionAtMyDesk(ticketId: $ticketId, id: $id) { desk_label tablet_connected } }';
		const deskOf = 'query($ticketId: ID!) { activeDesk(ticketId: $ticketId) { desk_label } }';
		const start = async () => {
			const ticketId = randomUUID();
			await issueTicket(authPool, ticketId, 'lm');
			await callTicket(authPool, ticketId, ownerId);
			await graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId }, owner);
			return ticketId;
		};
		try {
			expect((await graphql(select, { deskId }, owner)).data.selectMyDesk.desk.id).toBe(deskId);
			const first = await start();
			const token = tabletToken(tabletId);
			expect(await customerView(authPool, token)).toMatchObject({ desk_label: label });
			expect((await graphql('{ myDesk { desk { showing } } }', {}, owner)).data.myDesk.desk.showing).toMatch(/^LM-\d{3,}$/);
			await expect(renameDesk(authPool, deskId, renamed)).rejects.toThrow('Desk in use');

			// A placement left from an earlier day no longer shows, counts as active or keeps the desk busy.
			await authPool.query("UPDATE service_desk_assignments SET assigned_at = now() - interval '1 day' WHERE ticket_id = $1 AND released_at IS NULL", [first]);
			expect(await customerView(authPool, token)).toBeNull();
			expect((await graphql(deskOf, { ticketId: first }, owner)).data.activeDesk).toBeNull();
			expect((await graphql(select, { deskId }, other)).data.selectMyDesk.desk.id).toBe(deskId);
			expect((await graphql(select, { deskId }, owner)).data.selectMyDesk.desk.id).toBe(deskId);
			// Renaming releases the stale placement so the new name is free; showing the session again uses it.
			await renameDesk(authPool, deskId, renamed);
			expect((await authPool.query('SELECT 1 FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [first])).rowCount).toBe(0);
			expect((await graphql(place, { ticketId: first, id: randomUUID() }, owner)).data.placeSessionAtMyDesk).toEqual({ desk_label: renamed, tablet_connected: true });
			expect(await customerView(authPool, token)).toMatchObject({ desk_label: renamed });

			// The CS leaving the desk empties its tablet.
			expect((await graphql(select, { deskId: null }, owner)).data.selectMyDesk.desk).toBeNull();
			expect(await customerView(authPool, token)).toBeNull();
			expect((await graphql(deskOf, { ticketId: first }, owner)).data.activeDesk).toBeNull();

			// A transfer releases the previous CS's desk.
			await graphql(select, { deskId }, owner);
			expect((await graphql(place, { ticketId: first, id: randomUUID() }, owner)).data.placeSessionAtMyDesk.tablet_connected).toBe(true);
			const version = (await authPool.query('SELECT intake_version FROM service_sessions WHERE ticket_id = $1', [first])).rows[0].intake_version;
			await transferSession(authPool, adminId, randomUUID(), first, ownerId, otherId, version);
			expect(await customerView(authPool, token)).toBeNull();
			expect((await authPool.query('SELECT 1 FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [first])).rowCount).toBe(0);

			// A removed tablet stops showing; the replacement shows the session once it is shown again.
			const second = await start();
			expect(await customerView(authPool, token)).toMatchObject({ desk_label: renamed });
			await setDeskTablet(authPool, deskId, null);
			expect(await customerView(authPool, token)).toBeNull();
			await expect(setDeskTablet(authPool, deskId, null)).rejects.toThrow('No tablet');
			await setDeskTablet(authPool, deskId, spareId);
			await expect(setDeskTablet(authPool, randomUUID(), spareId)).rejects.toThrow();
			expect((await graphql(place, { ticketId: second, id: randomUUID() }, owner)).data.placeSessionAtMyDesk).toEqual({ desk_label: renamed, tablet_connected: true });
			expect(await customerView(authPool, tabletToken(spareId))).toMatchObject({ desk_label: renamed });
		} finally {
			for (const cookie of [owner, other]) await graphql(select, { deskId: null }, cookie);
		}
	}, 30000);
});
