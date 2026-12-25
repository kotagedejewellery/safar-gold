import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { correctionProblem, serviceStages, type ServiceStage } from '../service-stage';
import { pmvMatch, pmvMismatch } from '../customer-inspection';
import { agreedSql } from './sale-agreements';
import { paidSql } from './payment-lock';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Tinjau & akad is reached when the customer buys, once an item is chosen and the draft order is prepared; otherwise
// when the declared items are all recorded, each item's validation is complete (the four checks recorded, the weight in
// grams, and its Kadar final; UAT 2026-12-25, T1) and none of the latest results is pending. A paid or completed session
// keeps the rule it was paid under (one validation result per item), so its version and documents do not change.
// Logam mulia the customer sells is checked once (owner, 2026-12-25): each item needs its weight, its XRF percent and a
// PMV that matches. An item validated under the rule before that stays ready, so older sessions keep their version.
const lmNoteSql = (kind: string, field: string) => `(SELECT ${field} FROM inspection_notes n WHERE n.item_id = i.id AND n.phase = 'initial' AND n.kind = '${kind}' ORDER BY n.created_at DESC, n.id DESC LIMIT 1)`;
const lmItemReadySql = `(${lmNoteSql('pmv', 'n.customer_result')} IS DISTINCT FROM '${pmvMismatch}' AND (
	(COALESCE(${lmNoteSql('weight', 'n.weight_grams IS NOT NULL')}, false) AND COALESCE(${lmNoteSql('xrf', 'n.purity_percent IS NOT NULL')}, false) AND COALESCE(${lmNoteSql('pmv', 'n.customer_result')}, '') = '${pmvMatch}')
	OR (EXISTS (SELECT 1 FROM inspection_notes n WHERE n.item_id = i.id AND n.phase = 'validation')
		AND NOT EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (n.phase, n.kind) n.status FROM inspection_notes n WHERE n.item_id = i.id ORDER BY n.phase, n.kind, n.created_at DESC, n.id DESC) latest WHERE latest.status = 'pending'))))`;
const jewelleryItemReadySql = (s: string) => `(((SELECT count(*) FROM (SELECT DISTINCT ON (n.kind) n.kind, n.status, n.weight_grams FROM inspection_notes n WHERE n.item_id = i.id AND n.phase = 'validation' ORDER BY n.kind, n.created_at DESC, n.id DESC) latest
	WHERE latest.status = 'recorded' AND latest.kind IN ('magnet', 'weight', 'xrf', 'water') AND (latest.kind <> 'weight' OR latest.weight_grams IS NOT NULL)) = 4
	AND EXISTS (SELECT 1 FROM item_purity_assessments a WHERE a.item_id = i.id AND a.phase = 'validation'))
	OR ((${s}.completed_at IS NOT NULL OR ${paidSql(`${s}.ticket_id`)}) AND EXISTS (SELECT 1 FROM inspection_notes n WHERE n.item_id = i.id AND n.phase = 'validation')))`;
const laneSql = (s: string) => `(SELECT t.lane FROM queue_tickets t WHERE t.id = ${s}.ticket_id)`;
export const reviewReadySql = (s: string) => `(CASE WHEN ${s}.transaction_intent = 'customer_buys' THEN EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = ${s}.ticket_id AND i.removed_at IS NULL)
	AND EXISTS (SELECT 1 FROM order_drafts o WHERE o.ticket_id = ${s}.ticket_id) ELSE (EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = ${s}.ticket_id AND i.removed_at IS NULL)
	AND (${s}.item_count IS NULL OR (SELECT count(*) FROM service_items i WHERE i.ticket_id = ${s}.ticket_id AND (i.removed_at IS NULL OR i.removal_reason IS DISTINCT FROM 'Salah catat')) >= ${s}.item_count)
	AND CASE WHEN ${laneSql(s)} = 'lm' THEN NOT EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = ${s}.ticket_id AND i.removed_at IS NULL AND NOT ${lmItemReadySql})
	ELSE NOT EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = ${s}.ticket_id AND i.removed_at IS NULL AND NOT ${jewelleryItemReadySql(s)})
	AND NOT EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (n.item_id, n.phase, n.kind) n.status FROM inspection_notes n JOIN service_items i ON i.id = n.item_id
	  WHERE i.ticket_id = ${s}.ticket_id AND i.removed_at IS NULL ORDER BY n.item_id, n.phase, n.kind, n.created_at DESC, n.id DESC) latest WHERE latest.status = 'pending') END) END)`;
const latestAutoSql = (s: string) => `COALESCE((SELECT e.source = 'auto' FROM service_stage_events e WHERE e.ticket_id = ${s}.ticket_id ORDER BY e.result_version DESC, e.created_at DESC LIMIT 1), false)`;

// auto: the latest change was made automatically (otherwise the CS corrected it). agreed and completed add the two
// steps shown after Tinjau & akad (see displayStage); neither is stored in service_stage. intent, has_item and
// review_ready tell the correction which steps the session has reached (see correctionProblem).
export async function getServiceStage(pool: Pool, ticketId: string, actorId: string) {
	if (!uuid.test(ticketId)) throw new Error('Invalid session');
	const result = await pool.query(`SELECT s.service_stage AS stage, s.stage_version AS version, ${latestAutoSql('s')} AS auto,
		${agreedSql('s')} AS agreed, s.completed_at IS NOT NULL AS completed, s.transaction_intent AS intent, ${laneSql('s')} AS lane,
		EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL) AS has_item, ${reviewReadySql('s')} AS review_ready
		FROM service_sessions s WHERE s.ticket_id = $1 AND s.owner_id = $2`, [ticketId, actorId]);
	return result.rows[0] ?? null;
}

