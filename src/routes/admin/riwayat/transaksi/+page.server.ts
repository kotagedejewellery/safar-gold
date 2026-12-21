import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Finance and admins read payment requests; admins without customer names.
export const load: PageServerLoad = async ({ parent, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'admin' && user.role !== 'finance') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
};
