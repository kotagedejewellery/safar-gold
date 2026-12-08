import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, params, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'finance' && user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
	const { authPool } = await import('../../../../../lib/server/auth');
	const { getPayment } = await import('../../../../../lib/server/payments');
	const payment = /^[0-9a-f-]{36}$/i.test(params.id) ? await getPayment(authPool, params.id, user.role === 'finance' ? 'finance' : 'admin') : null;
	if (!payment) error(404, 'Invoice tidak ditemukan.');
	return { payment };
};
