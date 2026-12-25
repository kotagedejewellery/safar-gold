import { error } from '@sveltejs/kit';
import { auth, authPool } from '../../../../../lib/server/auth';
import { financeReportPdf, reportPdf } from '../../../../../lib/server/documents';
import type { RequestHandler } from './$types';

// The check report of a session ([id] is the ticket), for the session's CS, and for Finance once the buyback came to it as a
// payment request; never cached.
export const GET: RequestHandler = async ({ request, params }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) error(401, 'Silakan masuk.');
	if (!['cs', 'admin', 'finance'].includes(session.user.role ?? '')) error(403, 'Akses tidak tersedia.');
	const document = session.user.role === 'finance' ? await financeReportPdf(authPool, params.id) : await reportPdf(authPool, params.id, session.user.id);
	if (!document) error(404, 'Dokumen tidak tersedia.');
	return new Response(new Uint8Array(document.bytes), { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${document.filename}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
};
