import { error, json } from '@sveltejs/kit';
import { auth, authPool } from '../../../lib/server/auth';
import { getNote, listNotes, noteLimit, resolveNote, saveNote } from '../../../lib/server/temporary-signed-notes';
import type { RequestHandler } from './$types';

async function actor(request: Request) {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'cs' && session.user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	return session.user.id;
}
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
export const GET: RequestHandler = async ({ request, url }) => {
	const user = await actor(request), ticket = url.searchParams.get('ticketId') ?? '', id = url.searchParams.get('id');
	if (id) {
		const note = await getNote(authPool,ticket,user,id);
		if (!note) error(404,'Dokumen tidak tersedia.');
		const filename = note.content_type === 'application/pdf' ? 'salinan-nota.pdf' : note.content_type === 'image/png' ? 'salinan-nota.png' : 'salinan-nota.jpg';
		return new Response(new Uint8Array(note.content), { headers: { ...headers, 'content-type': note.content_type, 'content-disposition': `attachment; filename="${filename}"` } });
	}
	try { return json(await listNotes(authPool,ticket,user,url.searchParams.get('after')), { headers }); } catch { error(400,'Permintaan tidak valid.'); }
};
export const POST: RequestHandler = async ({ request, url }) => {
	const user = await actor(request), ticket = url.searchParams.get('ticketId') ?? '', id = url.searchParams.get('id') ?? '';
	if (request.headers.get('origin') !== url.origin) error(403,'Asal permintaan tidak valid.');
	if (url.searchParams.get('resolve') === '1') { try { return json({ status: await resolveNote(authPool,ticket,user,id) },{headers}); } catch { error(400,'Permintaan tidak dapat diperiksa.'); } }
	if (Number(request.headers.get('content-length')) > noteLimit) error(413,'Berkas terlalu besar.');
	const reader = request.body?.getReader(); if (!reader) error(400,'Berkas tidak tersedia.');
	const chunks: Uint8Array[] = []; let size = 0;
	while (true) { const { done,value } = await reader.read(); if (done) break; size += value.length; if (size > noteLimit) { await reader.cancel(); error(413,'Berkas terlalu besar.'); } chunks.push(value); }
	try { return json(await saveNote(authPool,ticket,user,id,request.headers.get('content-type') ?? '',Buffer.concat(chunks)),{headers}); } catch { error(400,'Berkas tidak dapat disimpan.'); }
};
