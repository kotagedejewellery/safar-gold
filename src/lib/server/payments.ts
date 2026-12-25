import type { Pool, PoolClient } from 'pg';
import { basisSql, transactionReadySql } from './transaction-versions';
import { isSessionPaid } from './payment-lock';
import { versionAgreed } from './sale-agreements';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = /^\d{4}-\d{2}-\d{2}$/;
const jakartaDate = `(now() AT TIME ZONE 'Asia/Jakarta')::date`;

// A request's status: "paid" while its latest event is a confirmation; otherwise "replaced" when the CS submitted
// a newer request, "service_cancelled" when the CS cancelled the service, "outdated" when its transaction version is no longer
// the session's current one, "payout_changed" when the customer signed for a transfer to an account the session no longer holds
// (it is pending again once they sign the current account), else "pending". Only a pending request can be confirmed.
export const requestSql =`SELECT r.id, r.ticket_id, r.invoice_number, r.direction, r.total_rupiah::text AS total_rupiah, r.submitted_at, r.submitted_at::text AS submitted_at_text,
	t.lane, t.number, t.service_date::text AS service_date, v.id AS version_id, v.version, v.discount_rupiah::text AS discount_rupiah, v.discount_reason, su.name AS submitter_name, ou.name AS owner_name,
	s.completed_at::text AS completed_at, s.cancel_reason, s.customer_name, s.payout_bank, s.payout_account_number, s.payout_account_name, s.payout_version,
	-- How the customer agreed to pay or be paid, on the newest signed agreement for this version (null for older agreements).
	(SELECT a.payment_method FROM sale_agreement_requests a JOIN sale_agreement_decisions ad ON ad.request_id = a.id AND ad.decision = 'agree'
		WHERE a.version_id = r.version_id ORDER BY a.sequence DESC LIMIT 1) AS agreed_method,
	le.action AS last_action, le.method, le.reference, le.note, le.reason, le.created_at AS last_event_at, le.created_at::text AS last_event_at_text, le.actor_name,
	CASE WHEN le.action = 'confirmed' THEN 'paid'
		WHEN EXISTS (SELECT 1 FROM payment_requests n WHERE n.ticket_id = r.ticket_id AND (n.submitted_at, n.id) > (r.submitted_at, r.id)) THEN 'replaced'
		WHEN s.cancelled_at IS NOT NULL THEN 'service_cancelled'
		WHEN v.version <> (SELECT max(x.version) FROM transaction_versions x WHERE x.ticket_id = r.ticket_id)
			OR v.basis <> ${basisSql('r.ticket_id')} OR v.intent IS DISTINCT FROM s.transaction_intent OR NOT ${transactionReadySql('s')} THEN 'outdated'
		WHEN (SELECT a.payment_method = 'transfer' AND (a.payout_bank, a.payout_account_number, a.payout_account_name) IS DISTINCT FROM (s.payout_bank, s.payout_account_number, s.payout_account_name)
			FROM sale_agreement_requests a JOIN sale_agreement_decisions ad ON ad.request_id = a.id AND ad.decision = 'agree'
			WHERE a.version_id = r.version_id ORDER BY a.sequence DESC LIMIT 1) THEN 'payout_changed'
		ELSE 'pending' END AS status
	FROM payment_requests r JOIN transaction_versions v ON v.id = r.version_id JOIN service_sessions s ON s.ticket_id = r.ticket_id
	JOIN queue_tickets t ON t.id = r.ticket_id JOIN "user" su ON su.id = r.submitted_by JOIN "user" ou ON ou.id = s.owner_id
	LEFT JOIN LATERAL (SELECT e.action, e.method, e.reference, e.note, e.reason, e.created_at, eu.name AS actor_name FROM payment_events e JOIN "user" eu ON eu.id = e.actor_id
		WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) le ON true`;

export type PaymentViewer = 'finance' | 'admin';
type Row = Record<string, unknown>;

