import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { error } from '@sveltejs/kit';
import { auth, authPool } from '../../../../lib/server/auth';
import { currentVideo, videoPath } from '../../../../lib/server/portrait-video';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request }) => {
	let file: string;
	try { file = videoPath(params.id); } catch { error(404, 'Video tidak tersedia.'); }
	const current = await currentVideo(authPool);
	if (current?.id !== params.id) {
		const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
		if (session?.user.role !== 'admin') error(404, 'Video tidak tersedia.');
	}
	const row = await authPool.query('SELECT size_bytes FROM portrait_videos WHERE id = $1', [params.id]);
	if (!row.rows.length) error(404, 'Video tidak tersedia.');
	const size = Number(row.rows[0].size_bytes);
	try { if ((await stat(file)).size !== size) error(404, 'Video tidak tersedia.'); } catch { error(404, 'Video tidak tersedia.'); }
	let start = 0, end = size - 1;
	const range = request.headers.get('range');
	if (range) {
		const match = /^bytes=(\d*)-(\d*)$/.exec(range);
		if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
		if (!match[1]) { const suffix = Number(match[2]); start = Math.max(0, size - suffix); }
		else { start = Number(match[1]); if (match[2]) end = Math.min(Number(match[2]), end); }
		if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
	}
	const headers = new Headers({ 'content-type': 'video/mp4', 'content-length': String(end - start + 1), 'accept-ranges': 'bytes', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
	if (range) headers.set('content-range', `bytes ${start}-${end}/${size}`);
	const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array>;
	return new Response(stream, { status: range ? 206 : 200, headers });
};
