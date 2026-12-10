import { authPool } from '../../../lib/server/auth';
import { openSharedDocument } from '../../../lib/server/document-links';
import type { RequestHandler } from './$types';

// A customer's private PDF link from WhatsApp: no sign-in, valid for a limited time, never cached or indexed.
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' };
export const GET: RequestHandler = async ({ params }) => {
	const document = await openSharedDocument(authPool, params.token);
	if (!document) return new Response('Tautan dokumen tidak tersedia atau sudah tidak berlaku. Silakan hubungi Safar Gold.', { status: 404, headers: { ...headers, 'content-type': 'text/plain; charset=utf-8' } });
	return new Response(new Uint8Array(document.bytes), { headers: { ...headers, 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${document.filename}"` } });
};