type Trigger = 'welcome' | 'inspection' | 'validation' | null;
const stageOrder = Object.keys(serviceStages);
const position = (stage: string | null) => (stage === null ? -1 : stageOrder.indexOf(stage));
// Follows the CS's activity inside the caller's transaction. Forward: to the step the activity belongs to, or to
// Tinjau & akad once the review is ready; never past a step the CS chose further on. Back: only from a Tinjau
// informasi set automatically, when new item work makes the review not ready any more. A null trigger only
// re-checks the review (the declared item count changed). Cancelled sessions are left alone.
export async function advanceStage(client: PoolClient, ticketId: string, actorId: string, trigger: Trigger) {
	const result = await client.query(`SELECT s.service_stage AS stage, ${latestAutoSql('s')} AS auto, ${reviewReadySql('s')} AS ready,
		EXISTS (SELECT 1 FROM inspection_notes n JOIN service_items i ON i.id = n.item_id WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL AND n.phase = 'validation' AND ${laneSql('s')} <> 'lm') AS has_validation,
		EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL) AS has_item
		FROM service_sessions s WHERE s.ticket_id = $1 AND s.owner_id = $2 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR NO KEY UPDATE OF s`, [ticketId, actorId]);
	if (!result.rows.length) return;
	const { stage, auto, ready, has_validation: hasValidation, has_item: hasItem } = result.rows[0];
	const forward = ready ? 'review' : trigger;
	let target: string | null = null;
	if (forward && position(stage) < position(forward)) target = forward;
	else if (!ready && stage === 'review' && auto && trigger !== 'welcome') target = trigger ?? (hasValidation ? 'validation' : hasItem ? 'inspection' : 'welcome');
	if (!target) return;
	await client.query(`WITH updated AS (UPDATE service_sessions SET service_stage = $3, stage_version = stage_version + 1 WHERE ticket_id = $1 RETURNING stage_version)
		INSERT INTO service_stage_events (id, ticket_id, actor_id, stage, expected_version, result_version, source)
		SELECT $4, $1, $2, $3, stage_version - 1, stage_version, 'auto' FROM updated`, [ticketId, actorId, target, randomUUID()]);
}

// For callers outside a transaction (desk placement, intake): one short transaction around the stage change.
export async function advanceStageNow(pool: Pool, ticketId: string, actorId: string, trigger: Trigger) {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await advanceStage(client, ticketId, actorId, trigger);
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// A correction by hand names its reason and only picks a step the session has reached: Validasi emas (never when the
// customer buys or for logam mulia) needs an item, Tinjau & akad a ready review. Otherwise the result is "not_allowed".
export async function saveServiceStage(pool: Pool, ticketId: string, actorId: string, id: string, stage: string, version: number, reason: string) {
	if (!uuid.test(ticketId) || !uuid.test(id) || !Object.hasOwn(serviceStages, stage) || !Number.isInteger(version) || version < 0 || version >= 2147483647 ||
		typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 200) throw new Error('Invalid stage request');
	const note = reason.trim();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const session = await client.query(`SELECT s.service_stage, s.stage_version, s.transaction_intent AS intent, ${laneSql('s')} AS lane, ${reviewReadySql('s')} AS ready,
			EXISTS (SELECT 1 FROM service_items i WHERE i.ticket_id = s.ticket_id AND i.removed_at IS NULL) AS has_item
			FROM service_sessions s WHERE s.ticket_id = $1 AND s.owner_id = $2 AND s.cancelled_at IS NULL AND s.completed_at IS NULL FOR UPDATE OF s`, [ticketId, actorId]);
		if (!session.rows.length) throw new Error('Session unavailable');
		const existing = await client.query('SELECT ticket_id, actor_id, stage, expected_version, result_version, reason FROM service_stage_events WHERE id = $1', [id]);
		if (existing.rows.length) {
			const event = existing.rows[0];
			if (event.ticket_id !== ticketId || event.actor_id !== actorId || event.stage !== stage || event.expected_version !== version || event.reason !== note) throw new Error('Request identifier already used');
			await client.query('COMMIT');
			return { status: 'saved', stage: event.stage, version: event.result_version };
		}
		if (session.rows[0].stage_version !== version) {
			await client.query('COMMIT');
			return { status: 'conflict', stage: session.rows[0].service_stage, version: session.rows[0].stage_version };
		}
		const { intent, lane, ready, has_item: hasItem } = session.rows[0];
		if (correctionProblem(stage as ServiceStage, intent, lane, hasItem, ready)) {
			await client.query('COMMIT');
			return { status: 'not_allowed', stage: session.rows[0].service_stage, version: session.rows[0].stage_version };
		}
		await client.query('UPDATE service_sessions SET service_stage = $3, stage_version = stage_version + 1 WHERE ticket_id = $1 AND owner_id = $2', [ticketId, actorId, stage]);
		await client.query('INSERT INTO service_stage_events (id, ticket_id, actor_id, stage, expected_version, result_version, reason) VALUES ($1, $2, $3, $4, $5, $5 + 1, $6)', [id, ticketId, actorId, stage, version, note]);
		await client.query('COMMIT');
		return { status: 'saved', stage, version: version + 1 };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
