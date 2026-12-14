import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from '../../../lib/server/auth';
import { actions, load } from './+page.server';
import { actions as deskActions, load as deskLoad } from '../meja/+page.server';
import { yoga } from '../../../lib/server/graphql';
import { GET as kioskState } from '../../kios/state/+server';
import { issueTicket, callTicket } from '../../../lib/server/queue';
import { openServiceSession } from '../../../lib/server/service-session';
import { addServiceItem } from '../../../lib/server/service-items';
import { assignDesk, selectMyDesk } from '../../../lib/server/service-desks';
import { removeTestDesks } from '../../../lib/server/test-ticket-cleanup';
import { connectTablet, customerView } from '../../../lib/server/customer-pairing';
import { GET as getPhoto, POST as postPhoto } from '../../api/item-photos/+server';
import { GET as getNote, POST as postNote } from '../../api/temporary-signed-notes/+server';
import { GET as getIdentity, POST as saveIdentity } from '../../api/customer-identity/+server';
import { POST as searchIdentity } from '../../api/customer-identity/search/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

async function signIn(role: 'admin' | 'cs' | 'finance') {
	const email = `${randomUUID()}@example.test`;
	const password = `${randomUUID()}-${randomUUID()}`;
	await auth.api.createUser({ body: { email, password, name: 'Account Admin Test', role } });
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

function event(cookie: string, values: Record<string, string>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) data.set(key, value);
	return { request: new Request('http://localhost:5173/admin/users', { method: 'POST', headers: { cookie }, body: data }) } as Parameters<NonNullable<typeof actions.default>>[0];
}

// Desk actions moved to /admin/meja; they read the same form request.
const deskEvent = (cookie: string, values: Record<string, string>) => event(cookie, values) as unknown as Parameters<NonNullable<typeof deskActions.default>>[0];


