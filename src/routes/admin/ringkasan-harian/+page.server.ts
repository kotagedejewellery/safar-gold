import { error, fail } from '@sveltejs/kit';
import { requireAdmin } from '../../../lib/server/admin-auth';
import { gpRupiah, parseGp } from '../../../lib/gp-input';
import type { Actions, PageServerLoad } from './$types';

// An admin records or changes the GP of one paid transaction of the day (Tahap 2: GP is entered by hand).
export const actions: Actions = {
	default: async ({ request }) => {
		const { session } = await requireAdmin(request);
		const form = await request.formData();
		const requestId = String(form.get('requestId') ?? ''), gp = String(form.get('gp') ?? ''), note = String(form.get('note') ?? '');
		const [{ authPool }, { saveGp }] = await Promise.all([import('../../../lib/server/auth'), import('../../../lib/server/payment-gp')]);
		let result;
		try { result = await saveGp(authPool, requestId, session.user.id, String(form.get('id') ?? ''), { gp, note, expectedSequence: Number(form.get('expectedSequence') ?? '') }); }
		catch { return fail(400, { gpRequest: requestId, gp, note, gpError: 'GP belum dapat disimpan. Muat ulang halaman, lalu coba lagi.' }); }
		if (result.status === 'saved') return { gpRequest: requestId, gpMessage: `GP tersimpan: ${gpRupiah(parseGp(gp)!)}.` };
		if (result.status === 'conflict') return fail(409, { gpRequest: requestId, gp, note, gpError: 'GP transaksi ini baru saja diubah admin lain. Nilai terbaru sudah dimuat; periksa, lalu simpan lagi bila perlu.' });
		if (result.status === 'not_paid') return fail(409, { gpRequest: requestId, gp, note, gpError: 'Transaksi ini tidak lagi berstatus dibayar, jadi GP-nya tidak dapat disimpan.' });
		return fail(400, { gpRequest: requestId, gp, note, gpError: 'Isi GP dalam rupiah bulat, misalnya 150.000, atau -50.000 untuk rugi (maksimal 12 digit). Catatan maksimal 300 karakter.' });
	}
};

// Turnover, buybacks and the day's operations are for admins only; Finance keeps its own Pembayaran and Tutup kas.
// ?tanggal=YYYY-MM-DD picks the Jakarta date (today by default).
export const load: PageServerLoad = async ({ request, url, setHeaders }) => {
	await requireAdmin(request);
	const day = url.searchParams.get('tanggal');
	if (day !== null && day !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(day)) error(400, 'Tanggal tidak valid.');
	setHeaders({ 'cache-control': 'private, no-store' });
	const [{ authPool }, { dailySummary }] = await Promise.all([import('../../../lib/server/auth'), import('../../../lib/server/daily-summary')]);
	try { return { summary: await dailySummary(authPool, day || null) }; }
	catch (cause) { if (cause instanceof Error && cause.message === 'Invalid date') error(400, 'Tanggal tidak valid.'); throw cause; }
};
