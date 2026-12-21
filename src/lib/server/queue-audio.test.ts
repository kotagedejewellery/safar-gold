import { randomUUID } from 'node:crypto';
import { Client, type Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { authPool } from './auth';
import { callTicket, publicQueueAudio, recallTicket } from './queue';
import { GET } from '../../routes/api/queue-audio/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('queue audio feed', () => {
	afterAll(async () => { await authPool.end(); });
	it('emits calls and recalls once, in order, with only public fields and bounded pages', async () => {
		const client = new Client({ connectionString: process.env.DATABASE_URL });
		await client.connect();
		try {
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid PRIMARY KEY, service_date date, lane text, number int, status text DEFAULT \'waiting\', called_by text)');
			await client.query('CREATE TEMP TABLE queue_call_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid UNIQUE, actor_id text, desk_label text)');
			await client.query('CREATE TEMP TABLE queue_recall_events (id uuid PRIMARY KEY, ticket_id uuid, actor_id text, called_at timestamptz DEFAULT clock_timestamp())');
			await client.query('CREATE TEMP TABLE queue_audio_events (id bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid, service_date date, lane text, number int, desk_label text, recall boolean NOT NULL DEFAULT false)');
			const connection = { query: client.query.bind(client), release: () => {} };
			const pool = { query: client.query.bind(client), connect: async () => connection } as unknown as Pool;
			const actor = 'test-owner', ids = [randomUUID(), randomUUID()], numbers = [1, 2];
			const recalls = Array.from({ length: 22 }, () => randomUUID());
			const baseline = await publicQueueAudio(pool, null);
			await client.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'lm', $3), ($2, (now() AT TIME ZONE 'Asia/Jakarta')::date, 'perhiasan', $4)", [...ids, ...numbers]);
			await callTicket(pool, ids[0], actor);
			// A second CS calls the other lane: one CS calls one customer at a time.
			await callTicket(pool, ids[1], 'test-owner-2');
			await callTicket(pool, ids[0], actor);
			await recallTicket(pool, ids[0], recalls[0], actor);
			await recallTicket(pool, ids[0], recalls[0], actor);
			for (const id of recalls.slice(1)) await recallTicket(pool, ids[0], id, actor);
			const first = await publicQueueAudio(pool, baseline.cursor);
			const second = await publicQueueAudio(pool, first.cursor);
			const calls = [...first.calls, ...second.calls];
			expect(first.calls).toHaveLength(20);
			expect(calls).toHaveLength(24);
			expect(calls.filter((call) => call.number === numbers[0])).toHaveLength(23);
			expect(calls.filter((call) => call.number === numbers[1])).toHaveLength(1);
			expect(new Set(calls.map((call) => call.id)).size).toBe(24);
			expect(calls.every((call, i) => i === 0 || BigInt(calls[i - 1].id) < BigInt(call.id))).toBe(true);
			expect(Object.keys(calls[0]).sort()).toEqual(['id', 'lane', 'number']);
			// Only recalls are marked, so the TV opens them with "Panggilan ulang".
			expect(calls.slice(0, 2).every((call) => !('recall' in call)) && calls.slice(2).every((call) => call.recall === true)).toBe(true);
			expect((await publicQueueAudio(pool, second.cursor)).calls).toEqual([]);
			await expect(publicQueueAudio(pool, '-1')).rejects.toThrow('Invalid audio cursor');
			const response = await GET({ url: new URL('http://localhost/api/queue-audio') } as Parameters<typeof GET>[0]);
			expect(response.headers.get('cache-control')).toBe('no-store');
			expect((await response.json()).calls).toEqual([]);
		} finally { await client.end(); }
	}, 30000);
});
