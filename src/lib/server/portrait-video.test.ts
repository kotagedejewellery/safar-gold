import { randomUUID } from 'node:crypto';
import { mkdir, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { currentVideo, listVideos, publishVideo, resolveVideoUpload, uploadVideo, videoLimit, videoPath } from './portrait-video';
import { GET, POST } from '../../routes/api/portrait-videos/+server';
import { GET as videoFile } from '../../routes/api/portrait-video/[id]/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('portrait video publication', () => {
	afterAll(async () => { await authPool.end(); });
	it('restricts management to admin and rejects cross-origin uploads', async () => {
		const accounts: string[] = [];
		const url = new URL('http://localhost:5173/api/portrait-videos?name=test.mp4');
		const event = (cookie: string, origin: string) => ({ request: new Request(url, { method: 'POST', headers: { cookie, origin, 'content-type': 'video/mp4' }, body: 'test' }), url }) as Parameters<typeof POST>[0];
		try {
			await expect(POST(event('', url.origin))).rejects.toMatchObject({ status: 401 });
			for (const role of ['admin', 'cs', 'finance', 'kiosk'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const user = await auth.api.createUser({ body: { email, password, name: 'Video Test', role } }); accounts.push(user.user.id);
				const signed = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				const cookie = signed.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
				if (role === 'admin') await expect(POST(event(cookie, 'https://invalid.example'))).rejects.toMatchObject({ status: 403 });
				else {
					await expect(POST(event(cookie, url.origin))).rejects.toMatchObject({ status: 403 });
					await expect(GET({ request: new Request(url, { headers: { cookie } }) } as Parameters<typeof GET>[0])).rejects.toMatchObject({ status: 403 });
				}
			}
		} finally { for (const id of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
	}, 30000);
	it('serves only the published video to the public and supports byte ranges', async ({ skip }) => {
		const previous = process.env.PORTRAIT_VIDEO_DIR;
		const directory = path.resolve('.tmp', `video-http-test-${randomUUID()}`);
		process.env.PORTRAIT_VIDEO_DIR = directory;
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		const actor = await auth.api.createUser({ body: { email, password, name: 'Video HTTP Test', role: 'admin' } });
		let id = '', retryId = '';
		const cancellationId = randomUUID();
		try {
			if (await currentVideo(authPool)) skip();
			const login = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
			const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
			const requestId = randomUUID();
			const url = new URL(`http://localhost:5173/api/portrait-videos?name=fixture.mp4&id=${requestId}`);
			const bytes = new Uint8Array([0, 0, 0, 12, 102, 116, 121, 112, 105, 115, 111, 109]);
			const req = new Request(url, { method: 'POST', headers: { cookie, origin: url.origin, 'content-type': 'video/mp4' }, body: bytes });
			id = (await (await POST({ request: req, url } as Parameters<typeof POST>[0])).json()).id;
			const retry = new Request(url, { method: 'POST', headers: { cookie, origin: url.origin, 'content-type': 'video/mp4' }, body: bytes });
			retryId = (await (await POST({ request: retry, url } as Parameters<typeof POST>[0])).json()).id;
			expect(retryId).toBe(id);
			const attempts = await Promise.all([uploadVideo(authPool, actor.user.id, 'fixture.mp4', new Response(bytes).body!, requestId), uploadVideo(authPool, actor.user.id, 'fixture.mp4', new Response(bytes).body!, requestId)]);
			expect(attempts.map((attempt) => attempt.id)).toEqual([id, id]);
			const mismatch = new Request(url, { method: 'POST', headers: { cookie, origin: url.origin, 'content-type': 'video/mp4' }, body: new Uint8Array([...bytes, 1]) });
			await expect(POST({ request: mismatch, url } as Parameters<typeof POST>[0])).rejects.toMatchObject({ status: 400 });
			expect(await resolveVideoUpload(authPool, actor.user.id, requestId)).toEqual({ status: 'saved', id });
			await expect(resolveVideoUpload(authPool, randomUUID(), requestId)).rejects.toThrow('Request unavailable');
			let controller!: ReadableStreamDefaultController<Uint8Array>;
			const stream = new ReadableStream<Uint8Array>({ start(c) { controller = c; c.enqueue(bytes); } });
			const uploading = uploadVideo(authPool, actor.user.id, 'pending.mp4', stream, cancellationId);
			expect(await resolveVideoUpload(authPool, actor.user.id, cancellationId)).toEqual({ status: 'cancelled', id: null });
			controller.close();
			await expect(uploading).rejects.toThrow('Upload cancelled');
			const get = (headers: Record<string, string> = {}) => videoFile({ params: { id }, request: new Request(`http://localhost:5173/api/portrait-video/${id}`, { headers }) } as Parameters<typeof videoFile>[0]);
			await expect(get()).rejects.toMatchObject({ status: 404 });
			expect((await get({ cookie })).status).toBe(200);
			expect(await publishVideo(authPool, actor.user.id, id, 0)).toBe(true);
			const part = await get({ range: 'bytes=4-7' });
			expect(part.status).toBe(206);
			expect(part.headers.get('content-range')).toBe('bytes 4-7/12');
			expect(new Uint8Array(await part.arrayBuffer())).toEqual(bytes.slice(4, 8));
			expect((await get({ range: 'bytes=999-' })).status).toBe(416);
		} finally {
			await authPool.query('DELETE FROM portrait_video_upload_cancellations WHERE request_id = $1 AND actor_id = $2', [cancellationId, actor.user.id]);
			if (retryId && retryId !== id) { await authPool.query('DELETE FROM portrait_videos WHERE id = $1 AND uploaded_by = $2', [retryId, actor.user.id]); await unlink(videoPath(retryId)); }
			if (id) {
				await authPool.query('DELETE FROM portrait_video_publication WHERE video_id = $1 AND published_by = $2', [id, actor.user.id]);
				await authPool.query('DELETE FROM portrait_videos WHERE id = $1 AND uploaded_by = $2', [id, actor.user.id]);
				await unlink(videoPath(id)); await rmdir(directory);
			}
			await authPool.query('DELETE FROM "user" WHERE id = $1', [actor.user.id]);
			if (previous === undefined) delete process.env.PORTRAIT_VIDEO_DIR; else process.env.PORTRAIT_VIDEO_DIR = previous;
		}
	}, 30000);
	it('keeps uploads unpublished until an admin publishes and detects stale versions', async () => {
		const directory = path.resolve('.tmp', `video-test-${randomUUID()}`);
		const previous = process.env.PORTRAIT_VIDEO_DIR;
		process.env.PORTRAIT_VIDEO_DIR = directory;
		await mkdir(directory, { recursive: true });
		const client = await authPool.connect();
		const pool = { query: client.query.bind(client), connect: async () => ({ query: client.query.bind(client), release: () => {} }) } as unknown as Pool;
		let videoId = '';
		try {
			await client.query('CREATE TEMP TABLE portrait_videos (id uuid PRIMARY KEY, filename text, size_bytes bigint, uploaded_by text, uploaded_at timestamptz DEFAULT now(), request_id uuid UNIQUE, content_sha256 text)');
			await client.query('CREATE TEMP TABLE portrait_video_upload_cancellations (request_id uuid PRIMARY KEY, actor_id text)');
			await client.query('CREATE TEMP TABLE portrait_video_publication (singleton boolean PRIMARY KEY, video_id uuid, published_by text, published_at timestamptz DEFAULT now(), version integer)');
			const bytes = new Uint8Array([0, 0, 0, 12, 102, 116, 121, 112, 105, 115, 111, 109]);
			const body = () => new Response(bytes).body!;
			await expect(uploadVideo(pool, 'admin', 'bad.mp4', new Response('invalid').body!)).rejects.toThrow();
			await expect(uploadVideo(pool, 'admin', 'large.mp4', new Response(new Uint8Array(videoLimit + 1)).body!)).rejects.toThrow('Video too large');
			videoId = (await uploadVideo(pool, 'admin', 'example.mp4', body())).id;
			expect(await currentVideo(pool)).toBeNull();
			expect(await listVideos(pool)).toEqual([expect.objectContaining({ id: videoId, filename: 'example.mp4', size_bytes: 12 })]);
			expect(await publishVideo(pool, 'admin', videoId, 0)).toBe(true);
			expect(await currentVideo(pool)).toMatchObject({ id: videoId, version: 1 });
			expect(await publishVideo(pool, 'admin', videoId, 0)).toBe(false);
			expect((await currentVideo(pool)).version).toBe(1);
		} finally {
			client.release();
			if (videoId) await unlink(videoPath(videoId));
			await rmdir(directory);
			if (previous === undefined) delete process.env.PORTRAIT_VIDEO_DIR; else process.env.PORTRAIT_VIDEO_DIR = previous;
		}
	}, 30000);
});
