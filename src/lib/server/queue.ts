import type { Pool, PoolClient } from 'pg';
import { placedToday } from './desk-day';
import { agreedSql } from './sale-agreements';
import { awaitingSql, lockCaller, myAvailability, readyAfterService, readyCs, servingSql } from './queue-availability';
import { callNameProblem, normalizeCallName } from '../call-name';

export type QueueLane = 'lm' | 'perhiasan';

export async function todayQueueSummary(pool: Pool, serviceDate: string | null = null) {
	if (serviceDate !== null) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) || serviceDate.startsWith('0000') || !Number.isFinite(Date.parse(`${serviceDate}T00:00:00Z`)) || new Date(`${serviceDate}T00:00:00Z`).toISOString().slice(0, 10) !== serviceDate) throw new Error('Invalid service date');
	}
	const result = await pool.query(`
		WITH snapshot AS (SELECT COALESCE($1::date, (now() AT TIME ZONE 'Asia/Jakarta')::date) AS service_date, now() AS captured_at)
		SELECT lanes.lane, snapshot.service_date::text AS service_date,
		to_char(snapshot.captured_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS captured_at,
		count(t.id)::int AS total,
		count(t.id) FILTER (WHERE t.status = 'waiting')::int AS waiting,
		count(t.id) FILTER (WHERE t.status = 'called')::int AS called,
		count(t.id) FILTER (WHERE t.status = 'absent')::int AS absent,
		count(t.id) FILTER (WHERE t.status = 'cancelled')::int AS cancelled,
		count(s.ticket_id)::int AS sessions_opened,
		count(s.ticket_id) FILTER (WHERE s.cancelled_at IS NOT NULL)::int AS sessions_cancelled
		FROM (VALUES ('lm'), ('perhiasan')) AS lanes(lane)
		CROSS JOIN snapshot
		LEFT JOIN queue_tickets t ON t.lane = lanes.lane AND t.service_date = snapshot.service_date
		LEFT JOIN service_sessions s ON s.ticket_id = t.id
		GROUP BY lanes.lane, snapshot.service_date, snapshot.captured_at ORDER BY lanes.lane`, [serviceDate]);
	return { service_date: result.rows[0].service_date, captured_at: result.rows[0].captured_at, lanes: result.rows };
}

/**
 * Issues a number, or returns the one already issued under this id. A kiosk number carries the name the customer
 * gave (staff greet them by it; it is never returned here): a new kiosk number needs one, and a replay may send the
 * same name or none (the kiosk lost it), never another. Numbers staff issue have no name.
 */
export async function issueTicket(pool: Pool, id: string, lane: QueueLane, kiosk?: { userId: string; sessionId: string }, callName: string | null = null) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
		throw new Error('Invalid ticket identifier');
	}
	if (lane !== 'lm' && lane !== 'perhiasan') throw new Error('Invalid queue lane');
	if (callName !== null && (!kiosk || typeof callName !== 'string' || callNameProblem(callName))) throw new Error('Invalid call name');
	const name = callName === null ? null : normalizeCallName(callName);
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		if (kiosk) {
			await client.query("SELECT pg_advisory_xact_lock(hashtextextended('kiosk:' || $1, 0))", [kiosk.userId]);
			const active = await client.query('SELECT 1 FROM "session" WHERE id = $1 AND "userId" = $2 AND "expiresAt" > now()', [kiosk.sessionId, kiosk.userId]);
			if (!active.rowCount) throw new Error('Kiosk session expired');
			if ((await client.query('SELECT 1 FROM kiosk_completed_tickets WHERE user_id = $1 AND ticket_id = $2', [kiosk.userId, id])).rowCount) throw new Error('Kiosk ticket already completed');
			const pending = await client.query('SELECT ticket_id, lane FROM kiosk_pending_tickets WHERE user_id = $1', [kiosk.userId]);
			if (pending.rowCount && (pending.rows[0].ticket_id !== id.toLowerCase() || pending.rows[0].lane !== lane)) throw new Error('Kiosk ticket awaiting completion');
		}
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [id.toLowerCase()]);
		const existing = await client.query('SELECT id, lane, number, service_date::text AS service_date, status, call_name FROM queue_tickets WHERE id = $1', [id]);
		if (existing.rows.length) {
			const { call_name: saved, ...ticket } = existing.rows[0];
			if (ticket.lane !== lane || (name !== null && saved !== name)) throw new Error('Ticket identifier already used');
			if (kiosk) await client.query('INSERT INTO kiosk_pending_tickets (user_id, ticket_id, lane) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO NOTHING', [kiosk.userId, id, lane]);
			await client.query('COMMIT');
			return ticket;
		}
		if (kiosk && name === null) throw new Error('Invalid call name');
		const counter = await client.query(
			`INSERT INTO queue_counters (service_date, lane, last_number)
			 VALUES ((now() AT TIME ZONE 'Asia/Jakarta')::date, $1, 1)
			 ON CONFLICT (service_date, lane) DO UPDATE SET last_number = queue_counters.last_number + 1
			 RETURNING service_date::text AS service_date, last_number`, [lane]
		);
		const result = await client.query(
			'INSERT INTO queue_tickets (id, service_date, lane, number, call_name) VALUES ($1, $2, $3, $4, $5) RETURNING id, lane, number, service_date::text AS service_date, status',
			[id, counter.rows[0].service_date, lane, counter.rows[0].last_number, name]
		);
		if (kiosk) await client.query('INSERT INTO kiosk_pending_tickets (user_id, ticket_id, lane) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO NOTHING', [kiosk.userId, id, lane]);
		await client.query('COMMIT');
		return result.rows[0];
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally {
		client.release();
	}
}

