import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Camera pilot page: open to staff and to the desk tablets so the stream can be judged on the customer's own screen.
// It reads no customer data and stores nothing; the browser talks to the camera server directly.
export const load: PageServerLoad = async ({ request, setHeaders }) => {
	const { auth } = await import('../../lib/server/auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/login');
	if (!['admin', 'cs', 'customer_tablet'].includes(session.user.role ?? '')) error(403, 'Halaman uji kamera tidak tersedia untuk akun ini.');
	setHeaders({ 'cache-control': 'private, no-store' });
	return { back: session.user.role === 'customer_tablet' ? '/pelanggan' : '/admin' };
};
