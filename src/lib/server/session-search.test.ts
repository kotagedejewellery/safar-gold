import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { findServiceSession } from './service-session';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('session search', () => {
	afterAll(async () => { await authPool.end(); });
	it('matches ticket date, lane, number and owner without exposing other sessions', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, service_date date, lane text, number int) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid, owner_id text, started_at timestamptz, cancelled_at timestamptz) ON COMMIT DROP');
			const ids = Array.from({ length: 4 }, () => randomUUID());
			await client.query("INSERT INTO queue_tickets VALUES ($1, '2026-01-01', 'lm', 1), ($2, '2026-01-01', 'perhiasan', 1), ($3, '2026-01-02', 'lm', 1), ($4, '2026-01-01', 'lm', 2)", ids);
			await client.query("INSERT INTO service_sessions VALUES ($1, 'owner', now()), ($2, 'other', now()), ($3, 'owner', now())", ids.slice(0, 3));
			const pool = client as unknown as Pool;
			expect(await findServiceSession(pool, 'owner', '2026-01-01', 'lm', 1)).toMatchObject({ ticket_id: ids[0], service_date: '2026-01-01', lane: 'lm', number: 1 });
			expect(await findServiceSession(pool, 'owner', '2026-01-02', 'lm', 1)).toMatchObject({ ticket_id: ids[2] });
			expect(await findServiceSession(pool, 'owner', '2026-01-01', 'perhiasan', 1)).toBeNull();
			expect(await findServiceSession(pool, 'other', '2026-01-01', 'lm', 1)).toBeNull();
			expect(await findServiceSession(pool, 'owner', '2026-01-01', 'lm', 2)).toBeNull();
			for (const [date, lane, number] of [['2026-02-30', 'lm', 1], ['0000-01-01', 'lm', 1], ['2026-01-01', 'bad', 1], ['2026-01-01', 'lm', 0], ['2026-01-01', 'lm', 1.5]] as const) await expect(findServiceSession(pool, 'owner', date, lane, number)).rejects.toThrow('Invalid session search');
		} finally { await client.query('ROLLBACK'); client.release(); }
	});
	it('restricts the GraphQL query to CS and admin', async () => {
		const accounts: string[] = [];
		const query = '{ myServiceSessionByTicket(date: "2026-01-01", lane: lm, number: 1) { ticket_id } }';
		try {
			for (const role of ['admin', 'cs', 'finance', 'kiosk'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const created = await auth.api.createUser({ body: { email, password, name: 'Search Test', role } }); accounts.push(created.user.id);
				const signedIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				const cookie = signedIn.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
				const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query }) });
				const body = await response.json();
				if (role === 'admin' || role === 'cs') expect(body.data.myServiceSessionByTicket).toBeNull();
				else expect(body.errors).toBeDefined();
			}
			const anonymous = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) });
			expect((await anonymous.json()).errors).toBeDefined();
		} finally { for (const id of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
	}, 30000);
});
