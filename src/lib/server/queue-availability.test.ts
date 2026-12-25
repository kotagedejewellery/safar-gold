import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assignWaitingNumbers, callTicket, myQueueDesk, publicQueueDisplay, queueHistory, setAbsence } from './queue';
import { deskStatuses, myAvailability, readyAfterService, setAvailability } from './queue-availability';
import { openServiceSession, cancelServiceSession } from './service-session';
import { selectMyDesk } from './service-desks';

// Assignment takes any number waiting today, so these tests run on their own schema whose empty copies shadow the shared
// tables: real connections (for the concurrency checks) and no other test's numbers.
const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('automatic queue assignment, four desks with four CS and four tablets', { timeout: 60000 }, () => {
	const schema = `queue_assign_${randomUUID().slice(0, 8)}`;
	const tables = ['"user"', 'queue_tickets', 'queue_call_events', 'queue_recall_events', 'queue_absence_events', 'queue_cancellation_events', 'queue_audio_events', 'service_desks', 'customer_tablets', 'customer_pairings', 'cs_desk_selections', 'cs_queue_availability', 'service_sessions', 'service_desk_assignments'];
	let admin: Pool, pool: Pool;
	const cs = [1, 2, 3, 4].map((n) => `assign-cs-${n}`), desks = cs.map(() => randomUUID());
	const query = (text: string, values: unknown[] = []) => pool.query(text, values);

	beforeAll(async () => {
		admin = new Pool({ connectionString: process.env.DATABASE_URL });
		await admin.query(`CREATE SCHEMA ${schema}`);
		for (const table of tables) await admin.query(`CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING DEFAULTS INCLUDING IDENTITY INCLUDING INDEXES INCLUDING GENERATED)`);
		pool = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema},public`, max: 12 });
	});
	afterAll(async () => { await pool?.end(); await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); await admin?.end(); });
	beforeEach(async () => {
		for (const table of tables) await query(`DELETE FROM ${schema}.${table}`);
		for (const [index, id] of cs.entries()) {
			await query(`INSERT INTO "user" (id, name, email, "emailVerified", role) VALUES ($1, $2, $3, true, 'cs')`, [id, `CS ${index + 1}`, `${id}@example.test`]);
			await query(`INSERT INTO "user" (id, name, email, "emailVerified", role) VALUES ($1, $1, $2, true, 'customer_tablet')`, [`tablet-${index}`, `tablet-${index}@example.test`]);
			await query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [desks[index], `Meja ${index + 1}`, id]);
			await query('INSERT INTO customer_tablets (user_id, desk_id) VALUES ($1, $2)', [`tablet-${index}`, desks[index]]);
			await selectMyDesk(pool, id, desks[index]);
		}
	});
	let clock = 0;
	async function take(lane: 'lm' | 'perhiasan', number: number) {
		const id = randomUUID();
		await query(`INSERT INTO queue_tickets (id, service_date, lane, number, created_at) VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date, $2, $3, now() + $4 * interval '1 millisecond')`, [id, lane, number, ++clock]);
		return id;
	}
	// Every CS ready, free for longer the lower their number.
	async function allReady(users = cs) {
		for (const id of users) { await setAvailability(pool, id, true); await query("UPDATE cs_queue_availability SET ready_at = now() - (10 - $2::int) * interval '1 second' WHERE user_id = $1", [id, Number(id.slice(-1))]); }
	}
	const state = async (id: string) => (await myAvailability(pool, id)).state;
	async function serve(id: string, ticket: string) {
		await openServiceSession(pool, ticket, id);
		await query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [randomUUID(), ticket, `Meja ${id.slice(-1)}`, id]);
	}

	it('gives the first number taken to the longest-free CS across lanes, one each, and keeps the fifth waiting until a CS is free', async () => {
		const tickets = [await take('perhiasan', 1), await take('lm', 1), await take('perhiasan', 2), await take('lm', 2), await take('perhiasan', 3)];
		// Nobody has said they are ready: nothing is called.
		expect(await assignWaitingNumbers(pool)).toEqual([]);
		await allReady();
		const calls = await assignWaitingNumbers(pool);
		expect(calls).toEqual(cs.map((user_id, index) => ({ id: tickets[index], user_id, desk_label: `Meja ${index + 1}` })));
		expect((await query('SELECT desk_label FROM queue_audio_events ORDER BY id')).rows.map((row) => row.desk_label)).toEqual(['Meja 1', 'Meja 2', 'Meja 3', 'Meja 4']);
		expect((await publicQueueDisplay(pool)).filter((row) => row.status === 'called').map((row) => row.desk).sort()).toEqual(['Meja 1', 'Meja 2', 'Meja 3', 'Meja 4']);
		expect((await queueHistory(pool, tickets[0], null)).events).toMatchObject([{ action: 'auto_call', actor_name: 'CS 1' }]);
		expect(await assignWaitingNumbers(pool)).toEqual([]);

		// Three desks serve, CS 3 cancels: a short break, then the waiting number goes to Meja 3 and to nobody else.
		for (const [index, id] of cs.entries()) await serve(id, tickets[index]);
		expect(await Promise.all(cs.map(state))).toEqual(['serving', 'serving', 'serving', 'serving']);
		await cancelServiceSession(pool, tickets[2], cs[2], 'Uji pembagian');
		expect(await myAvailability(pool, cs[2])).toMatchObject({ state: 'soon', accepting: true, ready_in: 30 });
		expect(await assignWaitingNumbers(pool)).toEqual([]);
		await query("UPDATE cs_queue_availability SET ready_at = now() - interval '1 second' WHERE user_id = $1", [cs[2]]);
		expect(await assignWaitingNumbers(pool)).toEqual([{ id: tickets[4], user_id: cs[2], desk_label: 'Meja 3' }]);
		expect((await deskStatuses(pool)).map(({ label, cs_name, has_tablet, state, lane, number }) => [label, cs_name, has_tablet, state, lane, number])).toEqual([
			['Meja 1', 'CS 1', true, 'serving', 'perhiasan', 1], ['Meja 2', 'CS 2', true, 'serving', 'lm', 1], ['Meja 3', 'CS 3', true, 'awaiting', 'perhiasan', 3], ['Meja 4', 'CS 4', true, 'serving', 'lm', 2]]);
		expect((await myQueueDesk(pool, cs[2])).active).toMatchObject([{ ticket_id: tickets[4], called_desk: 'Meja 3', session_started: false }]);
	});

	it('never gives a number to a CS who paused, left the dashboard, has no desk, is blocked or was ready on an earlier day', async () => {
		const ticket = await take('lm', 1);
		await allReady();
		await setAvailability(pool, cs[0], false);
		await query("UPDATE cs_queue_availability SET seen_at = now() - interval '46 seconds' WHERE user_id = $1", [cs[1]]);
		await selectMyDesk(pool, cs[2], null);
		await query('UPDATE "user" SET banned = true WHERE id = $1', [cs[3]]);
		expect(await Promise.all(cs.slice(0, 3).map(state))).toEqual(['paused', 'paused', 'no_desk']);
		expect(await assignWaitingNumbers(pool)).toEqual([]);
		await query('UPDATE "user" SET banned = false WHERE id = $1', [cs[3]]);
		await query("UPDATE cs_queue_availability SET ready_at = now() - interval '1 day' WHERE user_id = $1", [cs[3]]);
		expect(await myAvailability(pool, cs[3])).toMatchObject({ state: 'paused', accepting: false });
		expect(await assignWaitingNumbers(pool)).toEqual([]);
		await expect(setAvailability(pool, cs[2], true)).rejects.toThrow('No desk selected');
		await setAvailability(pool, cs[3], true);
		expect(await assignWaitingNumbers(pool)).toMatchObject([{ id: ticket, user_id: cs[3] }]);
	});

	it('counts a started session that never reached the desk as serving, and frees the CS after an absence', async () => {
		const [first, second] = [await take('lm', 1), await take('lm', 2)];
		await allReady([cs[0]]);
		await assignWaitingNumbers(pool);
		await setAbsence(pool, first, randomUUID(), 'absent', cs[0]);
		expect(await state(cs[0])).toBe('soon');
		await setAvailability(pool, cs[0], true);
		await assignWaitingNumbers(pool);
		await openServiceSession(pool, second, cs[0]);
		expect(await state(cs[0])).toBe('serving');
		await expect(callTicket(pool, await take('lm', 3), cs[0])).rejects.toThrow('Caller serving at desk');
		// Pausing holds through the end of the service.
		await setAvailability(pool, cs[0], false);
		await cancelServiceSession(pool, second, cs[0], 'Uji pembagian');
		await readyAfterService(pool, cs[0]);
		expect(await state(cs[0])).toBe('paused');
	});

	it('gives each number to one CS and each CS one number when dashboards refresh and CS call by hand at the same time', async () => {
		for (let round = 0; round < 40; round++) {
			await query('DELETE FROM queue_call_events'); await query('DELETE FROM queue_tickets');
			const tickets: string[] = [];
			for (let n = 1; n <= 6; n++) tickets.push(await take(n % 2 ? 'lm' : 'perhiasan', n));
			await allReady();
			await Promise.all([...Array.from({ length: 6 }, () => assignWaitingNumbers(pool)), ...cs.slice(0, 2).map((id, index) => callTicket(pool, tickets[index], id).catch((error) => { if (!/^(Caller|Ticket)/.test(error.message)) throw error; }))]);
			const { rows } = await query("SELECT called_by, count(*)::int AS n FROM queue_tickets WHERE status = 'called' GROUP BY 1 ORDER BY 1");
			expect(rows).toEqual(cs.map((called_by) => ({ called_by, n: 1 })));
			expect((await query('SELECT count(*)::int AS n FROM queue_call_events')).rows[0].n).toBe(4);
		}
	});
});
