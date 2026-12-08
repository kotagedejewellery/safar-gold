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
		try { await decideInspectionConsent(authPool, state.token, String(form.get('requestId') ?? ''), String(form.get('decision') ?? '')); }
		catch { return fail(400, { message: 'Keputusan belum dapat dipastikan. Periksa kembali informasi bersama CS dan coba lagi.' }); }
		redirect(303, '/pelanggan');
	},
	confirm: async ({ request }) => {
		const form = await request.formData();
		const [{ tabletState }, { answerCustomerConfirmation }, { authPool }] = await Promise.all([import('../../lib/server/customer-tablet'), import('../../lib/server/customer-confirmations'), import('../../lib/server/auth')]);
		const state = await tabletState(request.headers);
		if (state.status !== 'ready') return fail(400, { confirmMessage: 'Tablet belum terhubung. Minta bantuan CS.' });
		const identity = String(form.get('identity') ?? ''), whatsapp = identity === 'correct' ? String(form.get('whatsapp') ?? '') : '';
		if (identity === 'correct' && !whatsapp) return fail(400, { confirmMessage: 'Pilih jawaban untuk pertanyaan WhatsApp.' });
		try { await answerCustomerConfirmation(authPool, state.token, state.userId, String(form.get('requestId') ?? ''), identity, whatsapp); }
		catch { return fail(400, { confirmMessage: 'Jawaban belum dapat dipastikan. Data mungkin sudah berubah; minta CS mengirim ulang permintaan.' }); }
		redirect(303, '/pelanggan');
	}
};