export async function listTodayTickets(pool: Pool) {
	const result = await pool.query(
		`SELECT id, lane, number, service_date::text AS service_date, status FROM queue_tickets
		 WHERE service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		 ORDER BY created_at DESC, id DESC LIMIT 100`
	);
	return result.rows;
}

export async function queueHistory(pool: Pool, ticketId: string, after: string | null) {
	const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
	if (!new RegExp(`^${uuid}$`, 'i').test(ticketId) || (after !== null && !new RegExp(`^(call:[0-9]+|(?:recall|absence|cancellation):${uuid})$`, 'i').test(after))) throw new Error('Invalid history cursor');
	const result = await pool.query(
		`WITH events AS (
		 SELECT 'call:' || id::text AS event_id, CASE WHEN automatic THEN 'auto_call' ELSE 'call' END AS action, actor_id, called_at AS event_time FROM queue_call_events WHERE ticket_id = $1
		 UNION ALL SELECT 'recall:' || id::text, 'recall', actor_id, called_at FROM queue_recall_events WHERE ticket_id = $1
		 UNION ALL SELECT 'absence:' || id::text, CASE action WHEN 'absent' THEN 'absent' ELSE 'absence_restored' END, actor_id, created_at FROM queue_absence_events WHERE ticket_id = $1
		 UNION ALL SELECT 'cancellation:' || id::text, CASE action WHEN 'cancel' THEN 'cancelled' ELSE 'cancellation_restored' END, actor_id, created_at FROM queue_cancellation_events WHERE ticket_id = $1
		 ) SELECT e.event_id, e.action, COALESCE(u.name, 'Petugas tidak tersedia') AS actor_name,
		 to_char(e.event_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS occurred_at
		 FROM events e LEFT JOIN "user" u ON u.id = e.actor_id
		 WHERE EXISTS (SELECT 1 FROM queue_tickets WHERE id = $1 AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date)
		 AND ($2::text IS NULL OR (e.event_time, e.event_id) < (SELECT event_time, event_id FROM events WHERE event_id = $2))
		 ORDER BY e.event_time DESC, e.event_id DESC LIMIT 21`, [ticketId, after]
	);
	const events = result.rows.slice(0, 20);
	return { events, nextCursor: result.rows.length > 20 ? events[events.length - 1].event_id : null };
}

// The desk a called number is sent to: the desk its session is placed at now, otherwise, before the session was
// ever placed, the desk the calling CS works at now (so a CS who moves desk sends the customer to the new one), or,
// when that CS has no desk selected, the desk selected when calling. A session released from its desk shows no desk.
const announcedDesk = (ticket: string) =>
	`COALESCE((SELECT d.desk_label FROM service_desk_assignments d WHERE d.ticket_id = ${ticket} AND d.released_at IS NULL LIMIT 1),
	  CASE WHEN NOT EXISTS (SELECT 1 FROM service_desk_assignments d WHERE d.ticket_id = ${ticket})
	  THEN COALESCE((SELECT k.label FROM queue_call_events c JOIN cs_desk_selections m ON m.user_id = c.actor_id JOIN service_desks k ON k.id = m.desk_id
	    WHERE c.ticket_id = ${ticket}), (SELECT c.desk_label FROM queue_call_events c WHERE c.ticket_id = ${ticket})) END)`;

