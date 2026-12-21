import { randomUUID } from 'node:crypto';
import { Client, type Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { callTicket, publicQueueDisplay, recallTicket } from './queue';

// The public display shows the latest call per lane (and earlier calls still on their way), which other test files change while running in
// parallel. These checks run on one connection whose temporary tables shadow the shared ones, so no other
// test can become the latest call between an action and its assertion.
const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('public queue display', () => {
	it('shows the latest call per lane with the desk it was called to or its active desk, and a recall makes a ticket latest again', async () => {
		const client = new Client({ connectionString: process.env.DATABASE_URL });
		await client.connect();
		try {
			await client.query("CREATE TEMP TABLE queue_tickets (id uuid PRIMARY KEY, service_date date, lane text, number int, status text DEFAULT 'waiting', called_by text)");
			await client.query('CREATE TEMP TABLE queue_call_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid UNIQUE, actor_id text, called_at timestamptz DEFAULT clock_timestamp(), desk_label text)');
			await client.query('CREATE TEMP TABLE service_desks (id uuid PRIMARY KEY, label text)');
			await client.query('CREATE TEMP TABLE cs_desk_selections (user_id text PRIMARY KEY, desk_id uuid)');
			await client.query('CREATE TEMP TABLE queue_recall_events (id uuid PRIMARY KEY, ticket_id uuid, actor_id text, called_at timestamptz DEFAULT clock_timestamp())');
			await client.query('CREATE TEMP TABLE queue_audio_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid, service_date date, lane text, number int, desk_label text, recall boolean NOT NULL DEFAULT false)');
			await client.query('CREATE TEMP TABLE service_desk_assignments (ticket_id uuid, desk_label text, released_at timestamptz, assigned_at timestamptz DEFAULT now())');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid PRIMARY KEY, owner_id text, started_at timestamptz DEFAULT now(), cancelled_at timestamptz, completed_at timestamptz)');
			const connection = { query: client.query.bind(client), release: () => {} };
			const pool = { query: client.query.bind(client), connect: async () => connection } as unknown as Pool;
			const actor = 'display-test', [first, second, waiting] = [randomUUID(), randomUUID(), randomUUID()];
			await client.query(`INSERT INTO queue_tickets (id, service_date, lane, number) VALUES
				($1, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', 1), ($2, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', 2),
				($3, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', 3)`, [first, second, waiting]);
			await callTicket(pool, first, actor);
			// Waiting rows carry the lane's full waiting count: the screen lists at most five numbers but says how many wait.
			expect(await publicQueueDisplay(pool)).toEqual([{ lane: 'perhiasan', number: 1, status: 'called' }, { lane: 'perhiasan', number: 2, status: 'waiting', waiting_total: 2 }, { lane: 'perhiasan', number: 3, status: 'waiting', waiting_total: 2 }]);
			const extra = Array.from({ length: 5 }, () => randomUUID());
			await client.query(`INSERT INTO queue_tickets (id, service_date, lane, number) SELECT id, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', 10 + ord FROM unnest($1::uuid[]) WITH ORDINALITY AS u(id, ord)`, [extra]);
			const many = (await publicQueueDisplay(pool)).filter((row) => row.status === 'waiting');
			expect(many.map((row) => [row.number, row.waiting_total])).toEqual([[2, 7], [3, 7], [11, 7], [12, 7], [13, 7]]);
			await client.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [extra]);
			await client.query("INSERT INTO service_desk_assignments (ticket_id, desk_label) VALUES ($1, 'Meja 1')", [first]);
			expect((await publicQueueDisplay(pool))[0]).toEqual({ lane: 'perhiasan', number: 1, status: 'called', desk: 'Meja 1' });
			// The CS now works at Meja 2: the next call shows that desk at once, before any session is placed.
			const desk = randomUUID();
			await client.query("INSERT INTO service_desks (id, label) VALUES ($1, 'Meja 2')", [desk]);
			// A second CS at Meja 2 calls the next number while the first customer is still on the way to Meja 1.
			const other = 'display-test-2';
			await client.query('INSERT INTO cs_desk_selections (user_id, desk_id) VALUES ($1, $2)', [other, desk]);
			await callTicket(pool, second, other);
			// The latest call comes first; the earlier one stays listed with its desk until its session starts.
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 2, status: 'called', desk: 'Meja 2' }, { lane: 'perhiasan', number: 1, status: 'called', desk: 'Meja 1' }]);
			expect((await client.query('SELECT desk_label FROM queue_audio_events ORDER BY id')).rows.map((row) => row.desk_label)).toEqual([null, 'Meja 2']);
			await recallTicket(pool, first, randomUUID(), actor);
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 1, status: 'called', desk: 'Meja 1', recalls: 1 }, { lane: 'perhiasan', number: 2, status: 'called', desk: 'Meja 2' }]);
			// The recall names the desk the session is placed at, not the CS's current desk.
			expect((await client.query('SELECT desk_label FROM queue_audio_events ORDER BY id DESC LIMIT 1')).rows[0].desk_label).toBe('Meja 1');
			await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1', [first]);
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')[0]).toEqual({ lane: 'perhiasan', number: 1, status: 'called', recalls: 1 });
			// Once the CS opens the session of the called number, the TV may leave its queue slide.
			await client.query('INSERT INTO service_sessions (ticket_id, owner_id) VALUES ($1, $2)', [first, actor]);
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 1, status: 'called', recalls: 1, in_service: true }, { lane: 'perhiasan', number: 2, status: 'called', desk: 'Meja 2' }]);
			// A started session leaves the list of calls on their way; the latest call stays as it is.
			await client.query('INSERT INTO service_sessions (ticket_id, owner_id) VALUES ($1, $2)', [second, other]);
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 1, status: 'called', recalls: 1, in_service: true }]);
			// A cancelled session is no call any more: the lane shows the call before it.
			await client.query('UPDATE service_sessions SET cancelled_at = now() WHERE ticket_id = $1', [first]);
			expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called')).toEqual([{ lane: 'perhiasan', number: 2, status: 'called', desk: 'Meja 2', in_service: true }]);
		} finally { await client.end(); }
	}, 30000);

	it('calls one customer at a time per CS: a number on its way or a session at the desk holds the next call', async () => {
		const client = new Client({ connectionString: process.env.DATABASE_URL });
		await client.connect();
		try {
			await client.query("CREATE TEMP TABLE queue_tickets (id uuid PRIMARY KEY, service_date date, lane text, number int, status text DEFAULT 'waiting', called_by text)");
			await client.query('CREATE TEMP TABLE queue_call_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid UNIQUE, actor_id text, called_at timestamptz DEFAULT clock_timestamp(), desk_label text)');
			await client.query('CREATE TEMP TABLE service_desks (id uuid PRIMARY KEY, label text)');
			await client.query('CREATE TEMP TABLE cs_desk_selections (user_id text PRIMARY KEY, desk_id uuid)');
			await client.query('CREATE TEMP TABLE queue_audio_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid, service_date date, lane text, number int, desk_label text, recall boolean NOT NULL DEFAULT false)');
			await client.query('CREATE TEMP TABLE service_desk_assignments (ticket_id uuid, desk_label text, released_at timestamptz, assigned_at timestamptz DEFAULT now())');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid PRIMARY KEY, owner_id text, started_at timestamptz DEFAULT now(), cancelled_at timestamptz, completed_at timestamptz)');
			const connection = { query: client.query.bind(client), release: () => {} };
			const pool = { query: client.query.bind(client), connect: async () => connection } as unknown as Pool;
			const [cs, otherCs] = ['call-guard-1', 'call-guard-2'], [first, second, third] = [randomUUID(), randomUUID(), randomUUID()];
			await client.query(`INSERT INTO queue_tickets (id, service_date, lane, number) SELECT id, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'lm', ord FROM unnest($1::uuid[]) WITH ORDINALITY AS u(id, ord)`, [[first, second, third]]);
			const status = async (id: string) => (await client.query('SELECT status FROM queue_tickets WHERE id = $1', [id])).rows[0].status;
			await callTicket(pool, first, cs);
			// The first customer is still on the way: the CS's next call is refused and the number keeps waiting.
			await expect(callTicket(pool, second, cs)).rejects.toThrow('Caller awaiting customer');
			expect(await status(second)).toBe('waiting');
			// Another CS at another desk calls it meanwhile; asking again for the CS's own call still answers it.
			await callTicket(pool, second, otherCs);
			await expect(callTicket(pool, first, cs)).resolves.toMatchObject({ number: 1, status: 'called' });
			// The session starts and is placed at the desk: the CS is serving there until the desk is left.
			await client.query('INSERT INTO service_sessions (ticket_id, owner_id) VALUES ($1, $2)', [first, cs]);
			await client.query("INSERT INTO service_desk_assignments (ticket_id, desk_label) VALUES ($1, 'Meja 1')", [first]);
			await expect(callTicket(pool, third, cs)).rejects.toThrow('Caller serving at desk');
			await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1', [first]);
			await expect(callTicket(pool, third, cs)).resolves.toMatchObject({ number: 3, status: 'called' });
		} finally { await client.end(); }
	}, 30000);
});
