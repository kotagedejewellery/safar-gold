import { createHash } from 'node:crypto';
import type { Pool } from 'pg';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

// How long after completion the desk tablet asks for a review, and how long it thanks the customer afterwards.
export const reviewMinutes = 15;
export const thanksMinutes = 2;

// The service the tablet was showing when its CS completed it: completion releases the desk in the same transaction,
// so the released assignment's time equals the completion time. A tablet moved to the next customer loses the prompt.
const completedAtTablet = `customer_pairings p JOIN service_desk_assignments d ON d.id = p.desk_assignment_id
	JOIN service_sessions s ON s.ticket_id = d.ticket_id AND d.released_at = s.completed_at`;
const onTablet = 'p.device_hash = $1 AND p.device_expires_at > now()';

// What the idle desk tablet shows after a completed service: the review request, or a short thank-you once rated.
export async function serviceReviewPrompt(pool: Pool, token: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const result = await pool.query(
		`SELECT s.ticket_id, t.lane, t.number, u.name AS cs_name, (r.ticket_id IS NOT NULL) AS reviewed, s.whatsapp_consent IS TRUE AS whatsapp
		 FROM ${completedAtTablet} JOIN queue_tickets t ON t.id = s.ticket_id JOIN "user" u ON u.id = s.completed_by
		 LEFT JOIN service_reviews r ON r.ticket_id = s.ticket_id
		 WHERE ${onTablet} AND ((r.ticket_id IS NULL AND s.completed_at > now() - make_interval(mins => $2))
		   OR (r.rating IS NOT NULL AND r.created_at > now() - make_interval(mins => $3)))
		 ORDER BY s.completed_at DESC LIMIT 1`, [digest(token), reviewMinutes, thanksMinutes]
	);
	return result.rows[0] ? { review: result.rows[0] as { ticket_id: string; lane: string; number: number; cs_name: string; reviewed: boolean; whatsapp: boolean } } : null;
}

// A short goodbye after a cancelled service, as long as the thank-you: cancelling releases the desk at the same moment.
export async function cancelledServicePrompt(pool: Pool, token: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const result = await pool.query(
		`SELECT t.lane, t.number FROM customer_pairings p JOIN service_desk_assignments d ON d.id = p.desk_assignment_id
		 JOIN service_sessions s ON s.ticket_id = d.ticket_id AND d.released_at = s.cancelled_at JOIN queue_tickets t ON t.id = s.ticket_id
		 WHERE ${onTablet} AND s.cancelled_at > now() - make_interval(mins => $2) ORDER BY s.cancelled_at DESC LIMIT 1`, [digest(token), thanksMinutes]
	);
	return result.rows[0] ? { cancelled: result.rows[0] as { lane: string; number: number } } : null;
}

