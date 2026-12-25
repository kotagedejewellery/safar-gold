import { error } from '@sveltejs/kit';
import { requireFinanceReader } from '../../../lib/server/admin-auth';
import { auditFilterFrom } from './audit-format';
import type { PageServerLoad } from './$types';

// The sales audit for Finance and admins, read-only. ?dari=&sampai= pick the Jakarta dates (this month by default),
// ?periksa= one check, ?arah= the direction, ?cari= an invoice number, ?setelah= the next page.
export const load: PageServerLoad = async ({ request, url, setHeaders }) => {
	const { pool, viewer } = await requireFinanceReader(request);
	setHeaders({ 'cache-control': 'private, no-store' });
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	const { salesAudit } = await import('../../../lib/server/finance-report');
	try { return { today, viewer, paged: url.searchParams.has('setelah'), audit: await salesAudit(pool, viewer, { ...auditFilterFrom(url, today), after: url.searchParams.get('setelah') }) }; }
	catch (cause) {
		if (cause instanceof Error && (cause.message === 'Invalid range' || cause.message === 'Invalid filter')) error(400, 'Periode atau saringan tidak valid. Tanggal awal harus sebelum tanggal akhir, paling lama satu tahun.');
		throw cause;
	}
};
