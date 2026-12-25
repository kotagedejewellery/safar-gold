import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { connectTablet, customerView, tabletToken } from './customer-pairing';
import { cancelledServicePrompt, serviceReviewPrompt, serviceReviewRecap, submitServiceReview } from './service-reviews';
import { actions } from '../../routes/pelanggan/+page.server';
import { load as recapLoad } from '../../routes/admin/penilaian-cs/+page.server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

// Completion releases the desk in the same transaction, as completeServiceSession does after a confirmed payment.
async function complete(ticketId: string, ownerId: string) {
	const client = await authPool.connect();
	try {
		await client.query('BEGIN');
		await client.query('UPDATE service_sessions SET completed_at = now(), completed_by = $2 WHERE ticket_id = $1', [ticketId, ownerId]);
		await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE ticket_id = $1 AND released_at IS NULL', [ticketId]);
		await client.query('COMMIT');
	} finally { client.release(); }
}

describe.skipIf(!local)('service reviews', () => {
	afterAll(async () => { await authPool.end(); });
	it('asks the tablet of a completed service once for a review that only admins read', async () => {
		const accounts: string[] = [], cookies: string[] = [];
		const tickets = [randomUUID(), randomUUID(), randomUUID()], desks = [randomUUID(), randomUUID(), randomUUID()];
		try {
			for (const role of ['cs', 'cs', 'admin', 'customer_tablet', 'customer_tablet'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const account = await auth.api.createUser({ body: { email, password, name: `Penilaian ${role} ${accounts.length}`, role } }); accounts.push(account.user.id);
				const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				cookies.push(response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; '));
			}
			const [cs, otherCs, , tabletUser, otherTabletUser] = accounts;
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 3; i++) {
				const owner = i === 1 ? otherCs : cs;
				await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','lm',$2)", [tickets[i], number + i]);
				await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [tickets[i], owner]);
				await authPool.query('INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by) VALUES ($1,$2,$3,$4)', [desks[i], tickets[i], `Uji ${desks[i]}`, owner]);
			}
			const token = tabletToken(tabletUser), otherToken = tabletToken(otherTabletUser);
			const all = (score: string) => ({ service: score, speed: score, appearance: score });
			await connectTablet(authPool, desks[0], token, cs);
			await connectTablet(authPool, desks[1], otherToken, otherCs);

			// During the service the tablet shows the service, not a review request.
			expect(await customerView(authPool, token)).not.toBeNull();
			expect(await serviceReviewPrompt(authPool, token)).toBeNull();
			await expect(submitServiceReview(authPool, token, tickets[0], all('5'), '')).rejects.toThrow('Review unavailable');

			// After completion the desk is free and only the tablet that served the customer asks for a review.
			await complete(tickets[0], cs);
			expect(await customerView(authPool, token)).toBeNull();
			expect(await serviceReviewPrompt(authPool, token)).toEqual({ review: { ticket_id: tickets[0], lane: 'lm', number, cs_name: 'Penilaian cs 0', reviewed: false, whatsapp: false } });
			expect(await serviceReviewPrompt(authPool, otherToken)).toBeNull();
			await expect(submitServiceReview(authPool, otherToken, tickets[0], all('5'), '')).rejects.toThrow('Review unavailable');
			await expect(submitServiceReview(authPool, token, tickets[0], all('6'), '')).rejects.toThrow('Rating required');
			await expect(submitServiceReview(authPool, token, tickets[0], all(''), 'Bagus')).rejects.toThrow('Rating required');
			// All three aspects are needed.
			await expect(submitServiceReview(authPool, token, tickets[0], { service: '5', speed: '4', appearance: '' }, '')).rejects.toThrow('Rating required');
			await expect(submitServiceReview(authPool, token, tickets[0], { service: '5', speed: '0', appearance: '4' }, '')).rejects.toThrow('Rating required');
			await expect(submitServiceReview(authPool, token, tickets[0], all('4'), 'x'.repeat(501))).rejects.toThrow('Comment too long');

			// The tablet form: only the desk tablet's own account, a score is needed, and the review is accepted once.
			const send = (cookie: string, fields: Record<string, string>) => actions.review!({ request: new Request('http://localhost/pelanggan?/review', { method: 'POST', body: new URLSearchParams(fields), headers: { cookie } }) } as any);
			expect(await send('', { ticketId: tickets[0], rating: '4' })).toMatchObject({ status: 400 });
			expect(await send(cookies[4], { ticketId: tickets[0], rating: '4' })).toMatchObject({ status: 400 });
			expect(await send(cookies[3], { ticketId: tickets[0], comment: 'Ramah' })).toMatchObject({ status: 400, data: { reviewMessage: expect.stringContaining('Pelayanan, Kecepatan dan Penampilan') } });
			expect(await send(cookies[3], { ticketId: tickets[0], rating: '4', speed: '5' })).toMatchObject({ status: 400, data: { reviewMessage: expect.stringContaining('Pilih nilai') } });
			await expect(send(cookies[3], { ticketId: tickets[0], rating: '4', speed: '5', appearance: '2', comment: '  Ramah dan jelas.  ' })).rejects.toMatchObject({ status: 303, location: '/pelanggan' });
			expect(await send(cookies[3], { ticketId: tickets[0], rating: '5', speed: '5', appearance: '5' })).toMatchObject({ status: 400 });
			await expect(submitServiceReview(authPool, token, tickets[0], all(''), '')).rejects.toThrow('Rating required');
			await expect(submitServiceReview(authPool, token, tickets[0], 'skip', '')).rejects.toThrow('Already reviewed');
			expect((await authPool.query('SELECT cs_id, rating, speed_rating, appearance_rating, comment FROM service_reviews WHERE ticket_id = $1', [tickets[0]])).rows).toEqual([{ cs_id: cs, rating: 4, speed_rating: 5, appearance_rating: 2, comment: 'Ramah dan jelas.' }]);

			// A short thank-you follows, then the idle screen.
			expect((await serviceReviewPrompt(authPool, token))!.review.reviewed).toBe(true);
			await authPool.query("UPDATE service_reviews SET created_at = now() - interval '3 minutes' WHERE ticket_id = $1", [tickets[0]]);
			expect(await serviceReviewPrompt(authPool, token)).toBeNull();

			// The request lasts 15 minutes after completion; a skipped review ends it without a score.
			await complete(tickets[1], otherCs);
			await authPool.query("UPDATE service_sessions SET completed_at = completed_at - interval '16 minutes' WHERE ticket_id = $1", [tickets[1]]);
			await authPool.query("UPDATE service_desk_assignments SET released_at = released_at - interval '16 minutes' WHERE id = $1", [desks[1]]);
			expect(await serviceReviewPrompt(authPool, otherToken)).toBeNull();
			await expect(submitServiceReview(authPool, otherToken, tickets[1], all('3'), '')).rejects.toThrow('Review unavailable');
			await authPool.query("UPDATE service_sessions SET completed_at = completed_at + interval '16 minutes' WHERE ticket_id = $1", [tickets[1]]);
			await authPool.query("UPDATE service_desk_assignments SET released_at = released_at + interval '16 minutes' WHERE id = $1", [desks[1]]);
			expect(await serviceReviewPrompt(authPool, otherToken)).not.toBeNull();
			await expect(send(cookies[4], { ticketId: tickets[1], rating: '2', comment: 'Tidak dihitung', skip: 'yes' })).rejects.toMatchObject({ status: 303 });
			expect((await authPool.query('SELECT rating, speed_rating, appearance_rating, comment FROM service_reviews WHERE ticket_id = $1', [tickets[1]])).rows).toEqual([{ rating: null, speed_rating: null, appearance_rating: null, comment: null }]);
			expect(await serviceReviewPrompt(authPool, otherToken)).toBeNull();

			// A desk released without completion (e.g. moved or cancelled) asks for nothing.
			await connectTablet(authPool, desks[2], token, cs);
			await authPool.query('UPDATE service_desk_assignments SET released_at = now() WHERE id = $1', [desks[2]]);
			expect(await serviceReviewPrompt(authPool, token)).toBeNull();
			await expect(submitServiceReview(authPool, token, tickets[2], all('5'), '')).rejects.toThrow('Review unavailable');

			// A cancelled service releases the desk at the same moment: its tablet says goodbye for two minutes, no one else's.
			expect(await cancelledServicePrompt(authPool, token)).toBeNull();
			await authPool.query("WITH s AS (UPDATE service_sessions SET cancelled_at = now(), cancelled_by = $2, cancel_reason = 'Uji batal' WHERE ticket_id = $1) UPDATE service_desk_assignments SET released_at = now() WHERE id = $3", [tickets[2], cs, desks[2]]);
			expect(await cancelledServicePrompt(authPool, token)).toEqual({ cancelled: { lane: 'lm', number: number + 2 } });
			expect(await cancelledServicePrompt(authPool, otherToken)).toBeNull();
			expect(await serviceReviewPrompt(authPool, token)).toBeNull();
			await authPool.query("WITH s AS (UPDATE service_sessions SET cancelled_at = cancelled_at - interval '3 minutes' WHERE ticket_id = $1) UPDATE service_desk_assignments SET released_at = released_at - interval '3 minutes' WHERE id = $2", [tickets[2], desks[2]]);
			expect(await cancelledServicePrompt(authPool, token)).toBeNull();

			// The recap: per CS and the latest scored reviews; admins only.
			const recap = await serviceReviewRecap(authPool);
			expect(recap.people.find((person) => person.id === cs)).toMatchObject({ recent_count: 1, recent_average: '4.0', recent_speed_average: '5.0', recent_appearance_average: '2.0', total_count: 1, total_average: '4.0', skipped_count: 0, low_count: 1, spread: [0, 0, 0, 1, 0] });
			expect(recap.people.find((person) => person.id === otherCs)).toMatchObject({ recent_count: 0, recent_average: null, recent_speed_average: null, total_count: 0, skipped_count: 1, low_count: 0, spread: [0, 0, 0, 0, 0] });
			// Completed services in the last 30 days count towards the response rate, reviewed or not.
			const completedBy = async (id: string) => (await authPool.query("SELECT count(*)::int AS n FROM service_sessions WHERE completed_by = $1 AND completed_at > now() - interval '30 days'", [id])).rows[0].n;
			expect(recap.people.find((person) => person.id === cs)!.completed_count).toBe(await completedBy(cs));
			expect(recap.people.find((person) => person.id === otherCs)!.completed_count).toBe(await completedBy(otherCs));
			expect(recap.people.find((person) => person.id === cs)!.completed_count).toBeGreaterThanOrEqual(1);
			// A score older than 30 days stays in the overall figures only, and a low one no longer counts as recent.
			await authPool.query("UPDATE service_reviews SET rating = 1, created_at = now() - interval '31 days' WHERE ticket_id = $1", [tickets[0]]);
			const older = (await serviceReviewRecap(authPool)).people.find((person) => person.id === cs);
			expect(older).toMatchObject({ recent_count: 0, recent_average: null, total_count: 1, total_average: '1.0', low_count: 0, spread: [0, 0, 0, 0, 0] });
			await authPool.query("UPDATE service_reviews SET rating = 4, created_at = now() - interval '3 minutes' WHERE ticket_id = $1", [tickets[0]]);
			expect(recap.latest.find((entry) => entry.ticket_id === tickets[0])).toMatchObject({ cs_name: 'Penilaian cs 0', rating: 4, speed_rating: 5, appearance_rating: 2, comment: 'Ramah dan jelas.' });
			// A review from before the three aspects keeps only its Pelayanan score and is low only by it.
			await authPool.query('UPDATE service_reviews SET speed_rating = NULL, appearance_rating = NULL WHERE ticket_id = $1', [tickets[0]]);
			expect((await serviceReviewRecap(authPool)).people.find((person) => person.id === cs)).toMatchObject({ recent_average: '4.0', recent_speed_average: null, recent_appearance_average: null, low_count: 0 });
			// Aspects without a Pelayanan score are refused by the database.
			await expect(authPool.query('UPDATE service_reviews SET speed_rating = 3 WHERE ticket_id = $1', [tickets[1]])).rejects.toThrow();
			expect(recap.latest.some((entry) => entry.ticket_id === tickets[1])).toBe(false);
			const page = (cookie: string) => recapLoad({ request: new Request('http://localhost/admin/penilaian-cs', { headers: { cookie } }), setHeaders: () => {} } as any);
			await expect(page(cookies[0])).rejects.toMatchObject({ status: 403 });
			await expect(page('')).rejects.toMatchObject({ status: 303, location: '/login' });
			expect(((await page(cookies[2])) as Awaited<ReturnType<typeof serviceReviewRecap>>).latest.some((entry) => entry.ticket_id === tickets[0])).toBe(true);
		} finally {
			for (let i = 0; i < 3; i++) {
				await authPool.query('DELETE FROM service_reviews WHERE ticket_id = $1', [tickets[i]]);
				await authPool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [desks[i]]);
				await authPool.query('DELETE FROM service_desk_assignments WHERE id = $1 AND ticket_id = $2', [desks[i], tickets[i]]);
				await authPool.query('DELETE FROM service_sessions WHERE ticket_id = $1 AND owner_id = ANY($2::text[])', [tickets[i], accounts]);
				await authPool.query('DELETE FROM queue_tickets WHERE id = $1', [tickets[i]]);
			}
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	}, 30000);
});
