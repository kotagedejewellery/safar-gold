import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, setHeaders }) => {
	const { auth } = await import('../../lib/server/auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/login');
	if (session.user.role !== 'kiosk') error(403, 'Akses kios tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
};