const testDesks = new Set<string>();
describe.skipIf(!local)('staff account management', () => {
	afterAll(async () => { await removeTestDesks(authPool, testDesks); await authPool.end(); });
	it('requires admin and creates only CS, Finance or kiosk accounts without returning passwords', async () => {
		const admin = await signIn('admin');
		const cs = await signIn('cs');
		const finance = await signIn('finance');
		const values = { name: 'New Staff Test', email: `${randomUUID()}@example.test`, password: `${randomUUID()}-${randomUUID()}`, role: 'cs' };
		for (const cookie of ['', cs, finance]) {
			await expect(actions.default!(event(cookie, values))).rejects.toMatchObject({ status: cookie ? 403 : 303 });
		}
		const invalidRole = await actions.default!(event(admin, { ...values, role: 'admin' }));
		expect(invalidRole).toMatchObject({ status: 400 });
		expect(JSON.stringify(invalidRole)).not.toContain(values.password);
		const success = await actions.default!(event(admin, values));
		expect(success).toEqual({ success: true, createdName: values.name, createdEmail: values.email, createdRole: 'cs', changedId: expect.any(String) });
		const account = await authPool.query('SELECT role FROM "user" WHERE email = $1', [values.email]);
		expect(account.rows).toEqual([{ role: 'cs' }]);
		const financeEmail = `${randomUUID()}@example.test`;
		expect(await actions.default!(event(admin, { ...values, role: 'finance', email: financeEmail }))).toMatchObject({ success: true });
		const kioskEmail = `${randomUUID()}@example.test`;
		expect(await actions.default!(event(admin, { ...values, role: 'kiosk', email: kioskEmail }))).toMatchObject({ success: true });
		expect((await authPool.query('SELECT role FROM "user" WHERE email = $1', [kioskEmail])).rows).toEqual([{ role: 'kiosk' }]);
		const duplicate = await actions.default!(event(admin, values));
		expect(duplicate).toMatchObject({ status: 400 });
		expect(JSON.stringify(duplicate)).not.toContain(values.password);
	}, 30000);
	it('lets only admins edit name and email of created accounts, refusing duplicates and admin accounts', async () => {
		const admin = await signIn('admin'), cs = await signIn('cs');
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		const target = (await auth.api.createUser({ body: { email, password, name: 'Edit Target Test', role: 'finance' } })).user;
		const taken = `${randomUUID()}@example.test`;
		await auth.api.createUser({ body: { email: taken, password, name: 'Taken Email Test', role: 'cs' } });
		const otherAdmin = (await auth.api.createUser({ body: { email: `${randomUUID()}@example.test`, password, name: 'Other Admin Test', role: 'admin' } })).user;
		await expect(actions.default!(event(cs, { operation: 'update-account', userId: target.id, name: 'X', email }))).rejects.toMatchObject({ status: 403 });
		expect(await actions.default!(event(admin, { operation: 'update-account', userId: target.id, name: 'Renamed', email: taken.toUpperCase() }))).toMatchObject({ status: 400, data: { editError: 'Email sudah dipakai akun lain.' } });
		expect(await actions.default!(event(admin, { operation: 'update-account', userId: otherAdmin.id, name: 'Renamed', email: `${randomUUID()}@example.test` }))).toMatchObject({ status: 400, data: { editError: 'Akun ini tidak dapat diubah dari halaman ini.' } });
		const next = `${randomUUID()}@EXAMPLE.test`;
		expect(await actions.default!(event(admin, { operation: 'update-account', userId: target.id, name: '  Renamed Finance  ', email: next }))).toMatchObject({ editUserId: target.id });
		const saved = await authPool.query('SELECT name, email, role FROM "user" WHERE id = $1', [target.id]);
		expect(saved.rows[0]).toEqual({ name: 'Renamed Finance', email: next.toLowerCase(), role: 'finance' });
	}, 30000);
	it('lets admins reset a password, which revokes the old sessions', async () => {
		const admin = await signIn('admin');
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		const target = (await auth.api.createUser({ body: { email, password, name: 'Reset Target Test', role: 'cs' } })).user;
		const cookie = (await auth.api.signInEmail({ body: { email, password }, asResponse: true })).headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
		const fresh = `${randomUUID()}-${randomUUID()}`;
		expect(await actions.default!(event(admin, { operation: 'reset-password', userId: target.id, password: 'too-short', confirm: 'too-short' }))).toMatchObject({ status: 400 });
		expect(await actions.default!(event(admin, { operation: 'reset-password', userId: target.id, password: fresh, confirm: `${fresh}x` }))).toMatchObject({ status: 400, data: { editError: 'Konfirmasi kata sandi baru tidak cocok.' } });
		expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeTruthy();
		expect(await actions.default!(event(admin, { operation: 'reset-password', userId: target.id, password: fresh, confirm: fresh }))).toMatchObject({ editUserId: target.id });
		expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
		await expect(auth.api.signInEmail({ body: { email, password } })).rejects.toBeTruthy();
		expect((await auth.api.signInEmail({ body: { email, password: fresh } })).user.id).toBe(target.id);
	}, 30000);
	it('denies staff access to the user list', async () => {
		const cookie = await signIn('cs');
		const request = new Request('http://localhost:5173/admin/users', { headers: { cookie } });
		await expect(load({ request, url: new URL(request.url) } as Parameters<typeof load>[0])).rejects.toMatchObject({ status: 403 });
	});
	it('searches users by name or email, filters by role and treats wildcards literally', async () => {
		const admin = await signIn('admin');
		const tag = randomUUID().slice(0, 8);
		const password = `${randomUUID()}-${randomUUID()}`;
		await auth.api.createUser({ body: { email: `cari-${tag}@example.test`, password, name: `Finance ${tag}`, role: 'finance' } });
		await auth.api.createUser({ body: { email: `lain-${tag}@example.test`, password, name: `CS_${tag}`, role: 'cs' } });
		const list = async (query: string) => {
			const request = new Request(`http://localhost:5173/admin/users?${query}`, { headers: { cookie: admin } });
			return (await load({ request, url: new URL(request.url) } as Parameters<typeof load>[0])) as { users: { name: string; role: string | null }[]; counts: Record<string, number> };
		};
		const byTag = await list(`q=${tag}`);
		expect(byTag.users.map((user) => user.name).sort()).toEqual([`CS_${tag}`, `Finance ${tag}`]);
		expect(byTag.counts).toEqual({ cs: 1, finance: 1 });
		expect((await list(`q=cari-${tag}`)).users.map((user) => user.name)).toEqual([`Finance ${tag}`]);
		expect((await list(`q=${tag}&peran=cs`)).users.map((user) => user.name)).toEqual([`CS_${tag}`]);
		expect((await list(`q=${encodeURIComponent(`_${tag}`)}`)).users.map((user) => user.name)).toEqual([`CS_${tag}`]);
	});
	it('allows only administrators to disable and reactivate CS and Finance accounts', async () => {
		const admin = await signIn('admin');
		const otherAdmin = await auth.api.getSession({ headers: new Headers({ cookie: admin }) });
		for (const role of ['cs', 'finance'] as const) {
			const email = `${randomUUID()}@example.test`;
			const password = `${randomUUID()}-${randomUUID()}`;
			const created = await auth.api.createUser({ body: { email, password, name: 'Staff Test', role } });
			const login = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
			const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
			const values = { operation: 'disable-staff', userId: created.user.id };
			await expect(actions.default!(event(cookie, values))).rejects.toMatchObject({ status: 403 });
			expect(await actions.default!(event(admin, values))).toEqual({ staffMessage: `Akun ${role === 'cs' ? 'CS' : 'Finance'} Staff Test dinonaktifkan dan sesi masuknya dicabut.`, changedId: created.user.id });
			expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
			await expect(auth.api.signInEmail({ body: { email, password } })).rejects.toBeDefined();
			expect(await actions.default!(event(admin, { operation: 'enable-staff', userId: created.user.id }))).toEqual({ staffMessage: `Akun ${role === 'cs' ? 'CS' : 'Finance'} Staff Test diaktifkan. Petugas perlu masuk kembali.`, changedId: created.user.id });
			expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
			expect((await auth.api.signInEmail({ body: { email, password } })).user.id).toBe(created.user.id);
		}
		expect(await actions.default!(event(admin, { operation: 'disable-staff', userId: otherAdmin!.user.id }))).toMatchObject({ status: 400 });
	}, 30000);
	it('preserves a disabled CS session and disconnects its tablet when an admin transfers it', async () => {
		const admin = await signIn('admin'), previous = await signIn('cs'), next = await signIn('cs');
		const oldUser = (await auth.api.getSession({ headers: new Headers({ cookie: previous }) }))!.user;
		const newUser = (await auth.api.getSession({ headers: new Headers({ cookie: next }) }))!.user;
		const ticketId = randomUUID(), deskId = randomUUID(), itemId = randomUUID();
		await issueTicket(authPool, ticketId, 'perhiasan');
		await callTicket(authPool, ticketId, oldUser.id);
		await openServiceSession(authPool, ticketId, oldUser.id);
		await addServiceItem(authPool, ticketId, oldUser.id, itemId, 'Cincin uji');
		await assignDesk(authPool, ticketId, oldUser.id, deskId, `Meja ${randomUUID().slice(0, 8)}`);
		const photoId = randomUUID(), noteId = randomUUID();
		const photoUrl = new URL(`http://localhost:5173/api/item-photos?ticketId=${ticketId}&itemId=${itemId}&id=${photoId}`);
		const noteUrl = new URL(`http://localhost:5173/api/temporary-signed-notes?ticketId=${ticketId}&id=${noteId}`);
		const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
		const request = (url: URL, cookie: string, method = 'GET') => new Request(url, { method, headers: { cookie, ...(method === 'POST' ? { origin: url.origin, 'content-type': 'image/png' } : {}) }, ...(method === 'POST' ? { body: bytes } : {}) });
		await postPhoto({ request: request(photoUrl, previous, 'POST'), url: photoUrl } as Parameters<typeof postPhoto>[0]);
		await postNote({ request: request(noteUrl, previous, 'POST'), url: noteUrl } as Parameters<typeof postNote>[0]);
		const token = randomBytes(32).toString('base64url');
		await connectTablet(authPool, deskId, token, oldUser.id);
		const identityUrl = new URL(`http://localhost:5173/api/customer-identity?ticketId=${ticketId}`);
		const identityGet = (cookie: string) => getIdentity({ request: new Request(identityUrl, { headers: { cookie } }), url: identityUrl } as Parameters<typeof getIdentity>[0]);
		const identitySave = (cookie: string, version: number, nik = '1234567890123456') => saveIdentity({ request: new Request(identityUrl, { method: 'POST', headers: { cookie, origin: identityUrl.origin, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Pelanggan Uji', phone: '081234567890', nik, version }) }), url: identityUrl } as Parameters<typeof saveIdentity>[0]);
		const searchUrl = new URL('http://localhost:5173/api/customer-identity/search');
		const search = (cookie: string, kind: string, value: string, after: string | null = null, origin = searchUrl.origin) => searchIdentity({ request: new Request(searchUrl, { method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify({ kind, value, after }) }), url: searchUrl } as Parameters<typeof searchIdentity>[0]);
		await expect(identityGet(admin)).rejects.toMatchObject({ status: 403 });
		await expect(identityGet(next)).rejects.toMatchObject({ status: 404 });
		await expect(identitySave(previous, 0, '123')).rejects.toMatchObject({ status: 400 });
		expect(await (await identitySave(previous, 0)).json()).toEqual({ version: 1 });
		await expect(search('', 'nik', '1234567890123456')).rejects.toMatchObject({ status: 401 });
		await expect(search(admin, 'nik', '1234567890123456')).rejects.toMatchObject({ status: 403 });
		await expect(search(previous, 'nik', '1234567890123456', null, 'https://other.example')).rejects.toMatchObject({ status: 403 });
		await expect(search(previous, 'nik', '123')).rejects.toMatchObject({ status: 400 });
		await expect(search(previous, 'name', 'ab')).rejects.toMatchObject({ status: 400 });
		expect(await (await search(next, 'phone', '081234567890')).json()).toEqual({ sessions: [], nextCursor: null });
		expect(await (await search(next, 'name', 'pelanggan')).json()).toEqual({ sessions: [], nextCursor: null });
		expect((await (await search(previous, 'name', 'LANGGAN')).json()).sessions).toMatchObject([{ ticket_id: ticketId }]);
		expect((await (await search(previous, 'phone', '+62 812-3456-7890')).json()).sessions).toMatchObject([{ ticket_id: ticketId }]);
		expect(await (await search(previous, 'name', '%%%')).json()).toEqual({ sessions: [], nextCursor: null });
		const found = await search(previous, 'nik', '1234567890123456');
		expect(found.headers.get('cache-control')).toBe('private, no-store');
		const foundBody = await found.json();
		expect(foundBody.sessions).toMatchObject([{ ticket_id: ticketId, name: 'Pelanggan Uji' }]);
		expect(JSON.stringify(foundBody)).not.toContain('1234567890123456');
		const extraTickets = Array.from({ length: 21 }, () => randomUUID());
		try {
			for (const [index, id] of extraTickets.entries()) {
				await authPool.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1901-01-01', 'lm', $2)", [id, 1000000000 + index]);
				await authPool.query("INSERT INTO service_sessions (ticket_id, owner_id, customer_nik, customer_name) VALUES ($1, $2, '1234567890123456', 'Pelanggan Uji')", [id, oldUser.id]);
			}
			const firstPage = await (await search(previous, 'nik', '1234567890123456')).json();
			expect(firstPage.sessions).toHaveLength(20);
			expect(firstPage.nextCursor).toBeTruthy();
			const secondPage = await (await search(previous, 'nik', '1234567890123456', firstPage.nextCursor)).json();
			expect(secondPage.sessions).toHaveLength(2);
			expect(secondPage.nextCursor).toBeNull();
			expect(new Set([...firstPage.sessions, ...secondPage.sessions].map((entry: { ticket_id: string }) => entry.ticket_id)).size).toBe(22);
			const firstNamePage = await (await search(previous, 'name', 'pelanggan')).json();
			const secondNamePage = await (await search(previous, 'name', 'PELANGGAN', firstNamePage.nextCursor)).json();
			expect(firstNamePage.sessions).toHaveLength(20);
			expect(secondNamePage.sessions).toHaveLength(2);
			expect(new Set([...firstNamePage.sessions, ...secondNamePage.sessions].map((entry: { ticket_id: string }) => entry.ticket_id)).size).toBe(22);
		} finally {
			for (const id of extraTickets) {
				await authPool.query('DELETE FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2', [id, oldUser.id]);
				await authPool.query('DELETE FROM queue_tickets WHERE id = $1', [id]);
			}
		}
		await expect(identitySave(previous, 0)).rejects.toMatchObject({ status: 409 });
		const ownerIdentity = await identityGet(previous);
		expect(ownerIdentity.headers.get('cache-control')).toBe('private, no-store');
		expect(await ownerIdentity.json()).toMatchObject({ name: 'Pelanggan Uji', nik: '1234567890123456', version: 1 });
		expect(JSON.stringify(await customerView(authPool, token))).not.toContain('1234567890123456');
		expect(await actions.default!(event(admin, { operation: 'disable-staff', userId: oldUser.id }))).toMatchObject({ staffMessage: expect.stringMatching(/dinonaktifkan dan sesi masuknya dicabut\.$/), changedId: oldUser.id });
		expect(await auth.api.getSession({ headers: new Headers({ cookie: previous }) })).toBeNull();
		await expect(identityGet(previous)).rejects.toMatchObject({ status: 401 });
		await expect(getPhoto({ request: request(photoUrl, previous), url: photoUrl } as Parameters<typeof getPhoto>[0])).rejects.toMatchObject({ status: 401 });
		await expect(getNote({ request: request(noteUrl, previous), url: noteUrl } as Parameters<typeof getNote>[0])).rejects.toMatchObject({ status: 401 });
		await expect(getPhoto({ request: request(photoUrl, next), url: photoUrl } as Parameters<typeof getPhoto>[0])).rejects.toMatchObject({ status: 404 });
		await expect(getNote({ request: request(noteUrl, next), url: noteUrl } as Parameters<typeof getNote>[0])).rejects.toMatchObject({ status: 404 });
		expect((await customerView(authPool, token)).items[0].description).toBe('Cincin uji');
		const query = 'mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { transferServiceSession(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) { id } }';
		const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie: admin }, body: JSON.stringify({ query, variables: { id: randomUUID(), ticketId, previousOwnerId: oldUser.id, newOwnerId: newUser.id, expectedVersion: 0 } }) });
		expect((await response.json()).data.transferServiceSession.id).toBeDefined();
		expect(await customerView(authPool, token)).toBeNull();
		expect(await (await identityGet(next)).json()).toMatchObject({ name: 'Pelanggan Uji', nik: '1234567890123456', version: 2 });
		expect((await (await search(next, 'phone', '081234567890')).json()).sessions).toMatchObject([{ ticket_id: ticketId }]);
		expect((await (await search(next, 'name', 'pelanggan')).json()).sessions).toMatchObject([{ ticket_id: ticketId }]);
		await expect(identitySave(next, 1)).rejects.toMatchObject({ status: 409 });
		const transferredPhoto = await getPhoto({ request: request(photoUrl, next), url: photoUrl } as Parameters<typeof getPhoto>[0]);
		const transferredNote = await getNote({ request: request(noteUrl, next), url: noteUrl } as Parameters<typeof getNote>[0]);
		for (const response of [transferredPhoto, transferredNote]) {
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
		}
		expect(await openServiceSession(authPool, ticketId, newUser.id)).toMatchObject({ ticket_id: ticketId });
		expect((await authPool.query('SELECT 1 FROM service_desk_assignments WHERE ticket_id = $1 AND released_at IS NULL', [ticketId])).rowCount).toBe(0);
		const nextToken = randomBytes(32).toString('base64url'), nextDesk = randomUUID();
		await assignDesk(authPool, ticketId, newUser.id, nextDesk, `Meja ${randomUUID().slice(0, 8)}`);
		await connectTablet(authPool, nextDesk, nextToken, newUser.id);
		expect((await customerView(authPool, nextToken)).items[0].description).toBe('Cincin uji');
	}, 30000);
	it('only lets admins disable kiosk accounts, revokes sessions and allows reactivation', async () => {
		const admin = await signIn('admin');
		const cs = await signIn('cs');
		const email = `${randomUUID()}@example.test`;
		const password = `${randomUUID()}-${randomUUID()}`;
		const created = await auth.api.createUser({ body: { email, password, name: 'Kiosk Test', role: 'kiosk' } });
		const login = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
		const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
		const state = (value: string) => kioskState({ request: new Request('http://localhost:5173/kios/state', { headers: { cookie: value } }) } as Parameters<typeof kioskState>[0]);
		const active = await state(cookie);
		expect(active.headers.get('cache-control')).toBe('private, no-store');
		expect(await active.json()).toEqual({ active: true });
		expect(await (await state(cs)).json()).toEqual({ active: false });
		expect(await (await state('')).json()).toEqual({ active: false });
		const values = { operation: 'disable-kiosk', userId: created.user.id };
		for (const actor of ['', cs, cookie]) await expect(actions.default!(event(actor, values))).rejects.toMatchObject({ status: actor ? 403 : 303 });
		const adminSession = await auth.api.getSession({ headers: new Headers({ cookie: admin }) });
		expect(await actions.default!(event(admin, { ...values, userId: adminSession!.user.id }))).toMatchObject({ status: 400 });
		expect(await actions.default!(event(admin, values))).toMatchObject({ kioskMessage: expect.stringMatching(/^Akun kios .+ dinonaktifkan dan sesinya dicabut\.$/), changedId: created.user.id });
		expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
		expect(await (await state(cookie)).json()).toEqual({ active: false });
		const issue = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query: 'mutation($id: ID!) { issueKioskTicket(id: $id, lane: lm) { id } }', variables: { id: randomUUID() } }) });
		expect((await issue.json()).errors).toBeDefined();
		await expect(auth.api.signInEmail({ body: { email, password } })).rejects.toBeDefined();
		expect(await actions.default!(event(admin, { operation: 'enable-kiosk', userId: created.user.id }))).toMatchObject({ kioskMessage: expect.stringMatching(/^Akun kios .+ diaktifkan\. Kios perlu masuk kembali\.$/), changedId: created.user.id });
		expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
		expect(await (await state(cookie)).json()).toEqual({ active: false });
		expect((await auth.api.signInEmail({ body: { email, password } })).user.id).toBe(created.user.id);
	}, 30000);
	it('lets admins register desks and one customer tablet per desk, and disable that tablet', async () => {
		const admin = await signIn('admin');
		const cs = await signIn('cs');
		const label = `Meja ${randomUUID().slice(0, 8)}`;
		for (const actor of ['', cs]) await expect(deskActions.default!(deskEvent(actor, { operation: 'create-desk', label }))).rejects.toMatchObject({ status: actor ? 403 : 303 });
		expect(await deskActions.default!(deskEvent(admin, { operation: 'create-desk', label }))).toEqual({ deskMessage: `${label} ditambahkan.` });
		expect(await deskActions.default!(deskEvent(admin, { operation: 'create-desk', label: ` ${label.toUpperCase()} ` }))).toMatchObject({ status: 400, data: { deskError: 'Nama meja sudah terdaftar.' } });
		const deskId = (await authPool.query('SELECT id FROM service_desks WHERE label = $1', [label])).rows[0].id;
		testDesks.add(deskId);
		const tablet = { name: 'Tablet Uji', email: `${randomUUID()}@example.test`, password: `${randomUUID()}-${randomUUID()}`, role: 'customer_tablet' };
		expect(await actions.default!(event(admin, tablet))).toMatchObject({ status: 400 });
		expect(await actions.default!(event(admin, { ...tablet, deskId }))).toMatchObject({ success: true });
		expect(await actions.default!(event(admin, { ...tablet, email: `${randomUUID()}@example.test`, deskId }))).toMatchObject({ status: 400, data: { message: 'Pilih meja yang belum memiliki tablet pelanggan.' } });
		const created = (await authPool.query('SELECT u.id, u.role FROM customer_tablets t JOIN "user" u ON u.id = t.user_id WHERE t.desk_id = $1', [deskId])).rows[0];
		expect(created.role).toBe('customer_tablet');
		// The list shows the desk of a customer tablet account and none for other roles.
		const listed = async (query: string) => { const request = new Request(`http://localhost:5173/admin/users?${query}`, { headers: { cookie: admin } }); return ((await load({ request, url: new URL(request.url) } as Parameters<typeof load>[0])) as { users: { email: string; desk: string | null }[] }).users; };
		expect((await listed(`q=${encodeURIComponent(tablet.email)}`)).map((user) => user.desk)).toEqual([label]);
		expect((await listed('peran=admin')).every((user) => user.desk === null)).toBe(true);
		const login = await auth.api.signInEmail({ body: { email: tablet.email, password: tablet.password }, asResponse: true });
		const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
		await expect(auth.api.signOut({ headers: new Headers({ cookie }) })).rejects.toBeDefined();
		// The desk page shows who selected the desk and names the tablet and desk in its results.
		const deskRow = async () => ((await deskLoad({ request: new Request('http://localhost:5173/admin/meja', { headers: { cookie: admin } }) } as unknown as Parameters<typeof deskLoad>[0])) as { desks: { id: string; tablet: string | null; holder: string | null; serving: boolean }[] }).desks.find((desk) => desk.id === deskId);
		expect(await deskRow()).toMatchObject({ tablet: 'Tablet Uji', holder: null, serving: false });
		const csUser = (await auth.api.getSession({ headers: new Headers({ cookie: cs }) }))!.user;
		await selectMyDesk(authPool, csUser.id, deskId);
		expect(await deskRow()).toMatchObject({ holder: csUser.name, serving: false });
		expect(await deskActions.default!(deskEvent(admin, { operation: 'unbind-tablet', deskId }))).toEqual({ deskMessage: `Tablet Uji dilepas dari ${label}; akunnya tetap ada dan dapat dipasang di meja lain.` });
		expect(await deskActions.default!(deskEvent(admin, { operation: 'bind-tablet', deskId, userId: created.id }))).toEqual({ deskMessage: `Tablet Uji dipasang di ${label}. Tablet menampilkan pelayanan berikutnya di meja ini.` });
		expect(await actions.default!(event(admin, { operation: 'disable-kiosk', userId: created.id }))).toEqual({ kioskMessage: 'Akun tablet pelanggan Tablet Uji dinonaktifkan dan sesinya dicabut.', changedId: created.id });
		expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
	}, 30000);
});
