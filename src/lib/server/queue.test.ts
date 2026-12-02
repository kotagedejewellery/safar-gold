import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { issueTicket } from './queue';

const url = process.env.QUEUE_TEST_DATABASE_URL;
const pool = url ? new Pool({ connectionString: url }) : null;

describe.skipIf(!pool)('ticket issuance on PostgreSQL', () => {
	afterAll(async () => { await pool?.end(); });
	it('creates unique numbers under concurrency and retries the same ticket safely', async () => {
		const ids = Array.from({ length: 8 }, () => randomUUID());
		const tickets = await Promise.all(ids.map((id) => issueTicket(pool!, id, 'lm')));
		expect(new Set(tickets.map((ticket) => ticket.number)).size).toBe(ids.length);
		const retries = await Promise.all(Array.from({ length: 4 }, () => issueTicket(pool!, ids[0], 'lm')));
		expect(retries.map((ticket) => ticket.number)).toEqual(Array(4).fill(tickets[0].number));
		await expect(issueTicket(pool!, ids[0], 'perhiasan')).rejects.toThrow('Ticket identifier already used');
	});

	it('rejects invalid input', async () => {
		await expect(issueTicket(pool!, 'not-a-uuid', 'lm')).rejects.toThrow('Invalid ticket identifier');
	});
});
