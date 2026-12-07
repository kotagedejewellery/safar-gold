import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { todayQueueSummary } from './queue';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('today queue summary', () => {
	afterAll(async () => { await authPool.end(); });
	it('counts current statuses and opened sessions for today only, including empty lanes', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, lane text, status text, service_date date) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid, cancelled_at timestamptz) ON COMMIT DROP');
			const empty = await todayQueueSummary(client as unknown as Pool);
			expect(empty.lanes.map((lane) => lane.total)).toEqual([0, 0]);
			const ids = Array.from({ length: 6 }, () => randomUUID());
			await client.query(`INSERT INTO queue_tickets VALUES
				($1, 'lm', 'waiting', (now() AT TIME ZONE 'Asia/Jakarta')::date),
				($2, 'lm', 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date),
				($3, 'perhiasan', 'absent', (now() AT TIME ZONE 'Asia/Jakarta')::date),
				($4, 'perhiasan', 'cancelled', (now() AT TIME ZONE 'Asia/Jakarta')::date),
				($5, 'lm', 'waiting', (now() AT TIME ZONE 'Asia/Jakarta')::date - 1),
				($6, 'lm', 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date)`, ids);
			await client.query('INSERT INTO service_sessions VALUES ($1, NULL), ($2, NULL), ($3, now())', [ids[1], ids[4], ids[5]]);
			const summary = await todayQueueSummary(client as unknown as Pool);
			expect(summary.lanes.map(({ service_date, captured_at, ...lane }) => lane)).toEqual([
				{ lane: 'lm', total: 3, waiting: 1, called: 2, absent: 0, cancelled: 0, sessions_opened: 2, sessions_cancelled: 1 },
				{ lane: 'perhiasan', total: 2, waiting: 0, called: 0, absent: 1, cancelled: 1, sessions_opened: 0, sessions_cancelled: 0 }
			]);
			expect(summary.service_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			expect(Number.isNaN(Date.parse(summary.captured_at))).toBe(false);
			const yesterday = (await client.query("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date - 1)::text AS date")).rows[0].date;
			const previous = await todayQueueSummary(client as unknown as Pool, yesterday);
			expect(previous.service_date).toBe(yesterday);
			expect(previous.lanes[0]).toMatchObject({ lane: 'lm', total: 1, waiting: 1, sessions_opened: 1 });
			expect(previous.lanes[1].total).toBe(0);
			for (const invalid of ['2026-02-30', '2026-13-01', '0000-01-01', 'not-a-date', '2026-1-1']) await expect(todayQueueSummary(client as unknown as Pool, invalid)).rejects.toThrow('Invalid service date');
		} finally { await client.query('ROLLBACK'); client.release(); }
	});
	it('allows only administrators to read the summary through GraphQL', async () => {
		const accounts: string[] = [];
		try {
			for (const role of ['admin', 'cs', 'finance', 'kiosk'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const created = await auth.api.createUser({ body: { email, password, name: 'Summary Test', role } });
				accounts.push(created.user.id);
				const signedIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				const cookie = signedIn.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
				const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query: '{ adminTodayQueueSummary { service_date captured_at lanes { lane total } } }' }) });
				const body = await response.json();
				if (role === 'admin') expect(body.data.adminTodayQueueSummary.lanes).toHaveLength(2);
				else expect(body.errors).toBeDefined();
				const historical = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query: '{ adminQueueSummary(serviceDate: "2020-02-29") { service_date lanes { lane total } } }' }) });
				const historyBody = await historical.json();
				if (role === 'admin') expect(historyBody.data.adminQueueSummary.service_date).toBe('2020-02-29');
				else expect(historyBody.errors).toBeDefined();
				if (role === 'admin') {
					const badDate = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query: '{ adminQueueSummary(serviceDate: "2026-02-30") { service_date } }' }) });
					expect((await badDate.json()).errors).toBeDefined();
				}
			}
			const anonymous = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ adminTodayQueueSummary { service_date } }' }) });
			expect((await anonymous.json()).errors).toBeDefined();
		} finally { for (const id of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
	}, 30000);
});
