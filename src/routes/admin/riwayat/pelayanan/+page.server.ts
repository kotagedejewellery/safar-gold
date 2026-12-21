import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Admins see every queue number; a CS sees the sessions they hold.
export const load: PageServerLoad = async ({ parent, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'admin' && user.role !== 'cs') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
};