// Finance sees the customer's name and, for payouts, the bank account; admins see neither (customer data policy).
export function present(row: Row, viewer: PaymentViewer) {
	const finance = viewer === 'finance';
	return {
		id: row.id, ticket_id: row.ticket_id, invoice_number: row.invoice_number, direction: row.direction, total_rupiah: row.total_rupiah,
		// A purchase may carry one discount: the items add up to total_rupiah + discount_rupiah.
		discount_rupiah: row.discount_rupiah ?? '0', discount_reason: row.discount_reason ?? null,
		submitted_at: row.submitted_at_text, lane: row.lane, number: row.number, service_date: row.service_date, version: row.version,
		submitter_name: row.submitter_name, owner_name: row.owner_name, status: row.status, completed_at: row.completed_at, cancel_reason: row.status === 'service_cancelled' ? row.cancel_reason : null, agreed_method: row.agreed_method ?? null,
		customer_name: finance ? row.customer_name : null,
		payout_bank: finance && row.direction === 'pay' ? row.payout_bank : null,
		payout_account_number: finance && row.direction === 'pay' ? row.payout_account_number : null,
		payout_account_name: finance && row.direction === 'pay' ? row.payout_account_name : null,
		payout_version: finance && row.direction === 'pay' ? row.payout_version : null,
		last_event: row.last_action ? { action: row.last_action, method: row.method, reference: row.reference, note: row.note, reason: row.reason, actor_name: row.actor_name, created_at: row.last_event_at_text } : null
	};
}

export type PaymentFilter = { status?: string | null; date?: string | null; after?: string | null; q?: string | null };

// "pending" lists every waiting request whatever its date; "paid" lists the requests confirmed on the date (as the
// summary and the cash closing count them); "all" lists requests submitted on the date. A search (invoice number, or
// queue number such as LM-012 or P-3) looks across all dates.
export async function listPayments(pool: Pool, filter: PaymentFilter, viewer: PaymentViewer) {
	const status = filter.status ?? 'pending';
	const q = typeof filter.q === 'string' ? filter.q.trim().toUpperCase() : '';
	if (!['pending', 'paid', 'all'].includes(status) || (filter.date && !date.test(filter.date)) || (filter.after && !uuid.test(filter.after)) || q.length > 40) throw new Error('Invalid filter');
	const ticket = q.match(/^(LM|P)-?0*(\d{1,9})$/);
	const result = await pool.query(`SELECT * FROM (${requestSql}) p
		WHERE ($1 = 'all' OR p.status = $1)
		AND ($1 = 'pending' OR $4 <> '' OR ((CASE WHEN $1 = 'paid' THEN p.last_event_at ELSE p.submitted_at END) AT TIME ZONE 'Asia/Jakarta')::date = COALESCE($2::date, ${jakartaDate}))
		AND ($4 = '' OR p.invoice_number LIKE '%' || $4 || '%' OR (p.lane::text = $5 AND p.number = $6::int))
		AND ($3::uuid IS NULL OR (p.submitted_at, p.id) < (SELECT submitted_at, id FROM payment_requests WHERE id = $3))
		ORDER BY p.submitted_at DESC, p.id DESC LIMIT 51`, [status, filter.date || null, filter.after || null, q.replace(/[^A-Z0-9-]/g, ''),
		ticket ? (ticket[1] === 'LM' ? 'lm' : 'perhiasan') : null, ticket ? Number(ticket[2]) : null]);
	const requests = result.rows.slice(0, 50);
	return { requests: requests.map((row) => present(row, viewer)), nextCursor: result.rows.length > 50 ? requests[requests.length - 1].id : null };
}

