import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { adminActiveServices, myQueueDesk } from './queue';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('CS queue desk', () => {
	afterAll(async () => { await authPool.end(); });
	it('returns the lowest waiting number per lane and only the actor\'s own active services', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, lane text, number int, status text, service_date date, called_by text, call_name text) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid, owner_id text, service_stage text, customer_name text, customer_phone text, started_at timestamptz DEFAULT now(), cancelled_at timestamptz, completed_at timestamptz, transaction_intent text, item_count int, payout_bank text, payout_account_number text, payout_account_name text) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE queue_call_events (ticket_id uuid, called_at timestamptz, actor_id text, desk_label text) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_desk_assignments (id uuid, ticket_id uuid, desk_label text, released_at timestamptz, assigned_at timestamptz DEFAULT now()) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE customer_pairings (desk_assignment_id uuid, device_hash text, device_expires_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE queue_recall_events (id uuid, ticket_id uuid, actor_id text, called_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE queue_absence_events (id uuid, ticket_id uuid, actor_id text, action text, created_at timestamptz) ON COMMIT DROP');
			const pool = client as unknown as Pool;
			const empty = await myQueueDesk(pool, 'cs-a');
			expect(empty.absent).toEqual([]);
			expect(empty.lanes).toEqual([{ lane: 'lm', waiting: 0, next_id: null, next_number: null }, { lane: 'perhiasan', waiting: 0, next_id: null, next_number: null }]);
			expect(empty.active).toEqual([]);

			const t = Array.from({ length: 9 }, () => randomUUID());
			await client.query(`INSERT INTO queue_tickets VALUES
				($1, 'lm', 7, 'waiting', (now() AT TIME ZONE 'Asia/Jakarta')::date, NULL),
				($2, 'lm', 5, 'waiting', (now() AT TIME ZONE 'Asia/Jakarta')::date, NULL),
				($3, 'lm', 2, 'waiting', (now() AT TIME ZONE 'Asia/Jakarta')::date - 1, NULL),
				($4, 'lm', 3, 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-a'),
				($5, 'perhiasan', 4, 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-a'),
				($6, 'perhiasan', 1, 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date - 1, 'cs-a'),
				($7, 'lm', 4, 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-b'),
				($8, 'perhiasan', 2, 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-a'),
				($9, 'lm', 1, 'called', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-a')`, t);
			// t4: own session with desk + live tablet. t6: yesterday's own session left at a desk since yesterday (no longer active).
			// t7: another CS's session. t8: own session today whose desk was released (finished). t9: own session today, no desk yet.
			await client.query(`INSERT INTO service_sessions VALUES ($1, 'cs-a', 'inspection', 'Siti', '0812'), ($2, 'cs-a', NULL, 'Budi', NULL), ($3, 'cs-b', 'welcome', NULL, NULL), ($4, 'cs-a', 'review', NULL, NULL), ($5, 'cs-a', NULL, NULL, NULL)`, [t[3], t[5], t[6], t[7], t[8]]);
			const [d4, d6, d7, d8] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
			await client.query(`INSERT INTO service_desk_assignments VALUES ($1, $2, 'Meja 1', NULL), ($3, $4, 'Meja 2', NULL), ($5, $6, 'Meja 3', NULL), ($7, $8, 'Meja 4', now())`, [d4, t[3], d6, t[5], d7, t[6], d8, t[7]]);
			await client.query(`INSERT INTO customer_pairings VALUES ($1, 'device-a', now() + interval '1 hour'), ($2, 'device-b', now() - interval '1 minute'), ($3, 'device-c', now() + interval '1 hour')`, [d4, d6, d7]);
			await client.query("UPDATE service_desk_assignments SET assigned_at = now() - interval '1 day' WHERE id = $1", [d6]);

			const desk = await myQueueDesk(pool, 'cs-a');
			expect(desk.lanes).toEqual([{ lane: 'lm', waiting: 2, next_id: t[1], next_number: 5 }, { lane: 'perhiasan', waiting: 0, next_id: null, next_number: null }]);
			const byNumber = Object.fromEntries(desk.active.map((row) => [`${row.lane}-${row.number}`, row]));
			expect(Object.keys(byNumber).sort()).toEqual(['lm-1', 'lm-3', 'perhiasan-4']);
			expect(byNumber['lm-3']).toMatchObject({ ticket_id: t[3], session_started: true, desk_label: 'Meja 1', tablet_connected: true, service_stage: 'inspection', identity_complete: true });
			expect(byNumber['perhiasan-4']).toMatchObject({ ticket_id: t[4], session_started: false, desk_label: null, tablet_connected: false });
			expect(byNumber['lm-1']).toMatchObject({ session_started: true, desk_label: null });

			// Newest activity first: a number called just now leads, even with a lower number than older sessions.
			await client.query("UPDATE service_sessions SET started_at = now() - interval '1 hour'");
			await client.query("INSERT INTO queue_call_events VALUES ($1, now())", [t[4]]);
			expect((await myQueueDesk(pool, 'cs-a')).active[0].ticket_id).toBe(t[4]);
			const other = await myQueueDesk(pool, 'cs-b');
			expect(other.active.map((row) => row.ticket_id)).toEqual([t[6]]);
			expect(other.active[0]).toMatchObject({ desk_label: 'Meja 3', tablet_connected: true });

			// A number not yet started carries its recall count and the seconds since its last call or recall (by the
			// database clock); a started session carries neither.
			await client.query("UPDATE queue_call_events SET called_at = now() - interval '5 minutes' WHERE ticket_id = $1", [t[4]]);
			const waited = (await myQueueDesk(pool, 'cs-a')).active.find((row) => row.ticket_id === t[4]);
			expect(waited).toMatchObject({ recall_count: 0 });
			expect(waited.called_seconds_ago).toBeGreaterThanOrEqual(299);
			await client.query("INSERT INTO queue_recall_events VALUES ($1, $3, 'cs-a', now() - interval '2 minutes'), ($2, $3, 'cs-a', now() - interval '1 minute')", [randomUUID(), randomUUID(), t[4]]);
			const recalled = (await myQueueDesk(pool, 'cs-a')).active;
			expect(recalled.find((row) => row.ticket_id === t[4])).toMatchObject({ recall_count: 2 });
			expect(recalled.find((row) => row.ticket_id === t[4]).called_seconds_ago).toBeGreaterThanOrEqual(59);
			expect(recalled.find((row) => row.ticket_id === t[4]).called_seconds_ago).toBeLessThan(120);
			expect(recalled.find((row) => row.ticket_id === t[3])).toMatchObject({ recall_count: null, called_seconds_ago: null });

			// Numbers this CS marked absent today are listed (latest first) so one can be restored; others are not.
			const [a1, a2, a3, a4] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
			await client.query(`INSERT INTO queue_tickets VALUES ($1, 'lm', 11, 'absent', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-a'),
				($2, 'perhiasan', 12, 'absent', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-a'), ($3, 'lm', 13, 'absent', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'cs-b'),
				($4, 'lm', 14, 'absent', (now() AT TIME ZONE 'Asia/Jakarta')::date - 1, 'cs-a')`, [a1, a2, a3, a4]);
			await client.query("INSERT INTO queue_absence_events VALUES ($1, $2, 'cs-a', 'absent', now() - interval '5 minutes'), ($3, $4, 'cs-a', 'absent', now())", [randomUUID(), a1, randomUUID(), a2]);
			expect((await myQueueDesk(pool, 'cs-a')).absent).toEqual([{ ticket_id: a2, lane: 'perhiasan', number: 12 }, { ticket_id: a1, lane: 'lm', number: 11 }]);
		} finally { await client.query('ROLLBACK'); client.release(); }
	});
	it('lists services in progress across all CS for admins, without customer identity', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, lane text, number int, status text, service_date date, called_by text) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid, owner_id text, service_stage text, customer_name text, started_at timestamptz DEFAULT now(), cancelled_at timestamptz, completed_at timestamptz, transaction_intent text, item_count int, payout_bank text, payout_account_number text, payout_account_name text) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE queue_call_events (ticket_id uuid, called_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_desk_assignments (id uuid, ticket_id uuid, desk_label text, released_at timestamptz, assigned_at timestamptz DEFAULT now()) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE customer_pairings (desk_assignment_id uuid, device_hash text, device_expires_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE "user" (id text, name text) ON COMMIT DROP');
			await client.query(`INSERT INTO "user" VALUES ('cs-a', 'Siti'), ('cs-b', 'Budi')`);
			const pool = client as unknown as Pool;
			expect(await adminActiveServices(pool)).toEqual({ services: [], truncated: false });
			const t = Array.from({ length: 5 }, () => randomUUID());
			const today = "(now() AT TIME ZONE 'Asia/Jakarta')::date";
			// t0: cs-a at a desk with a tablet. t1: cs-b called today, session not started. t2: cs-b session cancelled.
			// t3: cs-a session whose desk was released (finished). t4: waiting, never called.
			await client.query(`INSERT INTO queue_tickets VALUES ($1, 'perhiasan', 3, 'called', ${today}, 'cs-a'), ($2, 'lm', 8, 'called', ${today}, 'cs-b'),
				($3, 'lm', 9, 'called', ${today}, 'cs-b'), ($4, 'lm', 2, 'called', ${today}, 'cs-a'), ($5, 'lm', 10, 'waiting', ${today}, NULL)`, t);
			await client.query(`INSERT INTO service_sessions (ticket_id, owner_id, service_stage, customer_name, started_at, cancelled_at) VALUES
				($1, 'cs-a', 'inspection', 'Rahasia', now() - interval '25 minutes', NULL), ($2, 'cs-b', NULL, NULL, now(), now()), ($3, 'cs-a', 'review', NULL, now(), NULL)`, [t[0], t[2], t[3]]);
			const [d0, d3] = [randomUUID(), randomUUID()];
			await client.query(`INSERT INTO service_desk_assignments VALUES ($1, $2, 'Meja 2', NULL), ($3, $4, 'Meja 1', now())`, [d0, t[0], d3, t[3]]);
			await client.query(`INSERT INTO customer_pairings VALUES ($1, 'device', now() + interval '1 hour')`, [d0]);
			await client.query('INSERT INTO queue_call_events VALUES ($1, now())', [t[1]]);
			const { services, truncated } = await adminActiveServices(pool);
			expect(truncated).toBe(false);
			expect(services.map((row) => row.ticket_id)).toEqual([t[1], t[0]]);
			expect(services[0]).toMatchObject({ cs_name: 'Budi', session_started: false, desk_label: null, tablet_connected: false });
			expect(services[1]).toMatchObject({ cs_name: 'Siti', session_started: true, desk_label: 'Meja 2', tablet_connected: true, service_stage: 'inspection' });
			expect(Date.now() - Date.parse(services[1].since)).toBeGreaterThan(24 * 60 * 1000);
			expect(JSON.stringify(services)).not.toContain('Rahasia');
		} finally { await client.query('ROLLBACK'); client.release(); }
	});
	it('allows only CS and administrators through GraphQL', async () => {
		const accounts: string[] = [];
		try {
			for (const role of ['admin', 'cs', 'finance', 'kiosk'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const created = await auth.api.createUser({ body: { email, password, name: 'Desk Test', role } });
				accounts.push(created.user.id);
				const signedIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				const cookie = signedIn.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
				const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query: '{ myQueueDesk { lanes { lane waiting next_id next_number } active { ticket_id } } }' }) });
				const body = await response.json();
				if (role === 'admin' || role === 'cs') { expect(body.data.myQueueDesk.lanes).toHaveLength(2); expect(body.data.myQueueDesk.active).toEqual([]); }
				else expect(body.errors).toBeDefined();
				// The store-wide list of services in progress is for administrators only.
				const adminResponse = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query: '{ adminActiveServices { services { ticket_id cs_name } truncated } }' }) });
				const adminBody = await adminResponse.json();
				if (role === 'admin') expect(Array.isArray(adminBody.data.adminActiveServices.services)).toBe(true);
				else expect(adminBody.errors).toBeDefined();
			}
			const anonymous = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ myQueueDesk { lanes { lane } } }' }) });
			expect((await anonymous.json()).errors).toBeDefined();
		} finally { for (const id of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
	}, 30000);
});
