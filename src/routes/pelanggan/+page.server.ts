import { fail, redirect } from '@sveltejs/kit';
import { customerView, decideInspectionConsent, disconnectCustomerDevice, pairCustomerDevice } from '../../lib/server/customer-pairing';
import type { Actions, PageServerLoad } from './$types';

const cookieName = 'safar_customer_device';

export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const token = cookies.get(cookieName);
	if (!token) return { view: null };
	const { authPool } = await import('../../lib/server/auth');
	return { view: await customerView(authPool, token) };
};

export const actions: Actions = {
	decide: async ({ request, cookies }) => {
		const token = cookies.get(cookieName), form = await request.formData();
		if (!token) return fail(400, { message: 'Sesi tidak tersedia. Minta bantuan CS.' });
		const { authPool } = await import('../../lib/server/auth');
		try { await decideInspectionConsent(authPool, token, String(form.get('requestId') ?? ''), String(form.get('decision') ?? '')); }
		catch { return fail(400, { message: 'Keputusan belum dapat dipastikan. Periksa kembali informasi bersama CS dan coba lagi.' }); }
		redirect(303, '/pelanggan');
	},
	pair: async ({ request, cookies, url }) => {
		const form = await request.formData();
		const code = String(form.get('code') ?? '').trim();
		const { authPool } = await import('../../lib/server/auth');
		const token = await pairCustomerDevice(authPool, code);
		if (!token) return fail(400, { message: 'Kode tidak berlaku atau sudah digunakan. Minta kode baru kepada CS.' });
		cookies.set(cookieName, token, { path: '/pelanggan', httpOnly: true, sameSite: 'strict', secure: url.protocol === 'https:', maxAge: 12 * 60 * 60 });
		redirect(303, '/pelanggan');
	},
	disconnect: async ({ cookies }) => {
		const token = cookies.get(cookieName);
		if (token) {
			const { authPool } = await import('../../lib/server/auth');
			await disconnectCustomerDevice(authPool, token);
		}
		cookies.delete(cookieName, { path: '/pelanggan' });
		redirect(303, '/pelanggan');
	}
};
