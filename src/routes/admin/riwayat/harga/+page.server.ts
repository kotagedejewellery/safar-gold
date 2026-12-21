import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Reference price publications are for admins only.
export const load: PageServerLoad = async ({ parent, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
};
