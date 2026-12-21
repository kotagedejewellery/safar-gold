import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { listPendingInspections, pendingInspectionSummary } from './inspection';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('pending inspections', () => {
	afterAll(async () => { await authPool.end(); });
	it('counts latest pending notes and distinct sessions across dates without exposing details', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, lane text) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid, cancelled_at timestamptz, completed_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_items (id uuid, ticket_id uuid, removed_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE inspection_notes (id uuid, item_id uuid, phase text, kind text, status text, created_at timestamptz) ON COMMIT DROP');
			const tickets = [randomUUID(), randomUUID()], items = [randomUUID(), randomUUID(), randomUUID()];
			await client.query("INSERT INTO queue_tickets VALUES ($1, 'lm'), ($2, 'perhiasan')", tickets);
			await client.query('INSERT INTO service_sessions VALUES ($1), ($2)', tickets);
			await client.query('INSERT INTO service_items VALUES ($1, $4), ($2, $4), ($3, $5)', [...items, ...tickets]);
			await client.query(`INSERT INTO inspection_notes VALUES
				($1, $6, 'initial', 'xrf', 'pending', '2025-01-01'),
				($2, $6, 'initial', 'xrf', 'recorded', '2025-01-02'),
				($3, $6, 'validation', 'xrf', 'pending', '2025-01-03'),
				($4, $7, 'initial', 'weight', 'pending', '2025-01-04'),
				($5, $8, 'initial', 'magnet', 'recorded', '2025-01-05')`, [...Array.from({ length: 5 }, () => randomUUID()), ...items]);
			const summary = await pendingInspectionSummary(client as unknown as Pool);
			expect(summary.lanes).toEqual([{ lane: 'lm', pending_notes: 2, affected_sessions: 1 }, { lane: 'perhiasan', pending_notes: 0, affected_sessions: 0 }]);
			expect(Number.isNaN(Date.parse(summary.captured_at))).toBe(false);
		} finally { await client.query('ROLLBACK'); client.release(); }
	});
	it('shows only the latest pending notes of the owner with stable pagination', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, lane text, number integer, service_date date) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid, owner_id text, cancelled_at timestamptz, completed_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_items (id uuid, ticket_id uuid, description text, removed_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE inspection_notes (id uuid, item_id uuid, phase text, kind text, status text, created_at timestamptz) ON COMMIT DROP');
			const firstTicket = randomUUID(), otherTicket = randomUUID();
			await client.query("INSERT INTO queue_tickets VALUES ($1, 'lm', 1, '2026-01-01'), ($2, 'perhiasan', 1, '2026-01-02')", [firstTicket, otherTicket]);
			await client.query("INSERT INTO service_sessions VALUES ($1, 'owner'), ($2, 'other')", [firstTicket, otherTicket]);
			const noteIds: string[] = [];
			for (let index = 0; index < 22; index++) {
				const item = randomUUID(), note = randomUUID(); noteIds.push(note);
				await client.query("INSERT INTO service_items VALUES ($1, $2, 'Barang')", [item, firstTicket]);
				await client.query("INSERT INTO inspection_notes VALUES ($1, $2, 'initial', 'magnet', 'pending', '2026-01-01T00:00:00Z')", [note, item]);
				if (index === 0) await client.query("INSERT INTO inspection_notes VALUES ($1, $2, 'initial', 'magnet', 'recorded', '2026-01-02T00:00:00Z')", [randomUUID(), item]);
			}
			const otherItem = randomUUID(), otherNote = randomUUID();
			await client.query("INSERT INTO service_items VALUES ($1, $2, 'Barang lain')", [otherItem, otherTicket]);
			await client.query("INSERT INTO inspection_notes VALUES ($1, $2, 'initial', 'xrf', 'pending', '2026-01-03T00:00:00Z')", [otherNote, otherItem]);
			const pool = client as unknown as Pool;
			const expected = noteIds.slice(1).sort().reverse();
			const page = await listPendingInspections(pool, 'owner', null);
			expect(page.inspections.map((n) => n.id)).toEqual(expected.slice(0, 20));
			expect(page.nextCursor).toBe(expected[19]);
			const next = await listPendingInspections(pool, 'owner', page.nextCursor);
			expect(next.inspections.map((n) => n.id)).toEqual(expected.slice(20));
			expect((await listPendingInspections(pool, 'other', null)).inspections.map((n) => n.id)).toEqual([otherNote]);
			expect((await listPendingInspections(pool, 'owner', otherNote)).inspections).toEqual([]);
			await expect(listPendingInspections(pool, 'owner', 'invalid')).rejects.toThrow('Invalid inspection cursor');
			// A cancelled session's pending steps are no longer work to do.
			await client.query('UPDATE service_sessions SET cancelled_at = now() WHERE ticket_id = $1', [otherTicket]);
			expect((await listPendingInspections(pool, 'other', null)).inspections).toEqual([]);
		} finally { await client.query('ROLLBACK'); client.release(); }
	});
	it('allows CS and admin but denies other roles and anonymous access', async () => {
		const accounts: string[] = [];
		const query = '{ myPendingInspections { inspections { id } } }';
		try {
			for (const role of ['admin', 'cs', 'finance', 'kiosk'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const account = await auth.api.createUser({ body: { email, password, name: 'Pending Test', role } }); accounts.push(account.user.id);
				const signedIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				const cookie = signedIn.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
				const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query }) });
				const body = await response.json();
				if (role === 'admin' || role === 'cs') expect(body.data.myPendingInspections.inspections).toEqual([]);
				else expect(body.errors).toBeDefined();
				const summaryResponse = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query: '{ adminPendingInspectionSummary { captured_at lanes { lane pending_notes affected_sessions } } }' }) });
				const summary = await summaryResponse.json();
				if (role === 'admin') expect(summary.data.adminPendingInspectionSummary.lanes).toHaveLength(2);
				else expect(summary.errors).toBeDefined();
			}
			const anonymous = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) });
			expect((await anonymous.json()).errors).toBeDefined();
			const anonymousSummary = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ adminPendingInspectionSummary { captured_at } }' }) });
			expect((await anonymousSummary.json()).errors).toBeDefined();
		} finally { for (const id of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
	}, 30000);
});
