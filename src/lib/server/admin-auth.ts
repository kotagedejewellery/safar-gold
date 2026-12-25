import { error, redirect } from '@sveltejs/kit';

/** Admin-only form pages: redirect without a session, refuse other roles. */
export async function requireAdmin(request: Request) {
	const { auth } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/login');
	if (session.user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	return { auth, session };
}

/** Finance's reports: Finance and admins read them; admins see no customer name (customer data policy). */
export async function requireFinanceReader(request: Request) {
	const { auth, authPool } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/login');
	const role = session.user.role;
	if (role !== 'admin' && role !== 'finance') error(403, 'Akses tidak tersedia.');
	return { pool: authPool, viewer: role as 'admin' | 'finance' };
}