export async function publicQueueDisplay(pool: Pool) {
	const result = await pool.query(
		`WITH ranked AS (
		 SELECT t.id, t.lane, t.number, t.status,
		 row_number() OVER (PARTITION BY t.lane, t.status
		   ORDER BY CASE WHEN t.status = 'called' THEN greatest(e.called_at, r.called_at) END DESC,
		   CASE WHEN t.status = 'waiting' THEN t.number END ASC, t.id) AS position
		 , count(*) OVER (PARTITION BY t.lane, t.status) AS total
		 FROM queue_tickets t LEFT JOIN queue_call_events e ON e.ticket_id = t.id
		 LEFT JOIN LATERAL (SELECT called_at FROM queue_recall_events WHERE ticket_id = t.id ORDER BY called_at DESC LIMIT 1) r ON true
		 WHERE t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		 -- A number whose session was cancelled is no call any more: the lane shows the call before it.
		 AND NOT (t.status = 'called' AND EXISTS (SELECT 1 FROM service_sessions c WHERE c.ticket_id = t.id AND c.cancelled_at IS NOT NULL))
		 ) SELECT lane, number, status,
		 CASE WHEN status = 'called' THEN ${announcedDesk('ranked.id')} END AS desk,
		 CASE WHEN status = 'called' THEN (SELECT count(*) FROM queue_recall_events WHERE ticket_id = ranked.id)::int ELSE 0 END AS recalls,
		 CASE WHEN status = 'waiting' THEN total::int END AS waiting_total,
		 status = 'called' AND EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = ranked.id) AS in_service
		 FROM ranked
		 -- The latest call, and the earlier calls still on their way to a desk (session not started; one per desk).
		 WHERE (status = 'called' AND (position = 1 OR (position <= 8 AND NOT EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = ranked.id))))
		 OR (status = 'waiting' AND position <= 5)
		 ORDER BY lane, status, position`
	);
	// Called rows come latest first: the first is the lane's latest call, the others are earlier calls whose customer is
	// still on the way. Only active desks are public; other rows keep the lane/number/status shape.
	// A recalled number carries how often it was recalled, so the TV can mark each recall as a fresh call.
	// Waiting rows carry the lane's full waiting count, since only the first five waiting numbers are listed.
	// A called number whose CS session has started carries in_service, so the TV can leave the queue slide.
	return result.rows.map(({ desk, recalls, waiting_total, in_service, ...row }) => ({ ...row, ...(desk ? { desk } : {}), ...(recalls > 0 ? { recalls } : {}), ...(waiting_total ? { waiting_total } : {}), ...(in_service ? { in_service: true } : {}) }));
}

export async function publicQueueAudio(pool: Pool, after: string | null) {
	if (after !== null && (!/^(0|[1-9]\d{0,18})$/.test(after) || BigInt(after) > 9223372036854775807n)) throw new Error('Invalid audio cursor');
	if (after === null) {
		const result = await pool.query('SELECT COALESCE(max(id), 0)::text AS cursor FROM queue_audio_events');
		return { cursor: result.rows[0].cursor, calls: [] };
	}
	const result = await pool.query(`SELECT id::text AS id, lane, number, desk_label, recall FROM queue_audio_events
		WHERE id > $1::bigint AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date ORDER BY queue_audio_events.id LIMIT 20`, [after]);
	// Calls and recalls name the desk they send the customer to, when known; without one the TV says "petugas".
	// A recall is marked so the TV opens it with "Panggilan ulang".
	const calls = result.rows.map(({ desk_label, recall, ...call }) => ({ ...call, ...(desk_label ? { desk: desk_label } : {}), ...(recall ? { recall: true } : {}) }));
	return { cursor: result.rows.at(-1)?.id ?? after, calls };
}

