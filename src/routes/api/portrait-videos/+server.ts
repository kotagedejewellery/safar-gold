import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import { currentVideo, listVideos, publishVideo, resolveVideoUpload, uploadVideo, videoLimit } from '../../../lib/server/portrait-video';
import type { RequestHandler } from './$types';

async function admin(request: Request) {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	return session.user.id;
}
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
export const GET: RequestHandler = async ({ request }) => {
	await admin(request);
	return json({ videos: await listVideos(authPool), current: await currentVideo(authPool) }, { headers });
};
export const POST: RequestHandler = async ({ request, url }) => {
	const actor = await admin(request);
	if (request.headers.get('origin') !== url.origin) error(403, 'Asal permintaan tidak valid.');
	if (url.searchParams.get('resolve') === '1') {
		try { const input = await request.json(); return json(await resolveVideoUpload(authPool, actor, input.id), { headers }); }
		catch { error(400, 'Permintaan tidak dapat diperiksa.'); }
	}
	if (url.searchParams.get('publish') === '1') {
		let input: { id: string; version: number };
		try { input = await request.json(); } catch { error(400, 'Permintaan tidak valid.'); }
		try { return json({ published: await publishVideo(authPool, actor, input.id, input.version) }, { headers }); }
		catch { error(400, 'Video tidak dapat diterbitkan.'); }
	}
	if (Number(request.headers.get('content-length')) > videoLimit) error(413, 'Video terlalu besar.');
	if (request.headers.get('content-type') !== 'video/mp4' || !request.body) error(400, 'Pilih video MP4.');
	try { return json(await uploadVideo(authPool, actor, url.searchParams.get('name') ?? '', request.body, url.searchParams.get('id') ?? undefined), { headers }); }
	catch { error(400, 'Video tidak dapat disimpan. Periksa format dan ukuran file.'); }
};
