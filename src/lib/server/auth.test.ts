import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';

const url = process.env.DATABASE_URL;
const isLocal = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(url ?? '');

describe.skipIf(!isLocal)('authentication on the dedicated local database', () => {
	afterAll(async () => { await authPool.end(); });

	it('blocks public registration and allows only valid credentials to sign in', async () => {
		const email = `${randomUUID()}@example.test`;
		const password = `${randomUUID()}-${randomUUID()}`;
		const signup = await auth.handler(new Request('http://localhost:5173/api/auth/sign-up/email', {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
			body: JSON.stringify({ name: 'Test Admin', email, password })
		}));
		expect(signup.ok).toBe(false);
		await auth.api.createUser({ body: { name: 'Test User', email, password, role: 'user' } });
		const wrong = await auth.handler(new Request('http://localhost:5173/api/auth/sign-in/email', {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
			body: JSON.stringify({ email, password: 'wrong-password' })
		}));
		expect(wrong.ok).toBe(false);
		const signIn = await auth.handler(new Request('http://localhost:5173/api/auth/sign-in/email', {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
			body: JSON.stringify({ email, password })
		}));
		expect(signIn.ok).toBe(true);
		expect(signIn.headers.get('set-cookie')).toContain('HttpOnly');
	});

	it('rejects unauthenticated user administration', async () => {
		const response = await auth.handler(new Request('http://localhost:5173/api/auth/admin/list-users'));
		expect(response.ok).toBe(false);
	});

	it('creates CS and Finance roles without user-management permissions', async () => {
		for (const role of ['cs', 'finance'] as const) {
			const email = `${randomUUID()}@example.test`;
			const password = `${randomUUID()}-${randomUUID()}`;
			const created = await auth.api.createUser({
				body: {
					name: 'Test Staff',
					email,
					password,
					role
				}
			});
			expect(created.user.role).toBe(role);
			const permission = await auth.api.userHasPermission({
				body: { userId: created.user.id, permissions: { user: ['list'] } }
			});
			expect(permission.success).toBe(false);
			const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
			const cookies = signIn.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
			const response = await auth.handler(new Request('http://localhost:5173/api/auth/admin/list-users', {
				headers: { cookie: cookies }
			}));
			expect(response.status).toBe(403);
		}
	});

	it('changes a staff password only with the current password and revokes other sessions', async () => {
		const email = `${randomUUID()}@example.test`;
		const password = `${randomUUID()}-${randomUUID()}`;
		const nextPassword = `${randomUUID()}-${randomUUID()}`;
		await auth.api.createUser({ body: { name: 'Password Test', email, password, role: 'cs' } });
		async function cookie() {
			const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
			return response.headers.getSetCookie().map((part) => part.split(';')[0]).join('; ');
		}
		const current = await cookie();
		const other = await cookie();
		async function change(cookieValue: string, currentPassword: string) {
			return auth.handler(new Request('http://localhost:5173/api/auth/change-password', {
				method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173', cookie: cookieValue },
				body: JSON.stringify({ currentPassword, newPassword: nextPassword, revokeOtherSessions: true })
			}));
		}
		expect((await change('', password)).ok).toBe(false);
		expect((await change(current, 'incorrect-password')).ok).toBe(false);
		expect((await change(current, password)).ok).toBe(true);
		expect(await auth.api.getSession({ headers: new Headers({ cookie: other }) })).toBeNull();
		const oldSignIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
		expect(oldSignIn.ok).toBe(false);
		const newSignIn = await auth.api.signInEmail({ body: { email, password: nextPassword }, asResponse: true });
		expect(newSignIn.ok).toBe(true);
	});

	it('lets staff change their own name, and their sign-in email only with the current password', async () => {
		const accounts: string[] = [];
		async function account(role: 'cs' | 'kiosk') {
			const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
			const { user } = await auth.api.createUser({ body: { name: 'Nama Lama', email, password, role } });
			accounts.push(user.id);
			const cookie = async () => (await auth.api.signInEmail({ body: { email, password }, asResponse: true })).headers.getSetCookie().map((part) => part.split(';')[0]).join('; ');
			return { id: user.id, email, password, cookie };
		}
		const save = async (cookie: string, body: Record<string, unknown>) => {
			const response = await auth.handler(new Request('http://localhost:5173/api/auth/own-account', {
				method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173', cookie }, body: JSON.stringify(body)
			}));
			return { status: response.status, body: await response.json().catch(() => null) };
		};
		const stored = async (id: string) => (await authPool.query('SELECT name, email FROM "user" WHERE id = $1', [id])).rows[0];
		try {
			const staff = await account('cs'), colleague = await account('cs'), kiosk = await account('kiosk');
			const current = await staff.cookie(), elsewhere = await staff.cookie();
			expect((await save('', { name: 'X', email: staff.email })).status).toBe(401);
			expect((await save(await kiosk.cookie(), { name: 'X', email: kiosk.email })).status).toBe(401);

			// The name alone needs no password and leaves the other devices signed in.
			expect(await save(current, { name: '  Nama Baru ', email: staff.email.toUpperCase() })).toEqual({ status: 200, body: { name: 'Nama Baru', email: staff.email, emailChanged: false } });
			expect(await auth.api.getSession({ headers: new Headers({ cookie: elsewhere }) })).not.toBeNull();

			// A new email: the current password, a valid address, and one no other account uses in any letter case.
			const next = `${randomUUID()}@example.test`;
			for (const password of [undefined, '', 'kata-sandi-keliru']) expect(await save(current, { name: 'Lain', email: next, password })).toMatchObject({ status: 400, body: { code: 'INVALID_PASSWORD' } });
			expect(await save(current, { name: 'Lain', email: 'bukan-email', password: staff.password })).toMatchObject({ status: 400, body: { code: 'INVALID_ACCOUNT' } });
			expect(await save(current, { name: 'Lain', email: colleague.email.toUpperCase(), password: staff.password })).toMatchObject({ status: 409, body: { code: 'EMAIL_TAKEN' } });
			expect(await stored(staff.id)).toEqual({ name: 'Nama Baru', email: staff.email });

			expect(await save(current, { name: 'Nama Baru', email: next, password: staff.password })).toMatchObject({ status: 200, body: { email: next, emailChanged: true } });
			expect(await stored(staff.id)).toEqual({ name: 'Nama Baru', email: next });
			expect(await auth.api.getSession({ headers: new Headers({ cookie: elsewhere }) })).toBeNull();
			expect((await auth.api.getSession({ headers: new Headers({ cookie: current }) }))?.user).toMatchObject({ name: 'Nama Baru', email: next });
			expect((await auth.api.signInEmail({ body: { email: staff.email, password: staff.password }, asResponse: true })).ok).toBe(false);
			expect((await auth.api.signInEmail({ body: { email: next, password: staff.password }, asResponse: true })).ok).toBe(true);
		} finally {
			for (const table of ['"session"', '"account"']) await authPool.query(`DELETE FROM ${table} WHERE "userId" = ANY($1::text[])`, [accounts]);
			await authPool.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [accounts]);
		}
	});
});
