import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Finance confirms payments here; admins only read (without customer names or bank accounts).
export const load: PageServerLoad = async ({ parent, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'finance' && user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
};
