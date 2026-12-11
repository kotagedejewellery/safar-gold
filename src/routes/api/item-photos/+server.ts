import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import { getItemPhoto, listItemPhotos, photoLimit, resolvePhotoRequest, saveItemPhoto } from '../../../lib/server/item-photos';
import type { RequestEvent, RequestHandler } from './$types';

async function actor(request: Request) {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs' && session.user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	return session.user.id;
}

const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };

export const GET: RequestHandler = async ({ request, url }) => {
	const actorId = await actor(request);
	const ticketId = url.searchParams.get('ticketId') ?? '';
	const id = url.searchParams.get('id');
	if (id) {
		const photo = await getItemPhoto(authPool, ticketId, actorId, id);
		if (!photo) error(404, 'Foto tidak tersedia.');
		return new Response(new Uint8Array(photo.content), { headers: { ...headers, 'content-type': photo.content_type, 'content-disposition': 'inline' } });
	}
	try { return json(await listItemPhotos(authPool, ticketId, actorId), { headers }); }
	catch { error(400, 'Permintaan tidak valid.'); }
};

export const POST: RequestHandler = async ({ request, url }: RequestEvent) => {
	const actorId = await actor(request);
	if (request.headers.get('origin') !== url.origin) error(403, 'Asal permintaan tidak valid.');
	if (url.searchParams.get('resolve') === '1') {
		try { return json({ status: await resolvePhotoRequest(authPool, url.searchParams.get('ticketId') ?? '', actorId, url.searchParams.get('itemId') ?? '', url.searchParams.get('id') ?? '') }, { headers }); }
		catch { error(400, 'Permintaan tidak dapat diperiksa.'); }
	}
	const length = Number(request.headers.get('content-length'));
	if (length > photoLimit) error(413, 'Foto terlalu besar.');
	const reader = request.body?.getReader();
	if (!reader) error(400, 'Foto tidak tersedia.');
	const chunks: Uint8Array[] = [];
	let size = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.length;
		if (size > photoLimit) { await reader.cancel(); error(413, 'Foto terlalu besar.'); }
		chunks.push(value);
	}
	try {
		const result = await saveItemPhoto(authPool, url.searchParams.get('ticketId') ?? '', actorId, url.searchParams.get('itemId') ?? '', url.searchParams.get('id') ?? '', request.headers.get('content-type') ?? '', Buffer.concat(chunks), url.searchParams.get('noteId'), url.searchParams.get('source') ?? 'upload');
		return json(result, { headers });
	} catch { error(400, 'Foto tidak dapat disimpan.'); }
};
