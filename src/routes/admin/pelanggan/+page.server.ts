import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Customer identity is readable only by the CS who owns the session, so this page is CS-only.
export const load: PageServerLoad = async ({ parent, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'cs') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
};