export async function recallTicket(pool: Pool, ticketId: string, requestId: string, actorId: string) {
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	if (!uuid.test(ticketId) || !uuid.test(requestId)) throw new Error('Invalid identifier');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const inserted = await client.query(
			`INSERT INTO queue_recall_events (id, ticket_id, actor_id)
			 SELECT $1, id, $3 FROM queue_tickets WHERE id = $2 AND status = 'called' AND called_by = $3
			 AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
			 -- A cancelled or completed service is not called again: the customer has left.
			 AND NOT EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = queue_tickets.id AND (cancelled_at IS NOT NULL OR completed_at IS NOT NULL))
			 ON CONFLICT (id) DO NOTHING`, [requestId, ticketId, actorId]
		);
		const result = await client.query(
			`SELECT t.id, t.lane, t.number, t.service_date::text AS service_date, t.status
			 FROM queue_tickets t JOIN queue_recall_events r ON r.ticket_id = t.id
			 WHERE r.id = $1 AND t.id = $2 AND r.actor_id = $3 AND t.called_by = $3
			 AND t.status = 'called' AND t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date`, [requestId, ticketId, actorId]
		);
		if (!result.rows.length) throw new Error('Ticket unavailable or request identifier already used');
		if (inserted.rowCount) {
			await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-queue-audio', 0))");
			await client.query(`INSERT INTO queue_audio_events (ticket_id, service_date, lane, number, desk_label, recall)
				SELECT id, service_date, lane, number, ${announcedDesk('queue_tickets.id')}, true FROM queue_tickets WHERE id = $1`, [ticketId]);
		}
		await client.query('COMMIT');
		return result.rows[0];
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally { client.release(); }
}

