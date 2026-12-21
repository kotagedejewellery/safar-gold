import type { Pool, PoolClient } from 'pg';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Admin-managed texts: the inspection consent, the akad when the customer sells (akad) or buys (akad_buy), and the
// customer's declaration of lawful ownership. Each kind has its own drafts and its own publication chain.
export const consentKinds = ['inspection', 'akad', 'akad_buy', 'declaration'] as const;
export type ConsentKind = (typeof consentKinds)[number];
function kindOf(value: unknown): ConsentKind {
	if (value === undefined || value === null) return 'inspection';
	if (!consentKinds.includes(value as ConsentKind)) throw new Error('Invalid kind');
	return value as ConsentKind;
}

// Serialises publications of one kind; the inspection lock keeps its original name.
export const publicationLock = (kind: ConsentKind) => kind === 'inspection' ? 'safar-inspection-consent-publication' : `safar-consent-publication:${kind}`;
export async function lockPublications(client: PoolClient, kind: ConsentKind) {
	await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [publicationLock(kind)]);
}

export async function saveInspectionConsentDraft(pool: Pool, actor: string, id: string, body: string, kindInput?: unknown) {
	const kind = kindOf(kindInput);
	if (!uuid.test(id) || typeof body !== 'string' || !body.trim() || body.length > 6000) throw new Error('Invalid draft');
	const result = await pool.query(`INSERT INTO inspection_consent_drafts (id, body, created_by, kind)
		VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET id = inspection_consent_drafts.id
		WHERE inspection_consent_drafts.body = $2 AND inspection_consent_drafts.created_by = $3 AND inspection_consent_drafts.kind = $4
		RETURNING id, body, created_at::text`, [id, body, actor, kind]);
	if (!result.rowCount) throw new Error('Draft unavailable');
	return result.rows[0];
}

export async function listInspectionConsentDrafts(pool: Pool, kindInput?: unknown) {
	const result = await pool.query(`SELECT d.id, d.body, d.created_at::text, u.name AS author
		FROM inspection_consent_drafts d JOIN "user" u ON u.id = d.created_by WHERE d.kind = $1
		ORDER BY d.created_at DESC, d.id DESC LIMIT 20`, [kindOf(kindInput)]);
	return result.rows;
}

export async function currentInspectionConsentPublication(pool: Pool, kindInput?: unknown) {
	const result = await pool.query(`SELECT p.id, p.draft_id, p.body, p.published_at::text, u.name AS publisher
		FROM inspection_consent_publications p JOIN "user" u ON u.id = p.published_by WHERE p.kind = $1
		ORDER BY p.sequence DESC LIMIT 1`, [kindOf(kindInput)]);
	return result.rows[0] ?? null;
}

export async function publishInspectionConsentDraft(pool: Pool, actor: string, id: string, draftId: string, expectedId: string | null, kindInput?: unknown) {
	const kind = kindOf(kindInput);
	if (!uuid.test(id) || !uuid.test(draftId) || (expectedId !== null && !uuid.test(expectedId))) throw new Error('Invalid publication');
	id = id.toLowerCase(); draftId = draftId.toLowerCase(); expectedId = expectedId?.toLowerCase() ?? null;
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await lockPublications(client, kind);
		const existing = await client.query('SELECT draft_id, published_by, previous_id, kind FROM inspection_consent_publications WHERE id = $1', [id]);
		if (existing.rowCount) {
			const saved = existing.rows[0];
			if (saved.draft_id !== draftId || saved.published_by !== actor || saved.previous_id !== expectedId || saved.kind !== kind) throw new Error('Publication unavailable');
			await client.query('COMMIT'); return 'published';
		}
		const current = await client.query('SELECT id FROM inspection_consent_publications WHERE kind = $1 ORDER BY sequence DESC LIMIT 1', [kind]);
		if ((current.rows[0]?.id ?? null) !== expectedId) { await client.query('COMMIT'); return 'conflict'; }
		const result = await client.query(`INSERT INTO inspection_consent_publications (id, draft_id, body, published_by, previous_id, kind)
			SELECT $1, id, body, $3, $4, kind FROM inspection_consent_drafts WHERE id = $2 AND kind = $5 RETURNING id`, [id, draftId, actor, expectedId, kind]);
		if (!result.rowCount) throw new Error('Draft unavailable');
		await client.query('COMMIT'); return 'published';
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