export async function getPayment(pool: Pool, id: string, viewer: PaymentViewer) {
	if (!uuid.test(id)) throw new Error('Invalid payment');
	const result = await pool.query(`${requestSql} WHERE r.id = $1`, [id]);
	if (!result.rows.length) return null;
	const items = await pool.query(`SELECT t.item_id, t.description, t.inspections, t.amount_rupiah::text AS amount_rupiah, t.formula_rupiah::text AS formula_rupiah, t.price_note FROM transaction_version_items t
		WHERE t.version_id = $1 ORDER BY t.position`, [result.rows[0].version_id]);
	const events = await pool.query(`SELECT e.id, e.action, e.method, e.reference, e.note, e.reason, e.created_at::text AS created_at, u.name AS actor_name
		FROM payment_events e JOIN "user" u ON u.id = e.actor_id WHERE e.request_id = $1 ORDER BY e.sequence DESC`, [id]);
	// A purchase paid by transfer: the Safar account the customer signed to transfer to, so Finance checks the right statement.
	const safar = result.rows[0].direction === 'receive' ? (await pool.query(`SELECT a.safar_bank AS bank, a.safar_account_number AS account_number, a.safar_account_name AS account_name
		FROM sale_agreement_requests a JOIN sale_agreement_decisions ad ON ad.request_id = a.id AND ad.decision = 'agree'
		WHERE a.version_id = $1 ORDER BY a.sequence DESC LIMIT 1`, [result.rows[0].version_id])).rows[0] : null;
	return { ...present(result.rows[0], viewer), safar_account: safar?.account_number ? safar : null, items: items.rows, events: events.rows };
}

// Totals use the confirmation date: requests paid now whose confirmation was recorded that day.
export async function paymentSummary(pool: Pool, day?: string | null) {
	if (day && !date.test(day)) throw new Error('Invalid date');
	const result = await pool.query(`SELECT
		(SELECT count(*)::int FROM (${requestSql}) p WHERE p.status = 'pending') AS pending,
		count(*)::int AS paid,
		COALESCE(sum(total_rupiah::bigint) FILTER (WHERE direction = 'receive' AND method = 'cash'), 0)::text AS receive_cash,
		COALESCE(sum(total_rupiah::bigint) FILTER (WHERE direction = 'receive' AND method = 'transfer'), 0)::text AS receive_transfer,
		COALESCE(sum(total_rupiah::bigint) FILTER (WHERE direction = 'pay' AND method = 'cash'), 0)::text AS pay_cash,
		COALESCE(sum(total_rupiah::bigint) FILTER (WHERE direction = 'pay' AND method = 'transfer'), 0)::text AS pay_transfer,
		COALESCE($1::date, ${jakartaDate})::text AS date
		FROM (${requestSql}) p WHERE p.status = 'paid' AND (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date = COALESCE($1::date, ${jakartaDate})`, [day || null]);
	return result.rows[0];
}

// The session's newest request, for the CS's transaction detail.
export async function sessionPayment(pool: Pool | PoolClient, ticketId: string) {
	const result = await pool.query(`${requestSql} WHERE r.ticket_id = $1 ORDER BY r.submitted_at DESC, r.id DESC LIMIT 1`, [ticketId]);
	return result.rows.length ? present(result.rows[0], 'admin') : null;
}

