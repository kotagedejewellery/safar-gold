import { randomUUID } from 'node:crypto';
import { Client, type Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { callTicket, publicQueueDisplay, recallTicket } from './queue';

// The public display shows only the latest call per lane, which other test files change while running in
// parallel. These checks run on one connection whose temporary tables shadow the shared ones, so no other
// test can become the latest call between an action and its assertion.
const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('public queue display', () => {
	it('shows the latest call per lane with only its active desk, and a recall makes a ticket latest again', async () => {
		const client = new Client({ connectionString: process.env.DATABASE_URL });
		await client.connect();
		try {
			await client.query("CREATE TEMP TABLE queue_tickets (id uuid PRIMARY KEY, service_date date, lane text, number int, status text DEFAULT 'waiting', called_by text)");
			await client.query('CREATE TEMP TABLE queue_call_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid UNIQUE, actor_id text, called_at timestamptz DEFAULT clock_timestamp())');
			await client.query('CREATE TEMP TABLE queue_recall_events (id uuid PRIMARY KEY, ticket_id uuid, actor_id text, called_at timestamptz DEFAULT clock_timestamp())');
			await client.query('CREATE TEMP TABLE queue_audio_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid, service_date date, lane text, number int, desk_label text)');
			await client.query('CREATE TEMP TABLE service_desk_assignments (ticket_id uuid, desk_label text, released_at timestamptz)');
			const connection = { query: client.query.bind(client), release: () => {} };
			const pool = { query: client.query.bind(client), connect: async () => connection } as unknown as Pool;
			const actor = 'display-test', [first, second, waiting] = [randomUUID(), randomUUID(), randomUUID()];
			await client.query(`INSERT INTO queue_tickets (id, service_date, lane, number) VALUES
				($1, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', 1), ($2, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', 2),
				($3, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', 3)`, [first, second, waiting]);
			await callTicket(pool, first, actor);
			expect(await publicQueueDisplay(pool)).toEqual([{ lane: 'perhiasan', number: 1, status: 'called' }, { lane: 'perhiasan', number: 2, status: 'waiting' }, { lane: 'perhiasan', number: 3, status: 'waiting' }]);
			await client.query("INSERT INTO service_desk_assignments (ticket_id, desk_label) VALUES ($1, 'Meja 1')", [first]);
			expect((await publicQueueDisplay(pool))[0]).toEqual({ lane: 'perhiasan', number: 1, status: 'called', desk: 'Meja 1' });
			await callTicket(pool, second, actor);
			// Only the latest call is shown, so the earlier ticket's desk is not public any more.
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 2, status: 'called' }]);
			await recallTicket(pool, first, randomUUID(), actor);
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 1, status: 'called', desk: 'Meja 1' }]);
			await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1', [first]);
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 1, status: 'called' }]);
		} finally { await client.end(); }
	}, 30000);
});
