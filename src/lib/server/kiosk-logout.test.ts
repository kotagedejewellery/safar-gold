import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { issueTicket as issueQueueTicket } from './queue';
import { cancelWaitingTestTickets } from './test-ticket-cleanup';
import { yoga } from './graphql';
import { GET as kioskState } from '../../routes/kios/state/+server';
import { POST as finishKioskRequest } from '../../routes/kios/request/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

// Every number this file issues is tracked so the ones left waiting are cancelled afterwards.
const issuedTickets = new Set<string>();
const issueTicket: typeof issueQueueTicket = (pool, id, ...rest) => { issuedTickets.add(id); return issueQueueTicket(pool, id, ...rest); };

describe.skipIf(!local)('kiosk logout', () => {
	afterAll(async () => { await cancelWaitingTestTickets(authPool, issuedTickets); await authPool.end(); });
	async function session(role: 'kiosk' | 'admin' | 'cs' | 'customer_tablet') {
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		await auth.api.createUser({ body: { email, password, name: 'Synthetic test', role } });
		const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
		return { cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; '), password };
	}
	function request(path: string, cookie: string, body: object, ip = '198.51.100.1') {
		return auth.handler(new Request(`http://localhost:5173/api/auth/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173', cookie, 'x-forwarded-for': ip }, body: JSON.stringify(body) }));
	}
	it('limits attempts by account even when the supplied IP changes', async () => {
		const kiosk = await session('kiosk');
		for (let i = 1; i <= 5; i++) expect((await request('kiosk-sign-out', kiosk.cookie, { password: 'incorrect' }, `198.51.100.${i}`)).status).toBe(400);
		expect((await request('kiosk-sign-out', kiosk.cookie, { password: kiosk.password }, '198.51.100.6')).status).toBe(429);
		expect(await auth.api.getSession({ headers: new Headers({ cookie: kiosk.cookie }) })).toBeTruthy();
	});
	it('preserves ordinary logout for admin and CS', async () => {
		for (const role of ['admin', 'cs'] as const) {
			const actor = await session(role);
			expect((await request('sign-out', actor.cookie, {})).status).toBe(200);
			expect(await auth.api.getSession({ headers: new Headers({ cookie: actor.cookie }) })).toBeNull();
		}
	});
	it('requires the kiosk password and revokes only the verified session', async () => {
		const kiosk = await session('kiosk');
		expect((await request('sign-out', kiosk.cookie, {})).status).toBe(403);
		expect((await request('revoke-sessions', kiosk.cookie, {})).status).toBe(403);
		expect((await request('kiosk-sign-out', kiosk.cookie, {})).status).toBe(400);
		expect((await request('kiosk-sign-out', kiosk.cookie, { password: 'wrong' })).status).toBe(400);
		expect(await auth.api.getSession({ headers: new Headers({ cookie: kiosk.cookie }) })).toBeTruthy();
		expect((await request('kiosk-sign-out', kiosk.cookie, { password: kiosk.password })).status).toBe(200);
		expect(await auth.api.getSession({ headers: new Headers({ cookie: kiosk.cookie }) })).toBeNull();
	});
	it('signs a desk tablet out only with its account password', async () => {
		const tablet = await session('customer_tablet');
		expect((await request('sign-out', tablet.cookie, {})).status).toBe(403);
		expect((await request('revoke-sessions', tablet.cookie, {})).status).toBe(403);
		expect((await request('kiosk-sign-out', tablet.cookie, { password: 'wrong' }, '198.51.100.30')).status).toBe(400);
		expect(await auth.api.getSession({ headers: new Headers({ cookie: tablet.cookie }) })).toBeTruthy();
		expect((await request('kiosk-sign-out', tablet.cookie, { password: tablet.password }, '198.51.100.31')).status).toBe(200);
		expect(await auth.api.getSession({ headers: new Headers({ cookie: tablet.cookie }) })).toBeNull();
	});
	it('refuses the device logout for staff accounts', async () => {
		const cs = await session('cs');
		expect((await request('kiosk-sign-out', cs.cookie, { password: cs.password }, '198.51.100.32')).status).toBe(401);
		expect(await auth.api.getSession({ headers: new Headers({ cookie: cs.cookie }) })).toBeTruthy();
	});
	it('recovers a ticket from the server and refuses logout until it is finished', async () => {
		const kiosk = await session('kiosk');
		const current = await auth.api.getSession({ headers: new Headers({ cookie: kiosk.cookie }) });
		const id = randomUUID();
		const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie: kiosk.cookie }, body: JSON.stringify({ query: 'mutation($id: ID!) { issueKioskTicket(id: $id, lane: lm) { id number lane status service_date } }', variables: { id } }) });
		const issued = (await response.json()).data.issueKioskTicket;
		expect(await issueTicket(authPool, id, 'lm', { userId: current!.user.id, sessionId: current!.session.id })).toEqual(issued);
		await expect(issueTicket(authPool, randomUUID(), 'lm', { userId: current!.user.id, sessionId: current!.session.id })).rejects.toThrow('awaiting completion');
		const state = await kioskState({ request: new Request('http://localhost:5173/kios/state', { headers: { cookie: kiosk.cookie } }) } as Parameters<typeof kioskState>[0]);
		expect(await state.json()).toMatchObject({ active: true, pending: { id, lane: 'lm' } });
		await authPool.query(`UPDATE queue_tickets t SET service_date = (SELECT date '1900-01-01' - days FROM generate_series(0, 365000) AS days WHERE NOT EXISTS (SELECT 1 FROM queue_tickets e WHERE e.service_date = date '1900-01-01' - days AND e.lane = t.lane AND e.number = t.number) LIMIT 1) WHERE id = $1`, [id]);
		const oldState = await kioskState({ request: new Request('http://localhost:5173/kios/state', { headers: { cookie: kiosk.cookie } }) } as Parameters<typeof kioskState>[0]);
		expect(await oldState.json()).toMatchObject({ pending: { id, previous_day: true } });
		expect((await request('kiosk-sign-out', kiosk.cookie, { password: kiosk.password }, '198.51.100.22')).status).toBe(409);
		const url = new URL('http://localhost:5173/kios/request');
		const finish = () => finishKioskRequest({ url, request: new Request(url, { method: 'POST', headers: { 'content-type': 'application/json', origin: url.origin, cookie: kiosk.cookie }, body: JSON.stringify({ id }) }) } as Parameters<typeof finishKioskRequest>[0]);
		expect((await finish()).status).toBe(200);
		expect((await finish()).status).toBe(200);
		await expect(issueTicket(authPool, id, 'lm', { userId: current!.user.id, sessionId: current!.session.id })).rejects.toThrow('already completed');
		expect((await request('kiosk-sign-out', kiosk.cookie, { password: kiosk.password }, '198.51.100.22')).status).toBe(200);
	});
	it('serializes ticket issuance against logout', async () => {
		const kiosk = await session('kiosk');
		const current = await auth.api.getSession({ headers: new Headers({ cookie: kiosk.cookie }) });
		const id = randomUUID();
		const [issue, logout] = await Promise.allSettled([
			issueTicket(authPool, id, 'lm', { userId: current!.user.id, sessionId: current!.session.id }),
			request('kiosk-sign-out', kiosk.cookie, { password: kiosk.password }, '198.51.100.23')
		]);
		expect(logout.status).toBe('fulfilled');
		if (logout.status !== 'fulfilled') return;
		if (logout.value.status === 200) expect(issue.status).toBe('rejected');
		else { expect(logout.value.status).toBe(409); expect(issue.status).toBe('fulfilled'); }
	});
});
