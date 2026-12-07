import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createCustomerPairing(pool: Pool, ticketId: string, assignmentId: string, actorId: string) {
	if (!uuid.test(ticketId) || !uuid.test(assignmentId)) throw new Error('Invalid assignment');
	const code = randomBytes(18).toString('base64url');
	const result = await pool.query(
		`WITH owned AS MATERIALIZED (SELECT ticket_id FROM service_sessions WHERE ticket_id = $2 AND owner_id = $4 AND cancelled_at IS NULL FOR SHARE)
		 INSERT INTO customer_pairings (desk_assignment_id, code_hash, code_expires_at, created_by)
		 SELECT d.id, $3, now() + interval '10 minutes', $4 FROM service_desk_assignments d
		 JOIN owned s ON s.ticket_id = d.ticket_id
		 WHERE d.id = $1 AND d.released_at IS NULL
		 ON CONFLICT (desk_assignment_id) DO UPDATE SET code_hash = EXCLUDED.code_hash,
		 code_expires_at = EXCLUDED.code_expires_at, device_hash = NULL, device_expires_at = NULL,
		 created_by = EXCLUDED.created_by, created_at = now()
		 RETURNING code_expires_at::text AS expires_at`, [assignmentId, ticketId, digest(code), actorId]
	);
	if (!result.rows.length) throw new Error('Assignment unavailable');
	return { code, expires_at: result.rows[0].expires_at };
}

export async function pairCustomerDevice(pool: Pool, code: string) {
	if (!/^[A-Za-z0-9_-]{24}$/.test(code)) return null;
	const token = randomBytes(32).toString('base64url');
	const result = await pool.query(
		`UPDATE customer_pairings p SET code_hash = NULL, code_expires_at = NULL,
		 device_hash = $2, device_expires_at = now() + interval '12 hours'
		 FROM service_desk_assignments d
		 WHERE p.desk_assignment_id = d.id AND p.code_hash = $1 AND p.code_expires_at > now() AND d.released_at IS NULL
		 RETURNING p.desk_assignment_id`, [digest(code), digest(token)]
	);
	return result.rows.length ? token : null;
}

export async function customerView(pool: Pool, token: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const result = await pool.query(
		`SELECT d.desk_label, t.lane, t.number, t.service_date::text AS service_date, s.service_stage,
		 (SELECT jsonb_build_object('id', r.id, 'item_description', r.item_description, 'action_description', r.action_description, 'body', pub.body, 'decision', decision.decision)
		  FROM (SELECT * FROM inspection_consent_requests WHERE ticket_id = d.ticket_id ORDER BY sequence DESC LIMIT 1) r
		  JOIN inspection_consent_publications pub ON pub.id = r.publication_id
		  LEFT JOIN inspection_consent_decisions decision ON decision.request_id = r.id
		  WHERE r.assignment_id = d.id AND r.device_hash = p.device_hash AND r.created_by = s.owner_id) AS inspection_consent_request,
		 CASE WHEN EXISTS (SELECT 1 FROM order_drafts o WHERE o.ticket_id = d.ticket_id)
		 THEN jsonb_build_object('intent', s.transaction_intent) ELSE NULL END AS draft_order,
		 COALESCE((SELECT jsonb_agg(jsonb_build_object('description', i.description, 'inspections',
		   COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', n.phase, 'kind', n.kind,
		     'status', n.status, 'weight_grams', n.weight_grams::text, 'customer_result', n.customer_result, 'purity_percent', n.purity_percent::text) ORDER BY n.phase, n.kind)
		     FROM (SELECT DISTINCT ON (phase, kind) phase, kind, status, weight_grams, customer_result, purity_percent
		       FROM inspection_notes WHERE item_id = i.id ORDER BY phase, kind, created_at DESC, id DESC) n), '[]'::jsonb))
		   ORDER BY i.created_at, i.id) FROM service_items i WHERE i.ticket_id = d.ticket_id), '[]'::jsonb) AS items
		 FROM customer_pairings p JOIN service_desk_assignments d ON d.id = p.desk_assignment_id
		 JOIN queue_tickets t ON t.id = d.ticket_id
		 JOIN service_sessions s ON s.ticket_id = d.ticket_id
		 WHERE p.device_hash = $1 AND p.device_expires_at > now() AND d.released_at IS NULL`, [digest(token)]
	);
	return result.rows[0] ?? null;
}

export async function decideInspectionConsent(pool: Pool, token: string, requestId: string, decision: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !uuid.test(requestId) || !['agree', 'decline'].includes(decision)) throw new Error('Request unavailable');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT s.ticket_id FROM service_sessions s JOIN inspection_consent_requests r ON r.ticket_id = s.ticket_id WHERE r.id = $1 FOR UPDATE OF s`, [requestId]);
		if (!session.rowCount) throw new Error('Request unavailable');
		const current = await client.query(`SELECT r.id FROM inspection_consent_requests r
			JOIN service_sessions s ON s.ticket_id = r.ticket_id
			JOIN service_desk_assignments d ON d.id = r.assignment_id
			JOIN customer_pairings p ON p.desk_assignment_id = d.id
			WHERE r.id = $1 AND r.ticket_id = $2 AND r.created_by = s.owner_id
			AND d.released_at IS NULL AND p.device_hash = $3 AND r.device_hash = $3 AND p.device_expires_at > now()
			AND r.id = (SELECT latest.id FROM inspection_consent_requests latest WHERE latest.ticket_id = r.ticket_id ORDER BY latest.sequence DESC LIMIT 1)
			FOR SHARE OF d, p`, [requestId, session.rows[0].ticket_id, digest(token)]);
		if (!current.rowCount) throw new Error('Request unavailable');
		const result = await client.query(`INSERT INTO inspection_consent_decisions (request_id, decision) VALUES ($1, $2)
			ON CONFLICT (request_id) DO UPDATE SET decision = inspection_consent_decisions.decision
			WHERE inspection_consent_decisions.decision = EXCLUDED.decision RETURNING decision`, [requestId, decision]);
		if (!result.rowCount) throw new Error('Already decided');
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function disconnectCustomerDevice(pool: Pool, token: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;
	await pool.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [digest(token)]);
}
