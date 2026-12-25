import { error } from '@sveltejs/kit';
import { requireFinanceReader } from '../../../lib/server/admin-auth';
import type { PageServerLoad } from './$types';

// Finance's report for Finance and admins. ?dari=&sampai= pick the Jakarta dates (this month by default).
export const load: PageServerLoad = async ({ request, url, setHeaders }) => {
	const { pool } = await requireFinanceReader(request);
	setHeaders({ 'cache-control': 'private, no-store' });
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	const from = url.searchParams.get('dari') || `${today.slice(0, 8)}01`, to = url.searchParams.get('sampai') || today;
	const { financeReport } = await import('../../../lib/server/finance-report');
	try { return { today, report: await financeReport(pool, { from, to }) }; }
	catch (cause) {
		if (cause instanceof Error && cause.message === 'Invalid range') error(400, 'Periode tidak valid. Tanggal awal harus sebelum tanggal akhir, paling lama satu tahun.');
		throw cause;
	}
};