export async function setAbsence(pool: Pool, ticketId: string, requestId: string, action: 'absent' | 'restore', actorId: string) {
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	if (!uuid.test(ticketId) || !uuid.test(requestId) || !['absent', 'restore'].includes(action)) throw new Error('Invalid request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const ticket = await client.query(`SELECT id, lane, number, service_date::text AS service_date, status FROM queue_tickets
		 WHERE id = $1 AND called_by = $2 AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date FOR UPDATE`, [ticketId, actorId]);
		if (!ticket.rows.length) throw new Error('Ticket unavailable');
		const existing = await client.query('SELECT ticket_id, actor_id, action FROM queue_absence_events WHERE id = $1', [requestId]);
		if (existing.rows.length) {
			const event = existing.rows[0];
			if (event.ticket_id !== ticketId || event.actor_id !== actorId || event.action !== action) throw new Error('Request identifier already used');
		} else {
			const expected = action === 'absent' ? 'called' : 'absent';
			if (ticket.rows[0].status !== expected) throw new Error('Ticket unavailable');
			const sessions = await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1', [ticketId]);
			if (sessions.rows.length) throw new Error('Service already started');
			const target = action === 'absent' ? 'absent' : 'called';
			await client.query('INSERT INTO queue_absence_events (id, ticket_id, actor_id, action) VALUES ($1, $2, $3, $4)', [requestId, ticketId, actorId, action]);
			await client.query('UPDATE queue_tickets SET status = $2 WHERE id = $1', [ticketId, target]);
			if (action === 'absent') await readyAfterService(client, actorId);
			ticket.rows[0].status = target;
		}
		await client.query('COMMIT');
		return ticket.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function setCancellation(pool: Pool, ticketId: string, requestId: string, action: 'cancel' | 'restore', actorId: string) {
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	if (!uuid.test(ticketId) || !uuid.test(requestId) || !['cancel', 'restore'].includes(action)) throw new Error('Invalid request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const ticket = await client.query(`SELECT id, lane, number, service_date::text AS service_date, status FROM queue_tickets
		 WHERE id = $1 AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date FOR UPDATE`, [ticketId]);
		if (!ticket.rows.length) throw new Error('Ticket unavailable');
		const existing = await client.query('SELECT ticket_id, actor_id, action FROM queue_cancellation_events WHERE id = $1', [requestId]);
		if (existing.rows.length) {
			const event = existing.rows[0];
			if (event.ticket_id !== ticketId || event.actor_id !== actorId || event.action !== action) throw new Error('Request identifier already used');
		} else {
			if (ticket.rows[0].status !== (action === 'cancel' ? 'waiting' : 'cancelled')) throw new Error('Ticket unavailable');
			if ((await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1', [ticketId])).rows.length) throw new Error('Service already started');
			const target = action === 'cancel' ? 'cancelled' : 'waiting';
			await client.query('INSERT INTO queue_cancellation_events (id, ticket_id, actor_id, action) VALUES ($1, $2, $3, $4)', [requestId, ticketId, actorId, action]);
			await client.query('UPDATE queue_tickets SET status = $2 WHERE id = $1', [ticketId, target]);
			ticket.rows[0].status = target;
		}
		await client.query('COMMIT');
		return ticket.rows[0];
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function listTodayTicketPage(pool: Pool, after: string | null, actorId: string) {
	if (after && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(after)) throw new Error('Invalid cursor');
	const result = await pool.query(
		`SELECT id, lane, number, service_date::text AS service_date, status, call_name,
		 to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS issued_time,
		 EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = queue_tickets.id AND cancelled_at IS NOT NULL) AS service_cancelled,
		 EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = queue_tickets.id AND completed_at IS NOT NULL) AS service_completed,
		 COALESCE(called_by = $2, false) AS can_open_service,
		 (COALESCE(called_by = $2, false) AND NOT EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = queue_tickets.id)) AS can_change_absence,
		 COALESCE((SELECT owner_id = $2 FROM service_sessions WHERE ticket_id = queue_tickets.id), called_by = $2, false) AS can_start_service,
		 EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = queue_tickets.id) AS session_started,
		 -- A called number not yet started: how often it was recalled and seconds since its last call or recall (database clock).
		 CASE WHEN status = 'called' AND NOT EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = queue_tickets.id)
		   THEN (SELECT count(*) FROM queue_recall_events r WHERE r.ticket_id = queue_tickets.id)::int END AS recall_count,
		 CASE WHEN status = 'called' AND NOT EXISTS (SELECT 1 FROM service_sessions WHERE ticket_id = queue_tickets.id)
		   THEN floor(extract(epoch FROM now() - greatest((SELECT max(e.called_at) FROM queue_call_events e WHERE e.ticket_id = queue_tickets.id),
		     (SELECT max(r.called_at) FROM queue_recall_events r WHERE r.ticket_id = queue_tickets.id))))::int END AS called_seconds_ago,
		 -- The lowest waiting number of its lane today, the one "Panggil berikutnya" on the dashboard calls.
		 (status = 'waiting' AND number = (SELECT min(w.number) FROM queue_tickets w WHERE w.lane = queue_tickets.lane AND w.status = 'waiting'
		   AND w.service_date = queue_tickets.service_date)) AS is_next FROM queue_tickets
		 WHERE service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		 AND ($1::uuid IS NULL OR (created_at, id) < (
			SELECT created_at, id FROM queue_tickets WHERE id = $1 AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		 )) ORDER BY created_at DESC, id DESC LIMIT 101`, [after, actorId]
	);
	const tickets = result.rows.slice(0, 100);
	return { tickets, nextCursor: result.rows.length > 100 ? tickets[tickets.length - 1].id : null };
}

/**
 * Calls the longest-waiting numbers for the CS who are ready, one each: the number taken first goes to the CS who has been
 * free the longest, whatever the lane. With every CS busy or paused the numbers keep waiting. Runs whenever a CS dashboard
 * refreshes; one run at a time, so a number is never given to two CS.
 */
export async function assignWaitingNumbers(pool: Pool) {
	const waiting = `SELECT id FROM queue_tickets WHERE status = 'waiting' AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date ORDER BY created_at, number, id LIMIT 1`;
	if (!(await pool.query(waiting)).rowCount || !(await readyCs(pool)).length) return [];
	const calls: { id: string; user_id: string; desk_label: string | null }[] = [];
	for (let call = await assignOne(pool, waiting); call; call = await assignOne(pool, waiting)) calls.push(call);
	return calls;
}

// One number per transaction: the TV audio lock taken with a call is let go before another CS's lock is waited for, so
// this never deadlocks with a CS calling by hand (their own lock first, then the audio lock).
async function assignOne(pool: Pool, waiting: string) {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-queue-assign', 0))");
		let call: { id: string; user_id: string; desk_label: string | null } | null = null;
		for (const user of await readyCs(client)) {
			// Checked again under the CS's lock: they may have paused or called a number meanwhile.
			await lockCaller(client, user);
			if (!(await readyCs(client, user)).length) continue;
			let ticket, called;
			// A number called by hand at this very moment is skipped; the next one is tried.
			do {
				ticket = (await client.query(waiting)).rows[0];
				called = ticket && await markCalled(client, ticket.id, user, true);
			} while (ticket && !called);
			if (called) call = { id: called.id, user_id: user, desk_label: called.desk_label };
			break;
		}
		await client.query('COMMIT');
		return call;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Marks a waiting number as called by this CS and announces it once with the desk the CS works at. Null when it no longer waits.
async function markCalled(client: PoolClient, id: string, actorId: string, automatic: boolean) {
	const result = await client.query(
		`UPDATE queue_tickets SET status = 'called', called_by = $2
		 WHERE id = $1 AND status = 'waiting' AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		 RETURNING id, lane, number, service_date::text AS service_date, status`, [id, actorId]
	);
	if (!result.rows.length) return null;
	const desk = await client.query('SELECT k.label FROM cs_desk_selections c JOIN service_desks k ON k.id = c.desk_id WHERE c.user_id = $1', [actorId]);
	const deskLabel: string | null = desk.rows[0]?.label ?? null;
	await client.query(`INSERT INTO queue_call_events (ticket_id, actor_id, desk_label${automatic ? ', automatic' : ''}) VALUES ($1, $2, $3${automatic ? ', true' : ''})`, [id, actorId, deskLabel]);
	await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-queue-audio', 0))");
	await client.query('INSERT INTO queue_audio_events (ticket_id, service_date, lane, number, desk_label) SELECT id, service_date, lane, number, $2 FROM queue_tickets WHERE id = $1', [id, deskLabel]);
	return { ...result.rows[0], desk_label: deskLabel };
}

export async function callTicket(pool: Pool, id: string, actorId: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid ticket identifier');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		// One customer at a time per CS: a new number is called only when no number this CS called is still on its way
		// and no session of this CS is still being served. The lock per CS keeps two tabs from calling at once.
		await lockCaller(client, actorId);
		const target = await client.query(`SELECT 1 FROM queue_tickets WHERE id = $1 AND status = 'waiting' AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date`, [id]);
		if (target.rowCount) {
			const busy = (await client.query(`SELECT ${awaitingSql('$1')} AS awaiting, ${servingSql('$1')} AS serving`, [actorId])).rows[0];
			if (busy.awaiting) throw new Error('Caller awaiting customer');
			if (busy.serving) throw new Error('Caller serving at desk');
		}
		let called = await markCalled(client, id, actorId, false);
		if (!called) {
			const existing = await client.query(
				`SELECT t.id, t.lane, t.number, t.service_date::text AS service_date, t.status, ${announcedDesk('t.id')} AS desk_label FROM queue_tickets t
				 WHERE t.id = $1 AND t.status = 'called' AND t.called_by = $2 AND t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date`, [id, actorId]
			);
			if (!existing.rows.length) throw new Error('Ticket unavailable');
			called = existing.rows[0];
		}
		await client.query('COMMIT');
		return called;
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally {
		client.release();
	}
}

// CS dashboard snapshot: the next waiting number per lane (same order as the TV) and the
// actor's own active services. Read-only; ownership is enforced in SQL.
export async function myQueueDesk(pool: Pool, actorId: string) {
	const lanes = await pool.query(
		`SELECT lanes.lane,
		 count(t.id) FILTER (WHERE t.status = 'waiting')::int AS waiting,
		 (array_agg(t.id ORDER BY t.number, t.id) FILTER (WHERE t.status = 'waiting'))[1] AS next_id,
		 min(t.number) FILTER (WHERE t.status = 'waiting') AS next_number
		 FROM (VALUES ('lm'), ('perhiasan')) AS lanes(lane)
		 LEFT JOIN queue_tickets t ON t.lane = lanes.lane AND t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		 GROUP BY lanes.lane ORDER BY lanes.lane`
	);
	const active = await pool.query(
		`SELECT t.id AS ticket_id, t.lane, t.number, t.service_date::text AS service_date, t.call_name,
		 s.ticket_id IS NOT NULL AS session_started, d.desk_label,
		 -- Where a called number not yet started was sent (as on the TV), so the CS can tell after a reload.
		 CASE WHEN s.ticket_id IS NULL THEN ${announcedDesk('t.id')} END AS called_desk,
		 COALESCE(p.device_hash IS NOT NULL AND p.device_expires_at > now(), false) AS tablet_connected,
		 s.service_stage, ${agreedSql('s')} AS agreed, s.transaction_intent, (s.customer_name IS NOT NULL AND s.customer_phone IS NOT NULL) AS identity_complete,
		 -- For a number not yet started: how many times it was recalled and seconds since the last call or recall,
		 -- counted by the database clock so a CS computer with a wrong clock still shows the right wait.
		 CASE WHEN s.ticket_id IS NULL THEN (SELECT count(*) FROM queue_recall_events r WHERE r.ticket_id = t.id)::int END AS recall_count,
		 CASE WHEN s.ticket_id IS NULL THEN floor(extract(epoch FROM now() - greatest(
		   (SELECT max(e.called_at) FROM queue_call_events e WHERE e.ticket_id = t.id),
		   (SELECT max(r.called_at) FROM queue_recall_events r WHERE r.ticket_id = t.id))))::int END AS called_seconds_ago
		 FROM queue_tickets t
		 LEFT JOIN service_sessions s ON s.ticket_id = t.id
		 LEFT JOIN service_desk_assignments d ON d.ticket_id = t.id AND ${placedToday('d')}
		 LEFT JOIN customer_pairings p ON p.desk_assignment_id = d.id
		 WHERE (s.owner_id = $1 AND s.cancelled_at IS NULL AND s.completed_at IS NULL AND (d.id IS NOT NULL OR (t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		   AND NOT EXISTS (SELECT 1 FROM service_desk_assignments h WHERE h.ticket_id = t.id))))
		 OR (s.ticket_id IS NULL AND t.called_by = $1 AND t.status = 'called' AND t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date)
		 -- Most recent activity first (session start, else the call), so a just-called number is never cut off.
		 ORDER BY COALESCE(s.started_at, (SELECT max(e.called_at) FROM queue_call_events e WHERE e.ticket_id = t.id)) DESC NULLS LAST, t.id LIMIT 20`, [actorId]
	);
	// Numbers this CS marked absent today, latest first, so one can be restored when the customer turns up.
	const absent = await pool.query(
		`SELECT t.id AS ticket_id, t.lane, t.number FROM queue_tickets t
		 WHERE t.called_by = $1 AND t.status = 'absent' AND t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		 ORDER BY (SELECT max(a.created_at) FROM queue_absence_events a WHERE a.ticket_id = t.id) DESC NULLS LAST, t.id LIMIT 5`, [actorId]
	);
	return { lanes: lanes.rows, active: active.rows, absent: absent.rows, availability: await myAvailability(pool, actorId) };
}

// Store-wide view of services in progress for admins: same rules as a CS's active services, across all CS,
// with the CS name and no customer identity. Includes numbers called today whose session has not started.
export async function adminActiveServices(pool: Pool) {
	const result = await pool.query(
		`SELECT t.id AS ticket_id, t.lane, t.number, t.service_date::text AS service_date, u.name AS cs_name,
		 s.ticket_id IS NOT NULL AS session_started, d.desk_label,
		 COALESCE(p.device_hash IS NOT NULL AND p.device_expires_at > now(), false) AS tablet_connected, s.service_stage, ${agreedSql('s')} AS agreed, s.transaction_intent,
		 to_char(COALESCE(s.started_at, (SELECT max(e.called_at) FROM queue_call_events e WHERE e.ticket_id = t.id)) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS since
		 FROM queue_tickets t
		 LEFT JOIN service_sessions s ON s.ticket_id = t.id
		 LEFT JOIN service_desk_assignments d ON d.ticket_id = t.id AND ${placedToday('d')}
		 LEFT JOIN customer_pairings p ON p.desk_assignment_id = d.id
		 LEFT JOIN "user" u ON u.id = COALESCE(s.owner_id, t.called_by)
		 WHERE (s.ticket_id IS NOT NULL AND s.cancelled_at IS NULL AND s.completed_at IS NULL AND (d.id IS NOT NULL OR (t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
		   AND NOT EXISTS (SELECT 1 FROM service_desk_assignments h WHERE h.ticket_id = t.id))))
		 OR (s.ticket_id IS NULL AND t.status = 'called' AND t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date)
		 ORDER BY COALESCE(s.started_at, (SELECT max(e.called_at) FROM queue_call_events e WHERE e.ticket_id = t.id)) DESC NULLS LAST, t.id LIMIT 51`
	);
	return { services: result.rows.slice(0, 50), truncated: result.rows.length > 50 };
}
