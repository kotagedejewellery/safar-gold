import { error } from '@sveltejs/kit';
import { auth, authPool } from '../../../../lib/server/auth';
import { tabletPhoto, tabletToken } from '../../../../lib/server/customer-pairing';
import type { RequestHandler } from './$types';

// The desk tablet shows the photos of the service placed at its desk; never cached.
export const GET: RequestHandler = async ({ request, params }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (session.user.role !== 'customer_tablet') error(403, 'Akses tidak tersedia.');
	const photo = await tabletPhoto(authPool, tabletToken(session.user.id), params.id);
	if (!photo) error(404, 'Foto tidak tersedia.');
	return new Response(new Uint8Array(photo.content), { headers: { 'content-type': photo.content_type, 'content-disposition': 'inline', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
};
