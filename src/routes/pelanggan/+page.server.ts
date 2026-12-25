import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const { tabletState } = await import('../../lib/server/customer-tablet');
	const state = await tabletState(request.headers);
	if (state.status === 'signed-out') redirect(303, '/login');
	if (state.status === 'forbidden') error(403, 'Halaman ini khusus tablet pelanggan.');
	return { desk: state.desk, view: state.view };
};

export const actions: Actions = {
	decide: async ({ request }) => {
		const form = await request.formData();
		const [{ tabletState }, { decideInspectionConsent }, { authPool }] = await Promise.all([import('../../lib/server/customer-tablet'), import('../../lib/server/customer-pairing'), import('../../lib/server/auth')]);
		const state = await tabletState(request.headers);
		if (state.status !== 'ready') return fail(400, { message: 'Tablet belum terhubung. Minta bantuan CS.' });
		try { await decideInspectionConsent(authPool, state.token, String(form.get('requestId') ?? ''), String(form.get('decision') ?? ''), String(form.get('signature') ?? '')); }
		catch (error) {
			return fail(400, { message: error instanceof Error && error.message === 'Signature required' ? 'Bubuhkan tanda tangan Anda pada kotak tanda tangan, lalu pilih Saya setuju lagi.'
				: 'Keputusan belum dapat dipastikan. Periksa kembali informasi bersama CS dan coba lagi.' });
		}
		redirect(303, '/pelanggan');
	},
	agree: async ({ request }) => {
		const form = await request.formData();
		const [{ tabletState }, { decideSaleAgreement }, { authPool }] = await Promise.all([import('../../lib/server/customer-tablet'), import('../../lib/server/sale-agreements'), import('../../lib/server/auth')]);
		const state = await tabletState(request.headers);
		if (state.status !== 'ready') return fail(400, { agreementMessage: 'Tablet belum terhubung. Minta bantuan CS.' });
		const decision = String(form.get('decision') ?? '');
		try { await decideSaleAgreement(authPool, state.token, String(form.get('requestId') ?? ''), decision, form.get('declared') === 'yes', String(form.get('signature') ?? '')); }
		catch (error) {
			const reason = error instanceof Error ? error.message : '';
			return fail(400, { agreementMessage: reason === 'Signature required' ? 'Bubuhkan tanda tangan Anda pada kotak tanda tangan, lalu kirim lagi.'
				: reason === 'Declaration required' ? 'Centang pernyataan asal barang sebelum menandatangani.'
				: reason === 'Identity changed' ? 'Data Anda berubah setelah rincian dikirim. Minta CS meminta konfirmasi data, lalu mengirim ulang rincian.'
				: 'Jawaban belum dapat dipastikan. Rincian mungkin sudah berubah; minta CS mengirim ulang rincian terbaru.' });
		}
		redirect(303, '/pelanggan');
	},
	pick: async ({ request }) => {
		const form = await request.formData();
		const [{ tabletState }, { sendPurchasePick }, { authPool }] = await Promise.all([import('../../lib/server/customer-tablet'), import('../../lib/server/purchase'), import('../../lib/server/auth')]);
		const state = await tabletState(request.headers);
		if (state.status !== 'ready') return fail(400, { pickMessage: 'Tablet belum terhubung. Minta bantuan CS.' });
		let result: { status: string };
		// The lines come back with a refusal so the customer keeps their quantities.
		let pickLines: { key: string; quantity: number }[] | null = null;
		try { const parsed = JSON.parse(String(form.get('lines') ?? '')); if (Array.isArray(parsed) && parsed.length <= 20 && parsed.every((line) => typeof line?.key === 'string' && line.key.length <= 20 && Number.isInteger(line.quantity))) pickLines = parsed.map((line) => ({ key: line.key, quantity: line.quantity })); } catch { pickLines = null; }
		try { result = await sendPurchasePick(authPool, state.token, { id: String(form.get('id') ?? ''), publicationId: String(form.get('publicationId') ?? ''), lines: String(form.get('lines') ?? '') }); }
		catch { return fail(400, { pickLines, pickMessage: 'Pilihan belum dapat dikirim. Minta bantuan CS.' }); }
		if (result.status === 'prices_changed') return fail(409, { pickLines, pickMessage: 'Harga acuan baru saja diperbarui. Periksa kembali harga di layar, lalu kirim lagi.' });
		if (result.status === 'stock_short') return fail(409, { pickLines, pickMessage: 'Stok salah satu ukuran tidak mencukupi lagi. Sesuaikan jumlahnya, lalu kirim lagi.' });
		if (result.status === 'paid') return fail(409, { pickLines, pickMessage: 'Pembayaran sudah dikonfirmasi; pilihan tidak dapat diubah lagi.' });
		redirect(303, '/pelanggan');
	},
	review: async ({ request }) => {
		const form = await request.formData();
		const [{ tabletState }, { submitServiceReview }, { authPool }] = await Promise.all([import('../../lib/server/customer-tablet'), import('../../lib/server/service-reviews'), import('../../lib/server/auth')]);
		const state = await tabletState(request.headers);
		if (state.status !== 'ready') return fail(400, { reviewMessage: 'Tablet belum terhubung. Minta bantuan CS.' });
		try { await submitServiceReview(authPool, state.token, String(form.get('ticketId') ?? ''), form.get('skip') === 'yes' ? 'skip'
			: { service: String(form.get('rating') ?? ''), speed: String(form.get('speed') ?? ''), appearance: String(form.get('appearance') ?? '') }, String(form.get('comment') ?? '')); }
		catch (error) {
			const reason = error instanceof Error ? error.message : '';
			return fail(400, { reviewMessage: reason === 'Rating required' ? 'Pilih nilai 1 sampai 5 untuk Pelayanan, Kecepatan dan Penampilan, lalu kirim lagi.'
				: reason === 'Comment too long' ? 'Catatan paling banyak 500 karakter.'
				: 'Penilaian sudah tidak dapat dikirim untuk pelayanan ini. Terima kasih atas kunjungan Anda.' });
		}
		redirect(303, '/pelanggan');
	},
	confirm: async ({ request }) => {
		const form = await request.formData();
		const [{ tabletState }, { answerCustomerConfirmation }, { authPool }] = await Promise.all([import('../../lib/server/customer-tablet'), import('../../lib/server/customer-confirmations'), import('../../lib/server/auth')]);
		const state = await tabletState(request.headers);
		if (state.status !== 'ready') return fail(400, { confirmMessage: 'Tablet belum terhubung. Minta bantuan CS.' });
		const identity = String(form.get('identity') ?? ''), whatsapp = identity === 'correct' ? String(form.get('whatsapp') ?? '') : '';
		const fields = identity === 'fix' ? form.getAll('fix').map(String) : [];
		if (identity === 'correct' && !whatsapp) return fail(400, { confirmMessage: 'Pilih jawaban untuk pertanyaan WhatsApp.' });
		if (identity === 'fix' && !fields.length) return fail(400, { confirmMessage: 'Pilih bagian data yang perlu diperbaiki.' });
		try { await answerCustomerConfirmation(authPool, state.token, state.userId, String(form.get('requestId') ?? ''), identity, whatsapp, fields); }
		catch { return fail(400, { confirmMessage: 'Jawaban belum dapat dipastikan. Data mungkin sudah berubah; minta CS mengirim ulang permintaan.' }); }
		redirect(303, '/pelanggan');
	}
};