// The session's CS submits its current transaction version, once the customer agreed to it and signed it on the
// desk tablet, to Finance. A replayed request (same id) returns the same invoice; a version already submitted
// returns its existing request.
export async function submitPayment(pool: Pool, ticketId: string, ownerId: string, id: string, versionId: string) {
	if (!uuid.test(ticketId) || !uuid.test(id) || !uuid.test(versionId)) throw new Error('Invalid payment request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT transaction_intent AS intent FROM service_sessions WHERE ticket_id = $1 AND owner_id = $2 AND cancelled_at IS NULL AND completed_at IS NULL FOR NO KEY UPDATE`, [ticketId, ownerId]);
		if (!session.rows.length) throw new Error('Session unavailable');
		const existing = await client.query('SELECT ticket_id, version_id, submitted_by, invoice_number FROM payment_requests WHERE id = $1', [id]);
		if (existing.rows.length) {
			const saved = existing.rows[0];
			if (saved.ticket_id !== ticketId || saved.version_id !== versionId || saved.submitted_by !== ownerId) throw new Error('Request identifier already used');
			await client.query('COMMIT');
			return { status: 'submitted', request_id: id, invoice_number: saved.invoice_number };
		}
		if (await isSessionPaid(client, ticketId)) { await client.query('COMMIT'); return { status: 'paid', request_id: null, invoice_number: null }; }
		const version = await client.query(`SELECT v.intent, v.total_rupiah,
			v.version = (SELECT max(x.version) FROM transaction_versions x WHERE x.ticket_id = s.ticket_id) AND v.basis = ${basisSql('s.ticket_id')}
				AND v.intent = s.transaction_intent AND ${transactionReadySql('s')} AS current
			FROM transaction_versions v JOIN service_sessions s ON s.ticket_id = v.ticket_id WHERE v.id = $1 AND v.ticket_id = $2`, [versionId, ticketId]);
		if (!version.rows.length || !version.rows[0].current) { await client.query('COMMIT'); return { status: 'outdated', request_id: null, invoice_number: null }; }
		const same = await client.query('SELECT id, invoice_number FROM payment_requests WHERE version_id = $1', [versionId]);
		if (same.rows.length) { await client.query('COMMIT'); return { status: 'submitted', request_id: same.rows[0].id, invoice_number: same.rows[0].invoice_number }; }
		if (!(await versionAgreed(client, ticketId, versionId))) { await client.query('COMMIT'); return { status: 'agreement_required', request_id: null, invoice_number: null }; }
		const buys = version.rows[0].intent === 'customer_buys';
		const prefix = buys ? 'J' : 'BB';
		const counter = await client.query(`INSERT INTO invoice_counters (prefix, invoice_date, last_number) VALUES ($1, ${jakartaDate}, 1)
			ON CONFLICT (prefix, invoice_date) DO UPDATE SET last_number = invoice_counters.last_number + 1
			RETURNING to_char(invoice_date, 'YYYYMMDD') AS day, last_number`, [prefix]);
		const invoice = `${prefix}-${counter.rows[0].day}-${String(counter.rows[0].last_number).padStart(3, '0')}`;
		await client.query(`INSERT INTO payment_requests (id, ticket_id, version_id, invoice_number, direction, total_rupiah, submitted_by) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
			[id, ticketId, versionId, invoice, buys ? 'receive' : 'pay', version.rows[0].total_rupiah, ownerId]);
		await client.query('COMMIT');
		return { status: 'submitted', request_id: id, invoice_number: invoice };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

const clean = (value: unknown, max: number) => {
	if (value === null || value === undefined) return null;
	if (typeof value !== 'string') throw new Error('Invalid payment detail');
	const text = value.trim();
	if (text.length > max) throw new Error('Invalid payment detail');
	return text || null;
};

// Whether the cash day of a moment (now when null) is closed. Takes the day's shared lock, so a closing waits for
// confirmations in progress and none is recorded on a day while it is being closed.
async function dayClosed(client: PoolClient, at: Date | null) {
	const result = await client.query(`SELECT pg_advisory_xact_lock_shared(hashtextextended('cash-closing:' || d::text, 0)),
		EXISTS (SELECT 1 FROM cash_closings WHERE closing_date = d) AS closed
		FROM (SELECT (COALESCE($1::timestamptz, now()) AT TIME ZONE 'Asia/Jakarta')::date AS d) day`, [at]);
	return result.rows[0].closed as boolean;
}

// Locks the request and its session so confirmations, cancellations and CS changes are applied one at a time.
async function lockRequest(client: PoolClient, requestId: string) {
	const request = await client.query('SELECT ticket_id FROM payment_requests WHERE id = $1 FOR UPDATE', [requestId]);
	if (!request.rows.length) throw new Error('Payment unavailable');
	await client.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1 FOR NO KEY UPDATE', [request.rows[0].ticket_id]);
	return (await client.query(`${requestSql} WHERE r.id = $1`, [requestId])).rows[0];
}

async function replay(client: PoolClient, id: string, requestId: string, action: string, matches: (row: Row) => boolean) {
	const existing = await client.query('SELECT * FROM payment_events WHERE id = $1', [id]);
	if (!existing.rows.length) return false;
	const row = existing.rows[0];
	if (row.request_id !== requestId || row.action !== action || !matches(row)) throw new Error('Request identifier already used');
	return true;
}

async function addEvent(client: PoolClient, values: { id: string; requestId: string; action: string; method?: string | null; reference?: string | null; note?: string | null; reason?: string | null; actorId: string }) {
	await client.query(`INSERT INTO payment_events (id, request_id, sequence, action, method, reference, note, reason, actor_id)
		SELECT $1, $2, COALESCE(max(sequence), 0) + 1, $3, $4, $5, $6, $7, $8 FROM payment_events WHERE request_id = $2`,
		[values.id, values.requestId, values.action, values.method ?? null, values.reference ?? null, values.note ?? null, values.reason ?? null, values.actorId]);
}

// Finance confirms the whole amount as cash or transfer, the method the customer agreed to. A transfer needs a reference or a note; a transfer to the
// customer needs the bank account Finance saw (expectedPayoutVersion), so a changed account is not confirmed blindly.
export async function confirmPayment(pool: Pool, requestId: string, actorId: string, id: string, input: { method: string; reference?: string | null; note?: string | null; expectedPayoutVersion?: number | null }) {
	const reference = clean(input.reference, 100), note = clean(input.note, 500);
	if (!uuid.test(requestId) || !uuid.test(id) || !['cash', 'transfer'].includes(input.method)) throw new Error('Invalid payment detail');
	if (input.method === 'transfer' && !reference && !note) return { status: 'reference_required' };
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const request = await lockRequest(client, requestId);
		if (await replay(client, id, requestId, 'confirmed', (row) => row.method === input.method && row.reference === (input.method === 'cash' ? null : reference) && row.note === note)) { await client.query('COMMIT'); return { status: 'confirmed' }; }
		if (request.status !== 'pending') { await client.query('COMMIT'); return { status: request.status }; }
		if (await dayClosed(client, null)) { await client.query('COMMIT'); return { status: 'day_closed' }; }
		// The customer signed for one method; Finance records the money the same way.
		if (request.agreed_method && request.agreed_method !== input.method) { await client.query('COMMIT'); return { status: 'method_mismatch' }; }
		if (request.direction === 'pay' && input.method === 'transfer') {
			if (!request.payout_account_number) { await client.query('COMMIT'); return { status: 'account_missing' }; }
			if (input.expectedPayoutVersion !== request.payout_version) { await client.query('COMMIT'); return { status: 'account_changed' }; }
		}
		await addEvent(client, { id, requestId, action: 'confirmed', method: input.method, reference: input.method === 'cash' ? null : reference, note, actorId });
		await client.query('COMMIT');
		return { status: 'confirmed' };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Finance cancels its confirmation with a reason; the history stays and the request can be confirmed again.
export async function cancelPaymentConfirmation(pool: Pool, requestId: string, actorId: string, id: string, reason: unknown) {
	const text = typeof reason === 'string' ? reason.trim() : '';
	if (!uuid.test(requestId) || !uuid.test(id)) throw new Error('Invalid payment detail');
	if (text.length < 3 || text.length > 500) return { status: 'reason_required' };
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const request = await lockRequest(client, requestId);
		if (await replay(client, id, requestId, 'cancelled', (row) => row.reason === text)) { await client.query('COMMIT'); return { status: 'cancelled' }; }
		if (request.status !== 'paid') { await client.query('COMMIT'); return { status: 'not_paid' }; }
		if (request.completed_at) { await client.query('COMMIT'); return { status: 'service_completed' }; }
		if (await dayClosed(client, request.last_event_at)) { await client.query('COMMIT'); return { status: 'day_closed' }; }
		await addEvent(client, { id, requestId, action: 'cancelled', reason: text, actorId });
		await client.query('COMMIT');
		return { status: 'cancelled' };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Requests still waiting on a cash day: those submitted on that date or before it and not confirmed yet (as of now).
const pendingOnSql = `SELECT count(*)::int AS n FROM (${requestSql}) p WHERE p.status = 'pending' AND (p.submitted_at AT TIME ZONE 'Asia/Jakarta')::date <= $1::date`;

// Cash closing: the confirmations counted on one Jakarta date (by their confirmation time), without customer data.
const closingLinesSql = `SELECT p.invoice_number, p.direction, p.method, p.total_rupiah, p.lane, p.number, p.reference, p.note, p.actor_name,
	p.last_event_at_text AS confirmed_at FROM (${requestSql}) p
	WHERE p.status = 'paid' AND (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date ORDER BY p.last_event_at, p.invoice_number`;

function totals(lines: { direction: string; method: string; total_rupiah: string }[]) {
	const sum = (direction: string, method: string) => lines.filter((l) => l.direction === direction && l.method === method).reduce((total, l) => total + BigInt(l.total_rupiah), 0n).toString();
	return {
		receive_count: lines.filter((l) => l.direction === 'receive').length, pay_count: lines.filter((l) => l.direction === 'pay').length,
		receive_cash: sum('receive', 'cash'), receive_transfer: sum('receive', 'transfer'), pay_cash: sum('pay', 'cash'), pay_transfer: sum('pay', 'transfer')
	};
}

const closingSql = `SELECT c.id, c.closing_date::text AS date, c.receive_count, c.pay_count, c.receive_cash::text AS receive_cash, c.receive_transfer::text AS receive_transfer,
	c.pay_cash::text AS pay_cash, c.pay_transfer::text AS pay_transfer, c.pending_count, c.lines, c.note, c.closed_at::text AS closed_at, u.name AS closed_by_name
	FROM cash_closings c JOIN "user" u ON u.id = c.closed_by`;

// The day as it stands: its closing if there is one, otherwise the live figures that a closing would record. Today can
// always be closed; an earlier day only when it has confirmations (a day without any has nothing to close).
export async function cashDay(pool: Pool, day?: string | null) {
	if (day && !date.test(day)) throw new Error('Invalid date');
	const target = (await pool.query(`SELECT COALESCE($1::date, ${jakartaDate})::text AS day, COALESCE($1::date, ${jakartaDate}) <= ${jakartaDate} AS closable,
		COALESCE($1::date, ${jakartaDate}) = ${jakartaDate} AS today`, [day || null])).rows[0];
	const closing = await pool.query(`${closingSql} WHERE c.closing_date = $1::date`, [target.day]);
	if (closing.rows.length) return { date: target.day, closed: true, closable: false, ...closing.rows[0] };
	const lines = (await pool.query(closingLinesSql, [target.day])).rows;
	const pending = await pool.query(pendingOnSql, [target.day]);
	const closable = target.closable && (target.today || lines.length > 0);
	return { id: null, date: target.day, closed: false, closable, ...totals(lines), pending_count: pending.rows[0].n, lines, note: null, closed_at: null, closed_by_name: null };
}

export async function listCashClosings(pool: Pool) {
	return (await pool.query(`${closingSql} ORDER BY c.closing_date DESC LIMIT 60`)).rows.map(({ lines, ...row }) => ({ ...row, closed: true, closable: false }));
}

// Finance closes a day once (today, or an earlier day with confirmations). The closing records the day's confirmations
// as they stand; a replay with the same id returns the same closing, and a day already closed by another request is
// reported.
export async function closeCashDay(pool: Pool, actorId: string, id: string, day: string, note?: string | null) {
	const text = clean(note, 500);
	if (!uuid.test(id) || !date.test(day)) throw new Error('Invalid closing');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query(`SELECT pg_advisory_xact_lock(hashtextextended('cash-closing:' || $1::date::text, 0))`, [day]);
		const existing = await client.query('SELECT id, closing_date::text AS day, note FROM cash_closings WHERE id = $1 OR closing_date = $2::date', [id, day]);
		if (existing.rows.length) {
			const saved = existing.rows[0];
			if (saved.id === id && (saved.day !== day || saved.note !== text)) throw new Error('Request identifier already used');
			await client.query('COMMIT');
			return { status: saved.id === id ? 'closed' : 'already_closed', date: day };
		}
		const when = (await client.query(`SELECT $1::date <= ${jakartaDate} AS ok, $1::date = ${jakartaDate} AS today`, [day])).rows[0];
		if (!when.ok) { await client.query('COMMIT'); return { status: 'future_date', date: day }; }
		const lines = (await client.query(closingLinesSql, [day])).rows;
		if (!when.today && !lines.length) { await client.query('COMMIT'); return { status: 'nothing_to_close', date: day }; }
		const pending = await client.query(pendingOnSql, [day]);
		const t = totals(lines);
		await client.query(`INSERT INTO cash_closings (id, closing_date, receive_count, pay_count, receive_cash, receive_transfer, pay_cash, pay_transfer, pending_count, lines, note, closed_by)
			VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12)`,
			[id, day, t.receive_count, t.pay_count, t.receive_cash, t.receive_transfer, t.pay_cash, t.pay_transfer, pending.rows[0].n, JSON.stringify(lines), text, actorId]);
		await client.query('COMMIT');
		return { status: 'closed', date: day };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// Finance's dashboard: the oldest waiting requests first, today's cash, every earlier day with confirmations whose cash
// is not closed yet, and today's latest confirmations and cancellations. No customer data beyond the list's.
export async function financeDashboard(pool: Pool, viewer: PaymentViewer) {
	const [waiting, unclosed, activity, today] = await Promise.all([
		pool.query(`SELECT *, (p.submitted_at AT TIME ZONE 'Asia/Jakarta')::date < ${jakartaDate} AS earlier, floor(extract(epoch FROM now() - p.submitted_at) / 60)::int AS waiting_minutes
			FROM (${requestSql}) p WHERE p.status = 'pending' ORDER BY p.submitted_at, p.id LIMIT 5`),
		pool.query(`SELECT DISTINCT (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date::text AS day FROM (${requestSql}) p
			WHERE p.status = 'paid' AND (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date < ${jakartaDate}
			AND NOT EXISTS (SELECT 1 FROM cash_closings c WHERE c.closing_date = (p.last_event_at AT TIME ZONE 'Asia/Jakarta')::date) ORDER BY day`),
		pool.query(`SELECT e.id, e.action, e.method, e.created_at::text AS created_at, u.name AS actor_name, r.invoice_number, r.direction, r.total_rupiah::text AS total_rupiah
			FROM payment_events e JOIN payment_requests r ON r.id = e.request_id JOIN "user" u ON u.id = e.actor_id
			WHERE (e.created_at AT TIME ZONE 'Asia/Jakarta')::date = ${jakartaDate} ORDER BY e.created_at DESC, e.id DESC LIMIT 5`),
		cashDay(pool)
	]);
	const { lines, ...cash } = today;
	return {
		waiting: waiting.rows.map((row) => ({ ...present(row, viewer), earlier: row.earlier, waiting_minutes: row.waiting_minutes })),
		unclosed_days: unclosed.rows.map((row) => row.day),
		activity: activity.rows,
		today: { ...cash, lines: null }
	};
}

// Services Finance confirmed but the CS has not completed yet, oldest confirmation first: until completed, the stock sold
// is not taken and the service stays open. Shown on the admin and Finance dashboards so none is forgotten.
export async function paidUnfinished(pool: Pool, viewer: PaymentViewer) {
	const result = await pool.query(`SELECT * FROM (${requestSql}) p WHERE p.status = 'paid' AND p.completed_at IS NULL ORDER BY p.last_event_at, p.id LIMIT 50`);
	return result.rows.map((row) => present(row, viewer));
}
