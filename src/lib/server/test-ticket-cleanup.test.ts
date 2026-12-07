import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { callTicket, issueTicket, publicQueueDisplay } from './queue';
import { cancelWaitingTestTickets } from './test-ticket-cleanup';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('test ticket cleanup', () => {
	afterAll(async () => { await authPool.end(); });
	it('cancels only the given numbers that are still waiting, so they leave the TV list', async () => {
		const email = `${randomUUID()}@example.test`;
		const user = await auth.api.createUser({ body: { email, password: `${randomUUID()}-${randomUUID()}`, name: 'Cleanup Test', role: 'cs' } });
		const waiting = randomUUID(), called = randomUUID(), untracked = randomUUID();
		const ticket = await issueTicket(authPool, waiting, 'lm');
		await issueTicket(authPool, called, 'lm');
		await issueTicket(authPool, untracked, 'lm');
		await callTicket(authPool, called, user.user.id);
		expect(await cancelWaitingTestTickets(authPool, [waiting, called])).toBe(1);
		const rows = await authPool.query('SELECT id, status FROM queue_tickets WHERE id = ANY($1::uuid[])', [[waiting, called, untracked]]);
		expect(Object.fromEntries(rows.rows.map((row) => [row.id, row.status]))).toEqual({ [waiting]: 'cancelled', [called]: 'called', [untracked]: 'waiting' });
		expect((await publicQueueDisplay(authPool)).some((row) => row.lane === 'lm' && row.number === ticket.number && row.status === 'waiting')).toBe(false);
		await cancelWaitingTestTickets(authPool, [untracked]);
	});
});
