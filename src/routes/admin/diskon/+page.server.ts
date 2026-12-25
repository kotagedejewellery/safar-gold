import { error } from '@sveltejs/kit';
import { requireAdmin } from '../../../lib/server/admin-auth';
import type { PageServerLoad } from './$types';

// Discounts CS gave on LM purchases are for admins only. ?dari=&sampai= pick the Jakarta dates (this month by
// default), ?cs= one CS. Customer names are not shown to admins (customer data policy).
export const load: PageServerLoad = async ({ request, url, setHeaders }) => {
	await requireAdmin(request);
	setHeaders({ 'cache-control': 'private, no-store' });
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	const from = url.searchParams.get('dari') || `${today.slice(0, 8)}01`, to = url.searchParams.get('sampai') || today;
	const [{ authPool }, { discountReport }] = await Promise.all([import('../../../lib/server/auth'), import('../../../lib/server/discount-report')]);
	try { return { today, report: await discountReport(authPool, { from, to, cs: url.searchParams.get('cs') }) }; }
	catch (cause) {
		if (cause instanceof Error && (cause.message === 'Invalid range' || cause.message === 'Invalid CS')) error(400, 'Periode atau CS tidak valid. Tanggal awal harus sebelum tanggal akhir, paling lama satu tahun.');
		throw cause;
	}
};