export type ReviewScores = { service: string; speed: string; appearance: string };
// The customer rates the completed service once from the tablet it was served at, on three aspects (Pelayanan,
// Kecepatan, Penampilan; each 1 to 5, all needed), or skips. A comment (Catatan) needs the scores.
export async function submitServiceReview(pool: Pool, token: string, ticketId: string, scores: ReviewScores | 'skip', commentInput: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(ticketId)) throw new Error('Review unavailable');
	const skipped = scores === 'skip';
	if (!skipped && [scores.service, scores.speed, scores.appearance].some((value) => !/^[1-5]$/.test(String(value)))) throw new Error('Rating required');
	const comment = skipped ? '' : commentInput.trim();
	if (comment.length > 500) throw new Error('Comment too long');
	const hash = digest(token);
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(
			`SELECT s.completed_by FROM ${completedAtTablet} WHERE ${onTablet} AND s.ticket_id = $2 AND s.completed_at > now() - make_interval(mins => $3)
			 FOR UPDATE OF s`, [hash, ticketId, reviewMinutes]
		);
		if (!session.rowCount) throw new Error('Review unavailable');
		const inserted = await client.query(
			`INSERT INTO service_reviews (ticket_id, cs_id, rating, speed_rating, appearance_rating, comment, device_hash) VALUES ($1, $2, $3, $4, $5, $6, $7)
			 ON CONFLICT (ticket_id) DO NOTHING`, [ticketId, session.rows[0].completed_by, skipped ? null : Number(scores.service), skipped ? null : Number(scores.speed),
				skipped ? null : Number(scores.appearance), comment || null, hash]
		);
		if (!inserted.rowCount) throw new Error('Already reviewed');
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// The admin recap: per CS over the last 30 days (Pelayanan scores and their spread from 1 to 5, the Kecepatan and
// Penampilan averages, low scores, skips, and the completed services that could have been reviewed) and overall, and the
// latest reviews with a score. A review is low when any of its aspects is 1 or 2; reviews from before the three aspects
// have a Pelayanan score only. A CS appears once they have a review or a service completed in the last 30 days.
export async function serviceReviewRecap(pool: Pool) {
	const [people, latest] = await Promise.all([
		pool.query(
			`WITH reviews AS (
			   SELECT cs_id, rating, speed_rating, appearance_rating, comment, created_at > now() - interval '30 days' AS recent FROM service_reviews
			 ), per_cs AS (
			   SELECT cs_id,
			   count(rating) FILTER (WHERE recent)::int AS recent_count,
			   round(avg(rating) FILTER (WHERE recent), 1)::text AS recent_average,
			   round(avg(speed_rating) FILTER (WHERE recent), 1)::text AS recent_speed_average,
			   round(avg(appearance_rating) FILTER (WHERE recent), 1)::text AS recent_appearance_average,
			   count(speed_rating) FILTER (WHERE recent)::int AS recent_aspect_count,
			   COALESCE(sum(speed_rating) FILTER (WHERE recent), 0)::int AS recent_speed_sum,
			   COALESCE(sum(appearance_rating) FILTER (WHERE recent), 0)::int AS recent_appearance_sum,
			   count(rating)::int AS total_count, round(avg(rating), 1)::text AS total_average,
			   count(*) FILTER (WHERE recent AND rating IS NULL)::int AS skipped_count,
			   count(*) FILTER (WHERE recent AND LEAST(rating, speed_rating, appearance_rating) <= 2)::int AS low_count,
			   ARRAY[count(*) FILTER (WHERE recent AND rating = 1), count(*) FILTER (WHERE recent AND rating = 2), count(*) FILTER (WHERE recent AND rating = 3),
			     count(*) FILTER (WHERE recent AND rating = 4), count(*) FILTER (WHERE recent AND rating = 5)]::int[] AS spread
			   FROM reviews GROUP BY cs_id
			 ), completed AS (
			   SELECT completed_by AS cs_id, count(*)::int AS completed_count FROM service_sessions
			   WHERE completed_at > now() - interval '30 days' AND completed_by IS NOT NULL GROUP BY completed_by
			 )
			 SELECT u.id, u.name, COALESCE(r.recent_count, 0) AS recent_count, r.recent_average, r.recent_speed_average, r.recent_appearance_average,
			 COALESCE(r.recent_aspect_count, 0) AS recent_aspect_count, COALESCE(r.recent_speed_sum, 0) AS recent_speed_sum, COALESCE(r.recent_appearance_sum, 0) AS recent_appearance_sum, COALESCE(r.total_count, 0) AS total_count, r.total_average,
			 COALESCE(r.skipped_count, 0) AS skipped_count, COALESCE(r.low_count, 0) AS low_count, COALESCE(r.spread, ARRAY[0, 0, 0, 0, 0]::int[]) AS spread,
			 COALESCE(c.completed_count, 0) AS completed_count
			 FROM (SELECT cs_id FROM per_cs UNION SELECT cs_id FROM completed) ids JOIN "user" u ON u.id = ids.cs_id
			 LEFT JOIN per_cs r ON r.cs_id = ids.cs_id LEFT JOIN completed c ON c.cs_id = ids.cs_id
			 ORDER BY lower(u.name), u.id`
		),
		pool.query(
			`SELECT r.ticket_id, t.lane, t.number, u.name AS cs_name, r.rating, r.speed_rating, r.appearance_rating, r.comment, r.created_at::text AS created_at
			 FROM service_reviews r JOIN "user" u ON u.id = r.cs_id JOIN queue_tickets t ON t.id = r.ticket_id
			 WHERE r.rating IS NOT NULL ORDER BY r.created_at DESC, r.ticket_id LIMIT 50`
		)
	]);
	return {
		people: people.rows as { id: string; name: string; recent_count: number; recent_average: string | null; recent_speed_average: string | null; recent_appearance_average: string | null; recent_aspect_count: number; recent_speed_sum: number; recent_appearance_sum: number; total_count: number; total_average: string | null; skipped_count: number; low_count: number; spread: number[]; completed_count: number }[],
		latest: latest.rows as { ticket_id: string; lane: string; number: number; cs_name: string; rating: number; speed_rating: number | null; appearance_rating: number | null; comment: string | null; created_at: string }[]
	};
}
