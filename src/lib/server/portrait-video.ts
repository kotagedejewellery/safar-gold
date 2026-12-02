import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';

export const videoLimit = 50 * 1024 * 1024;
const directory = () => path.resolve(process.env.PORTRAIT_VIDEO_DIR ?? '.local-video');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function videoPath(id: string) {
	if (!uuid.test(id)) throw new Error('Invalid video');
	return path.join(directory(), `${id}.mp4`);
}

export async function uploadVideo(pool: Pool, actor: string, name: string, body: ReadableStream<Uint8Array>, requestId: string = randomUUID()) {
	name = name.trim();
	if (!name || name.length > 200 || !uuid.test(requestId)) throw new Error('Invalid request');
	requestId = requestId.toLowerCase();
	await mkdir(directory(), { recursive: true });
	const id = randomUUID(), file = videoPath(id), temp = `${file}.upload`;
	const handle = await open(temp, 'wx', 0o600);
	const reader = body.getReader();
	let length = 0, header = Buffer.alloc(0);
	const hash = createHash('sha256');
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			length += value.length;
			if (length > videoLimit) { await reader.cancel(); throw new Error('Video too large'); }
			if (header.length < 12) header = Buffer.concat([header, Buffer.from(value)]).subarray(0, 12);
			hash.update(value);
			await handle.writeFile(value);
		}
		if (length < 12 || header.subarray(4, 8).toString('ascii') !== 'ftyp') throw new Error('Invalid MP4');
		await handle.close();
		const digest = hash.digest('hex');
		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`portrait-upload:${requestId}`]);
			const cancelled = await client.query('SELECT 1 FROM portrait_video_upload_cancellations WHERE request_id = $1', [requestId]);
			if (cancelled.rowCount) throw new Error('Upload cancelled');
			const existing = await client.query('SELECT id, filename, uploaded_by, size_bytes, content_sha256 FROM portrait_videos WHERE request_id = $1', [requestId]);
			if (existing.rowCount) {
				const saved = existing.rows[0];
				if (saved.uploaded_by !== actor || saved.filename !== name || Number(saved.size_bytes) !== length || saved.content_sha256 !== digest) throw new Error('Upload does not match');
				await client.query('COMMIT');
				await unlink(temp);
				return { id: saved.id };
			}
			await rename(temp, file);
			await client.query('INSERT INTO portrait_videos (id, filename, size_bytes, uploaded_by, request_id, content_sha256) VALUES ($1, $2, $3, $4, $5, $6)', [id, name, length, actor, requestId, digest]);
			await client.query('COMMIT');
			return { id };
		} catch (error) { await client.query('ROLLBACK'); throw error; }
		finally { client.release(); }
	} catch (error) {
		await handle.close().catch(() => {});
		await unlink(temp).catch(() => {});
		throw error;
	} finally { reader.releaseLock(); }
}

export async function resolveVideoUpload(pool: Pool, actor: string, requestId: string) {
	if (!uuid.test(requestId)) throw new Error('Invalid request');
	requestId = requestId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`portrait-upload:${requestId}`]);
		const saved = await client.query('SELECT id, uploaded_by FROM portrait_videos WHERE request_id = $1', [requestId]);
		if (saved.rowCount) {
			if (saved.rows[0].uploaded_by !== actor) throw new Error('Request unavailable');
			await client.query('COMMIT'); return { status: 'saved', id: saved.rows[0].id };
		}
		const cancelled = await client.query(`INSERT INTO portrait_video_upload_cancellations (request_id, actor_id) VALUES ($1, $2)
			ON CONFLICT (request_id) DO UPDATE SET request_id = EXCLUDED.request_id
			WHERE portrait_video_upload_cancellations.actor_id = $2 RETURNING request_id`, [requestId, actor]);
		if (!cancelled.rowCount) throw new Error('Request unavailable');
		await client.query('COMMIT'); return { status: 'cancelled', id: null };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

export async function listVideos(pool: Pool) {
	const result = await pool.query(`SELECT v.id, v.filename, v.size_bytes::int, v.uploaded_at::text,
		(p.video_id = v.id) AS active FROM portrait_videos v LEFT JOIN portrait_video_publication p ON p.singleton
		ORDER BY v.uploaded_at DESC, v.id DESC LIMIT 50`);
	return result.rows;
}

export async function currentVideo(pool: Pool) {
	const result = await pool.query(`SELECT v.id, v.size_bytes::int, p.version, p.published_at::text
		FROM portrait_video_publication p JOIN portrait_videos v ON v.id = p.video_id WHERE p.singleton`);
	return result.rows[0] ?? null;
}

export async function publishVideo(pool: Pool, actor: string, id: string, expectedVersion: number) {
	if (!uuid.test(id) || !Number.isSafeInteger(expectedVersion) || expectedVersion < 0) throw new Error('Invalid request');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-portrait-video', 0))");
		const current = await currentVideo(client as unknown as Pool);
		if ((current?.version ?? 0) !== expectedVersion) { await client.query('COMMIT'); return false; }
		const video = await client.query('SELECT size_bytes FROM portrait_videos WHERE id = $1', [id]);
		if (!video.rows.length || (await stat(videoPath(id))).size !== Number(video.rows[0].size_bytes)) throw new Error('Video unavailable');
		await client.query(`INSERT INTO portrait_video_publication (singleton, video_id, published_by, version)
			VALUES (true, $1, $2, 1) ON CONFLICT (singleton) DO UPDATE SET video_id = $1,
			published_by = $2, published_at = now(), version = portrait_video_publication.version + 1`, [id, actor]);
		await client.query('COMMIT'); return true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
