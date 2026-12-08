import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Finance closes the cash day here; admins only read the closings.
export const load: PageServerLoad = async ({ parent, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'finance' && user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
};
