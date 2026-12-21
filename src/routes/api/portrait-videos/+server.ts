import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import { addLink, currentPublication, deleteLayout, deleteMedia, imageLimit, listLayouts, listMedia, mediaTypes, publishLayout, resolveVideoUpload, saveLayout, setPaused, uploadVideo, videoLimit } from '../../../lib/server/portrait-video';
import type { RequestHandler } from './$types';

async function admin(request: Request) {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	return session.user.id;
}
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
async function input(request: Request) {
	try { return await request.json(); } catch { error(400, 'Permintaan tidak valid.'); }
}
export const GET: RequestHandler = async ({ request }) => {
	await admin(request);
	return json({ media: await listMedia(authPool), layouts: await listLayouts(authPool), publication: await currentPublication(authPool) }, { headers });
};
export const POST: RequestHandler = async ({ request, url }) => {
	const actor = await admin(request);
	if (request.headers.get('origin') !== url.origin) error(403, 'Asal permintaan tidak valid.');
	if (url.searchParams.get('resolve') === '1') {
		try { const body = await request.json(); return json(await resolveVideoUpload(authPool, actor, body.id), { headers }); }
		catch { error(400, 'Permintaan tidak dapat diperiksa.'); }
	}
	if (url.searchParams.get('link') === '1') {
		const body = await input(request);
		try { return json(await addLink(authPool, actor, body?.id, body?.url, body?.title), { headers }); }
		catch { error(400, 'Link tidak dapat disimpan.'); }
	}
	if (url.searchParams.get('save') === '1') {
		const body = await input(request);
		try { return json(await saveLayout(authPool, actor, body?.id, body?.layout, body?.version), { headers }); }
		catch { error(400, 'Tata letak tidak dapat disimpan.'); }
	}
	if (url.searchParams.get('publish') === '1') {
		const body = await input(request);
		try { return json(await publishLayout(authPool, actor, body?.id, body?.layoutVersion, body?.version), { headers }); }
		catch { error(400, 'Tata letak tidak dapat diterbitkan.'); }
	}
	if (url.searchParams.get('removeLayout') === '1') {
		const body = await input(request);
		try { return json(await deleteLayout(authPool, body?.id, body?.version), { headers }); }
		catch { error(400, 'Tata letak tidak dapat dihapus.'); }
	}
	if (url.searchParams.get('pause') === '1') {
		const body = await input(request);
		try { return json(await setPaused(authPool, actor, body?.paused, body?.version), { headers }); }
		catch { error(400, 'Status tayangan tidak dapat diubah.'); }
	}
	if (url.searchParams.get('delete') === '1') {
		const body = await input(request);
		try { return json(await deleteMedia(authPool, body?.id, actor, body?.force === true), { headers }); }
		catch { error(400, 'Konten tidak dapat dihapus.'); }
	}
	const type = request.headers.get('content-type') ?? '';
	const kind = mediaTypes[type];
	if (!kind || !request.body) error(400, 'Pilih video MP4 atau gambar JPG, PNG atau WebP.');
	if (Number(request.headers.get('content-length')) > (kind === 'video' ? videoLimit : imageLimit)) error(413, 'File terlalu besar.');
	try { return json(await uploadVideo(authPool, actor, url.searchParams.get('name') ?? '', request.body, url.searchParams.get('id') ?? undefined, type), { headers }); }
	catch { error(400, 'File tidak dapat disimpan. Periksa format dan ukuran file.'); }
};
